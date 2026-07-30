/**
 * Unit tests for the pure logic layer.
 *
 * These cover the rules that were previously duplicated (and contradictory)
 * across components, plus the specific defects found during the audit.
 * Run with `npm test`.
 */

import { describe, expect, test } from 'vitest';

import {
  addDays,
  daysBetween,
  daysOverdue,
  formatDate,
  isDueWithin,
  isOverdue,
  isValidISODate,
  parseISODate,
  toISODate,
} from '../dates';
import {
  assessRisk,
  classifyVital,
  flagVitals,
  hasCriticalVitals,
  initials,
  isPlausibleCivilId,
  maskCivilId,
  normaliseConditionType,
  normaliseRestriction,
  normaliseRestrictions,
  riskCategoryFromScore,
  validateVitals,
} from '../clinical';
import { GENESIS_HASH, canonicalise, sealEntries, sha256, verifyChain } from '../audit';
import { createId, ensureUnique, nextWorkerNumber } from '../ids';
import { normaliseName, readField, summarise, validateFile, validateRows } from '../importer';
import { csvCell, formatPercent, matchesQuery, toCsv, truncate } from '../utils';
import type { AuditLog, Contractor, VitalSigns, Worker } from '../../types';

/* ------------------------------------------------------------------ *
 * Dates
 * ------------------------------------------------------------------ */

describe('dates', () => {
  test('toISODate uses local time, not a UTC shift', () => {
    // 23:30 local on the 15th must not report the 16th.
    const date = new Date(2026, 6, 15, 23, 30, 0);
    expect(toISODate(date)).toBe('2026-07-15');
  });

  test('rejects impossible calendar dates that Date would roll over', () => {
    expect(parseISODate('2026-02-31')).toBeNull();
    expect(isValidISODate('2026-02-31')).toBe(false);
    expect(isValidISODate('2026-02-28')).toBe(true);
    expect(isValidISODate('not-a-date')).toBe(false);
    expect(isValidISODate(undefined)).toBe(false);
  });

  test('daysBetween handles both directions', () => {
    expect(daysBetween('2026-07-01', '2026-07-08')).toBe(7);
    expect(daysBetween('2026-07-08', '2026-07-01')).toBe(-7);
    expect(daysBetween('bad', '2026-07-01')).toBeNull();
  });

  test('isOverdue compares against the supplied "today", not a frozen constant', () => {
    expect(isOverdue('2026-07-28', '2026-07-30')).toBe(true);
    expect(isOverdue('2026-07-30', '2026-07-30')).toBe(false);
    expect(isOverdue('2026-08-30', '2026-07-30')).toBe(false);
  });

  test('invalid or missing due dates are never overdue', () => {
    expect(isOverdue('', '2026-07-30')).toBe(false);
    expect(isOverdue(undefined, '2026-07-30')).toBe(false);
    expect(daysOverdue('garbage', '2026-07-30')).toBe(0);
  });

  test('daysOverdue clamps at zero', () => {
    expect(daysOverdue('2026-07-25', '2026-07-30')).toBe(5);
    expect(daysOverdue('2026-08-25', '2026-07-30')).toBe(0);
  });

  test('isDueWithin excludes already-overdue dates', () => {
    expect(isDueWithin('2026-08-03', 7, '2026-07-30')).toBe(true);
    expect(isDueWithin('2026-08-30', 7, '2026-07-30')).toBe(false);
    expect(isDueWithin('2026-07-29', 7, '2026-07-30')).toBe(false);
  });

  test('addDays crosses month boundaries', () => {
    expect(addDays('2026-07-30', 5)).toBe('2026-08-04');
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
  });

  test('formatDate degrades gracefully', () => {
    expect(formatDate('2026-07-22')).toBe('22 Jul 2026');
    expect(formatDate('')).toBe('—');
    expect(formatDate(undefined)).toBe('—');
  });
});

