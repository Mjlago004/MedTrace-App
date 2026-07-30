/**
 * Clinical rules engine.
 *
 * Previously each screen invented its own thresholds: the clinic dashboard
 * flagged systolic >= 150, the visit modal warned at >= 140, the importer called
 * anything >= 150 "Critical Risk", and the alert copy quoted numbers that did
 * not match the filter behind it. Those constants now live here once.
 */

import type {
  ConditionType,
  FitnessStatus,
  MedicalCondition,
  RiskCategory,
  VitalSigns,
  Worker,
} from '../types';

/* ------------------------------------------------------------------ *
 * Vital sign reference ranges
 * ------------------------------------------------------------------ */

export interface VitalRange {
  /** Physiologically possible input range — anything outside is a data error. */
  readonly min: number;
  readonly max: number;
  /** Clinically concerning threshold (warn). */
  readonly warnAbove?: number;
  readonly warnBelow?: number;
  /** Clinically urgent threshold (critical). */
  readonly criticalAbove?: number;
  readonly criticalBelow?: number;
  readonly unit: string;
  readonly label: string;
  readonly step?: number;
}

export const VITAL_RANGES = {
  bpSystolic: {
    min: 50,
    max: 300,
    warnAbove: 140,
    criticalAbove: 160,
    criticalBelow: 90,
    unit: 'mmHg',
    label: 'Systolic BP',
  },
  bpDiastolic: {
    min: 30,
    max: 200,
    warnAbove: 90,
    criticalAbove: 100,
    criticalBelow: 60,
    unit: 'mmHg',
    label: 'Diastolic BP',
  },
  pulse: {
    min: 20,
    max: 250,
    warnAbove: 100,
    warnBelow: 55,
    criticalAbove: 120,
    criticalBelow: 45,
    unit: 'bpm',
    label: 'Pulse',
  },
  temperature: {
    min: 30,
    max: 45,
    warnAbove: 37.5,
    criticalAbove: 38.5,
    criticalBelow: 35,
    unit: '°C',
    label: 'Temperature',
    step: 0.1,
  },
  spo2: {
    min: 50,
    max: 100,
    warnBelow: 95,
    criticalBelow: 92,
    unit: '%',
    label: 'SpO₂',
  },
  bloodGlucose: {
    min: 20,
    max: 700,
    warnAbove: 140,
    criticalAbove: 180,
    criticalBelow: 70,
    unit: 'mg/dL',
    label: 'Blood glucose',
  },
  bmi: {
    min: 10,
    max: 70,
    warnAbove: 30,
    criticalAbove: 35,
    criticalBelow: 16,
    unit: 'kg/m²',
    label: 'BMI',
    step: 0.1,
  },
} as const satisfies Record<keyof VitalSigns, VitalRange>;

export type VitalKey = keyof typeof VITAL_RANGES;
export type VitalSeverity = 'normal' | 'warn' | 'critical';

/** Classifies one reading against its reference range. */
export function classifyVital(key: VitalKey, value: number | undefined | null): VitalSeverity {
  if (value === undefined || value === null || !Number.isFinite(value)) return 'normal';
  const range = VITAL_RANGES[key] as VitalRange;
  if (range.criticalAbove !== undefined && value >= range.criticalAbove) return 'critical';
  if (range.criticalBelow !== undefined && value <= range.criticalBelow) return 'critical';
  if (range.warnAbove !== undefined && value >= range.warnAbove) return 'warn';
  if (range.warnBelow !== undefined && value <= range.warnBelow) return 'warn';
  return 'normal';
}

/** Rejects impossible readings before they reach the record. */
export function validateVital(key: VitalKey, value: number | undefined | null): string | null {
  const range = VITAL_RANGES[key] as VitalRange;
  if (value === undefined || value === null || Number.isNaN(value)) {
    return key === 'bloodGlucose' ? null : `${range.label} is required.`;
  }
  if (!Number.isFinite(value)) return `${range.label} must be a number.`;
  if (value < range.min || value > range.max) {
    return `${range.label} must be between ${range.min} and ${range.max} ${range.unit}.`;
  }
  return null;
}

export function validateVitals(vitals: Partial<VitalSigns>): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const key of Object.keys(VITAL_RANGES) as VitalKey[]) {
    const error = validateVital(key, vitals[key]);
    if (error) errors[key] = error;
  }
  if (
    errors.bpSystolic === undefined &&
    errors.bpDiastolic === undefined &&
    vitals.bpSystolic !== undefined &&
    vitals.bpDiastolic !== undefined &&
    vitals.bpDiastolic >= vitals.bpSystolic
  ) {
    errors.bpDiastolic = 'Diastolic pressure must be lower than systolic.';
  }
  return errors;
}

