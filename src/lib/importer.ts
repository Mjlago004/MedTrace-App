/**
 * Contractor register import: parsing, normalisation and validation.
 *
 * Extracted from the component so it is unit-testable and so the rules live in
 * one place. Notable corrections over the original inline version:
 *
 *  - Every non-diabetic condition was coerced to "Hypertension", so an imported
 *    cardiac patient silently became hypertensive.
 *  - `contractorId` was hard-coded to 'CNT-01' for every row regardless of the
 *    contractor named in the file, breaking contractor-scoped filtering.
 *  - Rows were cast with `mappedWorker as Worker` while typed `Partial<Worker>`,
 *    so a row missing required fields entered the register malformed.
 *  - Duplicates were only checked against the existing register, never within
 *    the uploaded batch itself.
 */

import type {
  Contractor,
  FitnessStatus,
  ImportIssue,
  ImportValidationRow,
  MedicalCondition,
  VitalSigns,
  Worker,
} from '../types';
import {
  FITNESS_STATUSES,
  assessRisk,
  isElevatedRisk,
  isPlausibleCivilId,
  normaliseConditionType,
  normaliseRestrictions,
} from './clinical';
import { addDays, isValidISODate, today } from './dates';
import { createId } from './ids';

/** Header aliases seen across contractor spreadsheets. */
const FIELD_ALIASES: Record<string, readonly string[]> = {
  workerId: ['workerid', 'worker id', 'employeeid', 'employee id', 'staffno', 'badge', 'badgeno'],
  civilId: ['civilid', 'civil id', 'emiratesid', 'emirates id', 'nationalid', 'eid', 'idnumber'],
  fullName: ['fullname', 'full name', 'name', 'workername', 'employeename'],
  gender: ['gender', 'sex'],
  age: ['age'],
  nationality: ['nationality', 'country'],
  contractor: ['contractor', 'company', 'employer', 'contractorname'],
  subcontractor: ['subcontractor', 'subcontractorname', 'agency'],
  tradeJobTitle: ['tradejobtitle', 'trade', 'jobtitle', 'job title', 'designation', 'position'],
  siteLocation: ['sitelocation', 'site', 'location', 'area'],
  contactPhone: ['contactphone', 'phone', 'mobile', 'contact', 'telephone'],
  fitnessStatus: ['fitnessstatus', 'fitness', 'status', 'fitnesstowork'],
  conditions: ['conditions', 'condition', 'medicalconditions', 'illness', 'diagnosis'],
  bpSystolic: ['bpsystolic', 'systolic', 'sbp', 'bp systolic'],
  bpDiastolic: ['bpdiastolic', 'diastolic', 'dbp', 'bp diastolic'],
  pulse: ['pulse', 'heartrate', 'hr'],
  glucose: ['glucose', 'bloodglucose', 'bloodsugar', 'rbs', 'fbs'],
  spo2: ['spo2', 'oxygen', 'saturation'],
  bmi: ['bmi'],
  temperature: ['temperature', 'temp'],
  nextFollowUp: ['nextfollowup', 'followup', 'nextreview', 'reviewdate'],
};

/** Normalises a header for alias matching: strips BOM, spaces, punctuation. */
function normaliseKey(key: string): string {
  return key
    .replace(/^﻿/, '')
    .trim()
    .toLowerCase()
    .replace(/[\s._-]/g, '');
}

/** Reads a logical field from a raw CSV row using the alias table. */
export function readField(raw: Record<string, string>, field: keyof typeof FIELD_ALIASES): string {
  const aliases = FIELD_ALIASES[field].map((a) => a.replace(/[\s._-]/g, ''));
  for (const [key, value] of Object.entries(raw)) {
    const normalised = normaliseKey(key);
    if (normalised === normaliseKey(field) || aliases.includes(normalised)) {
      return (value ?? '').toString().trim();
    }
  }
  return '';
}

