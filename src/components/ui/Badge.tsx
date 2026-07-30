import React from 'react';
import { cn } from '../../lib/utils';
import type { EscalationStatus, FitnessStatus, RiskCategory } from '../../types';

export type Tone = 'neutral' | 'brand' | 'ok' | 'warn' | 'danger' | 'info' | 'accent';

const TONES: Record<Tone, string> = {
  neutral: 'bg-surface-sunken text-ink-soft border-line-strong',
  brand: 'bg-brand-50 text-brand-700 border-brand-200',
  ok: 'bg-ok-50 text-ok-700 border-ok-200',
  warn: 'bg-warn-50 text-warn-700 border-warn-200',
  danger: 'bg-danger-50 text-danger-700 border-danger-200',
  info: 'bg-info-50 text-info-700 border-info-100',
  accent: 'bg-accent-50 text-accent-700 border-accent-100',
};

const SOLID_TONES: Record<Tone, string> = {
  neutral: 'bg-ink-soft text-white border-transparent',
  brand: 'bg-brand-600 text-white border-transparent',
  ok: 'bg-ok-600 text-white border-transparent',
  warn: 'bg-warn-600 text-white border-transparent',
  danger: 'bg-danger-600 text-white border-transparent',
  info: 'bg-info-600 text-white border-transparent',
  accent: 'bg-accent-600 text-white border-transparent',
};

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  tone?: Tone;
  solid?: boolean;
  dot?: boolean;
  icon?: React.ReactNode;
  size?: 'sm' | 'md';
}

export function Badge({
  tone = 'neutral',
  solid = false,
  dot = false,
  icon,
  size = 'sm',
  className,
  children,
  ...rest
}: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex max-w-full items-center gap-1.5 rounded-full border font-semibold',
        size === 'sm' ? 'px-2 py-0.5 text-2xs' : 'px-2.5 py-1 text-xs',
        solid ? SOLID_TONES[tone] : TONES[tone],
        className,
      )}
      {...rest}
    >
      {dot && (
        <span
          className={cn('size-1.5 shrink-0 rounded-full', solid ? 'bg-white/80' : 'bg-current')}
          aria-hidden
        />
      )}
      {icon && <span className="shrink-0 [&>svg]:size-3" aria-hidden>{icon}</span>}
      <span className="truncate">{children}</span>
    </span>
  );
}

/* ------------------------------------------------------------------ *
 * Domain-specific badges — one mapping, used everywhere
 * ------------------------------------------------------------------ */

export const FITNESS_TONE: Record<FitnessStatus, Tone> = {
  Fit: 'ok',
  'Fit with Precautions': 'info',
  'Fit with Restrictions': 'warn',
  'Temporarily Unfit': 'danger',
  'Pending Review': 'accent',
  'Not Cleared': 'neutral',
};

export const RISK_TONE: Record<RiskCategory, Tone> = {
  'Critical Risk': 'danger',
  'High Risk': 'warn',
  'Moderate Risk': 'info',
  'Low Risk': 'ok',
};

export const ESCALATION_TONE: Record<EscalationStatus, Tone> = {
  Overdue: 'danger',
  'In Progress': 'warn',
  Pending: 'info',
  Resolved: 'ok',
};

export function FitnessBadge({
  status,
  size = 'sm',
}: {
  status: FitnessStatus;
  size?: 'sm' | 'md';
}) {
  return (
    <Badge tone={FITNESS_TONE[status]} dot size={size}>
      {status}
    </Badge>
  );
}

export function RiskBadge({
  category,
  size = 'sm',
  solid = false,
}: {
  category: RiskCategory;
  size?: 'sm' | 'md';
  solid?: boolean;
}) {
  return (
    <Badge tone={RISK_TONE[category]} size={size} solid={solid}>
      {category}
    </Badge>
  );
}

export function StatusBadge({
  status,
  size = 'sm',
}: {
  status: EscalationStatus;
  size?: 'sm' | 'md';
}) {
  return (
    <Badge tone={ESCALATION_TONE[status]} dot size={size}>
      {status}
    </Badge>
  );
}
