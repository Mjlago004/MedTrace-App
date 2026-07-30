import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, HeartPulse, Stethoscope, UserCheck } from 'lucide-react';
import type { FitnessStatus, VisitReason, VitalSigns, Worker } from '../../types';
import type { SaveVisitInput } from '../../state/store';
import {
  FITNESS_STATUSES,
  WORK_RESTRICTIONS,
  flagVitals,
  initials,
  normaliseRestrictions,
  validateVitals,
} from '../../lib/clinical';
import { addDays, isValidISODate, today } from '../../lib/dates';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { CheckboxRow, Field, Input, NumberInput, OptionGrid, Select, Textarea } from '../ui/Field';
import { Alert } from '../ui/Feedback';
import { Badge, FitnessBadge, RiskBadge } from '../ui/Badge';

const VISIT_REASONS: VisitReason[] = [
  'Routine Check',
  'Follow-up',
  'Acute Symptoms',
  'Annual Fitness Check',
  'Pre-employment',
  'Post-incident',
  // Present in the type but missing from the original dropdown.
  'Vitals Assessment',
];

/** Review intervals suggested by the assigned clearance level. */
const REVIEW_INTERVAL_DAYS: Record<FitnessStatus, number> = {
  Fit: 180,
  'Fit with Precautions': 90,
  'Fit with Restrictions': 14,
  'Temporarily Unfit': 7,
  'Pending Review': 7,
  'Not Cleared': 7,
};

const FITNESS_TONE_CLASS: Record<FitnessStatus, string> = {
  Fit: 'border-ok-500 bg-ok-50 text-ok-700',
  'Fit with Precautions': 'border-info-500 bg-info-50 text-info-700',
  'Fit with Restrictions': 'border-warn-500 bg-warn-50 text-warn-700',
  'Temporarily Unfit': 'border-danger-500 bg-danger-50 text-danger-700',
  'Pending Review': 'border-accent-500 bg-accent-50 text-accent-700',
  'Not Cleared': 'border-ink-muted bg-surface-sunken text-ink',
};

interface VitalsDraft {
  bpSystolic: number | null;
  bpDiastolic: number | null;
  pulse: number | null;
  temperature: number | null;
  spo2: number | null;
  bloodGlucose: number | null;
  bmi: number | null;
}

const EMPTY_VITALS: VitalsDraft = {
  bpSystolic: null,
  bpDiastolic: null,
  pulse: null,
  temperature: null,
  spo2: null,
  bloodGlucose: null,
  bmi: null,
};

export interface ClinicVisitModalProps {
  open: boolean;
  onClose: () => void;
  workers: Worker[];
  initialWorker: Worker | null;
  physicianName: string;
  nurseName: string;
  /** True when the active persona may sign a fitness-to-work decision. */
  canSignFitness: boolean;
  onSave: (input: SaveVisitInput) => void;
}