/* ------------------------------------------------------------------ *
 * Clinical rules
 * ------------------------------------------------------------------ */

describe('clinical thresholds', () => {
  test('classifies systolic pressure against one shared scale', () => {
    expect(classifyVital('bpSystolic', 118)).toBe('normal');
    expect(classifyVital('bpSystolic', 145)).toBe('warn');
    expect(classifyVital('bpSystolic', 165)).toBe('critical');
  });

  test('classifies low readings, not only high ones', () => {
    expect(classifyVital('spo2', 98)).toBe('normal');
    expect(classifyVital('spo2', 94)).toBe('warn');
    expect(classifyVital('spo2', 90)).toBe('critical');
  });

  test('undefined optional vitals are not flagged', () => {
    expect(classifyVital('bloodGlucose', undefined)).toBe('normal');
    expect(classifyVital('bloodGlucose', null)).toBe('normal');
  });

  test('flagVitals reports critical readings first', () => {
    const vitals: VitalSigns = {
      bpSystolic: 165,
      bpDiastolic: 92,
      pulse: 80,
      temperature: 36.8,
      spo2: 98,
      bloodGlucose: 150,
      bmi: 27,
    };
    const flags = flagVitals(vitals);
    expect(flags[0].severity).toBe('critical');
    expect(flags[0].key).toBe('bpSystolic');
    expect(hasCriticalVitals(vitals)).toBe(true);
  });

  test('a fully normal set produces no flags', () => {
    expect(
      flagVitals({
        bpSystolic: 118,
        bpDiastolic: 76,
        pulse: 70,
        temperature: 36.7,
        spo2: 98,
        bloodGlucose: 95,
        bmi: 23,
      }),
    ).toHaveLength(0);
  });
});

describe('vitals validation', () => {
  test('rejects missing required readings but allows optional glucose', () => {
    const errors = validateVitals({ bloodGlucose: undefined });
    expect(errors.bpSystolic).toBeDefined();
    expect(errors.bloodGlucose).toBeUndefined();
  });

  test('rejects physiologically impossible values', () => {
    expect(validateVitals({ bpSystolic: 9999 }).bpSystolic).toContain('between');
    expect(validateVitals({ spo2: -5 }).spo2).toContain('between');
  });

  test('rejects NaN — the value an emptied number input used to produce', () => {
    expect(validateVitals({ bpSystolic: Number.NaN }).bpSystolic).toBeDefined();
  });

  test('rejects diastolic greater than or equal to systolic', () => {
    const errors = validateVitals({
      bpSystolic: 120,
      bpDiastolic: 130,
      pulse: 70,
      temperature: 36.7,
      spo2: 98,
      bmi: 24,
    });
    expect(errors.bpDiastolic).toContain('lower than systolic');
  });

  test('a complete, plausible set passes', () => {
    expect(
      Object.keys(
        validateVitals({
          bpSystolic: 122,
          bpDiastolic: 78,
          pulse: 68,
          temperature: 36.7,
          spo2: 98,
          bloodGlucose: 96,
          bmi: 24.2,
        }),
      ),
    ).toHaveLength(0);
  });
});