function parseNumber(value: string): number | null {
  if (!value) return null;
  const cleaned = value.replace(/[^\d.-]/g, '');
  if (!cleaned) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

/** Title-cases a name without destroying particles like "Al-Mansoori". */
export function normaliseName(value: string): string {
  return value
    .trim()
    .replace(/\s+/g, ' ')
    .split(' ')
    .map((word) =>
      word
        .split('-')
        .map((part) =>
          part.length <= 1
            ? part.toUpperCase()
            : part[0].toUpperCase() + part.slice(1).toLowerCase(),
        )
        .join('-'),
    )
    .join(' ');
}

function matchFitnessStatus(value: string): FitnessStatus | null {
  const v = value.trim().toLowerCase();
  if (!v) return null;
  const exact = FITNESS_STATUSES.find((s) => s.toLowerCase() === v);
  if (exact) return exact;
  if (/unfit|not\s*fit/.test(v)) return 'Temporarily Unfit';
  if (/restrict/.test(v)) return 'Fit with Restrictions';
  if (/precaution/.test(v)) return 'Fit with Precautions';
  if (/pending|review/.test(v)) return 'Pending Review';
  if (/not\s*clear/.test(v)) return 'Not Cleared';
  if (/^fit$|^cleared$|^ok$/.test(v)) return 'Fit';
  return null;
}

function matchContractor(
  name: string,
  contractors: readonly Contractor[],
): Contractor | undefined {
  const value = name.trim().toLowerCase();
  if (!value) return undefined;
  return (
    contractors.find((c) => c.name.toLowerCase() === value) ??
    contractors.find((c) => c.code.toLowerCase() === value) ??
    contractors.find(
      (c) => c.name.toLowerCase().includes(value) || value.includes(c.name.toLowerCase()),
    )
  );
}

function buildVitals(raw: Record<string, string>): VitalSigns | undefined {
  const systolic = parseNumber(readField(raw, 'bpSystolic'));
  const diastolic = parseNumber(readField(raw, 'bpDiastolic'));
  if (systolic === null && diastolic === null) return undefined;

  const glucose = parseNumber(readField(raw, 'glucose'));
  return {
    bpSystolic: systolic ?? 0,
    bpDiastolic: diastolic ?? 0,
    pulse: parseNumber(readField(raw, 'pulse')) ?? 0,
    temperature: parseNumber(readField(raw, 'temperature')) ?? 36.8,
    spo2: parseNumber(readField(raw, 'spo2')) ?? 98,
    bloodGlucose: glucose ?? undefined,
    bmi: parseNumber(readField(raw, 'bmi')) ?? 0,
  };
}

function buildConditions(raw: string, workerId: string, rowNumber: number): MedicalCondition[] {
  if (!raw.trim()) return [];
  const parts = raw
    .split(/[;,|/]/)
    .map((p) => p.trim())
    .filter(Boolean);

  const conditions: MedicalCondition[] = [];
  const seen = new Set<string>();

  parts.forEach((part, index) => {
    const conditionType = normaliseConditionType(part);
    if (!conditionType || seen.has(conditionType)) return;
    seen.add(conditionType);
    conditions.push({
      id: `CND-IMP-${rowNumber}-${index}`,
      workerId,
      conditionType,
      severity: 'Moderate',
      // Import cannot know the true diagnosis date; leaving it blank is honest,
      // where the original stamped every imported condition '2025-01-01'.
      diagnosisDate: '',
      physicianName: 'Imported — physician unverified',
      controlStatus: 'Under Investigation',
      clinicalNotes: `Imported from contractor register as "${part}". Requires clinical confirmation.`,
      medications: [],
    });
  });

  return conditions;
}

export interface ValidateOptions {
  existingWorkers: readonly Worker[];
  contractors: readonly Contractor[];
  sourceName: string;
}

/** Validates and maps one parsed CSV row. */
export function validateRow(
  raw: Record<string, string>,
  rowNumber: number,
  options: ValidateOptions,
  batchIndex: { civilIds: Map<string, number>; workerIds: Map<string, number> },
): ImportValidationRow {
  const issues: ImportIssue[] = [];

  const rawName = readField(raw, 'fullName');
  const civilId = readField(raw, 'civilId');
  const rawWorkerId = readField(raw, 'workerId');
  const contractorName = readField(raw, 'contractor');
  const rawFitness = readField(raw, 'fitnessStatus');
  const conditionsRaw = readField(raw, 'conditions');

  /* --- Identity -------------------------------------------------------- */
  const fullName = normaliseName(rawName);
  if (!fullName) {
    issues.push({ severity: 'error', field: 'fullName', message: 'Worker name is missing.' });
  } else if (fullName.length < 3) {
    issues.push({ severity: 'warning', field: 'fullName', message: 'Worker name looks truncated.' });
  }

  if (!civilId) {
    issues.push({ severity: 'error', field: 'civilId', message: 'Civil ID is missing.' });
  } else if (!isPlausibleCivilId(civilId)) {
    issues.push({
      severity: 'error',
      field: 'civilId',
      message: `"${civilId}" is not a valid 15-digit Emirates ID.`,
    });
  }

  const workerId = rawWorkerId || `WKR-IMP-${String(rowNumber).padStart(4, '0')}`;
  if (!rawWorkerId) {
    issues.push({
      severity: 'warning',
      field: 'workerId',
      message: `No worker ID supplied — provisional ID ${workerId} assigned.`,
    });
  }

  /* --- Contractor ------------------------------------------------------ */
  const contractor = matchContractor(contractorName, options.contractors);
  if (!contractorName) {
    issues.push({ severity: 'error', field: 'contractor', message: 'Contractor is missing.' });
  } else if (!contractor) {
    issues.push({
      severity: 'error',
      field: 'contractor',
      message: `"${contractorName}" does not match any registered contractor.`,
    });
  }

  /* --- Demographics ---------------------------------------------------- */
  const age = parseNumber(readField(raw, 'age'));
  if (age === null) {
    issues.push({ severity: 'warning', field: 'age', message: 'Age missing.' });
  } else if (age < 18 || age > 75) {
    issues.push({
      severity: 'error',
      field: 'age',
      message: `Age ${age} is outside the permitted working range (18–75).`,
    });
  }

  const genderRaw = readField(raw, 'gender').toLowerCase();
  const gender: Worker['gender'] = genderRaw.startsWith('f') ? 'Female' : 'Male';

  /* --- Clinical -------------------------------------------------------- */
  const fitnessStatus = matchFitnessStatus(rawFitness);
  if (rawFitness && !fitnessStatus) {
    issues.push({
      severity: 'warning',
      field: 'fitnessStatus',
      message: `Unrecognised fitness value "${rawFitness}" — defaulted to Pending Review.`,
    });
  }

  const vitals = buildVitals(raw);
  if (vitals) {
    if (vitals.bpSystolic > 0 && (vitals.bpSystolic < 70 || vitals.bpSystolic > 220)) {
      issues.push({
        severity: 'warning',
        field: 'bpSystolic',
        message: `Systolic ${vitals.bpSystolic} mmHg is outside the expected range — verify before use.`,
      });
    }
    if (vitals.bloodGlucose !== undefined && vitals.bloodGlucose >= 250) {
      issues.push({
        severity: 'warning',
        field: 'glucose',
        message: `Glucose ${vitals.bloodGlucose} mg/dL requires urgent clinical review.`,
      });
    }
  }

  const conditions = buildConditions(conditionsRaw, workerId, rowNumber);
  const assessment = assessRisk({ conditions, vitals, age: age ?? undefined });

  /* --- Duplicates (existing register *and* within this batch) ---------- */
  const normalisedCivil = civilId.replace(/\D/g, '');
  let duplicateDetected = false;
  let duplicateReason: string | undefined;
  let duplicateWorkerId: string | undefined;

  const existingByCivil = normalisedCivil
    ? options.existingWorkers.find((w) => w.civilId.replace(/\D/g, '') === normalisedCivil)
    : undefined;
  const existingById = options.existingWorkers.find((w) => w.workerId === workerId);

  if (existingByCivil) {
    duplicateDetected = true;
    duplicateWorkerId = existingByCivil.workerId;
    duplicateReason = `Civil ID already registered to ${existingByCivil.fullName} (${existingByCivil.workerId}).`;
  } else if (existingById) {
    duplicateDetected = true;
    duplicateWorkerId = existingById.workerId;
    duplicateReason = `Worker ID already registered to ${existingById.fullName}.`;
  } else if (normalisedCivil && batchIndex.civilIds.has(normalisedCivil)) {
    duplicateDetected = true;
    duplicateReason = `Duplicated within this file (also on row ${batchIndex.civilIds.get(normalisedCivil)}).`;
  } else if (batchIndex.workerIds.has(workerId)) {
    duplicateDetected = true;
    duplicateReason = `Worker ID repeated within this file (also on row ${batchIndex.workerIds.get(workerId)}).`;
  }

  if (normalisedCivil && !batchIndex.civilIds.has(normalisedCivil)) {
    batchIndex.civilIds.set(normalisedCivil, rowNumber);
  }
  if (!batchIndex.workerIds.has(workerId)) batchIndex.workerIds.set(workerId, rowNumber);

  if (duplicateDetected) {
    issues.push({ severity: 'warning', field: 'duplicate', message: duplicateReason! });
  }

  const hasErrors = issues.some((i) => i.severity === 'error');
  const now = today();
  const nextFollowUpRaw = readField(raw, 'nextFollowUp');

  const mappedWorker: Worker | null = hasErrors
    ? null
    : {
        id: createId('WKR'),
        workerId,
        civilId,
        fullName,
        gender,
        age: age ?? 0,
        nationality: readField(raw, 'nationality') || 'Not specified',
        contractorId: contractor!.id,
        contractorName: contractor!.name,
        subcontractorName: readField(raw, 'subcontractor') || undefined,
        tradeJobTitle: readField(raw, 'tradeJobTitle') || 'Not specified',
        siteLocation: readField(raw, 'siteLocation') || contractor!.projectLocation,
        contactPhone: readField(raw, 'contactPhone') || '',
        emergencyContact: { name: '', relationship: '', phone: '' },
        fitnessStatus: fitnessStatus ?? 'Pending Review',
        restrictions: normaliseRestrictions(
          fitnessStatus === 'Fit with Restrictions' ? ['Pending Specialist Clearance'] : [],
        ),
        medicalRiskCategory: assessment.category,
        lastVisitDate: '',
        nextFollowUpDate: isValidISODate(nextFollowUpRaw) ? nextFollowUpRaw : addDays(now, 14),
        isHighRisk: isElevatedRisk(assessment.category),
        conditions,
        recentVitals: vitals,
        createdDate: now,
        lastUpdatedDate: now,
      };

  return {
    rowNumber,
    rawData: raw,
    isValid: !hasErrors,
    issues,
    mappedWorker,
    duplicateDetected,
    duplicateReason,
    duplicateWorkerId,
    excluded: duplicateDetected,
  };
}

export function validateRows(
  rows: readonly Record<string, string>[],
  options: ValidateOptions,
): ImportValidationRow[] {
  const batchIndex = { civilIds: new Map<string, number>(), workerIds: new Map<string, number>() };
  return rows.map((raw, index) => validateRow(raw, index + 1, options, batchIndex));
}

export interface ImportSummary {
  total: number;
  valid: number;
  errors: number;
  duplicates: number;
  warnings: number;
  committable: number;
  qualityScore: number;
}

export function summarise(rows: readonly ImportValidationRow[]): ImportSummary {
  const total = rows.length;
  const valid = rows.filter((r) => r.isValid).length;
  const duplicates = rows.filter((r) => r.duplicateDetected).length;
  const errors = total - valid;
  const warnings = rows.filter((r) =>
    r.issues.some((i) => i.severity === 'warning' && i.field !== 'duplicate'),
  ).length;
  const committable = rows.filter((r) => r.isValid && !r.excluded && r.mappedWorker).length;
  return {
    total,
    valid,
    errors,
    duplicates,
    warnings,
    committable,
    qualityScore: total === 0 ? 0 : Math.round((valid / total) * 100),
  };
}

/** Guard rails the UI previously advertised but never enforced. */
export const MAX_IMPORT_BYTES = 10 * 1024 * 1024;
export const ACCEPTED_EXTENSIONS = ['.csv', '.tsv', '.txt'] as const;

export function validateFile(file: File): string | null {
  const name = file.name.toLowerCase();
  const extension = name.slice(name.lastIndexOf('.'));
  if (!ACCEPTED_EXTENSIONS.includes(extension as (typeof ACCEPTED_EXTENSIONS)[number])) {
    return `Unsupported file type "${extension || 'unknown'}". Upload a .csv or .tsv export — .xlsx workbooks must be saved as CSV first.`;
  }
  if (file.size === 0) return 'That file is empty.';
  if (file.size > MAX_IMPORT_BYTES) {
    return `File is ${(file.size / 1024 / 1024).toFixed(1)} MB. The maximum supported size is ${MAX_IMPORT_BYTES / 1024 / 1024} MB.`;
  }
  return null;
}