export function ClinicVisitModal({
  open,
  onClose,
  workers,
  initialWorker,
  physicianName,
  nurseName,
  canSignFitness,
  onSave,
}: ClinicVisitModalProps) {
  const [workerId, setWorkerId] = useState('');
  const [visitReason, setVisitReason] = useState<VisitReason>('Follow-up');
  const [physician, setPhysician] = useState(physicianName);
  const [nurse, setNurse] = useState(nurseName);
  const [vitals, setVitals] = useState<VitalsDraft>(EMPTY_VITALS);
  const [diagnosis, setDiagnosis] = useState('');
  const [actionTaken, setActionTaken] = useState('');
  const [notes, setNotes] = useState('');
  const [fitness, setFitness] = useState<FitnessStatus>('Fit');
  const [restrictions, setRestrictions] = useState<string[]>([]);
  const [followUp, setFollowUp] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [reviewIntervalTouched, setReviewIntervalTouched] = useState(false);

  /**
   * CRITICAL FIX — the original seeded `useState(initialWorker?.id ...)`, which
   * only runs on first mount. Because the modal stayed mounted and merely
   * returned null when closed, opening it for a second worker still showed the
   * first: a clinician could record vitals, a diagnosis and a fitness
   * certificate against the wrong patient. State is now rebuilt every time the
   * dialog opens or the target worker changes.
   */
  useEffect(() => {
    if (!open) return;
    const target = initialWorker ?? workers[0] ?? null;
    setWorkerId(target?.id ?? '');
    setVisitReason(target && target.lastVisitDate ? 'Follow-up' : 'Routine Check');
    setPhysician(physicianName);
    setNurse(nurseName);
    // Seeding vitals with plausible-looking defaults (130/85, glucose 115)
    // meant an untouched form saved invented readings into the record.
    setVitals(EMPTY_VITALS);
    setDiagnosis('');
    setActionTaken('');
    setNotes('');
    setFitness(target?.fitnessStatus ?? 'Fit');
    setRestrictions(target?.restrictions ?? []);
    setFollowUp(addDays(today(), REVIEW_INTERVAL_DAYS[target?.fitnessStatus ?? 'Fit']));
    setSubmitted(false);
    setReviewIntervalTouched(false);
  }, [open, initialWorker?.id, physicianName, nurseName]);

  const worker = useMemo(() => workers.find((w) => w.id === workerId) ?? null, [workerId, workers]);

  // Changing the clearance level moves the suggested review date with it,
  // unless the clinician has already set one deliberately.
  useEffect(() => {
    if (!open || reviewIntervalTouched) return;
    setFollowUp(addDays(today(), REVIEW_INTERVAL_DAYS[fitness]));
  }, [fitness, open, reviewIntervalTouched]);

  const vitalErrors = useMemo(
    () => validateVitals(vitals as Partial<VitalSigns>),
    [vitals],
  );

  const liveFlags = useMemo(() => {
    const complete: VitalSigns = {
      bpSystolic: vitals.bpSystolic ?? 0,
      bpDiastolic: vitals.bpDiastolic ?? 0,
      pulse: vitals.pulse ?? 0,
      temperature: vitals.temperature ?? 36.8,
      spo2: vitals.spo2 ?? 100,
      bloodGlucose: vitals.bloodGlucose ?? undefined,
      bmi: vitals.bmi ?? 0,
    };
    // Only flag fields the clinician has actually entered.
    return flagVitals(complete).filter((flag) => vitals[flag.key] !== null);
  }, [vitals]);

  const formErrors = useMemo(() => {
    const errors: Record<string, string> = { ...vitalErrors };
    if (!workerId) errors.workerId = 'Select the worker this encounter relates to.';
    if (!physician.trim()) {
      errors.physician = canSignFitness
        ? 'Attending physician is required.'
        : 'Name the physician signing this decision — it cannot be attributed to you.';
    }
    if (followUp && !isValidISODate(followUp)) errors.followUp = 'Enter a valid review date.';
    if (followUp && isValidISODate(followUp) && followUp < today()) {
      errors.followUp = 'The next review date cannot be in the past.';
    }
    if (fitness === 'Fit with Restrictions' && restrictions.length === 0) {
      errors.restrictions = 'Select at least one restriction for a restricted clearance.';
    }
    if (fitness === 'Temporarily Unfit' && !diagnosis.trim()) {
      errors.diagnosis = 'A clinical justification is required to declare a worker unfit.';
    }
    return errors;
  }, [
    canSignFitness,
    diagnosis,
    fitness,
    followUp,
    physician,
    restrictions.length,
    vitalErrors,
    workerId,
  ]);

  const errorCount = Object.keys(formErrors).length;
  const showErrors = submitted;

  const toggleRestriction = (restriction: string) =>
    setRestrictions((current) =>
      current.includes(restriction)
        ? current.filter((r) => r !== restriction)
        : [...current, restriction],
    );

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    setSubmitted(true);
    if (errorCount > 0 || !worker) return;

    onSave({
      workerId: worker.id,
      visitDate: today(),
      visitReason,
      physicianName: physician.trim(),
      nurseName: nurse.trim(),
      vitals: {
        bpSystolic: vitals.bpSystolic!,
        bpDiastolic: vitals.bpDiastolic!,
        pulse: vitals.pulse!,
        temperature: vitals.temperature!,
        spo2: vitals.spo2!,
        bloodGlucose: vitals.bloodGlucose ?? undefined,
        bmi: vitals.bmi!,
      },
      diagnosis: diagnosis.trim(),
      actionTaken: actionTaken.trim(),
      fitnessAssigned: fitness,
      restrictionsAssigned: normaliseRestrictions(restrictions),
      nextFollowUpDueDate: followUp || undefined,
      notes: notes.trim(),
    });
    onClose();
  };

  const criticalFlags = liveFlags.filter((f) => f.severity === 'critical');

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title="Record clinic visit"
      description="Log the encounter, capture vitals and issue a fitness-to-work decision."
      dismissOnBackdrop={false}
      leading={
        <span
          className="grid size-11 shrink-0 place-items-center rounded-control bg-brand-600 text-white"
          aria-hidden
        >
          <Stethoscope className="size-5" />
        </span>
      }
      footer={
        <>
          {showErrors && errorCount > 0 && (
            <span className="mr-auto text-2xs font-medium text-danger-600" role="alert">
              {errorCount} field{errorCount === 1 ? '' : 's'} need attention
            </span>
          )}
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          {/* Submits via the `form` attribute only. Adding onClick as well
              fired the handler twice and saved two identical visit records. */}
          <Button variant="primary" type="submit" form="clinic-visit-form">
            Save visit & sign off
          </Button>
        </>
      }
    >
      <form id="clinic-visit-form" onSubmit={handleSubmit} className="space-y-6" noValidate>
        {workers.length === 0 ? (
          <Alert tone="warn" title="No workers in the register">
            Add or import a worker before recording a clinic visit.
          </Alert>
        ) : (
          <>
            {/* ---- Patient ---- */}
            <section className="rounded-card border border-line bg-surface-sunken/50 p-4">
              <Field
                label="Patient"
                required
                error={showErrors ? formErrors.workerId : undefined}
                hint="The record this encounter will be written to."
              >
                {(props) => (
                  <Select
                    {...props}
                    value={workerId}
                    onChange={(event) => setWorkerId(event.target.value)}
                    invalid={showErrors && Boolean(formErrors.workerId)}
                  >
                    <option value="">Select a worker…</option>
                    {workers.map((candidate) => (
                      <option key={candidate.id} value={candidate.id}>
                        {candidate.fullName} — {candidate.workerId} · {candidate.contractorName}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>

              {worker && (
                <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3">
                  <span
                    className="grid size-8 place-items-center rounded-control bg-surface font-mono text-2xs font-semibold text-ink-soft"
                    aria-hidden
                  >
                    {initials(worker.fullName)}
                  </span>
                  <span className="text-xs text-ink-muted">Current status</span>
                  <FitnessBadge status={worker.fitnessStatus} />
                  <RiskBadge category={worker.medicalRiskCategory} />
                  {worker.conditions.map((condition) => (
                    <Badge
                      key={condition.id}
                      tone={condition.controlStatus === 'Uncontrolled' ? 'danger' : 'neutral'}
                    >
                      {condition.conditionType}
                    </Badge>
                  ))}
                </div>
              )}
            </section>

            {/* ---- Encounter meta ---- */}
            <section className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Field label="Reason for visit">
                {(props) => (
                  <Select
                    {...props}
                    value={visitReason}
                    onChange={(event) => setVisitReason(event.target.value as VisitReason)}
                  >
                    {VISIT_REASONS.map((reason) => (
                      <option key={reason} value={reason}>
                        {reason}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>

              <Field
                label="Attending physician"
                required
                hint={
                  canSignFitness
                    ? undefined
                    : 'You are not authorised to sign a fitness decision — record the physician who did.'
                }
                error={showErrors ? formErrors.physician : undefined}
              >
                {(props) => (
                  <Input
                    {...props}
                    value={physician}
                    onChange={(event) => setPhysician(event.target.value)}
                    placeholder="Signing physician"
                    invalid={showErrors && Boolean(formErrors.physician)}
                    autoComplete="off"
                  />
                )}
              </Field>

              <Field label="Attending nurse" hint="Optional.">
                {(props) => (
                  <Input
                    {...props}
                    value={nurse}
                    onChange={(event) => setNurse(event.target.value)}
                    placeholder="Nurse present at the encounter"
                    autoComplete="off"
                  />
                )}
              </Field>
            </section>

            {/* ---- Vitals ---- */}
            <section className="rounded-card border border-brand-200 bg-brand-50/40 p-4">
              <h3 className="flex items-center gap-2 text-xs font-semibold tracking-wide text-brand-700 uppercase">
                <HeartPulse className="size-4" aria-hidden />
                Vital signs
              </h3>

              <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                <Field
                  label="Systolic BP"
                  required
                  error={showErrors ? formErrors.bpSystolic : undefined}
                >
                  {(props) => (
                    <NumberInput
                      {...props}
                      value={vitals.bpSystolic}
                      onValueChange={(value) => setVitals((v) => ({ ...v, bpSystolic: value }))}
                      invalid={showErrors && Boolean(formErrors.bpSystolic)}
                      suffix="mmHg"
                      placeholder="120"
                    />
                  )}
                </Field>

                <Field
                  label="Diastolic BP"
                  required
                  error={showErrors ? formErrors.bpDiastolic : undefined}
                >
                  {(props) => (
                    <NumberInput
                      {...props}
                      value={vitals.bpDiastolic}
                      onValueChange={(value) => setVitals((v) => ({ ...v, bpDiastolic: value }))}
                      invalid={showErrors && Boolean(formErrors.bpDiastolic)}
                      suffix="mmHg"
                      placeholder="80"
                    />
                  )}
                </Field>

                <Field label="Pulse" required error={showErrors ? formErrors.pulse : undefined}>
                  {(props) => (
                    <NumberInput
                      {...props}
                      value={vitals.pulse}
                      onValueChange={(value) => setVitals((v) => ({ ...v, pulse: value }))}
                      invalid={showErrors && Boolean(formErrors.pulse)}
                      suffix="bpm"
                      placeholder="72"
                    />
                  )}
                </Field>

                <Field label="SpO₂" required error={showErrors ? formErrors.spo2 : undefined}>
                  {(props) => (
                    <NumberInput
                      {...props}
                      value={vitals.spo2}
                      onValueChange={(value) => setVitals((v) => ({ ...v, spo2: value }))}
                      invalid={showErrors && Boolean(formErrors.spo2)}
                      suffix="%"
                      placeholder="98"
                    />
                  )}
                </Field>

                <Field
                  label="Temperature"
                  required
                  error={showErrors ? formErrors.temperature : undefined}
                >
                  {(props) => (
                    <NumberInput
                      {...props}
                      value={vitals.temperature}
                      onValueChange={(value) => setVitals((v) => ({ ...v, temperature: value }))}
                      invalid={showErrors && Boolean(formErrors.temperature)}
                      step={0.1}
                      suffix="°C"
                      placeholder="36.8"
                    />
                  )}
                </Field>

                <Field
                  label="Blood glucose"
                  hint="Optional"
                  error={showErrors ? formErrors.bloodGlucose : undefined}
                >
                  {(props) => (
                    <NumberInput
                      {...props}
                      value={vitals.bloodGlucose}
                      onValueChange={(value) => setVitals((v) => ({ ...v, bloodGlucose: value }))}
                      invalid={showErrors && Boolean(formErrors.bloodGlucose)}
                      suffix="mg/dL"
                      placeholder="—"
                    />
                  )}
                </Field>

                <Field label="BMI" required error={showErrors ? formErrors.bmi : undefined}>
                  {(props) => (
                    <NumberInput
                      {...props}
                      value={vitals.bmi}
                      onValueChange={(value) => setVitals((v) => ({ ...v, bmi: value }))}
                      invalid={showErrors && Boolean(formErrors.bmi)}
                      step={0.1}
                      suffix="kg/m²"
                      placeholder="24.5"
                    />
                  )}
                </Field>
              </div>

              {liveFlags.length > 0 && (
                <Alert
                  tone={criticalFlags.length > 0 ? 'danger' : 'warn'}
                  icon={<AlertCircle />}
                  title={
                    criticalFlags.length > 0
                      ? 'Critical reading — clinical review required'
                      : 'Readings outside the reference range'
                  }
                  className="mt-3"
                >
                  <ul className="space-y-0.5">
                    {liveFlags.map((flag) => (
                      <li key={flag.key}>{flag.message}</li>
                    ))}
                  </ul>
                </Alert>
              )}
            </section>

            {/* ---- Clearance ---- */}
            <section className="space-y-3">
              <div>
                <h3 className="flex items-center gap-2 text-xs font-semibold tracking-wide text-ink-soft uppercase">
                  <UserCheck className="size-4" aria-hidden />
                  Fitness-to-work clearance
                </h3>
                <p className="mt-0.5 text-2xs text-ink-muted">
                  Determines site access and the suggested review interval.
                </p>
              </div>

              <OptionGrid
                ariaLabel="Fitness-to-work clearance"
                options={FITNESS_STATUSES}
                value={fitness}
                onChange={setFitness}
                toneFor={(status) => FITNESS_TONE_CLASS[status]}
              />
            </section>

            <section className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold tracking-wide text-ink-soft uppercase">
                  Operational work restrictions
                </h3>
                {restrictions.length > 0 && (
                  <Badge tone="warn">{restrictions.length} selected</Badge>
                )}
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {WORK_RESTRICTIONS.map((restriction) => (
                  <CheckboxRow
                    key={restriction}
                    label={restriction}
                    checked={restrictions.includes(restriction)}
                    onChange={() => toggleRestriction(restriction)}
                  />
                ))}
              </div>

              {showErrors && formErrors.restrictions && (
                <p className="text-2xs font-medium text-danger-600" role="alert">
                  {formErrors.restrictions}
                </p>
              )}
            </section>

            {/* ---- Clinical narrative ---- */}
            <section className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field
                label="Clinical diagnosis / findings"
                required={fitness === 'Temporarily Unfit'}
                error={showErrors ? formErrors.diagnosis : undefined}
              >
                {(props) => (
                  <Textarea
                    {...props}
                    value={diagnosis}
                    onChange={(event) => setDiagnosis(event.target.value)}
                    placeholder="Assessment, examination findings, differential…"
                    invalid={showErrors && Boolean(formErrors.diagnosis)}
                  />
                )}
              </Field>

              {/* This field existed in state but had no input rendered, so the
                  value saved to every record was a hard-coded placeholder. */}
              <Field label="Action taken" hint="Treatment, referral or advice given.">
                {(props) => (
                  <Textarea
                    {...props}
                    value={actionTaken}
                    onChange={(event) => setActionTaken(event.target.value)}
                    placeholder="Medication adjusted, referral raised, restriction issued…"
                  />
                )}
              </Field>

              <Field
                label="Next follow-up due"
                error={showErrors ? formErrors.followUp : undefined}
                hint={`Suggested interval for "${fitness}": ${REVIEW_INTERVAL_DAYS[fitness]} days.`}
              >
                {(props) => (
                  <Input
                    {...props}
                    type="date"
                    value={followUp}
                    min={today()}
                    onChange={(event) => {
                      setReviewIntervalTouched(true);
                      setFollowUp(event.target.value);
                    }}
                    invalid={showErrors && Boolean(formErrors.followUp)}
                  />
                )}
              </Field>

              <Field label="Additional notes" hint="Optional context for the next clinician.">
                {(props) => (
                  <Textarea
                    {...props}
                    value={notes}
                    onChange={(event) => setNotes(event.target.value)}
                    placeholder="Compliance, patient-reported symptoms, handover notes…"
                  />
                )}
              </Field>
            </section>
          </>
        )}
      </form>
    </Modal>
  );
}
