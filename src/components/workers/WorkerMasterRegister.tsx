import { useMemo } from 'react';
import {
  ChevronRight,
  Download,
  FilterX,
  Search,
  ShieldAlert,
  Stethoscope,
  UserPlus,
  Users,
} from 'lucide-react';
import type { Contractor, FitnessStatus, RiskCategory, Worker } from '../../types';
import { cn, downloadTextFile, matchesQuery, toCsv } from '../../lib/utils';
import { useDebouncedValue } from '../../lib/hooks';
import { formatDate, isOverdue, today } from '../../lib/dates';
import {
  FITNESS_STATUSES,
  RISK_CATEGORIES,
  RISK_ORDER,
  initials,
  maskCivilId,
} from '../../lib/clinical';
import { Card } from '../ui/Card';
import { Badge, FitnessBadge, RiskBadge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Input, Select } from '../ui/Field';
import { EmptyState } from '../ui/Feedback';
import { DataTable, type Column } from '../ui/DataTable';
import { PageBody, PageHeader } from '../layout/PageHeader';

export interface WorkerFilters {
  search: string;
  contractorId: string;
  risk: string;
  fitness: string;
  onlyOverdue: boolean;
}

export interface WorkerMasterRegisterProps {
  workers: Worker[];
  contractors: Contractor[];
  filters: WorkerFilters;
  onFiltersChange: (patch: Partial<WorkerFilters>) => void;
  onResetFilters: () => void;
  onSelectWorker: (worker: Worker) => void;
  onLogVisit: (worker: Worker) => void;
  onAddWorker: () => void;
  onTriggerEscalation: (worker: Worker) => void;
  readOnly: boolean;
}

