import React, { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Building2,
  CheckCircle2,
  MessageSquare,
  PhoneCall,
  ShieldAlert,
  ShieldCheck,
  TriangleAlert,
} from 'lucide-react';
import type { CallAttempt, Escalation, EscalationStatus, Worker } from '../../types';
import type { LogCallInput } from '../../state/store';
import { ESCALATION_STAGES } from '../../state/store';
import { cn } from '../../lib/utils';
import { formatDate, formatRelativeDay } from '../../lib/dates';
import { Card, CardBody, CardHeader } from '../ui/Card';
import { Badge, StatusBadge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Field, Select, Textarea } from '../ui/Field';
import { Alert, EmptyState } from '../ui/Feedback';
import { DataTable, type Column } from '../ui/DataTable';
import { Modal } from '../ui/Modal';
import { StatCard } from '../ui/Stat';
import { PageBody, PageHeader } from '../layout/PageHeader';

const STAGE_ICONS = [PhoneCall, MessageSquare, Building2, ShieldAlert, TriangleAlert];

const STAGE_TONE = [
  'border-info-100 bg-info-50 text-info-700',
  'border-brand-200 bg-brand-50 text-brand-700',
  'border-warn-200 bg-warn-50 text-warn-700',
  'border-warn-200 bg-warn-100 text-warn-700',
  'border-danger-200 bg-danger-50 text-danger-700',
];

const STATUS_FILTERS: (EscalationStatus | 'ALL' | 'OPEN')[] = [
  'ALL',
  'OPEN',
  'Overdue',
  'In Progress',
  'Resolved',
];

export interface EscalationManagerProps {
  escalations: Escalation[];
  callAttempts: CallAttempt[];
  workers: Worker[];
  onAdvance: (escalationId: string, note: string) => void;
  onResolve: (escalationId: string, note: string) => void;
  onLogCall: (input: LogCallInput) => void;
  readOnly: boolean;
}

