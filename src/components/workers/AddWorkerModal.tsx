import React, { useEffect, useMemo, useState } from 'react';
import { UserPlus } from 'lucide-react';
import type { Contractor, FitnessStatus, Worker } from '../../types';
import {
  FITNESS_STATUSES,
  assessRisk,
  isPlausibleCivilId,
  isElevatedRisk,
} from '../../lib/clinical';
import { addDays, today } from '../../lib/dates';
import { createId, nextWorkerNumber } from '../../lib/ids';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Field, Input, Select } from '../ui/Field';
import { Alert } from '../ui/Feedback';

export interface AddWorkerModalProps {
  open: boolean;
  onClose: () => void;
  contractors: Contractor[];
  existingWorkers: Worker[];
  onAdd: (worker: Worker) => void;
}

interface FormState {
  fullName: string;
  civilId: string;
  workerId: string;
  gender: Worker['gender'];
  age: string;
  nationality: string;
  contractorId: string;
  subcontractorName: string;
  tradeJobTitle: string;
  siteLocation: string;
  contactPhone: string;
  emergencyName: string;
  emergencyRelationship: string;
  emergencyPhone: string;
  fitnessStatus: FitnessStatus;
}

function blankForm(contractors: Contractor[], existing: Worker[]): FormState {
  return {
    fullName: '',
    civilId: '',
    // Derived from the highest existing number rather than a 4-digit random
    // value, which collided often enough to corrupt records.
    workerId: nextWorkerNumber(existing),
    gender: 'Male',
    age: '',
    nationality: '',
    contractorId: contractors[0]?.id ?? '',
    subcontractorName: '',
    tradeJobTitle: '',
    siteLocation: contractors[0]?.projectLocation ?? '',
    contactPhone: '',
    emergencyName: '',
    emergencyRelationship: '',
    emergencyPhone: '',
    fitnessStatus: 'Pending Review',
  };
}

