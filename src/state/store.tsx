/**
 * Central application store.
 *
 * Previously App.tsx held ten `useState` hooks and rebuilt an audit-log object
 * literal by hand inside five different handlers — each with its own random
 * "hash", its own user-name guess, and its own opportunity to forget an entry.
 * A reducer makes the invariant structural instead of remembered: every
 * mutation goes through one place, and every mutation emits exactly one audit
 * record.
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type {
  AuditLog,
  CallAttempt,
  ClinicVisit,
  Contractor,
  Escalation,
  EscalationLevel,
  EscalationLevelName,
  FieldChange,
  FitnessStatus,
  UserRole,
  Worker,
} from '../types';
import {
  INITIAL_AUDIT_LOGS,
  INITIAL_CALL_ATTEMPTS,
  INITIAL_CLINIC_VISITS,
  INITIAL_CONTRACTORS,
  INITIAL_ESCALATIONS,
  INITIAL_WORKERS,
} from '../mockData';
import { GENESIS_HASH, sealEntries } from '../lib/audit';
import { addDays, daysOverdue, today, toISODate } from '../lib/dates';
import { assessRisk, isElevatedRisk, normaliseRestrictions } from '../lib/clinical';
import { createId } from '../lib/ids';

/* ------------------------------------------------------------------ *
 * Actors
 * ------------------------------------------------------------------ */

interface Actor {
  userId: string;
  userName: string;
  userRole: UserRole;
}

/** Maps the active persona to the identity written into the audit trail. */
const ACTORS: Record<UserRole, Omit<Actor, 'userRole'>> = {
  'Super Admin': { userId: 'USR-ADM-01', userName: 'System Administrator' },
  'Project HSE': { userId: 'USR-HSE-01', userName: 'Project HSE Lead' },
  'Clinic Doctor': { userId: 'USR-DOC-01', userName: 'Dr. Faisal Al-Hassan' },
  'Clinic Nurse': { userId: 'USR-NUR-01', userName: 'Nurse Maria Santos' },
  'Contractor HSE Manager': { userId: 'USR-CHM-01', userName: 'Contractor HSE Manager' },
  'Agency Manager': { userId: 'USR-AGM-01', userName: 'Agency Manager' },
  'Senior Management': { userId: 'USR-EXE-01', userName: 'Executive Sponsor' },
  'Data Analyst': { userId: 'USR-ANL-01', userName: 'HSE Data Analyst' },
  Auditor: { userId: 'USR-AUD-01', userName: 'Independent Auditor' },
};

export function actorFor(role: UserRole): Actor {
  return { ...ACTORS[role], userRole: role };
}

/**
 * Roles permitted to change clinical or workforce records. The Auditor persona
 * is explicitly read-only, which the original UI claimed in a banner but never
 * enforced anywhere.
 */
const READ_ONLY_ROLES: ReadonlySet<UserRole> = new Set<UserRole>([
  'Auditor',
  'Senior Management',
  'Data Analyst',
]);

export function canMutate(role: UserRole): boolean {
  return !READ_ONLY_ROLES.has(role);
}

export function canSignFitness(role: UserRole): boolean {
  return role === 'Clinic Doctor' || role === 'Super Admin';
}

/* ------------------------------------------------------------------ *
 * State
 * ------------------------------------------------------------------ */

export interface MedTraceState {
  activeRole: UserRole;
  contractors: Contractor[];
  workers: Worker[];
  clinicVisits: ClinicVisit[];
  callAttempts: CallAttempt[];
  escalations: Escalation[];
  /** Sealed, hash-chained entries. Oldest first. */
  auditLogs: AuditLog[];
  /** Entries awaiting an async SHA-256 seal. */
  pendingAudits: Omit<AuditLog, 'verificationHash'>[];
}

type PendingAudit = Omit<AuditLog, 'verificationHash'>;