export function EscalationManager({
  escalations,
  callAttempts,
  workers,
  onAdvance,
  onResolve,
  onLogCall,
  readOnly,
}: EscalationManagerProps) {
  const [statusFilter, setStatusFilter] = useState<(typeof STATUS_FILTERS)[number]>('OPEN');
  const [activeEscalation, setActiveEscalation] = useState<Escalation | null>(null);
  const [note, setNote] = useState('');
  const [callModalOpen, setCallModalOpen] = useState(false);
  const [callWorkerId, setCallWorkerId] = useState('');
  const [callMethod, setCallMethod] = useState<CallAttempt['method']>('Phone Call');
  const [callOutcome, setCallOutcome] = useState<CallAttempt['outcome']>('No Answer');
  const [callNotes, setCallNotes] = useState('');

  const filtered = useMemo(() => {
    const rows =
      statusFilter === 'ALL'
        ? escalations
        : statusFilter === 'OPEN'
          ? escalations.filter((e) => e.status !== 'Resolved')
          : escalations.filter((e) => e.status === statusFilter);

    return [...rows].sort(
      (a, b) => b.daysOverdue - a.daysOverdue || b.level - a.level || b.triggeredDate.localeCompare(a.triggeredDate),
    );
  }, [escalations, statusFilter]);

  const stats = useMemo(() => {
    const open = escalations.filter((e) => e.status !== 'Resolved');
    return {
      open: open.length,
      overdue: open.filter((e) => e.status === 'Overdue').length,
      critical: open.filter((e) => e.level >= 4).length,
      resolved: escalations.filter((e) => e.status === 'Resolved').length,
    };
  }, [escalations]);

  const callsByWorker = useMemo(() => {
    const map = new Map<string, CallAttempt[]>();
    for (const call of callAttempts) {
      const bucket = map.get(call.workerId);
      if (bucket) bucket.push(call);
      else map.set(call.workerId, [call]);
    }
    return map;
  }, [callAttempts]);

  const recentCalls = useMemo(
    () => [...callAttempts].sort((a, b) => b.attemptDate.localeCompare(a.attemptDate)).slice(0, 8),
    [callAttempts],
  );

  const workerById = useMemo(() => new Map(workers.map((w) => [w.id, w])), [workers]);

  const openCallModal = () => {
    setCallWorkerId(workers[0]?.id ?? '');
    setCallMethod('Phone Call');
    setCallOutcome('No Answer');
    setCallNotes('');
    setCallModalOpen(true);
  };

  const submitCall = (event: React.FormEvent) => {
    event.preventDefault();
    if (!callWorkerId) return;
    onLogCall({
      workerId: callWorkerId,
      method: callMethod,
      outcome: callOutcome,
      notes: callNotes.trim(),
    });
    setCallModalOpen(false);
  };

  const columns: Column<Escalation>[] = useMemo(
    () => [
      {
        id: 'worker',
        header: 'Worker & contractor',
        sortValue: (e) => e.workerName,
        cell: (escalation) => {
          const attempts = callsByWorker.get(escalation.workerId)?.length ?? 0;
          return (
            <div className="min-w-0">
              <span className="block truncate text-sm font-semibold text-ink">
                {escalation.workerName}
              </span>
              <span className="block truncate text-2xs text-ink-muted">
                {escalation.contractorName}
              </span>
              {attempts > 0 && (
                <span className="mt-0.5 inline-flex items-center gap-1 text-2xs text-ink-muted">
                  <PhoneCall className="size-3" aria-hidden />
                  {attempts} contact attempt{attempts === 1 ? '' : 's'}
                </span>
              )}
            </div>
          );
        },
      },
      {
        id: 'stage',
        header: 'Stage',
        sortValue: (e) => e.level,
        cell: (escalation) => (
          <div className="space-y-1">
            <Badge tone={escalation.level >= 4 ? 'danger' : escalation.level === 3 ? 'warn' : 'info'}>
              Stage {escalation.level}
            </Badge>
            <span className="block text-2xs text-ink-muted">{escalation.levelName}</span>
          </div>
        ),
      },
      {
        id: 'reason',
        header: 'Trigger',
        hideBelow: 'lg',
        cell: (escalation) => (
          <p className="max-w-sm text-xs text-ink-soft">{escalation.reason}</p>
        ),
      },
      {
        id: 'assigned',
        header: 'Assigned to',
        hideBelow: 'xl',
        sortValue: (e) => e.assignedTo,
        cell: (escalation) => (
          <div>
            <span className="block text-xs font-medium text-ink-soft">{escalation.assignedTo}</span>
            <span className="block text-2xs text-ink-muted">
              Due {formatDate(escalation.dueDate)}
            </span>
          </div>
        ),
      },
      {
        id: 'status',
        header: 'Status',
        sortValue: (e) => e.daysOverdue,
        cell: (escalation) => (
          <div className="space-y-1">
            <StatusBadge status={escalation.status} />
            {escalation.daysOverdue > 0 ? (
              <span className="block text-2xs font-semibold text-danger-600">
                {escalation.daysOverdue}d overdue
              </span>
            ) : (
              <span className="block text-2xs text-ink-muted">
                {escalation.status === 'Resolved'
                  ? escalation.resolvedDate
                    ? formatDate(escalation.resolvedDate)
                    : ''
                  : formatRelativeDay(escalation.dueDate)}
              </span>
            )}
          </div>
        ),
      },
      {
        id: 'actions',
        header: 'Actions',
        align: 'right',
        srOnlyHeader: true,
        width: '8rem',
        cell: (escalation) =>
          escalation.status === 'Resolved' ? (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-ok-700">
              <CheckCircle2 className="size-3.5" aria-hidden />
              Closed
            </span>
          ) : (
            <Button
              size="sm"
              variant="secondary"
              disabled={readOnly}
              onClick={() => {
                setActiveEscalation(escalation);
                setNote('');
              }}
            >
              Manage
            </Button>
          ),
      },
    ],
    [callsByWorker, readOnly],
  );

  return (
    <PageBody>
      <PageHeader
        eyebrow={<>Escalation protocol</>}
        title="Non-response escalation"
        description="Five-stage workflow for workers missing mandatory medical reviews, from nurse call through to gate-pass suspension."
        actions={
          <Button variant="primary" icon={<PhoneCall />} onClick={openCallModal} disabled={readOnly}>
            Log contact attempt
          </Button>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Open escalations"
          value={stats.open}
          icon={<ShieldAlert />}
          tone={stats.open > 0 ? 'warn' : 'ok'}
          hint="Awaiting response or resolution"
        />
        <StatCard
          label="Past SLA"
          value={stats.overdue}
          icon={<TriangleAlert />}
          tone={stats.overdue > 0 ? 'danger' : 'ok'}
          hint="Response deadline missed"
        />
        <StatCard
          label="At stage 4+"
          value={stats.critical}
          icon={<Building2 />}
          tone={stats.critical > 0 ? 'danger' : 'ok'}
          hint="Escalated beyond contractor HSE"
        />
        <StatCard
          label="Resolved"
          value={stats.resolved}
          icon={<CheckCircle2 />}
          tone="ok"
          hint="Closed after clinical review"
        />
      </div>

      {/* ---- Stage ladder ---- */}
      <Card>
        <CardHeader
          title="Escalation ladder & response SLA"
          description="Each stage must be actioned within its service level before it escalates automatically"
        />
        <CardBody>
          <ol className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-5">
            {ESCALATION_STAGES.map((stage, index) => {
              const Icon = STAGE_ICONS[index];
              const activeCount = escalations.filter(
                (e) => e.status !== 'Resolved' && e.level === stage.level,
              ).length;

              return (
                <li
                  key={stage.level}
                  className={cn('rounded-card border p-3.5', STAGE_TONE[index])}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-2xs font-bold tracking-wide uppercase">
                      Stage {stage.level}
                    </span>
                    <span className="rounded bg-surface/70 px-1.5 py-0.5 font-mono text-2xs font-semibold">
                      SLA {stage.slaDays}d
                    </span>
                  </div>
                  <div className="mt-2 flex items-start gap-2">
                    <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
                    <span className="text-xs leading-tight font-semibold">{stage.name}</span>
                  </div>
                  {activeCount > 0 && (
                    <p className="mt-2 border-t border-current/15 pt-2 text-2xs font-semibold">
                      {activeCount} case{activeCount === 1 ? '' : 's'} here now
                    </p>
                  )}
                </li>
              );
            })}
          </ol>
        </CardBody>
      </Card>

      {/* ---- Escalation records ---- */}
      <Card className="overflow-hidden">
        <CardHeader
          title="Escalation records"
          description="Ordered by time past SLA, then by stage"
          actions={
            <div
              className="flex flex-wrap gap-1"
              role="group"
              aria-label="Filter escalations by status"
            >
              {STATUS_FILTERS.map((status) => (
                <button
                  key={status}
                  type="button"
                  aria-pressed={statusFilter === status}
                  onClick={() => setStatusFilter(status)}
                  className={cn(
                    'rounded-control px-2.5 py-1.5 text-2xs font-semibold transition-colors',
                    statusFilter === status
                      ? 'bg-ink text-ink-invert'
                      : 'bg-surface-sunken text-ink-muted hover:bg-canvas hover:text-ink',
                  )}
                >
                  {status === 'ALL' ? 'All' : status === 'OPEN' ? 'Open' : status}
                </button>
              ))}
            </div>
          }
        />
        <DataTable
          rows={filtered}
          columns={columns}
          rowKey={(escalation) => escalation.id}
          caption="Escalation records"
          pageSize={15}
          totalLabel={(count) => `${count} escalation${count === 1 ? '' : 's'}`}
          rowClassName={(escalation) =>
            escalation.status === 'Overdue' ? 'border-l-2 border-l-danger-500' : undefined
          }
          empty={
            <EmptyState
              icon={<ShieldCheck />}
              tone="ok"
              title={
                statusFilter === 'ALL'
                  ? 'No escalations on record'
                  : `No ${statusFilter === 'OPEN' ? 'open' : statusFilter.toLowerCase()} escalations`
              }
              description="Escalations are raised automatically when a worker misses a mandatory medical review."
            />
          }
        />
      </Card>

      {/* ---- Recent contact attempts (the prop existed but was never rendered) ---- */}
      <Card>
        <CardHeader
          icon={<PhoneCall />}
          title="Recent contact attempts"
          description="Calls, messages and site notices issued to non-responsive personnel"
        />
        <CardBody>
          {recentCalls.length === 0 ? (
            <EmptyState
              icon={<PhoneCall />}
              title="No contact attempts logged"
              description="Log an attempt as soon as a worker is contacted about a missed review."
              action={
                <Button variant="primary" size="sm" onClick={openCallModal} disabled={readOnly}>
                  Log the first attempt
                </Button>
              }
            />
          ) : (
            <ul className="grid grid-cols-1 gap-2 md:grid-cols-2">
              {recentCalls.map((call) => (
                <li
                  key={call.id}
                  className="flex items-start gap-3 rounded-control border border-line bg-surface-sunken/40 p-3"
                >
                  <span
                    className="grid size-7 shrink-0 place-items-center rounded-full bg-surface font-mono text-2xs font-semibold text-ink-soft"
                    aria-hidden
                  >
                    {call.attemptNumber}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="truncate text-xs font-semibold text-ink">
                        {workerById.get(call.workerId)?.fullName ?? call.workerId}
                      </span>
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
                    <p className="mt-0.5 truncate text-2xs text-ink-muted">
                      {call.method} · {formatDate(call.attemptDate)} · {call.attemptedBy}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardBody>
      </Card>

      {/* ---- Manage escalation ---- */}
      <Modal
        open={Boolean(activeEscalation)}
        onClose={() => setActiveEscalation(null)}
        size="sm"
        title={activeEscalation ? `Manage: ${activeEscalation.workerName}` : ''}
        description={
          activeEscalation
            ? `Currently stage ${activeEscalation.level} — ${activeEscalation.levelName}`
            : undefined
        }
        footer={
          <>
            <Button variant="secondary" onClick={() => setActiveEscalation(null)}>
              Cancel
            </Button>
            {/* The old dialog offered "Advance / Resolve" but only ever resolved,
                so the five-stage ladder could never actually be climbed. */}
            {activeEscalation && activeEscalation.level < 5 && (
              <Button
                variant="danger"
                icon={<ArrowUpRight />}
                onClick={() => {
                  onAdvance(activeEscalation.id, note.trim());
                  setActiveEscalation(null);
                  setNote('');
                }}
              >
                Escalate to stage {activeEscalation.level + 1}
              </Button>
            )}
            <Button
              variant="success"
              icon={<CheckCircle2 />}
              onClick={() => {
                if (!activeEscalation) return;
                onResolve(activeEscalation.id, note.trim());
                setActiveEscalation(null);
                setNote('');
              }}
            >
              Mark resolved
            </Button>
          </>
        }
      >
        {activeEscalation && (
          <div className="space-y-4">
            <Alert tone={activeEscalation.daysOverdue > 0 ? 'danger' : 'info'} title="Trigger">
              {activeEscalation.reason}
              <p className="mt-1 opacity-80">
                Raised {formatDate(activeEscalation.triggeredDate)} · due{' '}
                {formatDate(activeEscalation.dueDate)}
                {activeEscalation.daysOverdue > 0 &&
                  ` · ${activeEscalation.daysOverdue} day(s) past SLA`}
              </p>
            </Alert>

            {(callsByWorker.get(activeEscalation.workerId)?.length ?? 0) > 0 && (
              <div>
                <h3 className="mb-1.5 text-xs font-semibold tracking-wide text-ink-muted uppercase">
                  Contact attempts so far
                </h3>
                <ul className="space-y-1">
                  {callsByWorker
                    .get(activeEscalation.workerId)!
                    .slice(0, 4)
                    .map((call) => (
                      <li key={call.id} className="text-2xs text-ink-soft">
                        #{call.attemptNumber} · {call.method} · {call.outcome} ·{' '}
                        {formatDate(call.attemptDate)}
                      </li>
                    ))}
                </ul>
              </div>
            )}

            <Field
              label="Resolution / escalation note"
              hint="Recorded in the tamper-evident audit chain."
            >
              {(props) => (
                <Textarea
                  {...props}
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  placeholder="e.g. Worker attended clinic and was re-cleared for duty."
                  data-autofocus
                />
              )}
            </Field>
          </div>
        )}
      </Modal>

      {/* ---- Log contact attempt ---- */}
      <Modal
        open={callModalOpen}
        onClose={() => setCallModalOpen(false)}
        size="sm"
        title="Log contact attempt"
        description="Attempt number is derived automatically from this worker's history."
        footer={
          <>
            <Button variant="secondary" onClick={() => setCallModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" form="log-call-form">
              Log attempt
            </Button>
          </>
        }
      >
        <form id="log-call-form" onSubmit={submitCall} className="space-y-4">
          {workers.length === 0 ? (
            <Alert tone="warn" title="No workers in the register" />
          ) : (
            <>
              <Field label="Worker" required>
                {(props) => (
                  <Select
                    {...props}
                    value={callWorkerId}
                    onChange={(event) => setCallWorkerId(event.target.value)}
                    data-autofocus
                  >
                    {workers.map((worker) => (
                      <option key={worker.id} value={worker.id}>
                        {worker.fullName} — {worker.workerId}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>

              {callWorkerId && (
                <p className="text-2xs text-ink-muted">
                  This will be attempt #
                  {(callsByWorker.get(callWorkerId)?.length ?? 0) + 1} for this worker.
                </p>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field label="Method">
                  {(props) => (
                    <Select
                      {...props}
                      value={callMethod}
                      onChange={(event) =>
                        setCallMethod(event.target.value as CallAttempt['method'])
                      }
                    >
                      <option value="Phone Call">Phone call</option>
                      <option value="SMS">SMS</option>
                      <option value="WhatsApp">WhatsApp</option>
                      <option value="In-person Clinic Notice">In-person clinic notice</option>
                      <option value="HSE Notice">Official HSE notice</option>
                    </Select>
                  )}
                </Field>

                <Field label="Outcome">
                  {(props) => (
                    <Select
                      {...props}
                      value={callOutcome}
                      onChange={(event) =>
                        setCallOutcome(event.target.value as CallAttempt['outcome'])
                      }
                    >
                      <option value="Answered - Confirmed">Answered — confirmed</option>
                      <option value="No Answer">No answer</option>
                      <option value="Wrong Number">Wrong number</option>
                      <option value="Refused">Refused</option>
                      <option value="Escalated">Escalated</option>
                    </Select>
                  )}
                </Field>
              </div>

              <Field label="Notes">
                {(props) => (
                  <Textarea
                    {...props}
                    value={callNotes}
                    onChange={(event) => setCallNotes(event.target.value)}
                    placeholder="What was said, what was agreed, next step…"
                    rows={2}
                  />
                )}
              </Field>
            </>
          )}
        </form>
      </Modal>
    </PageBody>
  );
}
