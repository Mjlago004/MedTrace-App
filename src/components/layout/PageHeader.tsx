import React from 'react';
import { cn } from '../../lib/utils';

/**
 * Consistent page header.
 *
 * Every screen previously opened with its own full-width dark gradient banner
 * carrying three competing badges and a paragraph of marketing copy — roughly
 * a fifth of the viewport before any data appeared. One quiet, uniform header
 * gives the operator their content immediately.
 */
export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
  meta,
  className,
}: {
  eyebrow?: React.ReactNode;
  title: string;
  description?: string;
  actions?: React.ReactNode;
  meta?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex flex-wrap items-start justify-between gap-4', className)}>
      <div className="min-w-0 max-w-2xl">
        {eyebrow && (
          <p className="mb-1 flex items-center gap-2 text-2xs font-semibold tracking-wide text-brand-600 uppercase">
            {eyebrow}
          </p>
        )}
        <h1 className="text-2xl font-semibold tracking-tight text-ink">{title}</h1>
        {description && <p className="mt-1 text-sm text-ink-muted">{description}</p>}
        {meta && <div className="mt-3 flex flex-wrap items-center gap-2">{meta}</div>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

/** Vertical rhythm wrapper shared by every screen. */
export function PageBody({ children }: { children: React.ReactNode }) {
  return <div className="space-y-6 pb-16">{children}</div>;
}
