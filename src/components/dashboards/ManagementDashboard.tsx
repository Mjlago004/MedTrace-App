import React, { useMemo } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  HeartPulse,
  ShieldAlert,
  Users,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { Contractor, Escalation, FitnessStatus, TabKey, Worker } from '../../types';
import { countBy, formatPercent } from '../../lib/utils';
import { formatDate, isOverdue, today } from '../../lib/dates';
import { RISK_ORDER, initials, isRestrictedStatus } from '../../lib/clinical';
import { Card, CardBody, CardHeader } from '../ui/Card';
import { Badge, FitnessBadge, RiskBadge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { StatCard } from '../ui/Stat';
import { EmptyState } from '../ui/Feedback';
import { PageBody, PageHeader } from '../layout/PageHeader';

/** Chart colours resolve to the same tokens the badges use. */
const FITNESS_COLOR: Record<FitnessStatus, string> = {
  Fit: 'oklch(56% 0.13 165)',
  'Fit with Precautions': 'oklch(53% 0.17 265)',
  'Fit with Restrictions': 'oklch(66% 0.15 65)',
  'Temporarily Unfit': 'oklch(55% 0.21 25)',
  'Pending Review': 'oklch(52% 0.2 300)',
  'Not Cleared': 'oklch(55% 0.015 255)',
};

const AXIS_TICK = { fontSize: 11, fill: 'oklch(55% 0.015 255)' };

const TOOLTIP_STYLE: React.CSSProperties = {
  backgroundColor: 'oklch(21% 0.02 255)',
  border: 'none',
  borderRadius: '10px',
  color: '#fff',
  fontSize: '12px',
  padding: '8px 10px',
  boxShadow: '0 12px 32px -8px oklch(21% 0.02 255 / 0.3)',
};

export interface ManagementDashboardProps {
  workers: Worker[];
  contractors: Contractor[];
  escalations: Escalation[];
  onSelectWorker: (worker: Worker) => void;
  onNavigate: (tab: TabKey) => void;
}

export function ManagementDashboard({
  workers,
  contractors,
  escalations,
  onSelectWorker,
  onNavigate,
}: ManagementDashboardProps) {
  // All derivations memoised: the originals re-filtered the full workforce on
  // every keystroke anywhere in the tree.
  const metrics = useMemo(() => {
    const now = today();
    const critical = workers.filter((w) => w.medicalRiskCategory === 'Critical Risk').length;
    const high = workers.filter((w) => w.medicalRiskCategory === 'High Risk').length;
    const restricted = workers.filter((w) => isRestrictedStatus(w.fitnessStatus)).length;
    const overdueReviews = workers.filter((w) => isOverdue(w.nextFollowUpDate, now)).length;
    const openEscalations = escalations.filter((e) => e.status !== 'Resolved');
    const compliance = contractors.length
      ? contractors.reduce((sum, c) => sum + c.complianceScore, 0) / contractors.length
      : 0;

    return {
      total: workers.length,
      critical,
      high,
      elevated: critical + high,
      restricted,
      overdueReviews,
      openEscalations: openEscalations.length,
      overdueEscalations: openEscalations.filter((e) => e.status === 'Overdue').length,
      compliance,
    };
  }, [contractors, escalations, workers]);

  const conditionChartData = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const worker of workers) {
      for (const condition of worker.conditions) {
        counts[condition.conditionType] = (counts[condition.conditionType] ?? 0) + 1;
      }
    }
    return Object.entries(counts)
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count);
  }, [workers]);

  const fitnessChartData = useMemo(() => {
    const counts = countBy(workers, (w) => w.fitnessStatus);
    return (Object.keys(counts) as FitnessStatus[])
      .map((name) => ({ name, value: counts[name] }))
      .sort((a, b) => b.value - a.value);
  }, [workers]);

  const contractorChartData = useMemo(
    () =>
      contractors.map((contractor) => {
        const own = workers.filter((w) => w.contractorId === contractor.id);
        return {
          name: contractor.code,
          fullName: contractor.name,
          compliance: contractor.complianceScore,
          restricted: own.filter((w) => isRestrictedStatus(w.fitnessStatus)).length,
          tracked: own.length,
        };
      }),
    [contractors, workers],
  );

  const watchlist = useMemo(
    () =>
      workers
        .filter((w) => w.medicalRiskCategory === 'Critical Risk' || w.medicalRiskCategory === 'High Risk')
        .sort((a, b) => {
          const byRisk = RISK_ORDER[a.medicalRiskCategory] - RISK_ORDER[b.medicalRiskCategory];
          if (byRisk !== 0) return byRisk;
          return (a.nextFollowUpDate || '9999').localeCompare(b.nextFollowUpDate || '9999');
        }),
    [workers],
  );

  const totalDiagnoses = conditionChartData.reduce((sum, c) => sum + c.count, 0);

  return (
    <PageBody>
      <PageHeader
        eyebrow={
          <>
            <span className="relative flex size-1.5" aria-hidden>
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-ok-500 opacity-60" />
              <span className="relative inline-flex size-1.5 rounded-full bg-ok-500" />
            </span>
            Executive HSE control room
          </>
        }
        title="Occupational health command"
        description="Live fitness-to-work clearance, chronic disease exposure and escalation adherence across every contractor on site."
        actions={
          metrics.openEscalations > 0 ? (
            <Button
              variant={metrics.overdueEscalations > 0 ? 'danger' : 'primary'}
              icon={<ShieldAlert />}
              onClick={() => onNavigate('escalations')}
            >
              Review {metrics.openEscalations} open escalation
              {metrics.openEscalations === 1 ? '' : 's'}
            </Button>
          ) : (
            <Badge tone="ok" size="md" icon={<CheckCircle2 />}>
              No open escalations
            </Badge>
          )
        }
      />

      {/* ---- KPI row ---- */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Tracked workforce"
          value={metrics.total}
          icon={<Users />}
          tone="brand"
          hint={`Across ${contractors.length} tier-1 contractor${contractors.length === 1 ? '' : 's'}`}
          onActivate={() => onNavigate('workers')}
        />
        <StatCard
          label="Elevated risk cases"
          value={metrics.elevated}
          delta={metrics.critical > 0 ? `${metrics.critical} critical` : undefined}
          icon={<HeartPulse />}
          tone={metrics.critical > 0 ? 'danger' : 'warn'}
          hint="Require active clinical monitoring"
          progress={metrics.total ? (metrics.elevated / metrics.total) * 100 : 0}
          onActivate={() => onNavigate('clinic')}
        />
        <StatCard
          label="Restricted or unfit"
          value={metrics.restricted}
          delta={formatPercent(metrics.restricted, metrics.total)}
          icon={<ClipboardCheck />}
          tone="warn"
          hint="Work-restriction certificates in force"
          progress={metrics.total ? (metrics.restricted / metrics.total) * 100 : 0}
          onActivate={() => onNavigate('workers')}
        />
        <StatCard
          label="Contractor compliance"
          value={`${metrics.compliance.toFixed(1)}%`}
          delta={
            metrics.overdueReviews > 0 ? (
              <span className="text-danger-600">{metrics.overdueReviews} reviews overdue</span>
            ) : (
              <span className="text-ok-600">All reviews current</span>
            )
          }
          icon={<CheckCircle2 />}
          tone={metrics.compliance >= 90 ? 'ok' : 'warn'}
          hint="Mean medical clearance rate"
          progress={metrics.compliance}
          onActivate={() => onNavigate('contractor')}
        />
      </div>

      {/* ---- Prevalence + fitness mix ---- */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader
            icon={<Activity />}
            title="Chronic condition prevalence"
            description="Confirmed diagnoses by category across the tracked workforce"
            actions={
              <Badge tone="neutral" size="md">
                {totalDiagnoses} diagnos{totalDiagnoses === 1 ? 'is' : 'es'}
              </Badge>
            }
          />
          <CardBody>
            {conditionChartData.length === 0 ? (
              <EmptyState
                icon={<Activity />}
                title="No conditions recorded"
                description="Chronic condition data appears here once clinic visits or contractor registers are logged."
                tone="ok"
              />
            ) : (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={conditionChartData}
                    margin={{ top: 8, right: 8, left: -18, bottom: 44 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      vertical={false}
                      stroke="oklch(92% 0.006 255)"
                    />
                    <XAxis
                      dataKey="name"
                      tick={AXIS_TICK}
                      angle={-28}
                      textAnchor="end"
                      interval={0}
                      tickLine={false}
                      axisLine={false}
                    />
                    <YAxis
                      tick={AXIS_TICK}
                      allowDecimals={false}
                      tickLine={false}
                      axisLine={false}
                      width={44}
                    />
                    <Tooltip
                      contentStyle={TOOLTIP_STYLE}
                      cursor={{ fill: 'oklch(60% 0.18 255 / 0.06)' }}
                    />
                    <Bar
                      dataKey="count"
                      fill="oklch(53% 0.19 258)"
                      radius={[6, 6, 0, 0]}
                      name="Diagnosed personnel"
                      maxBarSize={52}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardBody>
        </Card>

        <Card className="flex flex-col">
          <CardHeader
            icon={<ClipboardCheck />}
            title="Fitness-to-work mix"
            description="Current operational clearance distribution"
          />
          <CardBody className="flex flex-1 flex-col justify-between">
            {fitnessChartData.length === 0 ? (
              <EmptyState title="No workers registered" description="Add or import personnel to see clearance levels." />
            ) : (
              <>
                <div className="h-48 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={fitnessChartData}
                        cx="50%"
                        cy="50%"
                        innerRadius={52}
                        outerRadius={78}
                        paddingAngle={3}
                        dataKey="value"
                        stroke="none"
                      >
                        {fitnessChartData.map((entry) => (
                          <Cell key={entry.name} fill={FITNESS_COLOR[entry.name] ?? '#94A3B8'} />
                        ))}
                      </Pie>
                      <Tooltip contentStyle={TOOLTIP_STYLE} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>

                <ul className="mt-3 space-y-1 border-t border-line pt-3">
                  {fitnessChartData.map((entry) => (
                    <li
                      key={entry.name}
                      className="flex items-center justify-between gap-2 rounded-control px-2 py-1 text-xs transition-colors hover:bg-surface-sunken"
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <span
                          className="size-2 shrink-0 rounded-full"
                          style={{ backgroundColor: FITNESS_COLOR[entry.name] ?? '#94A3B8' }}
                          aria-hidden
                        />
                        <span className="truncate text-ink-soft">{entry.name}</span>
                      </span>
                      <span className="font-semibold text-ink tabular-nums">{entry.value}</span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </CardBody>
        </Card>
      </div>

      {/* ---- Compliance + watchlist ---- */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <Card>
          <CardHeader
            title="Contractor compliance scorecard"
            description="Clearance rate against active restriction load"
            actions={
              <Button
                variant="ghost"
                size="sm"
                iconRight={<ArrowRight />}
                onClick={() => onNavigate('contractor')}
              >
                Directory
              </Button>
            }
          />
          <CardBody>
            {contractorChartData.length === 0 ? (
              <EmptyState title="No contractors configured" />
            ) : (
              <div className="h-60 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={contractorChartData} margin={{ top: 8, right: 8, left: -18, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="oklch(92% 0.006 255)" />
                    <XAxis dataKey="name" tick={AXIS_TICK} tickLine={false} axisLine={false} />
                    <YAxis
                      domain={[0, 100]}
                      tick={AXIS_TICK}
                      tickLine={false}
                      axisLine={false}
                      width={44}
                    />
                    <Tooltip
                      contentStyle={TOOLTIP_STYLE}
                      cursor={{ fill: 'oklch(60% 0.18 255 / 0.06)' }}
                      labelFormatter={(label: string) =>
                        contractorChartData.find((c) => c.name === label)?.fullName ?? label
                      }
                    />
                    <Legend wrapperStyle={{ fontSize: 11, paddingTop: 8 }} />
                    <Bar
                      dataKey="compliance"
                      fill="oklch(56% 0.13 165)"
                      radius={[5, 5, 0, 0]}
                      name="Compliance score (%)"
                      maxBarSize={38}
                    />
                    <Bar
                      dataKey="restricted"
                      fill="oklch(66% 0.15 65)"
                      radius={[5, 5, 0, 0]}
                      name="Restricted workers"
                      maxBarSize={38}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardBody>
        </Card>

        <Card className="flex flex-col">
          <CardHeader
            icon={<AlertTriangle />}
            title="Critical & high-risk watchlist"
            description="Ordered by risk, then by nearest review date"
            actions={
              <Button
                variant="ghost"
                size="sm"
                iconRight={<ArrowRight />}
                onClick={() => onNavigate('workers')}
              >
                All workers
              </Button>
            }
          />
          <CardBody className="flex-1">
            {watchlist.length === 0 ? (
              <EmptyState
                icon={<CheckCircle2 />}
                tone="ok"
                title="No elevated-risk personnel"
                description="Every tracked worker currently sits in the low or moderate risk band."
              />
            ) : (
              <>
                <ul className="scrollbar-slim max-h-72 space-y-2 overflow-y-auto pr-1">
                  {watchlist.slice(0, 8).map((worker) => {
                    const reviewOverdue = isOverdue(worker.nextFollowUpDate);
                    return (
                      <li key={worker.id}>
                        <button
                          type="button"
                          onClick={() => onSelectWorker(worker)}
                          className="flex w-full items-start gap-3 rounded-control border border-line bg-surface p-3 text-left transition-all duration-150 hover:border-line-strong hover:bg-surface-sunken"
                        >
                          <span
                            className="grid size-9 shrink-0 place-items-center rounded-control bg-surface-sunken font-mono text-xs font-semibold text-ink-soft"
                            aria-hidden
                          >
                            {initials(worker.fullName)}
                          </span>

                          <span className="min-w-0 flex-1">
                            <span className="flex flex-wrap items-center gap-1.5">
                              <span className="truncate text-sm font-semibold text-ink">
                                {worker.fullName}
                              </span>
                              <RiskBadge category={worker.medicalRiskCategory} />
                            </span>
                            <span className="mt-0.5 block truncate text-2xs text-ink-muted">
                              {worker.tradeJobTitle} · {worker.contractorName}
                            </span>
                            {worker.conditions.length > 0 && (
                              <span className="mt-1.5 flex flex-wrap gap-1">
                                {worker.conditions.slice(0, 3).map((condition) => (
                                  <Badge
                                    key={condition.id}
                                    tone={condition.controlStatus === 'Uncontrolled' ? 'danger' : 'neutral'}
                                  >
                                    {condition.conditionType}
                                  </Badge>
                                ))}
                                {worker.conditions.length > 3 && (
                                  <Badge tone="neutral">+{worker.conditions.length - 3}</Badge>
                                )}
                              </span>
                            )}
                          </span>

                          <span className="shrink-0 text-right">
                            <FitnessBadge status={worker.fitnessStatus} />
                            <span
                              className={`mt-1 block text-2xs ${reviewOverdue ? 'font-semibold text-danger-600' : 'text-ink-muted'}`}
                            >
                              {reviewOverdue ? 'Overdue: ' : 'Review: '}
                              {formatDate(worker.nextFollowUpDate)}
                            </span>
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>

                {watchlist.length > 8 && (
                  <p className="mt-3 text-center text-2xs text-ink-muted">
                    Showing 8 of {watchlist.length} elevated-risk workers.{' '}
                    <button
                      type="button"
                      onClick={() => onNavigate('workers')}
                      className="font-semibold text-brand-600 underline-offset-2 hover:underline"
                    >
                      View all
                    </button>
                  </p>
                )}
              </>
            )}
          </CardBody>
        </Card>
      </div>
    </PageBody>
  );
}
