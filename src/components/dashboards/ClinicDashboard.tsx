import { useMemo } from 'react';
import { AlertCircle, CalendarClock, CheckCircle2, HeartPulse, PlusCircle, Stethoscope } from 'lucide-react';
import type { ClinicVisit, Worker } from '../../types';
import { flagVitals, hasCriticalVitals, initials } from '../../lib/clinical';
import { daysOverdue, formatDate, isDueWithin, isOverdue, today } from '../../lib/dates';
import { Card, CardBody, CardHeader } from '../ui/Card';
import { Badge, FitnessBadge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { StatCard } from '../ui/Stat';
import { Alert, EmptyState } from '../ui/Feedback';
import { DataTable, type Column } from '../ui/DataTable';
import { PageBody, PageHeader } from '../layout/PageHeader';
import { VitalChip } from '../clinic/VitalChip';

export interface ClinicDashboardProps {
  workers: Worker[];
  clinicVisits: ClinicVisit[];
  onOpenVisitModal: (worker?: Worker) => void;
  onSelectWorker: (worker: Worker) => void;
  readOnly: boolean;
}

export function ClinicDashboard({
  workers,
  clinicVisits,
  onOpenVisitModal,
  onSelectWorker,
  readOnly,
}: ClinicDashboardProps) {
  const now = today();

  const queues = useMemo(() => {
    const overdue = workers
      .filter((w) => isOverdue(w.nextFollowUpDate, now))
      .sort((a, b) => daysOverdue(b.nextFollowUpDate, now) - daysOverdue(a.nextFollowUpDate, now));

    const dueSoon = workers
      .filter((w) => isDueWithin(w.nextFollowUpDate, 7, now))
      .sort((a, b) => a.nextFollowUpDate.localeCompare(b.nextFollowUpDate));

    // The old banner promised "Systolic ≥150 or Glucose ≥180" while the filter
    // behind it also matched diastolic ≥95 and SpO₂ ≤94. Both now come from the
    // same clinical thresholds.
    const criticalVitals = workers.filter((w) => hasCriticalVitals(w.recentVitals));

    return { overdue, dueSoon, criticalVitals };
  }, [now, workers]);

  const visitsThisWeek = useMemo(() => {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - 7);
    const cutoffIso = cutoff.toISOString().slice(0, 10);
    return clinicVisits.filter((v) => v.visitDate >= cutoffIso).length;
  }, [clinicVisits]);

  const sortedVisits = useMemo(
    () => [...clinicVisits].sort((a, b) => b.visitDate.localeCompare(a.visitDate)),
    [clinicVisits],
  );

  const workerById = useMemo(() => new Map(workers.map((w) => [w.id, w])), [workers]);

  const visitColumns: Column<ClinicVisit>[] = useMemo(
    () => [
      {
        id: 'date',
        header: 'Visit date',
        sortValue: (visit) => visit.visitDate,
        width: '11rem',
        cell: (visit) => (
          <div>
            <span className="block font-medium text-ink">{formatDate(visit.visitDate)}</span>
            <span className="block text-2xs text-ink-muted">{visit.visitReason}</span>
          </div>
        ),
      },
      {
        id: 'worker',
        header: 'Worker',
        sortValue: (visit) => workerById.get(visit.workerId)?.fullName ?? visit.workerId,
        cell: (visit) => {
          const worker = workerById.get(visit.workerId);
          return (
            <div className="min-w-0">
              <span className="block truncate font-semibold text-ink">
                {worker?.fullName ?? visit.workerId}
              </span>
              <span className="block truncate text-2xs text-ink-muted">
                {worker?.contractorName ?? 'Unlinked record'}
              </span>
            </div>
          );
        },
      },
      {
        id: 'vitals',
        header: 'Vitals',
        hideBelow: 'lg',
        cell: (visit) => (
          <div className="flex flex-wrap gap-1">
            <VitalChip vitalKey="bpSystolic" value={visit.vitals.bpSystolic} label="BP" secondary={visit.vitals.bpDiastolic} />
            {visit.vitals.bloodGlucose !== undefined && (
              <VitalChip vitalKey="bloodGlucose" value={visit.vitals.bloodGlucose} label="Glu" />
            )}
            <VitalChip vitalKey="spo2" value={visit.vitals.spo2} label="SpO₂" />
          </div>
        ),
      },
      {
        id: 'fitness',
        header: 'Outcome',
        sortValue: (visit) => visit.fitnessAssigned,
        cell: (visit) => <FitnessBadge status={visit.fitnessAssigned} />,
      },
      {
        id: 'physician',
        header: 'Physician',
        hideBelow: 'xl',
        sortValue: (visit) => visit.physicianName,
        cell: (visit) => <span className="text-xs text-ink-muted">{visit.physicianName}</span>,
      },
    ],
    [workerById],
  );

  return (
    <PageBody>
      <PageHeader
        eyebrow={<>Occupational health clinic</>}
        title="Clinic & vital signs"
        description="Record encounters, monitor chronic disease control, and issue fitness-to-work decisions."
        actions={
          <Button
            variant="primary"
            icon={<PlusCircle />}
            onClick={() => onOpenVisitModal()}
            disabled={readOnly}
            title={readOnly ? 'Your current persona has read-only access' : undefined}
          >
            Record clinic visit
          </Button>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Overdue reviews"
          value={queues.overdue.length}
          icon={<CalendarClock />}
          tone={queues.overdue.length > 0 ? 'danger' : 'ok'}
          hint="Past their scheduled follow-up date"
        />
        <StatCard
          label="Due within 7 days"
          value={queues.dueSoon.length}
          icon={<CalendarClock />}
          tone="warn"
          hint="Book before they fall overdue"
        />
        <StatCard
          label="Critical vitals"
          value={queues.criticalVitals.length}
          icon={<HeartPulse />}
          tone={queues.criticalVitals.length > 0 ? 'danger' : 'ok'}
          hint="Last reading crossed a critical threshold"
        />
        <StatCard
          label="Visits this week"
          value={visitsThisWeek}
          icon={<Stethoscope />}
          tone="brand"
          hint={`${clinicVisits.length} encounters on record`}
        />
      </div>

      {queues.criticalVitals.length > 0 && (
        <Alert
          tone="danger"
          icon={<AlertCircle />}
          title={`${queues.criticalVitals.length} worker${queues.criticalVitals.length === 1 ? '' : 's'} recorded critical vital signs`}
        >
          <div className="mt-2 flex flex-wrap gap-2">
            {queues.criticalVitals.map((worker) => {
              const worst = flagVitals(worker.recentVitals).find((f) => f.severity === 'critical');
              return (
                <button
                  key={worker.id}
                  type="button"
                  onClick={() => onSelectWorker(worker)}
                  className="flex items-center gap-2 rounded-control border border-danger-200 bg-surface px-2.5 py-1.5 text-xs font-medium text-danger-700 transition-colors hover:bg-danger-50"
                >
                  <span className="font-semibold">{worker.fullName}</span>
                  {worst && (
                    <span className="font-mono text-2xs opacity-80">
                      {worst.label} {worst.value} {worst.unit}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </Alert>
      )}

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        {/* ---- Follow-up queue ---- */}
        <Card className="flex flex-col">
          <CardHeader
            icon={<CalendarClock />}
            title="Follow-up queue"
            description="Overdue first, then due within seven days"
            actions={
              queues.overdue.length > 0 ? (
                <Badge tone="danger" size="md">
                  {queues.overdue.length} overdue
                </Badge>
              ) : undefined
            }
          />
          <CardBody className="flex-1">
            {queues.overdue.length === 0 && queues.dueSoon.length === 0 ? (
              <EmptyState
                icon={<CheckCircle2 />}
                tone="ok"
                title="All reviews are current"
                description="No worker is overdue and none falls due in the next seven days."
              />
            ) : (
              <ul className="scrollbar-slim max-h-[26rem] space-y-2 overflow-y-auto pr-1">
                {[...queues.overdue, ...queues.dueSoon].map((worker) => {
                  const overdueDays = daysOverdue(worker.nextFollowUpDate, now);
                  const late = overdueDays > 0;
                  return (
                    <li
                      key={worker.id}
                      className={`flex items-center gap-3 rounded-control border p-2.5 transition-colors ${
                        late
                          ? 'border-danger-200 bg-danger-50/50'
                          : 'border-warn-200 bg-warn-50/40'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => onSelectWorker(worker)}
                        className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                      >
                        <span
                          className="grid size-8 shrink-0 place-items-center rounded-control bg-surface font-mono text-2xs font-semibold text-ink-soft"
                          aria-hidden
                        >
                          {initials(worker.fullName)}
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate text-xs font-semibold text-ink">
                            {worker.fullName}
                          </span>
                          <span className="block truncate text-2xs text-ink-muted">
                            {worker.tradeJobTitle}
                          </span>
                          <span
                            className={`mt-0.5 block text-2xs font-semibold ${late ? 'text-danger-600' : 'text-warn-700'}`}
                          >
                            {late
                              ? `${overdueDays} day${overdueDays === 1 ? '' : 's'} overdue`
                              : `Due ${formatDate(worker.nextFollowUpDate)}`}
                          </span>
                        </span>
                      </button>

                      <Button
                        size="sm"
                        variant={late ? 'danger' : 'secondary'}
                        onClick={() => onOpenVisitModal(worker)}
                        disabled={readOnly}
                      >
                        Log visit
                      </Button>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardBody>
        </Card>

        {/* ---- Visit history ---- */}
        <Card className="xl:col-span-2">
          <CardHeader
            icon={<Stethoscope />}
            title="Clinic visit history"
            description="Longitudinal encounters signed off by site physicians"
          />
          <DataTable
            rows={sortedVisits}
            columns={visitColumns}
            rowKey={(visit) => visit.id}
            onRowActivate={(visit) => {
              const worker = workerById.get(visit.workerId);
              if (worker) onSelectWorker(worker);
            }}
            caption="Clinic visits, most recent first"
            pageSize={10}
            totalLabel={(count) => `${count} clinic visit${count === 1 ? '' : 's'}`}
            empty={
              <EmptyState
                icon={<Stethoscope />}
                title="No clinic visits recorded"
                description="Encounters appear here as soon as the first visit is logged."
                action={
                  <Button
                    variant="primary"
                    size="sm"
                    icon={<PlusCircle />}
                    onClick={() => onOpenVisitModal()}
                    disabled={readOnly}
                  >
                    Record the first visit
                  </Button>
                }
              />
            }
          />
        </Card>
      </div>
    </PageBody>
  );
}
