import { useCallback, useMemo, useRef, useState } from 'react';
import type { TabKey, Worker } from './types';
import { MedTraceProvider, actorFor, canSignFitness, useMedTrace } from './state/store';
import { useHotkey } from './lib/hooks';
import { isOverdue } from './lib/dates';
import { ToastProvider, useToast } from './components/ui/Toast';
import { ErrorBoundary } from './components/ui/Feedback';
import { NAV_ICONS, Navbar, type NavTab } from './components/layout/Navbar';
import { ManagementDashboard } from './components/dashboards/ManagementDashboard';
import { ClinicDashboard } from './components/dashboards/ClinicDashboard';
import { ContractorDashboard } from './components/dashboards/ContractorDashboard';
import { WorkerMasterRegister, type WorkerFilters } from './components/workers/WorkerMasterRegister';
import { WorkerDetailModal } from './components/workers/WorkerDetailModal';
import { AddWorkerModal } from './components/workers/AddWorkerModal';
import { ClinicVisitModal } from './components/clinic/ClinicVisitModal';
import { EscalationManager } from './components/escalation/EscalationManager';
import { DataImporter } from './components/import/DataImporter';
import { AuditTrailView } from './components/audit/AuditTrailView';
import { DeliverablesExplorer } from './components/deliverables/DeliverablesExplorer';
import { MedicalAssistantModal } from './components/ai/MedicalAssistantModal';

const DEFAULT_FILTERS: WorkerFilters = {
  search: '',
  contractorId: 'ALL',
  risk: 'ALL',
  fitness: 'ALL',
  onlyOverdue: false,
};

