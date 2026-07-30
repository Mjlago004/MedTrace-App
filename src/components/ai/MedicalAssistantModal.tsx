import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, ClipboardCheck, HeartPulse, Info, ShieldAlert, Sparkles } from 'lucide-react';
import type { AiRiskAnalysis, Worker } from '../../types';
import { assessWorker, initials } from '../../lib/clinical';
import { useAsyncTask } from '../../lib/hooks';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Field, Select } from '../ui/Field';
import { Alert, EmptyState, Spinner } from '../ui/Feedback';
import { Badge, FitnessBadge, RiskBadge } from '../ui/Badge';

const REQUEST_TIMEOUT_MS = 30_000;

/**
 * Runtime validation of the model response.
 *
 * The original stored the parsed JSON as `any` and rendered
 * `aiAnalysis.riskScore` directly. A model that returned a string, an object,
 * or omitted a field produced a blank panel or a render crash. Nothing crossing
 * a network boundary is trusted.
 */
function parseAnalysis(payload: unknown): AiRiskAnalysis | null {
  if (typeof payload !== 'object' || payload === null) return null;
  const raw = payload as Record<string, unknown>;

  const score = Number(raw.riskScore);
  const summary = typeof raw.physicianExecutiveSummary === 'string' ? raw.physicianExecutiveSummary : '';
  if (!Number.isFinite(score) || !summary) return null;

  const toStringArray = (value: unknown): string[] => {
    if (Array.isArray(value)) return value.filter((v): v is string => typeof v === 'string');
    if (typeof value === 'string' && value.trim()) {
      return value
        .split(/\n|•|•/)
        .map((s) => s.replace(/^[-*\d.\s]+/, '').trim())
        .filter(Boolean);
    }
    return [];
  };

  const categories = ['Low Risk', 'Moderate Risk', 'High Risk', 'Critical Risk'] as const;
  const category = categories.find((c) => c === raw.riskCategory) ?? 'Moderate Risk';

  const statuses = [
    'Fit',
    'Fit with Precautions',
    'Fit with Restrictions',
    'Temporarily Unfit',
    'Pending Review',
    'Not Cleared',
  ] as const;
  const fitness = statuses.find((s) => s === raw.recommendedFitnessStatus) ?? 'Pending Review';

  return {
    riskScore: Math.max(0, Math.min(100, Math.round(score))),
    riskCategory: category,
    recommendedFitnessStatus: fitness,
    keyClinicalConcerns: toStringArray(raw.keyClinicalConcerns),
    suggestedWorkRestrictions: toStringArray(raw.suggestedWorkRestrictions),
    physicianExecutiveSummary: summary,
  };
}

export interface MedicalAssistantModalProps {
  open: boolean;
  onClose: () => void;
  workers: Worker[];
  initialWorkerId?: string | null;
}

