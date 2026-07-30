import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Lock,
  PhoneCall,
  ShieldAlert,
  Stethoscope,
} from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { AuditLog, CallAttempt, ClinicVisit, Escalation, Worker } from '../../types';
import { cn } from '../../lib/utils';
import { formatDate, formatDateTime, formatRelativeDay, isOverdue } from '../../lib/dates';
import { assessWorker, initials, maskCivilId } from '../../lib/clinical';
import { shortHash } from '../../lib/audit';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Badge, FitnessBadge, RiskBadge, StatusBadge } from '../ui/Badge';
import { Alert, EmptyState } from '../ui/Feedback';
import { DataPoint } from '../ui/Stat';
import { VitalsGrid } from '../clinic/VitalChip';

type TabId = 'overview' | 'conditions' | 'vitals' | 'contact' | 'audit';

const TABS: { id: TabId; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'conditions', label: 'Conditions' },
  { id: 'vitals', label: 'Vitals & visits' },
  { id: 'contact', label: 'Calls & escalations' },
  { id: 'audit', label: 'Audit trail' },
];

export interface WorkerDetailModalProps {
  worker: Worker | null;
  onClose: () => void;
  clinicVisits: ClinicVisit[];
  callAttempts: CallAttempt[];
  escalations: Escalation[];
  auditLogs: AuditLog[];
  onLogVisit: (worker: Worker) => void;
  onTriggerEscalation: (worker: Worker) => void;
  readOnly: boolean;
}