describe('risk scoring', () => {
  const baseCondition = {
    id: 'c1',
    workerId: 'w1',
    diagnosisDate: '2024-01-01',
    physicianName: 'Dr Test',
    clinicalNotes: '',
    medications: [],
  };

  test('an uncontrolled critical condition outranks a controlled one', () => {
    const uncontrolled = assessRisk({
      conditions: [
        {
          ...baseCondition,
          conditionType: 'Diabetes Type 2',
          severity: 'Critical',
          controlStatus: 'Uncontrolled',
        },
      ],
    });
    const controlled = assessRisk({
      conditions: [
        {
          ...baseCondition,
          conditionType: 'Diabetes Type 2',
          severity: 'Critical',
          controlStatus: 'Controlled',
        },
      ],
    });
    expect(uncontrolled.score).toBeGreaterThan(controlled.score);
  });

  test('a healthy worker with no conditions scores Low Risk', () => {
    expect(assessRisk({ conditions: [], age: 30 }).category).toBe('Low Risk');
  });

  test('critical vitals alone raise the category above Low Risk', () => {
    // The importer previously mapped anything under 150 systolic to Low Risk
    // regardless of glucose or any other reading.
    const result = assessRisk({
      conditions: [],
      vitals: {
        bpSystolic: 210,
        bpDiastolic: 120,
        pulse: 110,
        temperature: 37,
        spo2: 90,
        bloodGlucose: 310,
        bmi: 34,
      },
      age: 55,
    });
    expect(result.category).not.toBe('Low Risk');
    expect(result.drivers.length).toBeGreaterThan(0);
  });

  test('the score is always bounded to 0–100', () => {
    const extreme = assessRisk({
      conditions: Array.from({ length: 20 }, (_, i) => ({
        ...baseCondition,
        id: `c${i}`,
        conditionType: 'Cardiac Disease' as const,
        severity: 'Critical' as const,
        controlStatus: 'Uncontrolled' as const,
      })),
      age: 70,
    });
    expect(extreme.score).toBeLessThanOrEqual(100);
    expect(extreme.score).toBeGreaterThanOrEqual(0);
  });

  test('category boundaries are stable', () => {
    expect(riskCategoryFromScore(0)).toBe('Low Risk');
    expect(riskCategoryFromScore(19)).toBe('Low Risk');
    expect(riskCategoryFromScore(20)).toBe('Moderate Risk');
    expect(riskCategoryFromScore(45)).toBe('High Risk');
    expect(riskCategoryFromScore(70)).toBe('Critical Risk');
    expect(riskCategoryFromScore(100)).toBe('Critical Risk');
  });
});

describe('controlled vocabularies', () => {
  test('the two spellings of the sun-exposure restriction now converge', () => {
    // Seed data said "No Direct Sun >4 hrs/day"; the visit form offered
    // "No Direct Sun Exposure >4 hrs/day". They never matched each other.
    expect(normaliseRestriction('No Direct Sun >4 hrs/day')).toBe(
      'No Direct Sun Exposure >4 hrs/day',
    );
    expect(normaliseRestriction('No Climbing Heights')).toBe('No Work at Heights (>2m)');
  });

  test('normaliseRestrictions dedupes after aliasing', () => {
    expect(
      normaliseRestrictions([
        'No Direct Sun >4 hrs/day',
        'No Direct Sun Exposure >4 hrs/day',
        'Max Shift 8 Hours',
      ]),
    ).toEqual(['No Direct Sun Exposure >4 hrs/day', 'Max Shift 8 Hours']);
  });

  test('condition mapping no longer collapses everything to Hypertension', () => {
    // The importer's rule was: contains "Diabetes" ? Diabetes Type 2 : Hypertension.
    expect(normaliseConditionType('Cardiac Disease')).toBe('Cardiac Disease');
    expect(normaliseConditionType('angina')).toBe('Cardiac Disease');
    expect(normaliseConditionType('Asthma')).toBe('Respiratory / Asthma');
    expect(normaliseConditionType('chronic kidney disease')).toBe('Renal / Kidney Disease');
    expect(normaliseConditionType('epilepsy')).toBe('Neurological');
    expect(normaliseConditionType('Type 1 diabetes')).toBe('Diabetes Type 1');
    expect(normaliseConditionType('HTN')).toBe('Hypertension');
  });

  test('empty and "none" values map to no condition', () => {
    expect(normaliseConditionType('None')).toBeNull();
    expect(normaliseConditionType('')).toBeNull();
    expect(normaliseConditionType('n/a')).toBeNull();
  });
});