function Workspace() {
  const {
    state,
    readOnly,
    sealing,
    sealError,
    setRole,
    saveClinicVisit,
    addWorker,
    importWorkers,
    logCallAttempt,
    triggerEscalation,
    advanceEscalation,
    resolveEscalation,
  } = useMedTrace();
  const toast = useToast();

  const [activeTab, setActiveTab] = useState<TabKey>('management');
  const [filters, setFilters] = useState<WorkerFilters>(DEFAULT_FILTERS);
  const [detailWorker, setDetailWorker] = useState<Worker | null>(null);
  const [visitWorker, setVisitWorker] = useState<Worker | null>(null);
  const [visitModalOpen, setVisitModalOpen] = useState(false);
  const [addWorkerOpen, setAddWorkerOpen] = useState(false);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useHotkey('/', () => searchInputRef.current?.focus());

  const actor = useMemo(() => actorFor(state.activeRole), [state.activeRole]);

  /**
   * The detail modal held a snapshot of the worker taken when it opened, so
   * recording a visit left the panel showing pre-visit data. Re-reading from
   * state keeps it live.
   */
  const liveDetailWorker = useMemo(
    () => (detailWorker ? (state.workers.find((w) => w.id === detailWorker.id) ?? null) : null),
    [detailWorker, state.workers],
  );

  const badges = useMemo(() => {
    const openEscalations = state.escalations.filter((e) => e.status !== 'Resolved');
    return {
      escalations: openEscalations.length,
      overdueEscalations: openEscalations.filter((e) => e.status === 'Overdue').length,
      clinic: state.workers.filter((w) => isOverdue(w.nextFollowUpDate)).length,
    };
  }, [state.escalations, state.workers]);

  const tabs: NavTab[] = useMemo(
    () => [
      { key: 'management', label: 'Command centre', shortLabel: 'Command', icon: NAV_ICONS.management },
      {
        key: 'clinic',
        label: 'Clinic & vitals',
        shortLabel: 'Clinic',
        icon: NAV_ICONS.clinic,
        badge: badges.clinic,
        badgeTone: 'warn',
      },
      { key: 'contractor', label: 'Contractors', shortLabel: 'Contractors', icon: NAV_ICONS.contractor },
      { key: 'workers', label: 'Worker register', shortLabel: 'Workers', icon: NAV_ICONS.workers },
      {
        key: 'escalations',
        label: 'Escalations',
        shortLabel: 'Escalations',
        icon: NAV_ICONS.escalations,
        badge: badges.escalations,
        badgeTone: badges.overdueEscalations > 0 ? 'danger' : 'warn',
      },
      { key: 'importer', label: 'Data ingestion', shortLabel: 'Import', icon: NAV_ICONS.importer },
      { key: 'audit', label: 'Audit trail', shortLabel: 'Audit', icon: NAV_ICONS.audit },
      { key: 'deliverables', label: 'Documentation', shortLabel: 'Docs', icon: NAV_ICONS.deliverables },
    ],
    [badges],
  );

  /** Read-only personas are blocked here rather than only visually disabled. */
  const guard = useCallback(
    (action: () => void) => {
      if (readOnly) {
        toast.warning(
          'Read-only persona',
          `${state.activeRole} cannot modify clinical records. Switch persona to make changes.`,
        );
        return;
      }
      action();
    },
    [readOnly, state.activeRole, toast],
  );

  const openVisitModal = useCallback(
    (worker?: Worker | null) =>
      guard(() => {
        setVisitWorker(worker ?? null);
        setVisitModalOpen(true);
      }),
    [guard],
  );

  const handleTriggerEscalation = useCallback(
    (worker: Worker) =>
      guard(() => {
        triggerEscalation(worker);
        toast.info(
          `Escalation raised for ${worker.fullName}`,
          'The assigned party has been notified and the SLA clock has started.',
        );
        setActiveTab('escalations');
      }),
    [guard, toast, triggerEscalation],
  );

  const updateFilters = useCallback(
    (patch: Partial<WorkerFilters>) => setFilters((prev) => ({ ...prev, ...patch })),
    [],
  );

  // The global search box and the register's own filter were separate pieces of
  // state, so typing in the header did nothing until you reached the register.
  const setGlobalSearch = useCallback(
    (value: string) => {
      updateFilters({ search: value });
      if (value && activeTab !== 'workers') setActiveTab('workers');
    },
    [activeTab, updateFilters],
  );

  return (
    <div className="flex min-h-dvh flex-col bg-canvas">
      <a href="#main-content" className="skip-link rounded-control bg-brand-600 px-3 py-2 text-xs font-semibold text-white">
        Skip to main content
      </a>

      <Navbar
        activeRole={state.activeRole}
        onRoleChange={setRole}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        tabs={tabs}
        searchQuery={filters.search}
        onSearchChange={setGlobalSearch}
        onLogVisit={() => openVisitModal(null)}
        onOpenAssistant={() => setAssistantOpen(true)}
        contractors={state.contractors}
        selectedContractorId={filters.contractorId}
        onContractorChange={(id) => updateFilters({ contractorId: id })}
        searchInputRef={searchInputRef}
      />

      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto w-full max-w-[1600px] flex-1 px-4 pt-6 outline-none sm:px-6 lg:px-8"
      >
        {/* Resets on tab change so one bad view never strands the whole app. */}
        <ErrorBoundary resetKey={activeTab} label={activeTab}>
          {activeTab === 'management' && (
            <ManagementDashboard
              workers={state.workers}
              contractors={state.contractors}
              escalations={state.escalations}
              onSelectWorker={setDetailWorker}
              onNavigate={setActiveTab}
            />
          )}

          {activeTab === 'clinic' && (
            <ClinicDashboard
              workers={state.workers}
              clinicVisits={state.clinicVisits}
              onOpenVisitModal={openVisitModal}
              onSelectWorker={setDetailWorker}
              readOnly={readOnly}
            />
          )}

          {activeTab === 'contractor' && (
            <ContractorDashboard
              contractors={state.contractors}
              workers={state.workers}
              escalations={state.escalations}
              selectedContractorId={filters.contractorId}
              onSelectContractor={(id) => updateFilters({ contractorId: id })}
              onSelectWorker={setDetailWorker}
              onNavigate={setActiveTab}
            />
          )}

          {activeTab === 'workers' && (
            <WorkerMasterRegister
              workers={state.workers}
              contractors={state.contractors}
              filters={filters}
              onFiltersChange={updateFilters}
              onResetFilters={() => setFilters(DEFAULT_FILTERS)}
              onSelectWorker={setDetailWorker}
              onLogVisit={(worker) => openVisitModal(worker)}
              onAddWorker={() => guard(() => setAddWorkerOpen(true))}
              onTriggerEscalation={handleTriggerEscalation}
              readOnly={readOnly}
            />
          )}

          {activeTab === 'escalations' && (
            <EscalationManager
              escalations={state.escalations}
              callAttempts={state.callAttempts}
              workers={state.workers}
              onAdvance={(id, note) =>
                guard(() => {
                  advanceEscalation(id, note);
                  toast.warning('Escalation advanced', 'The next responsible party has been assigned.');
                })
              }
              onResolve={(id, note) =>
                guard(() => {
                  resolveEscalation(id, note);
                  toast.success('Escalation resolved', 'The closure has been written to the audit chain.');
                })
              }
              onLogCall={(input) =>
                guard(() => {
                  logCallAttempt(input);
                  toast.success('Contact attempt logged');
                })
              }
              readOnly={readOnly}
            />
          )}

          {activeTab === 'importer' && (
            <DataImporter
              existingWorkers={state.workers}
              contractors={state.contractors}
              onCommit={(workers, source) => guard(() => importWorkers(workers, source))}
              readOnly={readOnly}
            />
          )}

          {activeTab === 'audit' && (
            <AuditTrailView
              auditLogs={state.auditLogs}
              sealing={sealing}
              sealError={sealError}
            />
          )}

          {activeTab === 'deliverables' && <DeliverablesExplorer />}
        </ErrorBoundary>
      </main>

      {/* ---- Global dialogs ---- */}
      <WorkerDetailModal
        worker={liveDetailWorker}
        onClose={() => setDetailWorker(null)}
        clinicVisits={state.clinicVisits}
        callAttempts={state.callAttempts}
        escalations={state.escalations}
        auditLogs={state.auditLogs}
        onLogVisit={(worker) => {
          setDetailWorker(null);
          openVisitModal(worker);
        }}
        onTriggerEscalation={(worker) => {
          setDetailWorker(null);
          handleTriggerEscalation(worker);
        }}
        readOnly={readOnly}
      />

      {/* Attribution reflects who is actually signed in. Only a doctor's name is
          pre-filled as physician; every other persona must name the signing
          physician explicitly rather than have one invented for them and sealed
          into the audit chain. */}
      <ClinicVisitModal
        open={visitModalOpen}
        onClose={() => setVisitModalOpen(false)}
        workers={state.workers}
        initialWorker={visitWorker}
        physicianName={canSignFitness(state.activeRole) ? actor.userName : ''}
        nurseName={state.activeRole === 'Clinic Nurse' ? actor.userName : ''}
        canSignFitness={canSignFitness(state.activeRole)}
        onSave={(input) => {
          saveClinicVisit(input);
          const worker = state.workers.find((w) => w.id === input.workerId);
          toast.success(
            'Clinic visit recorded',
            `${worker?.fullName ?? 'Worker'} is now ${input.fitnessAssigned}.`,
          );
        }}
      />

      <AddWorkerModal
        open={addWorkerOpen}
        onClose={() => setAddWorkerOpen(false)}
        contractors={state.contractors}
        existingWorkers={state.workers}
        onAdd={(worker) => {
          addWorker(worker);
          toast.success('Worker added', `${worker.fullName} is now in the master register.`);
        }}
      />

      <MedicalAssistantModal
        open={assistantOpen}
        onClose={() => setAssistantOpen(false)}
        workers={state.workers}
        initialWorkerId={liveDetailWorker?.id ?? visitWorker?.id ?? null}
      />
    </div>
  );
}

export default function App() {
  return (
    // Top-level boundary: even a provider failure renders a recovery screen
    // rather than a blank page.
    <ErrorBoundary label="application">
      <ToastProvider>
        <MedTraceProvider>
          <Workspace />
        </MedTraceProvider>
      </ToastProvider>
    </ErrorBoundary>
  );
}