export interface VitalFlag {
  key: VitalKey;
  label: string;
  value: number;
  unit: string;
  severity: Exclude<VitalSeverity, 'normal'>;
  message: string;
}

/** Every out-of-range reading in a vitals set, worst first. */
export function flagVitals(vitals: VitalSigns | undefined | null): VitalFlag[] {
  if (!vitals) return [];
  const flags: VitalFlag[] = [];
  for (const key of Object.keys(VITAL_RANGES) as VitalKey[]) {
    const value = vitals[key];
    if (value === undefined || !Number.isFinite(value)) continue;
    const severity = classifyVital(key, value);
    if (severity === 'normal') continue;
    const range = VITAL_RANGES[key] as VitalRange;
    const high =
      (range.criticalAbove !== undefined && value >= range.criticalAbove) ||
      (range.warnAbove !== undefined && value >= range.warnAbove);
    flags.push({
      key,
      label: range.label,
      value,
      unit: range.unit,
      severity,
      message: `${range.label} ${high ? 'elevated' : 'low'} at ${value} ${range.unit}`,
    });
  }
  return flags.sort((a, b) => (a.severity === b.severity ? 0 : a.severity === 'critical' ? -1 : 1));
}

/** True when any reading crosses a *critical* threshold. */
export function hasCriticalVitals(vitals: VitalSigns | undefined | null): boolean {
  return flagVitals(vitals).some((flag) => flag.severity === 'critical');
}

/* ------------------------------------------------------------------ *
 * Risk scoring
 * ------------------------------------------------------------------ */

const CONDITION_WEIGHT: Record<MedicalCondition['severity'], number> = {
  Low: 4,
  Moderate: 9,
  High: 16,
  Critical: 26,
};

const CONTROL_MULTIPLIER: Record<MedicalCondition['controlStatus'], number> = {
  Controlled: 0.55,
  Remission: 0.3,
  'Under Investigation': 1.0,
  Uncontrolled: 1.45,
};

export interface RiskAssessment {
  score: number;
  category: RiskCategory;
  drivers: string[];
}

/**
 * Deterministic 0–100 risk score from conditions, vitals and age. Replaces the
 * importer's binary `systolic >= 150 ? 'Critical Risk' : 'Low Risk'` guess.
 */
export function assessRisk(input: {
  conditions?: MedicalCondition[];
  vitals?: VitalSigns | null;
  age?: number;
}): RiskAssessment {
  const drivers: string[] = [];
  let score = 0;

  for (const condition of input.conditions ?? []) {
    const weight = CONDITION_WEIGHT[condition.severity] ?? 8;
    const multiplier = CONTROL_MULTIPLIER[condition.controlStatus] ?? 1;
    const contribution = weight * multiplier;
    score += contribution;
    if (contribution >= 14) {
      drivers.push(`${condition.conditionType} (${condition.controlStatus.toLowerCase()})`);
    }
  }

  for (const flag of flagVitals(input.vitals)) {
    score += flag.severity === 'critical' ? 14 : 6;
    if (flag.severity === 'critical') drivers.push(flag.message);
  }

  if (typeof input.age === 'number' && Number.isFinite(input.age)) {
    if (input.age >= 60) {
      score += 8;
      drivers.push('Age 60+');
    } else if (input.age >= 50) {
      score += 4;
    }
  }

  const bounded = Math.max(0, Math.min(100, Math.round(score)));
  return { score: bounded, category: riskCategoryFromScore(bounded), drivers };
}

export function riskCategoryFromScore(score: number): RiskCategory {
  if (score >= 70) return 'Critical Risk';
  if (score >= 45) return 'High Risk';
  if (score >= 20) return 'Moderate Risk';
  return 'Low Risk';
}

export const RISK_ORDER: Record<RiskCategory, number> = {
  'Critical Risk': 0,
  'High Risk': 1,
  'Moderate Risk': 2,
  'Low Risk': 3,
};

export function isElevatedRisk(category: RiskCategory): boolean {
  return category === 'Critical Risk' || category === 'High Risk';
}

/* ------------------------------------------------------------------ *
 * Controlled vocabularies
 * ------------------------------------------------------------------ */

/**
 * Canonical restriction catalogue. The seed data used "No Direct Sun >4 hrs/day"
 * while the visit form offered "No Direct Sun Exposure >4 hrs/day", so the same
 * restriction never matched itself across screens.
 */
export const WORK_RESTRICTIONS = [
  'No Work at Heights (>2m)',
  'No Direct Sun Exposure >4 hrs/day',
  'Max Shift 8 Hours',
  'No Heavy Lifting (>15kg)',
  'Suspended from Operating Machinery',
  'No Confined Space Entry',
  'Mandatory Daily Clinic BP Check',
  'Pending Specialist Clearance',
] as const;