describe('identity helpers', () => {
  test('initials use first and last name, not the first two characters', () => {
    expect(initials('Mohammad Farooq Shah')).toBe('MS');
    expect(initials('Cher')).toBe('CH');
    expect(initials('')).toBe('??');
    expect(initials('   ')).toBe('??');
  });

  test('civil ID validation requires 15 digits', () => {
    expect(isPlausibleCivilId('784-1984-4920193-1')).toBe(true);
    expect(isPlausibleCivilId('INVALID-CIVIL-ID')).toBe(false);
    expect(isPlausibleCivilId('784-1984-49201')).toBe(false);
  });

  test('civil ID display is masked', () => {
    const masked = maskCivilId('784-1984-4920193-1');
    expect(masked.startsWith('784-1984-')).toBe(true);
    expect(masked).not.toBe('784-1984-4920193-1');
    expect(masked.endsWith('3-1')).toBe(true);
  });
});

/* ------------------------------------------------------------------ *
 * IDs
 * ------------------------------------------------------------------ */

describe('identifier generation', () => {
  test('10,000 consecutive IDs are unique', () => {
    // The original minted IDs from a 9,000-value random space, so collisions
    // — and therefore duplicate React keys and cross-record writes — were
    // near-certain within a single session.
    const ids = new Set<string>();
    for (let i = 0; i < 10_000; i += 1) ids.add(createId('WKR'));
    expect(ids.size).toBe(10_000);
  });

  test('worker numbers continue from the highest existing number', () => {
    expect(
      nextWorkerNumber([{ workerId: 'WKR-1001' }, { workerId: 'WKR-1006' }, { workerId: 'junk' }]),
    ).toBe('WKR-1007');
    expect(nextWorkerNumber([])).toBe('WKR-0001');
  });

  test('ensureUnique suffixes rather than overwriting', () => {
    const taken = new Set(['WKR-1', 'WKR-1-2']);
    expect(ensureUnique('WKR-1', taken)).toBe('WKR-1-3');
    expect(ensureUnique('WKR-9', taken)).toBe('WKR-9');
  });
});

/* ------------------------------------------------------------------ *
 * Audit chain
 * ------------------------------------------------------------------ */

const auditEntry = (id: string, details: string): Omit<AuditLog, 'verificationHash'> => ({
  id,
  timestamp: '2026-07-30T10:00:00.000Z',
  userId: 'USR-DOC-01',
  userName: 'Dr. Faisal Al-Hassan',
  userRole: 'Clinic Doctor',
  action: 'FITNESS_CHANGE',
  entityType: 'Worker',
  entityId: 'WKR-1001',
  entityName: 'Mohammad Farooq Shah',
  details,
});

describe('audit hash chain', () => {
  test('sha256 produces a stable 64-character digest', async () => {
    const hash = await sha256('medtrace');
    expect(hash).toHaveLength(64);
    expect(hash).toBe(await sha256('medtrace'));
    expect(hash).not.toBe(await sha256('medtrace '));
  });

  test('canonicalisation is independent of key insertion order', () => {
    const a = canonicalise(auditEntry('A', 'x'), GENESIS_HASH);
    const b = canonicalise({ ...auditEntry('A', 'x') }, GENESIS_HASH);
    expect(a).toBe(b);
  });

  test('a sealed chain verifies', async () => {
    const sealed = await sealEntries(
      [auditEntry('A', 'first'), auditEntry('B', 'second'), auditEntry('C', 'third')],
      GENESIS_HASH,
    );
    const result = await verifyChain(sealed);
    expect(result.valid).toBe(true);
    expect(result.checked).toBe(3);
  });

  test('editing any record breaks verification', async () => {
    // This is the property the original UI advertised and did not have: its
    // "SHA-256 verification hash" was Math.random() hex.
    const sealed = await sealEntries([auditEntry('A', 'first'), auditEntry('B', 'second')], GENESIS_HASH);
    const tampered = [...sealed];
    tampered[0] = { ...tampered[0], details: 'first — quietly altered' };

    const result = await verifyChain(tampered);
    expect(result.valid).toBe(false);
    expect(result.brokenAt?.id).toBe('A');
  });

  test('removing a record breaks the chain of its successor', async () => {
    const sealed = await sealEntries(
      [auditEntry('A', 'first'), auditEntry('B', 'second'), auditEntry('C', 'third')],
      GENESIS_HASH,
    );
    const result = await verifyChain([sealed[0], sealed[2]]);
    expect(result.valid).toBe(false);
    expect(result.brokenAt?.id).toBe('C');
  });

  test('reordering records breaks the chain', async () => {
    const sealed = await sealEntries([auditEntry('A', 'first'), auditEntry('B', 'second')], GENESIS_HASH);
    const result = await verifyChain([sealed[1], sealed[0]]);
    expect(result.valid).toBe(false);
  });

  test('an empty chain is trivially valid', async () => {
    expect((await verifyChain([])).valid).toBe(true);
  });

  test('identical entries at different positions get different hashes', async () => {
    const sealed = await sealEntries([auditEntry('A', 'same'), auditEntry('A', 'same')], GENESIS_HASH);
    expect(sealed[0].verificationHash).not.toBe(sealed[1].verificationHash);
  });
});