export function MedicalAssistantModal({
  open,
  onClose,
  workers,
  initialWorkerId,
}: MedicalAssistantModalProps) {
  const [workerId, setWorkerId] = useState('');

  // Seeding from `workers[0]` on first mount only meant the selection went
  // stale the moment the register changed — and never reflected the worker the
  // operator was actually looking at.
  useEffect(() => {
    if (!open) return;
    setWorkerId(initialWorkerId ?? workers[0]?.id ?? '');
  }, [open, initialWorkerId, workers]);

  const worker = useMemo(() => workers.find((w) => w.id === workerId) ?? null, [workerId, workers]);
  const localAssessment = useMemo(() => (worker ? assessWorker(worker) : null), [worker]);

  const analysis = useAsyncTask<AiRiskAnalysis, [Worker]>(async (signal, target) => {
    // A hung request used to spin forever: there was no timeout and no abort.
    // This controller merges the caller's signal with a hard time limit.
    const controller = new AbortController();
    signal.addEventListener('abort', () => controller.abort(), { once: true });
    const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
      const response = await fetch('/api/ai/analyze-worker-condition', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          // Minimised payload: the clinical picture without the direct
          // identifiers (civil ID, phone, next of kin) the old call sent.
          workerRef: target.workerId,
          age: target.age,
          gender: target.gender,
          tradeJobTitle: target.tradeJobTitle,
          conditions: target.conditions.map((c) => ({
            conditionType: c.conditionType,
            severity: c.severity,
            controlStatus: c.controlStatus,
            medications: c.medications,
          })),
          recentVitals: target.recentVitals,
          restrictions: target.restrictions,
        }),
      });

      // `res.ok` was never checked: a 500 body was parsed as a success payload.
      if (!response.ok) {
        const body = await response.json().catch(() => null);
        throw new Error(
          (body && typeof body.error === 'string' && body.error) ||
            `The analysis service returned ${response.status}.`,
        );
      }

      const body = await response.json();
      const parsed = parseAnalysis(body?.analysis);
      if (!parsed) {
        throw new Error('The analysis came back in an unexpected format. Please retry.');
      }
      return parsed;
    } finally {
      clearTimeout(timeout);
    }
  });

  // Selecting a different worker must not leave the previous worker's
  // assessment on screen.
  useEffect(() => {
    analysis.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workerId]);

  const result = analysis.data;

  return (
    <Modal
      open={open}
      onClose={() => {
        analysis.cancel();
        onClose();
      }}
      size="md"
      title="Clinical risk assistant"
      description="AI-generated occupational health assessment for physician review"
      leading={
        <span
          className="grid size-11 shrink-0 place-items-center rounded-control bg-accent-600 text-white"
          aria-hidden
        >
          <Sparkles className="size-5" />
        </span>
      }
      footer={
        <>
          <span className="mr-auto hidden text-2xs text-ink-muted sm:block">
            Decision support only — not a clinical diagnosis
          </span>
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
          <Button
            variant="accent"
            icon={<Sparkles />}
            loading={analysis.loading}
            disabled={!worker}
            onClick={() => worker && analysis.run(worker)}
          >
            {result ? 'Re-run analysis' : 'Analyse case'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {workers.length === 0 ? (
          <Alert tone="warn" title="No workers in the register" />
        ) : (
          <>
            <Field label="Worker" hint="Only clinical data is sent — no direct identifiers.">
              {(props) => (
                <Select
                  {...props}
                  value={workerId}
                  onChange={(event) => setWorkerId(event.target.value)}
                >
                  {workers.map((candidate) => (
                    <option key={candidate.id} value={candidate.id}>
                      {candidate.fullName} — {candidate.medicalRiskCategory} ·{' '}
                      {candidate.tradeJobTitle}
                    </option>
                  ))}
                </Select>
              )}
            </Field>

            {worker && (
              <div className="flex flex-wrap items-center gap-2 rounded-card border border-line bg-surface-sunken/50 p-3">
                <span
                  className="grid size-8 place-items-center rounded-control bg-surface font-mono text-2xs font-semibold text-ink-soft"
                  aria-hidden
                >
                  {initials(worker.fullName)}
                </span>
                <span className="text-xs text-ink-muted">MedTrace assessment</span>
                <RiskBadge category={worker.medicalRiskCategory} />
                <FitnessBadge status={worker.fitnessStatus} />
                {localAssessment && (
                  <Badge tone="neutral">Score {localAssessment.score}/100</Badge>
                )}
              </div>
            )}

            {analysis.error && (
              <Alert
                tone="danger"
                title="Analysis failed"
                action={
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => worker && analysis.run(worker)}
                  >
                    Retry
                  </Button>
                }
              >
                {analysis.error}
              </Alert>
            )}

            {analysis.loading && (
              <div className="flex flex-col items-center gap-2 rounded-card border border-dashed border-line-strong bg-surface-sunken/40 px-6 py-10">
                <Spinner label="Synthesising clinical assessment…" />
                <p className="text-2xs text-ink-muted">This usually takes a few seconds.</p>
              </div>
            )}

            {result && !analysis.loading && (
              <div className="space-y-3">
                <Alert tone="info" icon={<Info />} title="Decision support only">
                  This assessment is generated by a language model. It must be reviewed and signed
                  off by the attending physician before any fitness-to-work decision is recorded.
                </Alert>

                <div className="rounded-card border border-line bg-surface p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
                    <h3 className="text-sm font-semibold text-ink">Assessment summary</h3>
                    <div className="flex items-center gap-1.5">
                      <RiskBadge category={result.riskCategory} solid size="md" />
                      <Badge tone="neutral" size="md">
                        {result.riskScore}/100
                      </Badge>
                    </div>
                  </div>

                  {localAssessment &&
                    localAssessment.category !== result.riskCategory && (
                      <Alert tone="warn" className="mt-3" title="Disagreement with rules engine">
                        MedTrace scores this worker as {localAssessment.category} (
                        {localAssessment.score}/100); the model suggests {result.riskCategory}.
                        Review both before acting.
                      </Alert>
                    )}

                  <p className="mt-3 text-sm leading-relaxed text-ink-soft">
                    {result.physicianExecutiveSummary}
                  </p>

                  <div className="mt-3 flex items-center gap-2 border-t border-line pt-3">
                    <ClipboardCheck className="size-4 shrink-0 text-ink-muted" aria-hidden />
                    <span className="text-xs text-ink-muted">Suggested clearance</span>
                    <FitnessBadge status={result.recommendedFitnessStatus} size="md" />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <section className="rounded-card border border-danger-200 bg-danger-50/50 p-3.5">
                    <h4 className="flex items-center gap-1.5 text-xs font-semibold text-danger-700">
                      <HeartPulse className="size-3.5" aria-hidden />
                      Key clinical concerns
                    </h4>
                    {result.keyClinicalConcerns.length === 0 ? (
                      <p className="mt-2 text-2xs text-ink-muted">None identified.</p>
                    ) : (
                      <ul className="mt-2 space-y-1.5">
                        {result.keyClinicalConcerns.map((concern, index) => (
                          <li key={index} className="flex items-start gap-1.5 text-xs text-ink-soft">
                            <AlertTriangle className="mt-0.5 size-3 shrink-0 text-danger-500" aria-hidden />
                            {concern}
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>

                  <section className="rounded-card border border-warn-200 bg-warn-50/50 p-3.5">
                    <h4 className="flex items-center gap-1.5 text-xs font-semibold text-warn-700">
                      <ShieldAlert className="size-3.5" aria-hidden />
                      Suggested restrictions
                    </h4>
                    {result.suggestedWorkRestrictions.length === 0 ? (
                      <p className="mt-2 text-2xs text-ink-muted">None suggested.</p>
                    ) : (
                      <ul className="mt-2 space-y-1.5">
                        {result.suggestedWorkRestrictions.map((restriction, index) => (
                          <li key={index} className="flex items-start gap-1.5 text-xs text-ink-soft">
                            <span
                              className="mt-1.5 size-1 shrink-0 rounded-full bg-warn-500"
                              aria-hidden
                            />
                            {restriction}
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                </div>
              </div>
            )}

            {!result && !analysis.loading && !analysis.error && (
              <EmptyState
                icon={<Sparkles />}
                title="No assessment yet"
                description="Select a worker and run the analysis to generate an occupational health assessment for physician review."
              />
            )}
          </>
        )}
      </div>
    </Modal>
  );
}