const RESTRICTION_ALIASES: Record<string, string> = {
  'no direct sun >4 hrs/day': 'No Direct Sun Exposure >4 hrs/day',
  'no climbing heights': 'No Work at Heights (>2m)',
  'pending ophthalmological clearance': 'Pending Specialist Clearance',
  'pending cardiology clearance': 'Pending Specialist Clearance',
  'imported work restriction': 'Pending Specialist Clearance',
};

/** Maps free-text restrictions onto the canonical catalogue where possible. */
export function normaliseRestriction(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return trimmed;
  const exact = WORK_RESTRICTIONS.find((r) => r.toLowerCase() === trimmed.toLowerCase());
  if (exact) return exact;
  return RESTRICTION_ALIASES[trimmed.toLowerCase()] ?? trimmed;
}

export function normaliseRestrictions(values: readonly string[] | undefined): string[] {
  if (!values?.length) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const value of values) {
    const normalised = normaliseRestriction(value);
    if (!normalised || seen.has(normalised)) continue;
    seen.add(normalised);
    out.push(normalised);
  }
  return out;
}

export const FITNESS_STATUSES: readonly FitnessStatus[] = [
  'Fit',
  'Fit with Precautions',
  'Fit with Restrictions',
  'Temporarily Unfit',
  'Pending Review',
  'Not Cleared',
];

export const RISK_CATEGORIES: readonly RiskCategory[] = [
  'Critical Risk',
  'High Risk',
  'Moderate Risk',
  'Low Risk',
];

export const CONDITION_TYPES: readonly ConditionType[] = [
  'Hypertension',
  'Diabetes Type 1',
  'Diabetes Type 2',
  'Cardiac Disease',
  'Respiratory / Asthma',
  'Renal / Kidney Disease',
  'Neurological',
  'Surgery History',
  'Mobility / Musculoskeletal',
  'Heat Stress Vulnerability',
  'Other Critical Illness',
];

/** Free-text condition names (contractor spreadsheets) → canonical type. */
export function normaliseConditionType(raw: string): ConditionType | null {
  const value = raw.trim().toLowerCase();
  if (!value || value === 'none' || value === 'n/a' || value === '-') return null;

  const exact = CONDITION_TYPES.find((c) => c.toLowerCase() === value);
  if (exact) return exact;

  if (/type\s*1|t1dm|iddm/.test(value)) return 'Diabetes Type 1';
  if (/diabet|t2dm|dm|hba1c|hyperglyc/.test(value)) return 'Diabetes Type 2';
  if (/hypertens|high blood pressure|\bhtn\b|\bbp\b/.test(value)) return 'Hypertension';
  if (/cardiac|heart|angina|\bmi\b|stent|coronary|ischaem|ischem/.test(value)) return 'Cardiac Disease';
  if (/asthma|respirat|copd|lung|pulmonary/.test(value)) return 'Respiratory / Asthma';
  if (/renal|kidney|nephro|dialys/.test(value)) return 'Renal / Kidney Disease';
  if (/neuro|epilep|seizure|vertigo|stroke|migraine/.test(value)) return 'Neurological';
  if (/surger|post-?op|operation/.test(value)) return 'Surgery History';
  if (/mobilit|musculo|back|spine|joint|hernia|fracture/.test(value)) return 'Mobility / Musculoskeletal';
  if (/heat|dehydrat|thermal/.test(value)) return 'Heat Stress Vulnerability';

  return 'Other Critical Illness';
}

/** Fitness statuses that keep a worker off unrestricted duty. */
export function isRestrictedStatus(status: FitnessStatus): boolean {
  return (
    status === 'Fit with Restrictions' ||
    status === 'Temporarily Unfit' ||
    status === 'Not Cleared'
  );
}

/** Statuses that block site entry entirely. */
export function blocksSiteEntry(status: FitnessStatus): boolean {
  return status === 'Temporarily Unfit' || status === 'Not Cleared';
}

/** Two-letter monogram from a full name, resilient to single/empty names. */
export function initials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '??';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

/** Redacts a national ID for display: `784-1984-••••93-1`. */
export function maskCivilId(civilId: string): string {
  const trimmed = civilId.trim();
  if (trimmed.length <= 6) return trimmed;
  return `${trimmed.slice(0, 9)}${'•'.repeat(Math.max(0, trimmed.length - 12))}${trimmed.slice(-3)}`;
}

/** Loose Emirates ID check: 15 digits, conventionally 784-YYYY-NNNNNNN-C. */
export function isPlausibleCivilId(value: string): boolean {
  const digits = value.replace(/\D/g, '');
  return digits.length === 15;
}

/** A worker's live risk assessment, derived rather than trusted from the record. */
export function assessWorker(worker: Worker): RiskAssessment {
  return assessRisk({
    conditions: worker.conditions,
    vitals: worker.recentVitals,
    age: worker.age,
  });
}