/* ------------------------------------------------------------------ *
 * Importer
 * ------------------------------------------------------------------ */

const CONTRACTORS: Contractor[] = [
  {
    id: 'CNT-01',
    name: 'Petro-Tech Engineering & Construction',
    code: 'PTE',
    subcontractorCount: 4,
    projectLocation: 'Process Plant Sector 3',
    totalWorkers: 1420,
    complianceScore: 94.2,
    hseManagerName: 'Tariq Al-Mansoori',
    contactEmail: 't@example.com',
    contactPhone: '+971 50 000 0000',
  },
  {
    id: 'CNT-03',
    name: 'Al-Jaber Heavy Infrastructure',
    code: 'AJH',
    subcontractorCount: 6,
    projectLocation: 'Corridor B',
    totalWorkers: 2100,
    complianceScore: 79.4,
    hseManagerName: 'Rashid Khan',
    contactEmail: 'r@example.com',
    contactPhone: '+971 52 000 0000',
  },
];

const EXISTING: Worker[] = [
  {
    id: 'w-1',
    workerId: 'WKR-1001',
    civilId: '784-1984-4920193-1',
    fullName: 'Mohammad Farooq Shah',
    gender: 'Male',
    age: 44,
    nationality: 'Pakistan',
    contractorId: 'CNT-01',
    contractorName: 'Petro-Tech Engineering & Construction',
    tradeJobTitle: 'Pipefitter',
    siteLocation: 'Sector 3',
    contactPhone: '',
    emergencyContact: { name: '', relationship: '', phone: '' },
    fitnessStatus: 'Fit with Restrictions',
    restrictions: [],
    medicalRiskCategory: 'Critical Risk',
    lastVisitDate: '2026-07-22',
    nextFollowUpDate: '2026-08-05',
    isHighRisk: true,
    conditions: [],
    createdDate: '2025-02-10',
    lastUpdatedDate: '2026-07-22',
  },
];

const row = (over: Record<string, string> = {}) => ({
  WorkerID: 'WKR-9001',
  CivilID: '784-1990-1102938-1',
  FullName: 'hamad bin rashid',
  Gender: 'Male',
  Age: '42',
  Nationality: 'UAE',
  Contractor: 'Petro-Tech Engineering & Construction',
  TradeJobTitle: 'Safety Supervisor',
  SiteLocation: 'Sector 3',
  FitnessStatus: 'Fit',
  Conditions: 'Hypertension',
  BPSystolic: '135',
  BPDiastolic: '85',
  Glucose: '110',
  ...over,
});