type Action =
  | { type: 'SET_ROLE'; role: UserRole }
  | { type: 'SAVE_VISIT'; visit: ClinicVisit; audit: PendingAudit; workerPatch: Partial<Worker> }
  | { type: 'ADD_WORKER'; worker: Worker; audit: PendingAudit }
  | { type: 'IMPORT_WORKERS'; workers: Worker[]; audit: PendingAudit }
  | { type: 'LOG_CALL'; call: CallAttempt; audit: PendingAudit }
  | { type: 'ADD_ESCALATION'; escalation: Escalation; audit: PendingAudit }
  | {
      type: 'UPDATE_ESCALATION';
      escalationId: string;
      patch: Partial<Escalation>;
      audit: PendingAudit;
    }
  | { type: 'SEAL_AUDITS'; sealed: AuditLog[]; consumed: number };

function reducer(state: MedTraceState, action: Action): MedTraceState {
  switch (action.type) {
    case 'SET_ROLE':
      return { ...state, activeRole: action.role };

    case 'SAVE_VISIT':
      return {
        ...state,
        clinicVisits: [action.visit, ...state.clinicVisits],
        workers: state.workers.map((w) =>
          w.id === action.visit.workerId ? { ...w, ...action.workerPatch } : w,
        ),
        pendingAudits: [...state.pendingAudits, action.audit],
      };

    case 'ADD_WORKER':
      return {
        ...state,
        workers: [action.worker, ...state.workers],
        pendingAudits: [...state.pendingAudits, action.audit],
      };

    case 'IMPORT_WORKERS':
      return {
        ...state,
        workers: [...action.workers, ...state.workers],
        pendingAudits: [...state.pendingAudits, action.audit],
      };

    case 'LOG_CALL':
      return {
        ...state,
        callAttempts: [action.call, ...state.callAttempts],
        pendingAudits: [...state.pendingAudits, action.audit],
      };

    case 'ADD_ESCALATION':
      return {
        ...state,
        escalations: [action.escalation, ...state.escalations],
        pendingAudits: [...state.pendingAudits, action.audit],
      };

    case 'UPDATE_ESCALATION':
      return {
        ...state,
        escalations: state.escalations.map((e) =>
          e.id === action.escalationId ? { ...e, ...action.patch } : e,
        ),
        pendingAudits: [...state.pendingAudits, action.audit],
      };

    case 'SEAL_AUDITS':
      return {
        ...state,
        auditLogs: [...state.auditLogs, ...action.sealed],
        pendingAudits: state.pendingAudits.slice(action.consumed),
      };

    default: {
      // Exhaustiveness guard: a new action without a case fails to compile.
      const never: never = action;
      return never;
    }
  }
}

/**
 * Seed escalations carry a stored `daysOverdue` that would drift the moment the
 * fixture aged. Recompute from `dueDate` on load and keep them consistent.
 */
function hydrateEscalations(escalations: readonly Escalation[]): Escalation[] {
  const now = today();
  return escalations.map((e) => {
    if (e.status === 'Resolved') return { ...e, daysOverdue: 0 };
    const overdue = daysOverdue(e.dueDate, now);
    return {
      ...e,
      daysOverdue: overdue,
      status: overdue > 0 && e.status !== 'In Progress' ? 'Overdue' : e.status,
    };
  });
}

/** Keeps the derived risk fields honest against the clinical engine. */
function hydrateWorkers(workers: readonly Worker[]): Worker[] {
  return workers.map((w) => {
    const restrictions = normaliseRestrictions(w.restrictions);
    const assessment = assessRisk({
      conditions: w.conditions,
      vitals: w.recentVitals,
      age: w.age,
    });
    return {
      ...w,
      restrictions,
      medicalRiskCategory: assessment.category,
      isHighRisk: isElevatedRisk(assessment.category),
    };
  });
}

function initialState(): MedTraceState {
  return {
    activeRole: 'Clinic Doctor',
    contractors: INITIAL_CONTRACTORS,
    workers: hydrateWorkers(INITIAL_WORKERS),
    clinicVisits: [...INITIAL_CLINIC_VISITS].sort((a, b) => b.visitDate.localeCompare(a.visitDate)),
    callAttempts: [...INITIAL_CALL_ATTEMPTS].sort((a, b) =>
      b.attemptDate.localeCompare(a.attemptDate),
    ),
    escalations: hydrateEscalations(INITIAL_ESCALATIONS),
    auditLogs: [],
    // Seed history enters as unsealed so it is hashed by the same chain rules
    // as anything the operator does — no privileged, unverifiable entries.
    pendingAudits: [...INITIAL_AUDIT_LOGS].sort((a, b) => a.timestamp.localeCompare(b.timestamp)),
  };
}

