import React, { useState } from 'react';
import {
  Activity,
  BookOpen,
  Building2,
  Check,
  ChevronDown,
  FileSpreadsheet,
  Lock,
  Menu,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  UserCheck,
  X,
} from 'lucide-react';
import type { Contractor, TabKey, UserRole } from '../../types';
import { cn } from '../../lib/utils';
import { useDismissable } from '../../lib/hooks';
import { Button } from '../ui/Button';
import { Badge } from '../ui/Badge';
import { Input, Select } from '../ui/Field';
import { canMutate } from '../../state/store';

export interface NavTab {
  key: TabKey;
  label: string;
  shortLabel: string;
  icon: React.ReactNode;
  badge?: number;
  badgeTone?: 'danger' | 'warn';
}

const ROLE_DETAILS: Record<UserRole, { scope: string; permission: string }> = {
  'Super Admin': {
    scope: 'Full administration & system governance',
    permission: 'Read / write across every contractor',
  },
  'Project HSE': {
    scope: 'Project-wide monitoring & escalation approval',
    permission: 'Read / write across every contractor',
  },
  'Clinic Doctor': {
    scope: 'Diagnosis, fitness sign-off & restrictions',
    permission: 'Read / write clinical records',
  },
  'Clinic Nurse': {
    scope: 'Vitals, follow-ups & contact attempts',
    permission: 'Read / write vitals and call logs',
  },
  'Contractor HSE Manager': {
    scope: 'Assigned contractor workforce only',
    permission: 'Read / write within own contractor',
  },
  'Agency Manager': {
    scope: 'Subcontractor manpower',
    permission: 'Read / write within own agency',
  },
  'Senior Management': {
    scope: 'Executive analytics & scorecards',
    permission: 'Read-only',
  },
  'Data Analyst': {
    scope: 'Epidemiological trends & export',
    permission: 'Read-only',
  },
  Auditor: {
    scope: 'Compliance & audit chain verification',
    permission: 'Read-only',
  },
};

const ROLES = Object.keys(ROLE_DETAILS) as UserRole[];

export interface NavbarProps {
  activeRole: UserRole;
  onRoleChange: (role: UserRole) => void;
  activeTab: TabKey;
  onTabChange: (tab: TabKey) => void;
  tabs: NavTab[];
  searchQuery: string;
  onSearchChange: (value: string) => void;
  onLogVisit: () => void;
  onOpenAssistant: () => void;
  contractors: Contractor[];
  selectedContractorId: string;
  onContractorChange: (id: string) => void;
  searchInputRef?: React.RefObject<HTMLInputElement | null>;
}

