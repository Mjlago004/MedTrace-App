import React from 'react';
import { ArrowRight } from 'lucide-react';
import { cn } from '../../lib/utils';
import type { Tone } from './Badge';

const ACCENT: Record<Tone, { icon: string; bar: string; value: string }> = {
  neutral: { icon: 'bg-surface-sunken text-ink-soft', bar: 'bg-ink-faint', value: 'text-ink' },
  brand: { icon: 'bg-brand-50 text-brand-600', bar: 'bg-brand-500', value: 'text-ink' },
  ok: { icon: 'bg-ok-50 text-ok-600', bar: 'bg-ok-500', value: 'text-ok-700' },
  warn: { icon: 'bg-warn-50 text-warn-600', bar: 'bg-warn-500', value: 'text-warn-700' },
  danger: { icon: 'bg-danger-50 text-danger-600', bar: 'bg-danger-500', value: 'text-danger-700' },
  info: { icon: 'bg-info-50 text-info-600', bar: 'bg-info-500', value: 'text-info-700' },
  accent: { icon: 'bg-accent-50 text-accent-600', bar: 'bg-accent-500', value: 'text-accent-700' },
};

export interface StatCardProps {
  label: string;
  value: React.ReactNode;
  /** Short qualifier shown beside the value (e.g. "3 critical"). */
  delta?: React.ReactNode;
  hint?: React.ReactNode;
  icon?: React.ReactNode;
  tone?: Tone;
  onActivate?: () => void;
  /** 0–100; renders a progress rail under the value. */
  progress?: number;
}

/**
 * KPI tile. Interactive tiles are real buttons — the originals were `<div
 * onClick>`, invisible to keyboard and screen-reader users.
 */
export function StatCard({
  label,
  value,
  delta,
  hint,
  icon,
  tone = 'neutral',
  onActivate,
  progress,
}: StatCardProps) {
  const accent = ACCENT[tone];

  const className = cn(
    'group relative w-full overflow-hidden rounded-card border border-line bg-surface p-4 text-left shadow-card',
    'transition-[box-shadow,transform,border-color] duration-200 ease-out',
    onActivate && 'cursor-pointer hover:-translate-y-0.5 hover:border-line-strong hover:shadow-raised',
  );

  const content = (
    <>
      <div className="flex items-start justify-between gap-3">
        <p className="text-2xs font-semibold tracking-wide text-ink-muted uppercase">{label}</p>
        {icon && (
          <span
            className={cn(
              'grid size-8 shrink-0 place-items-center rounded-control [&>svg]:size-4',
              'transition-transform duration-200 ease-out group-hover:scale-105',
              accent.icon,
            )}
            aria-hidden
          >
            {icon}
          </span>
        )}
      </div>

      <div className="mt-2.5 flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <span className={cn('text-3xl leading-none font-semibold tabular-nums', accent.value)}>
          {value}
        </span>
        {delta && <span className="text-xs font-medium text-ink-muted">{delta}</span>}
      </div>

      {typeof progress === 'number' && (
        <div
          className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-surface-sunken"
          role="progressbar"
          aria-valuenow={Math.round(progress)}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={`${label} progress`}
        >
          <span
            className={cn('block h-full rounded-full transition-[width] duration-500 ease-out', accent.bar)}
            style={{ width: `${Math.max(0, Math.min(100, progress))}%` }}
          />
        </div>
      )}

      {hint && (
        <p className="mt-2 flex items-center gap-1 text-2xs text-ink-muted">
          <span className="min-w-0 truncate">{hint}</span>
          {onActivate && (
            <ArrowRight
              className="size-3 shrink-0 opacity-0 transition-all duration-200 group-hover:translate-x-0.5 group-hover:opacity-100"
              aria-hidden
            />
          )}
        </p>
      )}
    </>
  );

  // Rendered as two explicit branches rather than a dynamic tag: an interactive
  // tile must be a real <button> so it is reachable by keyboard and announced
  // correctly, and a static one must not be.
  if (onActivate) {
    return (
      <button type="button" onClick={onActivate} className={className}>
        {content}
      </button>
    );
  }
  return <div className={className}>{content}</div>;
}

/** Compact label/value pair used inside detail panels. */
export function DataPoint({
  label,
  value,
  mono,
  className,
}: {
  label: React.ReactNode;
  value: React.ReactNode;
  mono?: boolean;
  className?: string;
}) {
  return (
    <div className={cn('min-w-0', className)}>
      <dt className="text-2xs font-medium tracking-wide text-ink-muted uppercase">{label}</dt>
      <dd className={cn('mt-0.5 truncate text-sm font-medium text-ink', mono && 'font-mono')}>
        {value}
      </dd>
    </div>
  );
}