export function AddWorkerModal({
  open,
  onClose,
  contractors,
  existingWorkers,
  onAdd,
}: AddWorkerModalProps) {
  const [form, setForm] = useState<FormState>(() => blankForm(contractors, existingWorkers));
  const [submitted, setSubmitted] = useState(false);

  // The old form never reset: reopening it showed the previous submission
  // *and* reused the same generated worker ID, guaranteeing a duplicate.
  useEffect(() => {
    if (!open) return;
    setForm(blankForm(contractors, existingWorkers));
    setSubmitted(false);
  }, [open]);

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const errors = useMemo(() => {
    const next: Partial<Record<keyof FormState, string>> = {};

    if (!form.fullName.trim()) next.fullName = 'Worker name is required.';
    else if (form.fullName.trim().length < 3) next.fullName = 'Enter the full legal name.';

    if (!form.civilId.trim()) next.civilId = 'Civil ID is required.';
    else if (!isPlausibleCivilId(form.civilId))
      next.civilId = 'Emirates ID must contain 15 digits (e.g. 784-1990-1234567-1).';
    else if (
      existingWorkers.some(
        (w) => w.civilId.replace(/\D/g, '') === form.civilId.replace(/\D/g, ''),
      )
    )
      next.civilId = 'A worker with this civil ID is already registered.';

    if (!form.workerId.trim()) next.workerId = 'Worker ID is required.';
    else if (existingWorkers.some((w) => w.workerId === form.workerId.trim()))
      next.workerId = 'This worker ID is already in use.';

    const age = Number(form.age);
    if (!form.age.trim()) next.age = 'Age is required.';
    else if (!Number.isFinite(age) || age < 18 || age > 75)
      next.age = 'Age must be between 18 and 75.';

    if (!form.contractorId) next.contractorId = 'Select the employing contractor.';
    if (!form.tradeJobTitle.trim()) next.tradeJobTitle = 'Trade or job title is required.';
    if (!form.siteLocation.trim()) next.siteLocation = 'Site location is required.';

    return next;
  }, [existingWorkers, form]);

  const errorCount = Object.keys(errors).length;

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    setSubmitted(true);
    if (errorCount > 0) return;

    const contractor = contractors.find((c) => c.id === form.contractorId);
    if (!contractor) return;

    const age = Number(form.age);
    // Risk is computed, never picked from a dropdown by whoever typed the form.
    const assessment = assessRisk({ conditions: [], age });
    const now = today();

    const worker: Worker = {
      // Internal key is separate from the human-facing worker number, so
      // editing one can never collide with another record's identity.
      id: createId('WKR'),
      workerId: form.workerId.trim(),
      civilId: form.civilId.trim(),
      fullName: form.fullName.trim().replace(/\s+/g, ' '),
      gender: form.gender,
      age,
      nationality: form.nationality.trim() || 'Not specified',
      contractorId: contractor.id,
      contractorName: contractor.name,
      subcontractorName: form.subcontractorName.trim() || undefined,
      tradeJobTitle: form.tradeJobTitle.trim(),
      siteLocation: form.siteLocation.trim(),
      contactPhone: form.contactPhone.trim(),
      emergencyContact: {
        name: form.emergencyName.trim(),
        relationship: form.emergencyRelationship.trim(),
        phone: form.emergencyPhone.trim(),
      },
      fitnessStatus: form.fitnessStatus,
      restrictions: [],
      medicalRiskCategory: assessment.category,
      lastVisitDate: '',
      nextFollowUpDate: addDays(now, form.fitnessStatus === 'Fit' ? 180 : 14),
      isHighRisk: isElevatedRisk(assessment.category),
      conditions: [],
      createdDate: now,
      lastUpdatedDate: now,
    };

    onAdd(worker);
    onClose();
  };

  const showError = (key: keyof FormState) => (submitted ? errors[key] : undefined);

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="md"
      title="Add worker to master register"
      description="Creates a new personnel record. Medical history is captured at the first clinic visit."
      dismissOnBackdrop={false}
      leading={
        <span
          className="grid size-11 shrink-0 place-items-center rounded-control bg-brand-600 text-white"
          aria-hidden
        >
          <UserPlus className="size-5" />
        </span>
      }
      footer={
        <>
          {submitted && errorCount > 0 && (
            <span className="mr-auto text-2xs font-medium text-danger-600" role="alert">
              {errorCount} field{errorCount === 1 ? '' : 's'} need attention
            </span>
          )}
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" form="add-worker-form">
            Add to register
          </Button>
        </>
      }
    >
      <form id="add-worker-form" onSubmit={handleSubmit} className="space-y-5" noValidate>
        {contractors.length === 0 && (
          <Alert tone="warn" title="No contractors configured">
            A worker must be attached to a contractor before they can be registered.
          </Alert>
        )}

        <section className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Full legal name" required error={showError('fullName')}>
            {(props) => (
              <Input
                {...props}
                value={form.fullName}
                onChange={(event) => set('fullName', event.target.value)}
                placeholder="e.g. Tariq Al-Mansoori"
                invalid={Boolean(showError('fullName'))}
                data-autofocus
                autoComplete="off"
              />
            )}
          </Field>

          <Field
            label="Civil ID (Emirates ID)"
            required
            error={showError('civilId')}
            hint="15 digits, e.g. 784-1990-1234567-1"
          >
            {(props) => (
              <Input
                {...props}
                value={form.civilId}
                onChange={(event) => set('civilId', event.target.value)}
                placeholder="784-1990-1234567-1"
                className="font-mono"
                invalid={Boolean(showError('civilId'))}
                autoComplete="off"
                inputMode="numeric"
              />
            )}
          </Field>
        </section>

        <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Field label="Worker ID" required error={showError('workerId')}>
            {(props) => (
              <Input
                {...props}
                value={form.workerId}
                onChange={(event) => set('workerId', event.target.value)}
                className="font-mono"
                invalid={Boolean(showError('workerId'))}
              />
            )}
          </Field>

          <Field label="Age" required error={showError('age')}>
            {(props) => (
              <Input
                {...props}
                type="number"
                min={18}
                max={75}
                value={form.age}
                onChange={(event) => set('age', event.target.value)}
                placeholder="35"
                invalid={Boolean(showError('age'))}
              />
            )}
          </Field>

          <Field label="Gender">
            {(props) => (
              <Select
                {...props}
                value={form.gender}
                onChange={(event) => set('gender', event.target.value as Worker['gender'])}
              >
                <option value="Male">Male</option>
                <option value="Female">Female</option>
              </Select>
            )}
          </Field>

          <Field label="Nationality">
            {(props) => (
              <Input
                {...props}
                value={form.nationality}
                onChange={(event) => set('nationality', event.target.value)}
                placeholder="e.g. India"
                autoComplete="off"
              />
            )}
          </Field>
        </section>

        <section className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Contractor" required error={showError('contractorId')}>
            {(props) => (
              <Select
                {...props}
                value={form.contractorId}
                onChange={(event) => {
                  const contractor = contractors.find((c) => c.id === event.target.value);
                  setForm((prev) => ({
                    ...prev,
                    contractorId: event.target.value,
                    siteLocation: prev.siteLocation || contractor?.projectLocation || '',
                  }));
                }}
                invalid={Boolean(showError('contractorId'))}
              >
                <option value="">Select contractor…</option>
                {contractors.map((contractor) => (
                  <option key={contractor.id} value={contractor.id}>
                    {contractor.name} ({contractor.code})
                  </option>
                ))}
              </Select>
            )}
          </Field>

          <Field label="Subcontractor / agency" hint="Leave blank for direct hire.">
            {(props) => (
              <Input
                {...props}
                value={form.subcontractorName}
                onChange={(event) => set('subcontractorName', event.target.value)}
                placeholder="Direct hire"
                autoComplete="off"
              />
            )}
          </Field>

          <Field label="Trade / job title" required error={showError('tradeJobTitle')}>
            {(props) => (
              <Input
                {...props}
                value={form.tradeJobTitle}
                onChange={(event) => set('tradeJobTitle', event.target.value)}
                placeholder="e.g. Senior Pipefitter"
                invalid={Boolean(showError('tradeJobTitle'))}
                autoComplete="off"
              />
            )}
          </Field>

          <Field label="Site location" required error={showError('siteLocation')}>
            {(props) => (
              <Input
                {...props}
                value={form.siteLocation}
                onChange={(event) => set('siteLocation', event.target.value)}
                placeholder="e.g. Process Plant Sector 3"
                invalid={Boolean(showError('siteLocation'))}
                autoComplete="off"
              />
            )}
          </Field>
        </section>

        <section className="space-y-3 rounded-card border border-line bg-surface-sunken/50 p-4">
          <h3 className="text-xs font-semibold tracking-wide text-ink-soft uppercase">
            Contact & next of kin
          </h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Worker mobile">
              {(props) => (
                <Input
                  {...props}
                  type="tel"
                  value={form.contactPhone}
                  onChange={(event) => set('contactPhone', event.target.value)}
                  placeholder="+971 50 000 0000"
                  className="font-mono"
                  autoComplete="off"
                />
              )}
            </Field>

            {/* The original hard-coded next-of-kin as "Family Contact / Next of
                Kin" with the worker's own number — useless in an emergency. */}
            <Field label="Emergency contact name">
              {(props) => (
                <Input
                  {...props}
                  value={form.emergencyName}
                  onChange={(event) => set('emergencyName', event.target.value)}
                  placeholder="Full name"
                  autoComplete="off"
                />
              )}
            </Field>

            <Field label="Relationship">
              {(props) => (
                <Input
                  {...props}
                  value={form.emergencyRelationship}
                  onChange={(event) => set('emergencyRelationship', event.target.value)}
                  placeholder="e.g. Brother"
                  autoComplete="off"
                />
              )}
            </Field>

            <Field label="Emergency contact number">
              {(props) => (
                <Input
                  {...props}
                  type="tel"
                  value={form.emergencyPhone}
                  onChange={(event) => set('emergencyPhone', event.target.value)}
                  placeholder="+971 50 000 0000"
                  className="font-mono"
                  autoComplete="off"
                />
              )}
            </Field>
          </div>
        </section>

        <Field
          label="Initial fitness clearance"
          hint="Risk category is calculated from clinical data — it is not set manually."
        >
          {(props) => (
            <Select
              {...props}
              value={form.fitnessStatus}
              onChange={(event) => set('fitnessStatus', event.target.value as FitnessStatus)}
            >
              {FITNESS_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {status}
                </option>
              ))}
            </Select>
          )}
        </Field>
      </form>
    </Modal>
  );
}