export function Navbar({
  activeRole,
  onRoleChange,
  activeTab,
  onTabChange,
  tabs,
  searchQuery,
  onSearchChange,
  onLogVisit,
  onOpenAssistant,
  contractors,
  selectedContractorId,
  onContractorChange,
  searchInputRef,
}: NavbarProps) {
  const [roleOpen, setRoleOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  // The old dropdown had no outside-click or Escape handling — it stayed open
  // until you clicked it again, even after navigating away.
  const roleRef = useDismissable<HTMLDivElement>(roleOpen, () => setRoleOpen(false));
  const readOnly = !canMutate(activeRole);

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-surface/95 backdrop-blur-md">
      <div className="mx-auto max-w-[1600px] px-4 sm:px-6 lg:px-8">
        {/* ---- Brand · search · actions ---- */}
        <div className="flex h-16 items-center gap-3">
          <button
            type="button"
            onClick={() => onTabChange('management')}
            className="flex shrink-0 items-center gap-2.5 rounded-control transition-opacity hover:opacity-85"
          >
            <span
              className="grid size-9 place-items-center rounded-control bg-brand-600 text-white shadow-card"
              aria-hidden
            >
              <Activity className="size-5" />
            </span>
            <span className="hidden text-left sm:block">
              <span className="block text-base leading-tight font-semibold tracking-tight text-ink">
                MedTrace
              </span>
              <span className="block text-2xs leading-tight text-ink-muted">
                Occupational Health Platform
              </span>
            </span>
          </button>

          <div className="ml-1 hidden min-w-0 flex-1 md:block">
            <label htmlFor="global-search" className="sr-only">
              Search workers by name, civil ID, worker ID, trade or contractor
            </label>
            <Input
              id="global-search"
              ref={searchInputRef}
              type="search"
              value={searchQuery}
              onChange={(event) => onSearchChange(event.target.value)}
              placeholder="Search workers, civil IDs, trades…"
              leadingIcon={<Search />}
              className="max-w-lg bg-surface-sunken"
            />
          </div>

          <div className="ml-auto flex items-center gap-2">
            <kbd className="hidden rounded border border-line-strong bg-surface-sunken px-1.5 py-0.5 font-mono text-2xs text-ink-faint xl:inline-block">
              /
            </kbd>

            <Button
              variant="primary"
              size="sm"
              icon={<Stethoscope />}
              onClick={onLogVisit}
              disabled={readOnly}
              title={readOnly ? `${activeRole} has read-only access` : 'Record a clinic visit'}
              className="hidden sm:inline-flex"
            >
              Log visit
            </Button>

            <Button
              variant="accent"
              size="sm"
              icon={<Sparkles />}
              onClick={onOpenAssistant}
              title="AI clinical risk assistant"
            >
              <span className="hidden sm:inline">AI assist</span>
            </Button>

            {/* ---- Role switcher ---- */}
            <div className="relative" ref={roleRef}>
              <button
                type="button"
                onClick={() => setRoleOpen((open) => !open)}
                aria-expanded={roleOpen}
                aria-haspopup="listbox"
                className={cn(
                  'flex h-9 items-center gap-2 rounded-control border border-line-strong bg-surface px-2.5',
                  'text-left transition-colors hover:bg-surface-sunken',
                )}
              >
                <UserCheck className="size-4 shrink-0 text-ink-muted" aria-hidden />
                <span className="hidden min-w-0 lg:block">
                  <span className="block text-2xs leading-none text-ink-muted">Acting as</span>
                  <span className="block truncate text-xs leading-tight font-semibold text-ink">
                    {activeRole}
                  </span>
                </span>
                <ChevronDown
                  className={cn(
                    'size-3.5 shrink-0 text-ink-faint transition-transform duration-200',
                    roleOpen && 'rotate-180',
                  )}
                  aria-hidden
                />
              </button>

              {roleOpen && (
                <div
                  role="listbox"
                  aria-label="Switch user persona"
                  className="absolute right-0 z-50 mt-2 w-80 animate-scale-in overflow-hidden rounded-card border border-line bg-surface shadow-overlay"
                >
                  <div className="border-b border-line px-3 py-2.5">
                    <p className="text-xs font-semibold text-ink">Switch persona</p>
                    <p className="mt-0.5 text-2xs text-ink-muted">
                      Controls write access and contractor visibility
                    </p>
                  </div>
                  <div className="scrollbar-slim max-h-80 overflow-y-auto p-1.5">
                    {ROLES.map((role) => {
                      const selected = role === activeRole;
                      const details = ROLE_DETAILS[role];
                      return (
                        <button
                          key={role}
                          type="button"
                          role="option"
                          aria-selected={selected}
                          onClick={() => {
                            onRoleChange(role);
                            setRoleOpen(false);
                          }}
                          className={cn(
                            'flex w-full items-start gap-2.5 rounded-control px-2.5 py-2 text-left transition-colors',
                            selected ? 'bg-brand-50' : 'hover:bg-surface-sunken',
                          )}
                        >
                          <span className="mt-0.5 size-4 shrink-0">
                            {selected && <Check className="size-4 text-brand-600" aria-hidden />}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="flex items-center gap-1.5">
                              <span
                                className={cn(
                                  'truncate text-xs font-semibold',
                                  selected ? 'text-brand-700' : 'text-ink',
                                )}
                              >
                                {role}
                              </span>
                              {!canMutate(role) && (
                                <Badge tone="neutral" icon={<Lock />}>
                                  Read-only
                                </Badge>
                              )}
                            </span>
                            <span className="mt-0.5 block text-2xs text-ink-muted">
                              {details.scope}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <Button
              variant="ghost"
              size="icon"
              className="lg:hidden"
              aria-label={mobileNavOpen ? 'Close navigation' : 'Open navigation'}
              aria-expanded={mobileNavOpen}
              onClick={() => setMobileNavOpen((open) => !open)}
              icon={mobileNavOpen ? <X /> : <Menu />}
            />
          </div>
        </div>

        {/* ---- Mobile search (the old layout hid search below lg entirely) ---- */}
        <div className="pb-3 md:hidden">
          <label htmlFor="global-search-mobile" className="sr-only">
            Search workers
          </label>
          <Input
            id="global-search-mobile"
            type="search"
            value={searchQuery}
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder="Search workers, civil IDs, trades…"
            leadingIcon={<Search />}
            className="bg-surface-sunken"
          />
        </div>

        {/* ---- Primary navigation ---- */}
        <nav
          aria-label="Primary"
          className={cn(
            'scrollbar-none -mx-1 gap-1 overflow-x-auto pb-2 lg:flex',
            mobileNavOpen ? 'grid grid-cols-2 gap-1.5 pb-3 sm:grid-cols-3' : 'hidden lg:flex',
          )}
        >
          {tabs.map((tab) => {
            const active = tab.key === activeTab;
            return (
              <button
                key={tab.key}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => {
                  onTabChange(tab.key);
                  setMobileNavOpen(false);
                }}
                className={cn(
                  'relative flex shrink-0 items-center gap-2 rounded-control px-3 py-2 text-xs font-semibold whitespace-nowrap',
                  'transition-colors duration-150 ease-out',
                  active
                    ? 'bg-brand-50 text-brand-700'
                    : 'text-ink-muted hover:bg-surface-sunken hover:text-ink',
                )}
              >
                <span className="shrink-0 [&>svg]:size-4" aria-hidden>
                  {tab.icon}
                </span>
                <span className="hidden xl:inline">{tab.label}</span>
                <span className="xl:hidden">{tab.shortLabel}</span>
                {tab.badge !== undefined && tab.badge > 0 && (
                  <span
                    className={cn(
                      'ml-0.5 grid min-w-4.5 shrink-0 place-items-center rounded-full px-1 py-0.5 text-2xs leading-none font-bold text-white',
                      tab.badgeTone === 'warn' ? 'bg-warn-600' : 'bg-danger-600',
                    )}
                  >
                    {tab.badge > 99 ? '99+' : tab.badge}
                    <span className="sr-only"> items needing attention</span>
                  </span>
                )}
                {active && (
                  <span
                    className="absolute inset-x-2 -bottom-2 hidden h-0.5 rounded-full bg-brand-600 lg:block"
                    aria-hidden
                  />
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* ---- Context bar: persona scope + contractor filter ---- */}
      <div className="border-t border-line bg-surface-sunken/70">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-2 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-2 text-2xs">
            <ShieldCheck className="size-3.5 shrink-0 text-brand-600" aria-hidden />
            <span className="font-semibold text-ink">{activeRole}</span>
            <span className="hidden text-ink-faint sm:inline" aria-hidden>
              ·
            </span>
            <span className="hidden truncate text-ink-muted sm:inline">
              {ROLE_DETAILS[activeRole].scope}
            </span>
            {readOnly && (
              <Badge tone="neutral" icon={<Lock />} className="ml-1">
                Read-only
              </Badge>
            )}
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="contractor-scope" className="text-2xs font-medium text-ink-muted">
              Contractor
            </label>
            <Select
              id="contractor-scope"
              value={selectedContractorId}
              onChange={(event) => onContractorChange(event.target.value)}
              className="h-8 w-56 text-xs"
            >
              <option value="ALL">All contractors ({contractors.length})</option>
              {contractors.map((contractor) => (
                <option key={contractor.id} value={contractor.id}>
                  {contractor.name}
                </option>
              ))}
            </Select>
          </div>
        </div>
      </div>
    </header>
  );
}

export const NAV_ICONS = {
  management: <Activity />,
  clinic: <Stethoscope />,
  contractor: <Building2 />,
  workers: <UserCheck />,
  escalations: <ShieldAlert />,
  importer: <FileSpreadsheet />,
  audit: <Lock />,
  deliverables: <BookOpen />,
} satisfies Record<TabKey, React.ReactNode>;