/* ------------------------------------------------------------------ *
 * Escalation ladder
 * ------------------------------------------------------------------ */

const ESCALATION_LADDER: { level: EscalationLevel; name: EscalationLevelName; slaDays: number }[] = [
  { level: 1, name: 'Attempt 1 (Nurse Call)', slaDays: 1 },
  { level: 2, name: 'Attempt 2 (Follow-up SMS)', slaDays: 2 },
  { level: 3, name: 'Escalate to Contractor HSE', slaDays: 2 },
  { level: 4, name: 'Escalate to Agency Manager', slaDays: 2 },
  { level: 5, name: 'Escalate to Project HSE Exec', slaDays: 1 },
];

export function escalationStage(level: EscalationLevel) {
  return ESCALATION_LADDER[level - 1] ?? ESCALATION_LADDER[0];
}

export const ESCALATION_STAGES = ESCALATION_LADDER;

function assigneeForLevel(level: EscalationLevel, worker: Worker | undefined): string {
  const contractor = worker?.contractorName ?? 'Contractor';
  switch (level) {
    case 1:
    case 2:
      return 'Clinic Nurse Team';
    case 3:
      return `${contractor} — HSE Manager`;
    case 4:
      return `${worker?.subcontractorName || contractor} — Agency Manager`;
    case 5:
    default:
      return 'Project HSE Executive';
  }
}

/* ------------------------------------------------------------------ *
 * Context
 * ------------------------------------------------------------------ */

/** Retry budget for the async audit seal before it stops and reports. */
const MAX_SEAL_ATTEMPTS = 3;

export interface SaveVisitInput {
  workerId: string;
  visitDate: string;
  visitReason: ClinicVisit['visitReason'];
  physicianName: string;
  nurseName: string;
  vitals: ClinicVisit['vitals'];
  diagnosis: string;
  actionTaken: string;
  fitnessAssigned: FitnessStatus;
  restrictionsAssigned: string[];
  nextFollowUpDueDate?: string;
  notes: string;
}

export interface LogCallInput {
  workerId: string;
  method: CallAttempt['method'];
  outcome: CallAttempt['outcome'];
  notes: string;
}

interface MedTraceActions {
  setRole: (role: UserRole) => void;
  saveClinicVisit: (input: SaveVisitInput) => ClinicVisit;
  addWorker: (worker: Worker) => void;
  importWorkers: (workers: Worker[], sourceName: string) => void;
  logCallAttempt: (input: LogCallInput) => void;
  triggerEscalation: (worker: Worker, reason?: string) => void;
  advanceEscalation: (escalationId: string, note: string) => void;
  resolveEscalation: (escalationId: string, note: string) => void;
}

interface MedTraceContextValue extends MedTraceActions {
  state: MedTraceState;
  /** True while audit entries are still being hashed. */
  sealing: boolean;
  /** Set when sealing has failed repeatedly and stopped retrying. */
  sealError: string | null;
  readOnly: boolean;
}

const MedTraceContext = createContext<MedTraceContextValue | null>(null);