const opts = { existingWorkers: EXISTING, contractors: CONTRACTORS, sourceName: 'test.csv' };

describe('importer', () => {
  test('normalises names without destroying particles', () => {
    expect(normaliseName('hamad bin rashid')).toBe('Hamad Bin Rashid');
    expect(normaliseName('GANESH SUBRAMANIAN')).toBe('Ganesh Subramanian');
    expect(normaliseName('tariq al-mansoori')).toBe('Tariq Al-Mansoori');
  });

  test('reads headers through aliases, tolerating BOM and casing', () => {
    expect(readField({ '﻿WorkerID': 'W1' }, 'workerId')).toBe('W1');
    expect(readField({ 'Employee ID': 'W2' }, 'workerId')).toBe('W2');
    expect(readField({ emirates_id: '784' }, 'civilId')).toBe('784');
    expect(readField({ Nothing: 'x' }, 'civilId')).toBe('');
  });

  test('a clean row maps to a fully-formed worker', () => {
    const [result] = validateRows([row()], opts);
    expect(result.isValid).toBe(true);
    expect(result.mappedWorker).not.toBeNull();
    expect(result.mappedWorker!.fullName).toBe('Hamad Bin Rashid');
    // contractorId was hard-coded to 'CNT-01' for every row regardless of the
    // contractor named in the file.
    expect(result.mappedWorker!.contractorId).toBe('CNT-01');
  });

  test('resolves the contractor named in the row, not a fixed default', () => {
    const [result] = validateRows(
      [row({ Contractor: 'Al-Jaber Heavy Infrastructure', CivilID: '784-1991-1111111-1', WorkerID: 'WKR-9100' })],
      opts,
    );
    expect(result.mappedWorker!.contractorId).toBe('CNT-03');
  });

  test('an unknown contractor is a blocking error, not a silent default', () => {
    const [result] = validateRows([row({ Contractor: 'Unknown Contracting LLC' })], opts);
    expect(result.isValid).toBe(false);
    expect(result.mappedWorker).toBeNull();
    expect(result.issues.some((i) => i.severity === 'error' && i.field === 'contractor')).toBe(true);
  });

  test('an invalid civil ID blocks the row and yields no mapped worker', () => {
    const [result] = validateRows([row({ CivilID: 'INVALID-CIVIL-ID' })], opts);
    expect(result.isValid).toBe(false);
    expect(result.mappedWorker).toBeNull();
  });

  test('an out-of-range age blocks the row', () => {
    const [result] = validateRows([row({ Age: '99' })], opts);
    expect(result.isValid).toBe(false);
    expect(result.issues.some((i) => i.field === 'age' && i.severity === 'error')).toBe(true);
  });

  test('detects a duplicate against the existing register', () => {
    const [result] = validateRows([row({ CivilID: '784-1984-4920193-1' })], opts);
    expect(result.duplicateDetected).toBe(true);
    expect(result.duplicateWorkerId).toBe('WKR-1001');
    expect(result.excluded).toBe(true);
  });

  test('detects duplicates *within* the uploaded batch', () => {
    // The original only ever compared against existing workers, so a file
    // containing the same person twice imported them twice.
    const results = validateRows([row(), row()], opts);
    expect(results[0].duplicateDetected).toBe(false);
    expect(results[1].duplicateDetected).toBe(true);
    expect(results[1].duplicateReason).toContain('row 1');
  });

  test('maps a cardiac diagnosis as cardiac, not hypertension', () => {
    const [result] = validateRows(
      [row({ Conditions: 'Cardiac Disease', CivilID: '784-1992-2222222-2', WorkerID: 'WKR-9200' })],
      opts,
    );
    expect(result.mappedWorker!.conditions[0].conditionType).toBe('Cardiac Disease');
  });

  test('splits multi-condition cells and dedupes', () => {
    const [result] = validateRows(
      [
        row({
          Conditions: 'Hypertension; Diabetes Type 2; HTN',
          CivilID: '784-1993-3333333-3',
          WorkerID: 'WKR-9300',
        }),
      ],
      opts,
    );
    expect(result.mappedWorker!.conditions).toHaveLength(2);
  });

  test('imported conditions are flagged for clinical confirmation', () => {
    const [result] = validateRows(
      [row({ CivilID: '784-1994-4444444-4', WorkerID: 'WKR-9400' })],
      opts,
    );
    const condition = result.mappedWorker!.conditions[0];
    expect(condition.controlStatus).toBe('Under Investigation');
    // Stamping a fabricated diagnosis date onto every imported condition was
    // worse than recording none.
    expect(condition.diagnosisDate).toBe('');
  });

  test('risk is derived from the data, not a systolic cutoff', () => {
    const [result] = validateRows(
      [
        row({
          BPSystolic: '210',
          BPDiastolic: '120',
          Glucose: '310',
          Conditions: 'Cardiac Disease',
          CivilID: '784-1995-5555555-5',
          WorkerID: 'WKR-9500',
        }),
      ],
      opts,
    );
    expect(result.mappedWorker!.medicalRiskCategory).not.toBe('Low Risk');
    expect(result.mappedWorker!.isHighRisk).toBe(true);
  });

  test('summary counts reconcile', () => {
    const rows = validateRows(
      [
        row(),
        // Distinct worker ID, so the only defect is the malformed civil ID.
        row({ CivilID: 'INVALID', WorkerID: 'WKR-9002' }),
        // Civil ID already in the register — a duplicate, but otherwise valid.
        row({ CivilID: '784-1984-4920193-1', WorkerID: 'WKR-9999' }),
      ],
      opts,
    );
    const summary = summarise(rows);
    expect(summary.total).toBe(3);
    expect(summary.valid).toBe(2);
    expect(summary.errors).toBe(1);
    expect(summary.duplicates).toBe(1);
    expect(summary.committable).toBe(1);
    expect(summary.qualityScore).toBe(67);
  });

  test('file guard rails match what the UI advertises', () => {
    const csv = new File(['a,b'], 'register.csv', { type: 'text/csv' });
    expect(validateFile(csv)).toBeNull();

    const xlsx = new File(['x'], 'register.xlsx');
    expect(validateFile(xlsx)).toContain('Unsupported file type');

    const empty = new File([], 'empty.csv');
    expect(validateFile(empty)).toContain('empty');

    const huge = new File([new Uint8Array(11 * 1024 * 1024)], 'huge.csv');
    expect(validateFile(huge)).toContain('maximum supported size');
  });
});