export function WorkerDetailModal({
  worker,
  onClose,
  clinicVisits,
  callAttempts,
  escalations,
  auditLogs,
  onLogVisit,
  onTriggerEscalation,
  readOnly,
}: WorkerDetailModalProps) {
  const [tab, setTab] = useState<TabId>('overview');

  // Tab state used to persist across workers: opening one profile on "Audit"
  // then opening another dropped you into that worker's audit tab.
  useEffect(() => {
    if (worker) setTab('overview');
  }, [worker?.id]);

  const related = useMemo(() => {
    if (!worker) {
      return { visits: [], calls: [], escalations: [], audits: [] } as {
        visits: ClinicVisit[];
        calls: CallAttempt[];
        escalations: Escalation[];
        audits: AuditLog[];
      };
    }

    const visits = clinicVisits
      .filter((v) => v.workerId === worker.id)
      .sort((a, b) => b.visitDate.localeCompare(a.visitDate));

    const visitIds = new Set(visits.map((v) => v.id));
    const escalationsForWorker = escalations.filter((e) => e.workerId === worker.id);
    const escalationIds = new Set(escalationsForWorker.map((e) => e.id));
    const callIds = new Set(
      callAttempts.filter((c) => c.workerId === worker.id).map((c) => c.id),
    );

    return {
      visits,
      calls: callAttempts
        .filter((c) => c.workerId === worker.id)
        .sort((a, b) => b.attemptDate.localeCompare(a.attemptDate)),
      escalations: escalationsForWorker.sort((a, b) => b.triggeredDate.localeCompare(a.triggeredDate)),
      // Matching audits on `entityName === worker.fullName` leaked another
      // worker's history whenever two people shared a name. Match on IDs.
      audits: auditLogs.filter(
        (a) =>
          a.entityId === worker.id ||
          visitIds.has(a.entityId) ||
          escalationIds.has(a.entityId) ||
          callIds.has(a.entityId),
      ),
    };
  }, [auditLogs, callAttempts, clinicVisits, escalations, worker]);

  const vitalsSeries = useMemo(
    () =>
      [...related.visits]
        .sort((a, b) => a.visitDate.localeCompare(b.visitDate))
        .map((visit) => ({
          date: formatDate(visit.visitDate),
          systolic: visit.vitals.bpSystolic,
          diastolic: visit.vitals.bpDiastolic,
          // `|| 0` plotted a false zero whenever glucose wasn't taken, dragging
          // the trend line to the floor. `null` breaks the line instead.
          glucose: visit.vitals.bloodGlucose ?? null,
        })),
    [related.visits],
  );

  const assessment = useMemo(() => (worker ? assessWorker(worker) : null), [worker]);

  if (!worker) return null;

  const reviewOverdue = isOverdue(worker.nextFollowUpDate);
  const openEscalations = related.escalations.filter((e) => e.status !== 'Resolved');

  return (
    <Modal
      open={Boolean(worker)}
      onClose={onClose}
      size="lg"
      title={worker.fullName}
      description={`${worker.tradeJobTitle} · ${worker.contractorName}${worker.subcontractorName ? ` (${worker.subcontractorName})` : ''}`}
      leading={
        <span
          className="grid size-11 shrink-0 place-items-center rounded-control bg-brand-600 font-mono text-sm font-semibold text-white"
          aria-hidden
        >
          {initials(worker.fullName)}
        </span>
      }
      toolbar={
        <div className="border-b border-line bg-surface-sunken/60">
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
            <div className="flex flex-wrap items-center gap-2">
              <FitnessBadge status={worker.fitnessStatus} size="md" />
              <RiskBadge category={worker.medicalRiskCategory} size="md" />
              {assessment && (
                <Badge tone="neutral" size="md">
                  Risk score {assessment.score}/100
                </Badge>
              )}
              {reviewOverdue && (
                <Badge tone="danger" size="md" icon={<AlertTriangle />}>
                  Review overdue
                </Badge>
              )}
            </div>

            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                icon={<ShieldAlert />}
                onClick={() => onTriggerEscalation(worker)}
                disabled={readOnly}
              >
                Escalate
              </Button>
              <Button
                variant="primary"
                size="sm"
                icon={<Stethoscope />}
                onClick={() => onLogVisit(worker)}
                disabled={readOnly}
              >
                Record visit
              </Button>
            </div>
          </div>

          <div
            role="tablist"
            aria-label="Worker record sections"
            className="scrollbar-none flex gap-1 overflow-x-auto px-5"
          >
            {TABS.map((entry) => {
              const active = entry.id === tab;
              const count =
                entry.id === 'conditions'
                  ? worker.conditions.length
                  : entry.id === 'vitals'
                    ? related.visits.length
                    : entry.id === 'contact'
                      ? related.calls.length + related.escalations.length
                      : entry.id === 'audit'
                        ? related.audits.length
                        : undefined;

              return (
                <button
                  key={entry.id}
                  role="tab"
                  type="button"
                  aria-selected={active}
                  aria-controls={`worker-panel-${entry.id}`}
                  id={`worker-tab-${entry.id}`}
                  onClick={() => setTab(entry.id)}
                  className={cn(
                    'relative shrink-0 px-3 py-2.5 text-xs font-semibold whitespace-nowrap transition-colors',
                    active ? 'text-brand-700' : 'text-ink-muted hover:text-ink',
                  )}
                >
                  {entry.label}
                  {count !== undefined && count > 0 && (
                    <span className="ml-1 text-ink-faint tabular-nums">({count})</span>
                  )}
                  {active && (
                    <span
                      className="absolute inset-x-2 bottom-0 h-0.5 rounded-t-full bg-brand-600"
                      aria-hidden
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      }
      footer={
        <>
          <span className="mr-auto text-2xs text-ink-muted">
            Record last updated {formatDate(worker.lastUpdatedDate)}
          </span>
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
        </>
      }
    >
      <div
        role="tabpanel"
        id={`worker-panel-${tab}`}
        aria-labelledby={`worker-tab-${tab}`}
        tabIndex={0}
        className="outline-none"
      >
        {/* ---------------- Overview ---------------- */}
        {tab === 'overview' && (
          <div className="space-y-5">
            <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <DataPoint label="Worker ID" value={worker.workerId} mono />
              <DataPoint label="Civil ID" value={maskCivilId(worker.civilId)} mono />
              <DataPoint label="Age / nationality" value={`${worker.age} · ${worker.nationality}`} />
              <DataPoint label="Site" value={worker.siteLocation} />
              <DataPoint label="Contact" value={worker.contactPhone || 'Not recorded'} mono />
              <DataPoint
                label="Last visit"
                value={worker.lastVisitDate ? formatDate(worker.lastVisitDate) : 'No visits yet'}
              />
              <DataPoint
                label="Next review"
                value={
                  <span className={reviewOverdue ? 'text-danger-600' : undefined}>
                    {formatDate(worker.nextFollowUpDate)}
                    <span className="ml-1 text-2xs font-normal text-ink-muted">
                      ({formatRelativeDay(worker.nextFollowUpDate)})
                    </span>
                  </span>
                }
              />
              <DataPoint
                label="Emergency contact"
                value={
                  worker.emergencyContact.name
                    ? `${worker.emergencyContact.name} (${worker.emergencyContact.relationship})`
                    : 'Not recorded'
                }
              />
            </dl>

            {!worker.emergencyContact.name && (
              <Alert tone="warn" title="Emergency contact missing">
                This record has no next-of-kin details. Capture them before the worker is cleared for
                site duty.
              </Alert>
            )}

            {assessment && assessment.drivers.length > 0 && (
              <div className="rounded-card border border-line bg-surface-sunken/50 p-4">
                <h3 className="text-xs font-semibold text-ink">
                  Risk drivers — score {assessment.score}/100 ({assessment.category})
                </h3>
                <ul className="mt-2 space-y-1">
                  {assessment.drivers.map((driver) => (
                    <li key={driver} className="flex items-start gap-2 text-xs text-ink-soft">
                      <span className="mt-1.5 size-1 shrink-0 rounded-full bg-danger-500" aria-hidden />
                      {driver}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div>
              <h3 className="mb-2 text-xs font-semibold tracking-wide text-ink-muted uppercase">
                Active work restrictions
              </h3>
              {worker.restrictions.length === 0 ? (
                <Alert tone="ok" icon={<CheckCircle2 />} title="Cleared for full duty">
                  No operational restrictions are in force for this worker.
                </Alert>
              ) : (
                <ul className="space-y-1.5">
                  {worker.restrictions.map((restriction) => (
                    <li
                      key={restriction}
                      className="flex items-center gap-2 rounded-control border border-warn-200 bg-warn-50 px-3 py-2 text-xs font-medium text-warn-700"
                    >
                      <ClipboardCheck className="size-3.5 shrink-0" aria-hidden />
                      {restriction}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {worker.recentVitals && (
              <div>
                <h3 className="mb-2 text-xs font-semibold tracking-wide text-ink-muted uppercase">
                  Most recent vitals
                </h3>
                <VitalsGrid vitals={worker.recentVitals} />
              </div>
            )}
          </div>
        )}

        {/* ---------------- Conditions ---------------- */}
        {tab === 'conditions' && (
          <div className="space-y-3">
            {worker.conditions.length === 0 ? (
              <EmptyState
                icon={<CheckCircle2 />}
                tone="ok"
                title="No chronic conditions recorded"
                description="Diagnoses added during a clinic visit or contractor import appear here."
              />
            ) : (
              worker.conditions.map((condition) => (
                <article
                  key={condition.id}
                  className="rounded-card border border-line bg-surface p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold text-ink">{condition.conditionType}</h3>
                      <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-2xs text-ink-muted">
                        {condition.icd10Code && (
                          <span className="font-mono">ICD-10 {condition.icd10Code}</span>
                        )}
                        {condition.diagnosisDate ? (
                          <span>Diagnosed {formatDate(condition.diagnosisDate)}</span>
                        ) : (
                          <span className="text-warn-700">Diagnosis date not recorded</span>
                        )}
                      </p>
                    </div>
                    <div className="flex gap-1.5">
                      <Badge
                        tone={
                          condition.severity === 'Critical'
                            ? 'danger'
                            : condition.severity === 'High'
                              ? 'warn'
                              : 'neutral'
                        }
                      >
                        {condition.severity}
                      </Badge>
                      <Badge
                        tone={
                          condition.controlStatus === 'Controlled'
                            ? 'ok'
                            : condition.controlStatus === 'Uncontrolled'
                              ? 'danger'
                              : 'warn'
                        }
                      >
                        {condition.controlStatus}
                      </Badge>
                    </div>
                  </div>

                  {condition.clinicalNotes && (
                    <p className="mt-2.5 text-xs leading-relaxed text-ink-soft">
                      {condition.clinicalNotes}
                    </p>
                  )}

                  <dl className="mt-3 grid grid-cols-1 gap-3 border-t border-line pt-3 sm:grid-cols-2">
                    <DataPoint
                      label="Medications"
                      value={
                        condition.medications.length > 0
                          ? condition.medications.join(', ')
                          : 'None recorded'
                      }
                      className="whitespace-normal"
                    />
                    <DataPoint label="Attending physician" value={condition.physicianName} />
                  </dl>
                </article>
              ))
            )}
          </div>
        )}

        {/* ---------------- Vitals & visits ---------------- */}
        {tab === 'vitals' && (
          <div className="space-y-5">
            {vitalsSeries.length < 2 ? (
              <EmptyState
                icon={<Activity />}
                title="Not enough data for a trend"
                description={
                  vitalsSeries.length === 0
                    ? 'No clinic visits have been recorded for this worker yet.'
                    : 'A trend line appears once a second visit is recorded.'
                }
              />
            ) : (
              <div className="rounded-card border border-line bg-surface p-4">
                <h3 className="text-xs font-semibold tracking-wide text-ink-muted uppercase">
                  Blood pressure & glucose trend
                </h3>
                <div className="mt-3 h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={vitalsSeries} margin={{ top: 8, right: 8, left: -20, bottom: 4 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="oklch(92% 0.006 255)" />
                      <XAxis
                        dataKey="date"
                        tick={{ fontSize: 10, fill: 'oklch(55% 0.015 255)' }}
                        tickLine={false}
                        axisLine={false}
                      />
                      <YAxis
                        tick={{ fontSize: 10, fill: 'oklch(55% 0.015 255)' }}
                        tickLine={false}
                        axisLine={false}
                        width={40}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: 'oklch(21% 0.02 255)',
                          border: 'none',
                          borderRadius: 10,
                          color: '#fff',
                          fontSize: 11,
                        }}
                      />
                      {/* Clinical thresholds give the numbers meaning. */}
                      <ReferenceLine
                        y={140}
                        stroke="oklch(66% 0.15 65)"
                        strokeDasharray="4 4"
                        label={{ value: 'Systolic 140', position: 'right', fontSize: 9, fill: 'oklch(52% 0.12 60)' }}
                      />
                      <Line
                        type="monotone"
                        dataKey="systolic"
                        stroke="oklch(55% 0.21 25)"
                        name="Systolic (mmHg)"
                        strokeWidth={2}
                        dot={{ r: 3 }}
                      />
                      <Line
                        type="monotone"
                        dataKey="diastolic"
                        stroke="oklch(53% 0.19 258)"
                        name="Diastolic (mmHg)"
                        strokeWidth={2}
                        dot={{ r: 3 }}
                      />
                      <Line
                        type="monotone"
                        dataKey="glucose"
                        stroke="oklch(66% 0.15 65)"
                        name="Glucose (mg/dL)"
                        strokeWidth={2}
                        dot={{ r: 3 }}
                        connectNulls={false}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}

            <div>
              <h3 className="mb-2 text-xs font-semibold tracking-wide text-ink-muted uppercase">
                Recorded visits
              </h3>
              {related.visits.length === 0 ? (
                <EmptyState
                  icon={<Stethoscope />}
                  title="No visits recorded"
                  description="Log a clinic visit to begin this worker's longitudinal record."
                  action={
                    <Button
                      variant="primary"
                      size="sm"
                      icon={<Stethoscope />}
                      onClick={() => onLogVisit(worker)}
                      disabled={readOnly}
                    >
                      Record visit
                    </Button>
                  }
                />
              ) : (
                <ol className="space-y-3">
                  {related.visits.map((visit) => (
                    <li key={visit.id} className="rounded-card border border-line bg-surface p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="text-sm font-semibold text-ink">
                            {formatDate(visit.visitDate)}
                          </span>
                          <span className="ml-2 text-2xs text-ink-muted">{visit.visitReason}</span>
                        </div>
                        <FitnessBadge status={visit.fitnessAssigned} />
                      </div>

                      <VitalsGrid vitals={visit.vitals} className="mt-3" />

                      {visit.diagnosis && (
                        <p className="mt-3 text-xs leading-relaxed text-ink-soft">
                          <span className="font-semibold text-ink">Diagnosis: </span>
                          {visit.diagnosis}
                        </p>
                      )}
                      {visit.actionTaken && (
                        <p className="mt-1 text-xs leading-relaxed text-ink-soft">
                          <span className="font-semibold text-ink">Action: </span>
                          {visit.actionTaken}
                        </p>
                      )}
                      <p className="mt-2 text-2xs text-ink-muted">
                        {visit.physicianName}
                        {visit.nurseName && ` · ${visit.nurseName}`}
                        {visit.sourceDocument && ` · ${visit.sourceDocument}`}
                      </p>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </div>
        )}

        {/* ---------------- Calls & escalations ---------------- */}
        {tab === 'contact' && (
          <div className="space-y-5">
            <div>
              <div className="mb-2 flex items-center justify-between">
                <h3 className="text-xs font-semibold tracking-wide text-ink-muted uppercase">
                  Escalation history
                </h3>
                {openEscalations.length > 0 && (
                  <Badge tone="danger">{openEscalations.length} open</Badge>
                )}
              </div>

              {related.escalations.length === 0 ? (
                <EmptyState
                  icon={<CheckCircle2 />}
                  tone="ok"
                  title="No escalations raised"
                  description="This worker has never entered the non-response escalation protocol."
                />
              ) : (
                <ol className="space-y-2">
                  {related.escalations.map((escalation) => (
                    <li
                      key={escalation.id}
                      className={cn(
                        'rounded-card border p-3',
                        escalation.status === 'Resolved'
                          ? 'border-line bg-surface-sunken/50'
                          : 'border-danger-200 bg-danger-50/50',
                      )}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-ink">
                          Stage {escalation.level}: {escalation.levelName}
                        </span>
                        <StatusBadge status={escalation.status} />
                      </div>
                      <p className="mt-1 text-xs text-ink-soft">{escalation.reason}</p>
                      <p className="mt-1 text-2xs text-ink-muted">
                        Raised {formatDate(escalation.triggeredDate)} · assigned to{' '}
                        {escalation.assignedTo}
                        {escalation.resolvedDate && ` · resolved ${formatDate(escalation.resolvedDate)}`}
                      </p>
                      {escalation.resolutionNotes && (
                        <p className="mt-1.5 rounded border border-line bg-surface px-2 py-1.5 text-2xs text-ink-soft">
                          {escalation.resolutionNotes}
                        </p>
                      )}
                    </li>
                  ))}
                </ol>
              )}
            </div>

            <div>
              <h3 className="mb-2 text-xs font-semibold tracking-wide text-ink-muted uppercase">
                Contact attempts
              </h3>
              {related.calls.length === 0 ? (
                <EmptyState
                  icon={<PhoneCall />}
                  title="No contact attempts logged"
                  description="Calls, SMS and site notices are recorded here as the escalation ladder progresses."
                />
              ) : (
                <ol className="space-y-2">
                  {related.calls.map((call) => (
                    <li
                      key={call.id}
                      className="flex items-start gap-3 rounded-card border border-line bg-surface p-3"
                    >
                      <span
                        className="grid size-7 shrink-0 place-items-center rounded-full bg-surface-sunken font-mono text-2xs font-semibold text-ink-soft"
                        aria-hidden
                      >
                        {call.attemptNumber}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-semibold text-ink">{call.method}</span>
                          <Badge
                            tone={
                              call.outcome === 'Answered - Confirmed'
                                ? 'ok'
                                : call.outcome === 'Escalated'
                                  ? 'danger'
                                  : 'warn'
                            }
                          >
                            {call.outcome}
                          </Badge>
                        </div>
                        <p className="mt-1 text-xs text-ink-soft">{call.notes}</p>
                        <p className="mt-0.5 text-2xs text-ink-muted">
                          {formatDate(call.attemptDate)} · {call.attemptedBy}
                        </p>
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </div>
        )}

        {/* ---------------- Audit ---------------- */}
        {tab === 'audit' && (
          <div className="space-y-3">
            {related.audits.length === 0 ? (
              <EmptyState
                icon={<Lock />}
                title="No audit entries yet"
                description="Every change to this record generates a hash-chained audit entry."
              />
            ) : (
              [...related.audits].reverse().map((entry) => (
                <article key={entry.id} className="rounded-card border border-line bg-surface p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Badge tone="brand">{entry.action}</Badge>
                    <span className="font-mono text-2xs text-ink-muted">
                      {formatDateTime(entry.timestamp)}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs text-ink-soft">{entry.details}</p>

                  {entry.changes && entry.changes.length > 0 && (
                    <ul className="mt-2 space-y-1 rounded border border-line bg-surface-sunken/60 p-2">
                      {entry.changes.map((change, index) => (
                        <li key={`${change.field}-${index}`} className="font-mono text-2xs">
                          <span className="font-semibold text-ink">{change.field}</span>{' '}
                          <span className="text-danger-600 line-through">{change.oldVal}</span>
                          {' → '}
                          <span className="font-semibold text-ok-700">{change.newVal}</span>
                        </li>
                      ))}
                    </ul>
                  )}

                  <p className="mt-2 flex items-center gap-1.5 font-mono text-2xs text-ink-faint">
                    <Lock className="size-3" aria-hidden />
                    {shortHash(entry.verificationHash)}
                    <span className="font-sans">· {entry.userName}</span>
                  </p>
                </article>
              ))
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}
