import { cn } from '../../lib/utils';
import { VITAL_RANGES, classifyVital, type VitalKey } from '../../lib/clinical';

const SEVERITY_STYLES = {
  normal: 'border-line bg-surface-sunken text-ink-soft',
  warn: 'border-warn-200 bg-warn-50 text-warn-700',
  critical: 'border-danger-200 bg-danger-50 text-danger-700',
} as const;

/**
 * A single vital reading, colour-coded against its reference range.
 * Replaces hand-written spans that hard-coded "text-blue-700" regardless of
 * whether the reading was normal or life-threatening.
 */
export function VitalChip({
  vitalKey,
  value,
  label,
  secondary,
  showUnit = false,
  size = 'sm',
}: {
  vitalKey: VitalKey;
  value: number | undefined | null;
  label?: string;
  /** Second half of a paired reading, e.g. diastolic in "138/88". */
  secondary?: number;
  showUnit?: boolean;
  size?: 'sm' | 'md';
}) {
  if (value === undefined || value === null || !Number.isFinite(value)) return null;

  const range = VITAL_RANGES[vitalKey];
  const primarySeverity = classifyVital(vitalKey, value);
  const secondarySeverity =
    secondary !== undefined ? classifyVital('bpDiastolic', secondary) : 'normal';
  // A paired reading takes the worse of the two.
  const severity =
    primarySeverity === 'critical' || secondarySeverity === 'critical'
      ? 'critical'
      : primarySeverity === 'warn' || secondarySeverity === 'warn'
        ? 'warn'
        : 'normal';

  const display = secondary !== undefined ? `${value}/${secondary}` : `${value}`;
  const srLabel = `${range.label} ${display} ${range.unit}${severity !== 'normal' ? ` — ${severity}` : ''}`;

  return (
    <span
      title={srLabel}
      className={cn(
        'inline-flex items-center gap-1 rounded-md border font-mono whitespace-nowrap',
        size === 'sm' ? 'px-1.5 py-0.5 text-2xs' : 'px-2 py-1 text-xs',
        SEVERITY_STYLES[severity],
      )}
    >
      {label && <span className="font-sans font-medium opacity-70">{label}</span>}
      <span className="font-semibold">{display}</span>
      {showUnit && <span className="font-sans opacity-60">{range.unit}</span>}
      <span className="sr-only">{srLabel}</span>
    </span>
  );
}

/** Full vitals panel used in worker detail and visit review. */
export function VitalsGrid({
  vitals,
  className,
}: {
  vitals: {
    bpSystolic: number;
    bpDiastolic: number;
    pulse: number;
    temperature: number;
    spo2: number;
    bloodGlucose?: number;
    bmi: number;
  };
  className?: string;
}) {
  const items: { key: VitalKey; value: number | undefined; display: string }[] = [
    { key: 'bpSystolic', value: vitals.bpSystolic, display: `${vitals.bpSystolic}/${vitals.bpDiastolic}` },
    { key: 'pulse', value: vitals.pulse, display: String(vitals.pulse) },
    { key: 'spo2', value: vitals.spo2, display: String(vitals.spo2) },
    { key: 'temperature', value: vitals.temperature, display: vitals.temperature.toFixed(1) },
    { key: 'bloodGlucose', value: vitals.bloodGlucose, display: String(vitals.bloodGlucose ?? '—') },
    { key: 'bmi', value: vitals.bmi, display: vitals.bmi.toFixed(1) },
  ];

  return (
    <dl className={cn('grid grid-cols-2 gap-2 sm:grid-cols-3', className)}>
      {items.map(({ key, value, display }) => {
        const range = VITAL_RANGES[key];
        const severity = classifyVital(key, value);
        return (
          <div
            key={key}
            className={cn(
              'rounded-control border px-3 py-2',
              severity === 'critical'
                ? 'border-danger-200 bg-danger-50'
                : severity === 'warn'
                  ? 'border-warn-200 bg-warn-50'
                  : 'border-line bg-surface',
            )}
          >
            <dt className="text-2xs font-medium tracking-wide text-ink-muted uppercase">
              {range.label}
            </dt>
            <dd
              className={cn(
                'mt-0.5 font-mono text-base font-semibold',
                severity === 'critical'
                  ? 'text-danger-700'
                  : severity === 'warn'
                    ? 'text-warn-700'
                    : 'text-ink',
              )}
            >
              {display}
              <span className="ml-1 font-sans text-2xs font-normal text-ink-muted">
                {range.unit}
              </span>
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