/* ------------------------------------------------------------------ *
 * Utilities
 * ------------------------------------------------------------------ */

describe('utils', () => {
  test('formatPercent guards division by zero', () => {
    expect(formatPercent(3, 10)).toBe('30.0%');
    expect(formatPercent(0, 0)).toBe('0%');
  });

  test('matchesQuery is case-insensitive and tolerates undefined fields', () => {
    expect(matchesQuery('shah', 'Mohammad Farooq Shah', undefined)).toBe(true);
    expect(matchesQuery('', 'anything')).toBe(true);
    expect(matchesQuery('zzz', 'Mohammad', null)).toBe(false);
  });

  test('CSV cells are escaped per RFC 4180', () => {
    expect(csvCell('plain')).toBe('plain');
    expect(csvCell('has,comma')).toBe('"has,comma"');
    expect(csvCell('has "quotes"')).toBe('"has ""quotes"""');
    expect(csvCell(undefined)).toBe('');
    expect(toCsv([['a', 'b'], ['c,d', 'e']])).toBe('a,b\r\n"c,d",e');
  });

  test('truncate breaks on a word boundary where possible', () => {
    expect(truncate('short', 20)).toBe('short');
    expect(truncate('the quick brown fox jumps', 15).endsWith('…')).toBe(true);
  });
});
