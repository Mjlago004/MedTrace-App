import { useMemo } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CheckCircle2,
  ChevronRight,
  Mail,
  Phone,
  ShieldCheck,
} from 'lucide-react';
import type { Contractor, Escalation, TabKey, Worker } from '../../types';
import { formatPercent } from '../../lib/utils';
import { formatDate, isOverdue } from '../../lib/dates';
import { Card, CardBody, CardFooter, CardHeader } from '../ui/Card';
import { Badge, StatusBadge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { EmptyState } from '../ui/Feedback';
import { PageBody, PageHeader } from '../layout/PageHeader';

export interface ContractorDashboardProps {
  contractors: Contractor[];
  workers: Worker[];
  escalations: Escalation[];
  selectedContractorId: string;
  onSelectContractor: (id: string) => void;
  onSelectWorker: (worker: Worker) => void;
  onNavigate: (tab: TabKey) => void;
}

export function ContractorDashboard({
  contractors,
  workers,
  escalations,
  selectedContractorId,
  onSelectContractor,
  onSelectWorker,
  onNavigate,
}: ContractorDashboardProps) {
  const scoped = useMemo(
    () =>
      selectedContractorId === 'ALL'
        ? contractors
        : contractors.filter((c) => c.id === selectedContractorId),
    [contractors, selectedContractorId],
  );

  const stats = useMemo(() => {
    // Escalations were previously matched to contractors with
    // `escalation.contractorName.includes(contractor.name)` — a substring test
    // that also counted resolved records. They now join on contractorId.
    const byContractor = new Map<
      string,
      { tracked: number; fit: number; restricted: number; unfit: number; openEscalations: number }
    >();

    for (const contractor of contractors) {
      byContractor.set(contractor.id, {
        tracked: 0,
        fit: 0,
        restricted: 0,
        unfit: 0,
        openEscalations: 0,
      });
    }

    for (const worker of workers) {
      const entry = byContractor.get(worker.contractorId);
      if (!entry) continue;
      entry.tracked += 1;
      if (worker.fitnessStatus === 'Fit') entry.fit += 1;
      if (worker.fitnessStatus === 'Fit with Restrictions' || worker.fitnessStatus === 'Fit with Precautions')
        entry.restricted += 1;
      if (worker.fitnessStatus === 'Temporarily Unfit' || worker.fitnessStatus === 'Not Cleared')
        entry.unfit += 1;
    }

    for (const escalation of escalations) {
      if (escalation.status === 'Resolved') continue;
      const entry = byContractor.get(escalation.contractorId);
      if (entry) entry.openEscalations += 1;
    }

    return byContractor;
  }, [contractors, escalations, workers]);

  const scopedIds = useMemo(() => new Set(scoped.map((c) => c.id)), [scoped]);

  const openEscalations = useMemo(
    () =>
      escalations
        .filter((e) => e.status !== 'Resolved' && scopedIds.has(e.contractorId))
        .sort((a, b) => b.daysOverdue - a.daysOverdue || b.level - a.level),
    [escalations, scopedIds],
  );

  const restrictedWorkers = useMemo(
    () =>
      workers
        .filter((w) => scopedIds.has(w.contractorId) && w.restrictions.length > 0)
        .sort((a, b) => b.restrictions.length - a.restrictions.length),
    [scopedIds, workers],
  );

  const activeContractor =
    selectedContractorId === 'ALL' ? null : contractors.find((c) => c.id === selectedContractorId);

  return (
    <PageBody>
      <PageHeader
        eyebrow={<>Contractor compliance</>}
        title={activeContractor ? activeContractor.name : 'Contractor & subcontractor oversight'}
        description="Medical clearance rates, active site restrictions, and escalation response times by contractor."
        meta={
          activeContractor && (
            <>
              <Badge tone="neutral" size="md">
                {activeContractor.code}
              </Badge>
              <Badge tone="neutral" size="md" icon={<Building2 />}>
                {activeContractor.projectLocation}
              </Badge>
              <Badge tone="neutral" size="md" icon={<Mail />}>
                {activeContractor.contactEmail}
              </Badge>
              <Badge tone="neutral" size="md" icon={<Phone />}>
                {activeContractor.contactPhone}
              </Badge>
            </>
          )
        }
        actions={
          selectedContractorId !== 'ALL' && (
            <Button variant="secondary" onClick={() => onSelectContractor('ALL')}>
              View all contractors
            </Button>
          )
        }
      />

      {/* ---- Contractor cards ---- */}
      {scoped.length === 0 ? (
        <EmptyState title="No contractors configured" description="Add a contractor to begin tracking compliance." />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          {scoped.map((contractor) => {
            const entry = stats.get(contractor.id) ?? {
              tracked: 0,
              fit: 0,
              restricted: 0,
              unfit: 0,
              openEscalations: 0,
            };
            const complianceTone =
              contractor.complianceScore >= 90 ? 'ok' : contractor.complianceScore >= 80 ? 'warn' : 'danger';
            const selected = contractor.id === selectedContractorId;

            return (
              <Card
                key={contractor.id}
                className={`flex flex-col transition-shadow hover:shadow-raised ${selected ? 'ring-2 ring-brand-500/40' : ''}`}
              >
                <CardBody className="flex-1 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <Badge tone="neutral">{contractor.code}</Badge>
                      <h3 className="mt-1.5 truncate text-sm font-semibold text-ink" title={contractor.name}>
                        {contractor.name}
                      </h3>
                      <p className="mt-0.5 truncate text-2xs text-ink-muted">
                        {contractor.projectLocation}
                      </p>
                    </div>
                    <Badge tone={complianceTone} solid size="md">
                      {contractor.complianceScore.toFixed(1)}%
                    </Badge>
                  </div>

                  <div
                    className="h-1.5 w-full overflow-hidden rounded-full bg-surface-sunken"
                    role="progressbar"
                    aria-valuenow={Math.round(contractor.complianceScore)}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label={`${contractor.name} compliance score`}
                  >
                    <span
                      className={`block h-full rounded-full transition-[width] duration-500 ${
                        complianceTone === 'ok'
                          ? 'bg-ok-500'
                          : complianceTone === 'warn'
                            ? 'bg-warn-500'
                            : 'bg-danger-500'
                      }`}
                      style={{ width: `${contractor.complianceScore}%` }}
                    />
                  </div>

                  <dl className="space-y-1.5 text-xs">
                    <div className="flex items-center justify-between">
                      <dt className="text-ink-muted">Tracked in MedTrace</dt>
                      <dd className="font-semibold text-ink tabular-nums">{entry.tracked}</dd>
                    </div>
                    <div className="flex items-center justify-between">
                      <dt className="text-ink-muted">Fit, unrestricted</dt>
                      <dd className="font-semibold text-ok-700 tabular-nums">{entry.fit}</dd>
                    </div>
                    <div className="flex items-center justify-between">
                      <dt className="text-ink-muted">Restricted</dt>
                      <dd className="font-semibold text-warn-700 tabular-nums">{entry.restricted}</dd>
                    </div>
                    <div className="flex items-center justify-between">
                      <dt className="text-ink-muted">Unfit / not cleared</dt>
                      <dd className="font-semibold text-danger-700 tabular-nums">{entry.unfit}</dd>
                    </div>
                  </dl>

                  {/* The card previously showed the contractor's declared
                      headcount next to MedTrace's tracked count without
                      reconciling them. */}
                  {entry.tracked < contractor.totalWorkers && (
                    <p className="rounded-control border border-warn-200 bg-warn-50 px-2 py-1.5 text-2xs text-warn-700">
                      {contractor.totalWorkers - entry.tracked} of {contractor.totalWorkers} declared
                      personnel not yet in the register.
                    </p>
                  )}
                </CardBody>

                <CardFooter>
                  <span className="truncate text-2xs text-ink-muted" title={contractor.hseManagerName}>
                    HSE: {contractor.hseManagerName}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {entry.openEscalations > 0 && (
                      <Badge tone="danger" icon={<AlertTriangle />}>
                        {entry.openEscalations}
                      </Badge>
                    )}
                    {!selected && (
                      <Button
                        variant="ghost"
                        size="sm"
                        iconRight={<ChevronRight />}
                        onClick={() => onSelectContractor(contractor.id)}
                      >
                        Focus
                      </Button>
                    )}
                  </div>
                </CardFooter>
              </Card>
            );
          })}
        </div>
      )}

      {/* ---- Action queues ---- */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <Card className="flex flex-col">
          <CardHeader
            icon={<AlertTriangle />}
            title="Open escalation responses"
            description={
              activeContractor
                ? `Awaiting response from ${activeContractor.name}`
                : 'Awaiting contractor HSE confirmation across all companies'
            }
            actions={
              <Button
                variant="ghost"
                size="sm"
                iconRight={<ArrowRight />}
                onClick={() => onNavigate('escalations')}
              >
                Protocol
              </Button>
            }
          />
          <CardBody className="flex-1">
            {openEscalations.length === 0 ? (
              <EmptyState
                icon={<CheckCircle2 />}
                tone="ok"
                title="No open escalations"
                description="Every escalation in scope has been resolved."
              />
            ) : (
              <ul className="scrollbar-slim max-h-96 space-y-2 overflow-y-auto pr-1">
                {openEscalations.map((escalation) => (
                  <li
                    key={escalation.id}
                    className="rounded-control border border-line bg-surface-sunken/50 p-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-sm font-semibold text-ink">
                            {escalation.workerName}
                          </span>
                          <Badge tone={escalation.level >= 4 ? 'danger' : 'warn'}>
                            Stage {escalation.level}
                          </Badge>
                          <StatusBadge status={escalation.status} />
                        </div>
                        <p className="mt-1 text-xs text-ink-soft">{escalation.reason}</p>
                        <p className="mt-1 text-2xs text-ink-muted">
                          Assigned to{' '}
                          <span className="font-medium text-ink-soft">{escalation.assignedTo}</span>{' '}
                          · due {formatDate(escalation.dueDate)}
                        </p>
                      </div>

                      <div className="shrink-0 text-right">
                        {escalation.daysOverdue > 0 ? (
                          <span className="block text-xs font-semibold text-danger-600">
                            {escalation.daysOverdue}d overdue
                          </span>
                        ) : (
                          <span className="block text-xs text-ink-muted">On time</span>
                        )}
                        <Button
                          size="sm"
                          variant="secondary"
                          className="mt-1.5"
                          onClick={() => onNavigate('escalations')}
                        >
                          Manage
                        </Button>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>

        <Card className="flex flex-col">
          <CardHeader
            icon={<ShieldCheck />}
            title="Gate pass restriction directives"
            description="Medical restrictions that site turnstiles and supervisors must enforce"
            actions={
              <Button
                variant="ghost"
                size="sm"
                iconRight={<ArrowRight />}
                onClick={() => onNavigate('workers')}
              >
                Register
              </Button>
            }
          />
          <CardBody className="flex-1">
            {restrictedWorkers.length === 0 ? (
              <EmptyState
                icon={<CheckCircle2 />}
                tone="ok"
                title="No active restrictions"
                description="Every worker in scope is cleared for unrestricted duty."
              />
            ) : (
              <ul className="scrollbar-slim max-h-96 space-y-2 overflow-y-auto pr-1">
                {restrictedWorkers.map((worker) => (
                  <li key={worker.id}>
                    <button
                      type="button"
                      onClick={() => onSelectWorker(worker)}
                      className="flex w-full items-start gap-3 rounded-control border border-warn-200 bg-warn-50/40 p-3 text-left transition-colors hover:bg-warn-50"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-xs font-semibold text-ink">
                          {worker.fullName}
                        </span>
                        <span className="block truncate text-2xs text-ink-muted">
                          {worker.tradeJobTitle} · {worker.siteLocation}
                        </span>
                        <span className="mt-1.5 flex flex-wrap gap-1">
                          {worker.restrictions.map((restriction) => (
                            <Badge key={restriction} tone="warn">
                              {restriction}
                            </Badge>
                          ))}
                        </span>
                        {isOverdue(worker.nextFollowUpDate) && (
                          <span className="mt-1 block text-2xs font-semibold text-danger-600">
                            Review overdue since {formatDate(worker.nextFollowUpDate)}
                          </span>
                        )}
                      </span>
                      <ChevronRight className="mt-0.5 size-4 shrink-0 text-ink-faint" aria-hidden />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
          {restrictedWorkers.length > 0 && (
            <CardFooter>
              <span className="text-2xs text-ink-muted">
                {restrictedWorkers.length} worker{restrictedWorkers.length === 1 ? '' : 's'} under
                restriction ·{' '}
                {formatPercent(
                  restrictedWorkers.length,
                  workers.filter((w) => scopedIds.has(w.contractorId)).length,
                )}{' '}
                of scoped workforce
              </span>
            </CardFooter>
          )}
        </Card>
      </div>
    </PageBody>
  );
}