export function WorkerMasterRegister({
  workers,
  contractors,
  filters,
  onFiltersChange,
  onResetFilters,
  onSelectWorker,
  onLogVisit,
  onAddWorker,
  onTriggerEscalation,
  readOnly,
}: WorkerMasterRegisterProps) {
  // Search is debounced so filtering thousands of imported rows doesn't run on
  // every keystroke.
  const debouncedSearch = useDebouncedValue(filters.search, 180);
  const now = today();

  const filtered = useMemo(
    () =>
      workers.filter((worker) => {
        if (
          !matchesQuery(
            debouncedSearch,
            worker.fullName,
            worker.civilId,
            worker.workerId,
            worker.tradeJobTitle,
            worker.contractorName,
            worker.siteLocation,
            worker.nationality,
          )
        ) {
          return false;
        }
        if (filters.contractorId !== 'ALL' && worker.contractorId !== filters.contractorId)
          return false;
        if (filters.risk !== 'ALL' && worker.medicalRiskCategory !== filters.risk) return false;
        if (filters.fitness !== 'ALL' && worker.fitnessStatus !== filters.fitness) return false;
        if (filters.onlyOverdue && !isOverdue(worker.nextFollowUpDate, now)) return false;
        return true;
      }),
    [debouncedSearch, filters, now, workers],
  );

  const hasActiveFilters =
    Boolean(filters.search) ||
    filters.contractorId !== 'ALL' ||
    filters.risk !== 'ALL' ||
    filters.fitness !== 'ALL' ||
    filters.onlyOverdue;

  const exportCsv = () => {
    const header = [
      'Worker ID',
      'Civil ID',
      'Full name',
      'Age',
      'Nationality',
      'Contractor',
      'Trade',
      'Site',
      'Fitness status',
      'Risk category',
      'Conditions',
      'Restrictions',
      'Last visit',
      'Next review',
    ];
    const rows = filtered.map((w) => [
      w.workerId,
      w.civilId,
      w.fullName,
      w.age,
      w.nationality,
      w.contractorName,
      w.tradeJobTitle,
      w.siteLocation,
      w.fitnessStatus,
      w.medicalRiskCategory,
      w.conditions.map((c) => c.conditionType).join('; '),
      w.restrictions.join('; '),
      w.lastVisitDate,
      w.nextFollowUpDate,
    ]);
    downloadTextFile(`medtrace-workers-${now}.csv`, toCsv([header, ...rows]));
  };

  const columns: Column<Worker>[] = useMemo(
    () => [
      {
        id: 'identity',
        header: 'Worker',
        sortValue: (w) => w.fullName,
        cell: (worker) => (
          <div className="flex items-center gap-3">
            <span
              className="grid size-9 shrink-0 place-items-center rounded-control border border-line bg-surface-sunken font-mono text-xs font-semibold text-ink-soft"
              aria-hidden
            >
              {initials(worker.fullName)}
            </span>
            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold text-ink transition-colors group-hover:text-brand-700">
                {worker.fullName}
              </span>
              <span className="block truncate font-mono text-2xs text-ink-muted">
                {worker.workerId} · {maskCivilId(worker.civilId)}
              </span>
            </span>
          </div>
        ),
      },
      {
        id: 'contractor',
        header: 'Contractor & site',
        hideBelow: 'md',
        sortValue: (w) => w.contractorName,
        cell: (worker) => (
          <div className="min-w-0">
            <span className="block truncate text-xs font-medium text-ink-soft">
              {worker.contractorName}
            </span>
            <span className="block truncate text-2xs text-ink-muted">
              {worker.tradeJobTitle} · {worker.siteLocation}
            </span>
          </div>
        ),
      },
      {
        id: 'conditions',
        header: 'Conditions',
        hideBelow: 'xl',
        sortValue: (w) => w.conditions.length,
        cell: (worker) =>
          worker.conditions.length === 0 ? (
            <span className="text-2xs text-ink-faint italic">None recorded</span>
          ) : (
            <div className="flex max-w-56 flex-wrap gap-1">
              {worker.conditions.slice(0, 2).map((condition) => (
                <Badge
                  key={condition.id}
                  tone={condition.controlStatus === 'Uncontrolled' ? 'danger' : 'neutral'}
                >
                  {condition.conditionType}
                </Badge>
              ))}
              {worker.conditions.length > 2 && (
                <Badge tone="neutral">+{worker.conditions.length - 2}</Badge>
              )}
            </div>
          ),
      },
      {
        id: 'risk',
        header: 'Risk',
        sortValue: (w) => RISK_ORDER[w.medicalRiskCategory],
        cell: (worker) => <RiskBadge category={worker.medicalRiskCategory} />,
      },
      {
        id: 'fitness',
        header: 'Fitness status',
        sortValue: (w) => w.fitnessStatus,
        cell: (worker) => (
          <div className="space-y-1">
            <FitnessBadge status={worker.fitnessStatus} />
            {worker.restrictions.length > 0 && (
              <span className="block text-2xs text-warn-700">
                {worker.restrictions.length} restriction
                {worker.restrictions.length === 1 ? '' : 's'}
              </span>
            )}
          </div>
        ),
      },
      {
        id: 'review',
        header: 'Next review',
        hideBelow: 'lg',
        sortValue: (w) => w.nextFollowUpDate || '9999-12-31',
        cell: (worker) => {
          const overdue = isOverdue(worker.nextFollowUpDate, now);
          return (
            <div>
              <span
                className={cn(
                  'block text-xs font-medium',
                  overdue ? 'text-danger-600' : 'text-ink-soft',
                )}
              >
                {formatDate(worker.nextFollowUpDate)}
              </span>
              <span className="block text-2xs text-ink-muted">
                {overdue ? 'Overdue' : `Last seen ${formatDate(worker.lastVisitDate)}`}
              </span>
            </div>
          );
        },
      },
      {
        id: 'actions',
        header: 'Actions',
        align: 'right',
        srOnlyHeader: true,
        width: '9rem',
        cell: (worker) => (
          // Stops row activation so an action button never also opens the modal.
          <div
            className="flex items-center justify-end gap-0.5"
            onClick={(event) => event.stopPropagation()}
            onKeyDown={(event) => event.stopPropagation()}
            role="presentation"
          >
            <Button
              variant="ghost"
              size="icon"
              icon={<Stethoscope />}
              aria-label={`Log clinic visit for ${worker.fullName}`}
              title="Log clinic visit"
              disabled={readOnly}
              onClick={() => onLogVisit(worker)}
            />
            <Button
              variant="ghost"
              size="icon"
              icon={<ShieldAlert />}
              aria-label={`Raise escalation for ${worker.fullName}`}
              title="Raise escalation"
              disabled={readOnly}
              onClick={() => onTriggerEscalation(worker)}
            />
            <Button
              variant="ghost"
              size="icon"
              icon={<ChevronRight />}
              aria-label={`Open profile for ${worker.fullName}`}
              title="Open full profile"
              onClick={() => onSelectWorker(worker)}
            />
          </div>
        ),
      },
    ],
    [now, onLogVisit, onSelectWorker, onTriggerEscalation, readOnly],
  );

  return (
    <PageBody>
      <PageHeader
        eyebrow={<>Master register</>}
        title="Worker master register"
        description="Single source of truth for personnel, medical conditions, fitness clearance and active site restrictions."
        actions={
          <>
            <Button
              variant="secondary"
              icon={<Download />}
              onClick={exportCsv}
              disabled={filtered.length === 0}
            >
              Export {filtered.length > 0 ? `(${filtered.length})` : ''}
            </Button>
            <Button variant="primary" icon={<UserPlus />} onClick={onAddWorker} disabled={readOnly}>
              Add worker
            </Button>
          </>
        }
      />

      {/* ---- Filter bar ---- */}
      <Card>
        <div className="grid grid-cols-1 gap-3 p-4 md:grid-cols-2 xl:grid-cols-5">
          <div className="xl:col-span-2">
            <label htmlFor="register-search" className="sr-only">
              Search the register
            </label>
            <Input
              id="register-search"
              type="search"
              value={filters.search}
              onChange={(event) => onFiltersChange({ search: event.target.value })}
              placeholder="Name, civil ID, worker ID, trade, site…"
              leadingIcon={<Search />}
            />
          </div>

          <div>
            <label htmlFor="filter-contractor" className="sr-only">
              Filter by contractor
            </label>
            <Select
              id="filter-contractor"
              value={filters.contractorId}
              onChange={(event) => onFiltersChange({ contractorId: event.target.value })}
            >
              <option value="ALL">All contractors</option>
              {contractors.map((contractor) => (
                <option key={contractor.id} value={contractor.id}>
                  {contractor.name}
                </option>
              ))}
            </Select>
          </div>

          <div>
            <label htmlFor="filter-risk" className="sr-only">
              Filter by risk category
            </label>
            <Select
              id="filter-risk"
              value={filters.risk}
              onChange={(event) => onFiltersChange({ risk: event.target.value })}
            >
              <option value="ALL">All risk levels</option>
              {RISK_CATEGORIES.map((category: RiskCategory) => (
                <option key={category} value={category}>
                  {category}
                </option>
              ))}
            </Select>
          </div>

          <div>
            <label htmlFor="filter-fitness" className="sr-only">
              Filter by fitness status
            </label>
            <Select
              id="filter-fitness"
              value={filters.fitness}
              onChange={(event) => onFiltersChange({ fitness: event.target.value })}
            >
              <option value="ALL">All clearance levels</option>
              {FITNESS_STATUSES.map((status: FitnessStatus) => (
                <option key={status} value={status}>
                  {status}
                </option>
              ))}
            </Select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onFiltersChange({ onlyOverdue: !filters.onlyOverdue })}
              aria-pressed={filters.onlyOverdue}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-2xs font-semibold transition-colors',
                filters.onlyOverdue
                  ? 'border-danger-200 bg-danger-50 text-danger-700'
                  : 'border-line-strong bg-surface text-ink-muted hover:bg-surface-sunken',
              )}
            >
              <span
                className={cn(
                  'size-1.5 rounded-full',
                  filters.onlyOverdue ? 'bg-danger-500' : 'bg-ink-faint',
                )}
                aria-hidden
              />
              Overdue reviews only
            </button>

            <span className="text-xs text-ink-muted" aria-live="polite">
              <strong className="font-semibold text-ink">{filtered.length}</strong> of{' '}
              <strong className="font-semibold text-ink">{workers.length}</strong> personnel
            </span>
          </div>

          {hasActiveFilters && (
            <Button variant="ghost" size="sm" icon={<FilterX />} onClick={onResetFilters}>
              Clear filters
            </Button>
          )}
        </div>
      </Card>

      {/* ---- Register table ---- */}
      <Card className="overflow-hidden">
        <DataTable
          rows={filtered}
          columns={columns}
          rowKey={(worker) => worker.id}
          onRowActivate={onSelectWorker}
          caption="Worker master register"
          pageSize={25}
          initialSort={{ columnId: 'risk', direction: 'asc' }}
          totalLabel={(count) => `${count} worker${count === 1 ? '' : 's'}`}
          rowClassName={(worker) =>
            worker.medicalRiskCategory === 'Critical Risk'
              ? 'border-l-2 border-l-danger-500'
              : worker.medicalRiskCategory === 'High Risk'
                ? 'border-l-2 border-l-warn-500'
                : undefined
          }
          empty={
            <EmptyState
              icon={<Users />}
              title={hasActiveFilters ? 'No workers match these filters' : 'The register is empty'}
              description={
                hasActiveFilters
                  ? 'Try widening the search, or clear the filters to see the full register.'
                  : 'Add a worker manually or import a contractor register to get started.'
              }
              action={
                hasActiveFilters ? (
                  <Button variant="secondary" size="sm" icon={<FilterX />} onClick={onResetFilters}>
                    Clear filters
                  </Button>
                ) : (
                  <Button
                    variant="primary"
                    size="sm"
                    icon={<UserPlus />}
                    onClick={onAddWorker}
                    disabled={readOnly}
                  >
                    Add the first worker
                  </Button>
                )
              }
            />
          }
        />
      </Card>
    </PageBody>
  );
}