export function MedTraceProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, undefined, initialState);
  const sealingRef = useRef(false);
  const cancelledRef = useRef(false);
  const sealFailuresRef = useRef(0);
  // Bumped after each seal so a batch queued *during* sealing is picked up.
  const [sealTick, setSealTick] = useState(0);
  const [sealError, setSealError] = useState<string | null>(null);

  const actor = useMemo(() => actorFor(state.activeRole), [state.activeRole]);
  const readOnly = !canMutate(state.activeRole);

  useEffect(() => {
    cancelledRef.current = false;
    return () => {
      cancelledRef.current = true;
    };
  }, []);

  /**
   * Seals pending audit entries. Hashing is async (Web Crypto), so it happens
   * in an effect rather than inside the reducer, keeping the reducer pure.
   */
  useEffect(() => {
    if (sealingRef.current || state.pendingAudits.length === 0) return;
    // Hashing should never fail, but if it does, an unconditional retry that
    // re-triggers its own dependency is a tight infinite loop. Bound it.
    if (sealFailuresRef.current >= MAX_SEAL_ATTEMPTS) return;
    sealingRef.current = true;

    const batch = state.pendingAudits;
    const tip = state.auditLogs.at(-1)?.verificationHash ?? GENESIS_HASH;

    sealEntries(batch, tip)
      .then((sealed) => {
        if (cancelledRef.current) return;
        sealFailuresRef.current = 0;
        dispatch({ type: 'SEAL_AUDITS', sealed, consumed: batch.length });
      })
      .catch((error: unknown) => {
        // Never drop an audit entry silently.
        sealFailuresRef.current += 1;
        console.error(
          `[MedTrace] Audit sealing failed (attempt ${sealFailuresRef.current}/${MAX_SEAL_ATTEMPTS})`,
          error,
        );
        if (sealFailuresRef.current >= MAX_SEAL_ATTEMPTS) {
          setSealError(
            `${batch.length} audit entr${batch.length === 1 ? 'y' : 'ies'} could not be sealed. ` +
              'Reload the application; the underlying changes are still in place.',
          );
        }
      })
      .finally(() => {
        sealingRef.current = false;
        if (!cancelledRef.current && sealFailuresRef.current < MAX_SEAL_ATTEMPTS) {
          setSealTick((tick) => tick + 1);
        }
      });
  }, [state.pendingAudits, state.auditLogs, sealTick]);

  const makeAudit = useCallback(
    (entry: Omit<PendingAudit, 'id' | 'timestamp' | keyof Actor>): PendingAudit => ({
      id: createId('AUD'),
      timestamp: new Date().toISOString(),
      ...actor,
      ...entry,
    }),
    [actor],
  );

  const setRole = useCallback((role: UserRole) => dispatch({ type: 'SET_ROLE', role }), []);

  const saveClinicVisit = useCallback(
    (input: SaveVisitInput): ClinicVisit => {
      const worker = state.workers.find((w) => w.id === input.workerId);
      const restrictions = normaliseRestrictions(input.restrictionsAssigned);
      const visit: ClinicVisit = {
        id: createId('VST'),
        ...input,
        restrictionsAssigned: restrictions,
      };

      const assessment = assessRisk({
        conditions: worker?.conditions,
        vitals: input.vitals,
        age: worker?.age,
      });

      const workerPatch: Partial<Worker> = {
        fitnessStatus: input.fitnessAssigned,
        restrictions,
        lastVisitDate: input.visitDate,
        nextFollowUpDate: input.nextFollowUpDueDate || worker?.nextFollowUpDate || '',
        lastUpdatedDate: today(),
        recentVitals: input.vitals,
        medicalRiskCategory: assessment.category,
        isHighRisk: isElevatedRisk(assessment.category),
      };

      const changes: FieldChange[] = [];
      if (worker && worker.fitnessStatus !== input.fitnessAssigned) {
        changes.push({
          field: 'fitnessStatus',
          oldVal: worker.fitnessStatus,
          newVal: input.fitnessAssigned,
        });
      }
      const previousRestrictions = worker?.restrictions ?? [];
      if (previousRestrictions.join('|') !== restrictions.join('|')) {
        changes.push({
          field: 'restrictions',
          oldVal: previousRestrictions.join(', ') || 'None',
          newVal: restrictions.join(', ') || 'None',
        });
      }
      if (worker && worker.medicalRiskCategory !== assessment.category) {
        changes.push({
          field: 'medicalRiskCategory',
          oldVal: worker.medicalRiskCategory,
          newVal: assessment.category,
        });
      }

      dispatch({
        type: 'SAVE_VISIT',
        visit,
        workerPatch,
        audit: makeAudit({
          action: changes.some((c) => c.field === 'fitnessStatus')
            ? 'FITNESS_CHANGE'
            : 'RESTRICTION_CHANGE',
          entityType: 'Visit',
          entityId: visit.id,
          entityName: worker?.fullName ?? input.workerId,
          details:
            `Recorded ${input.visitReason.toLowerCase()} encounter. ` +
            `Fitness assigned: ${input.fitnessAssigned}. ` +
            `${restrictions.length} restriction(s) in force.`,
          changes: changes.length ? changes : undefined,
        }),
      });

      return visit;
    },
    [makeAudit, state.workers],
  );

  const addWorker = useCallback(
    (worker: Worker) => {
      dispatch({
        type: 'ADD_WORKER',
        worker,
        audit: makeAudit({
          action: 'CREATE',
          entityType: 'Worker',
          entityId: worker.id,
          entityName: worker.fullName,
          details: `Created worker master record under ${worker.contractorName} (${worker.tradeJobTitle}).`,
        }),
      });
    },
    [makeAudit],
  );

  const importWorkers = useCallback(
    (workers: Worker[], sourceName: string) => {
      if (workers.length === 0) return;
      dispatch({
        type: 'IMPORT_WORKERS',
        workers,
        audit: makeAudit({
          action: 'IMPORT',
          entityType: 'ImportBatch',
          entityId: createId('IMP'),
          entityName: `${workers.length} worker record(s)`,
          details: `Committed ${workers.length} validated record(s) from "${sourceName}" into the unified master register.`,
          sourceDocument: sourceName,
        }),
      });
    },
    [makeAudit],
  );

  const logCallAttempt = useCallback(
    (input: LogCallInput) => {
      const worker = state.workers.find((w) => w.id === input.workerId);
      // Attempt numbers were hard-coded to 1, so a third call still read as the
      // first. Derive it from the worker's own history.
      const priorAttempts = state.callAttempts.filter((c) => c.workerId === input.workerId).length;
      const call: CallAttempt = {
        id: createId('CALL'),
        workerId: input.workerId,
        attemptNumber: priorAttempts + 1,
        attemptDate: today(),
        attemptedBy: actor.userName,
        method: input.method,
        outcome: input.outcome,
        notes: input.notes || 'Contact attempt logged.',
      };

      dispatch({
        type: 'LOG_CALL',
        call,
        audit: makeAudit({
          action: 'CALL_LOGGED',
          entityType: 'CallAttempt',
          entityId: call.id,
          entityName: worker?.fullName ?? input.workerId,
          details: `Attempt #${call.attemptNumber} via ${call.method} — outcome: ${call.outcome}.`,
        }),
      });
    },
    [actor.userName, makeAudit, state.callAttempts, state.workers],
  );

  const triggerEscalation = useCallback(
    (worker: Worker, reason?: string) => {
      const existing = state.escalations.find(
        (e) => e.workerId === worker.id && e.status !== 'Resolved',
      );

      // Re-triggering used to stack duplicate level-3 records for the same
      // worker. Advance the open one instead.
      const level = (existing ? Math.min(5, existing.level + 1) : 3) as EscalationLevel;
      const stage = escalationStage(level);
      const now = today();

      if (existing) {
        dispatch({
          type: 'UPDATE_ESCALATION',
          escalationId: existing.id,
          patch: {
            level,
            levelName: stage.name,
            status: 'In Progress',
            assignedTo: assigneeForLevel(level, worker),
            triggeredDate: now,
            dueDate: addDays(now, stage.slaDays),
            daysOverdue: 0,
            reason: reason ?? existing.reason,
          },
          audit: makeAudit({
            action: 'ESCALATE',
            entityType: 'Escalation',
            entityId: existing.id,
            entityName: worker.fullName,
            details: `Advanced escalation to stage ${level} — ${stage.name}.`,
            changes: [
              { field: 'level', oldVal: String(existing.level), newVal: String(level) },
              { field: 'status', oldVal: existing.status, newVal: 'In Progress' },
            ],
          }),
        });
        return;
      }

      const escalation: Escalation = {
        id: createId('ESC'),
        workerId: worker.id,
        workerName: worker.fullName,
        contractorId: worker.contractorId,
        contractorName: worker.contractorName,
        level,
        levelName: stage.name,
        status: 'In Progress',
        daysOverdue: 0,
        assignedTo: assigneeForLevel(level, worker),
        triggeredDate: now,
        dueDate: addDays(now, stage.slaDays),
        reason:
          reason ??
          `Manual escalation raised by ${actor.userRole}. Worker requires urgent medical review.`,
      };

      dispatch({
        type: 'ADD_ESCALATION',
        escalation,
        audit: makeAudit({
          action: 'ESCALATE',
          entityType: 'Escalation',
          entityId: escalation.id,
          entityName: worker.fullName,
          details: `Raised stage ${level} escalation (${stage.name}) — response due ${escalation.dueDate}.`,
        }),
      });
    },
    [actor.userRole, makeAudit, state.escalations],
  );

  const advanceEscalation = useCallback(
    (escalationId: string, note: string) => {
      const current = state.escalations.find((e) => e.id === escalationId);
      if (!current || current.status === 'Resolved') return;

      const level = Math.min(5, current.level + 1) as EscalationLevel;
      const stage = escalationStage(level);
      const worker = state.workers.find((w) => w.id === current.workerId);
      const now = today();

      dispatch({
        type: 'UPDATE_ESCALATION',
        escalationId,
        patch: {
          level,
          levelName: stage.name,
          status: 'In Progress',
          assignedTo: assigneeForLevel(level, worker),
          triggeredDate: now,
          dueDate: addDays(now, stage.slaDays),
          daysOverdue: 0,
          resolutionNotes: note || current.resolutionNotes,
        },
        audit: makeAudit({
          action: 'ESCALATE',
          entityType: 'Escalation',
          entityId: escalationId,
          entityName: current.workerName,
          details: `Escalated to stage ${level} — ${stage.name}. ${note || 'No additional notes.'}`,
          changes: [{ field: 'level', oldVal: String(current.level), newVal: String(level) }],
        }),
      });
    },
    [makeAudit, state.escalations, state.workers],
  );

  const resolveEscalation = useCallback(
    (escalationId: string, note: string) => {
      const current = state.escalations.find((e) => e.id === escalationId);
      if (!current || current.status === 'Resolved') return;

      dispatch({
        type: 'UPDATE_ESCALATION',
        escalationId,
        patch: {
          status: 'Resolved',
          daysOverdue: 0,
          resolvedDate: today(),
          resolutionNotes: note || 'Closed following clinical review.',
        },
        audit: makeAudit({
          action: 'ESCALATE',
          entityType: 'Escalation',
          entityId: escalationId,
          entityName: current.workerName,
          details: `Resolved escalation at stage ${current.level}. ${note || 'Closed.'}`,
          changes: [{ field: 'status', oldVal: current.status, newVal: 'Resolved' }],
        }),
      });
    },
    [makeAudit, state.escalations],
  );

  const value = useMemo<MedTraceContextValue>(
    () => ({
      state,
      sealing: state.pendingAudits.length > 0 && !sealError,
      sealError,
      readOnly,
      setRole,
      saveClinicVisit,
      addWorker,
      importWorkers,
      logCallAttempt,
      triggerEscalation,
      advanceEscalation,
      resolveEscalation,
    }),
    [
      state,
      sealError,
      readOnly,
      setRole,
      saveClinicVisit,
      addWorker,
      importWorkers,
      logCallAttempt,
      triggerEscalation,
      advanceEscalation,
      resolveEscalation,
    ],
  );

  return <MedTraceContext.Provider value={value}>{children}</MedTraceContext.Provider>;
}

export function useMedTrace(): MedTraceContextValue {
  const ctx = useContext(MedTraceContext);
  if (!ctx) throw new Error('useMedTrace must be used within <MedTraceProvider>.');
  return ctx;
}

/** Convenience selector so components need not destructure `state` everywhere. */
export function useMedTraceState(): MedTraceState {
  return useMedTrace().state;
}

/** Audit trail newest-first for display, without mutating stored order. */
export function useAuditTrail(): AuditLog[] {
  const { auditLogs } = useMedTraceState();
  return useMemo(() => [...auditLogs].reverse(), [auditLogs]);
}

export { toISODate };
