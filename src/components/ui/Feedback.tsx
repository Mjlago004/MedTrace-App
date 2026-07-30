import React from 'react';
import { AlertTriangle, Inbox, Loader2 } from 'lucide-react';
import { cn } from '../../lib/utils';
import { Button } from './Button';

/* ------------------------------------------------------------------ *
 * Empty state
 * ------------------------------------------------------------------ */

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
  tone = 'neutral',
}: {
  icon?: React.ReactNode;
  title: string;
  description?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
  tone?: 'neutral' | 'ok';
}) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center gap-3 rounded-card border border-dashed border-line-strong',
        'bg-surface-sunken/40 px-6 py-10 text-center',
        className,
      )}
    >
      <span
        className={cn(
          'grid size-11 place-items-center rounded-full [&>svg]:size-5',
          tone === 'ok' ? 'bg-ok-50 text-ok-600' : 'bg-surface text-ink-faint',
        )}
        aria-hidden
      >
        {icon ?? <Inbox />}
      </span>
      <div className="space-y-1">
        <p className="text-sm font-semibold text-ink">{title}</p>
        {description && <p className="max-w-sm text-xs text-ink-muted">{description}</p>}
      </div>
      {action}
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * Loading
 * ------------------------------------------------------------------ */

export function Spinner({ className, label }: { className?: string; label?: string }) {
  return (
    <span role="status" className={cn('inline-flex items-center gap-2 text-ink-muted', className)}>
      <Loader2 className="size-4 animate-spin" aria-hidden />
      {label && <span className="text-xs font-medium">{label}</span>}
      <span className="sr-only">{label ?? 'Loading'}</span>
    </span>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        'block animate-shimmer rounded-control bg-[length:200%_100%]',
        'bg-linear-to-r from-surface-sunken via-line to-surface-sunken',
        className,
      )}
    />
  );
}

export function TableSkeleton({ rows = 5, columns = 5 }: { rows?: number; columns?: number }) {
  return (
    <div className="space-y-2 p-4" role="status" aria-label="Loading records">
      {Array.from({ length: rows }, (_, rowIndex) => (
        <div key={rowIndex} className="flex gap-3">
          {Array.from({ length: columns }, (_, colIndex) => (
            <Skeleton
              key={colIndex}
              className={cn('h-9 flex-1', colIndex === 0 && 'max-w-[22%]')}
            />
          ))}
        </div>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * Inline alert
 * ------------------------------------------------------------------ */

const ALERT_TONES = {
  info: 'border-info-100 bg-info-50 text-info-700',
  warn: 'border-warn-200 bg-warn-50 text-warn-700',
  danger: 'border-danger-200 bg-danger-50 text-danger-700',
  ok: 'border-ok-200 bg-ok-50 text-ok-700',
} as const;

export function Alert({
  tone = 'info',
  title,
  children,
  icon,
  action,
  className,
}: {
  tone?: keyof typeof ALERT_TONES;
  title?: React.ReactNode;
  children?: React.ReactNode;
  icon?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      role={tone === 'danger' ? 'alert' : 'status'}
      className={cn(
        'flex items-start gap-3 rounded-card border px-4 py-3 text-sm',
        ALERT_TONES[tone],
        className,
      )}
    >
      <span className="mt-0.5 shrink-0 [&>svg]:size-4" aria-hidden>
        {icon ?? <AlertTriangle />}
      </span>
      <div className="min-w-0 flex-1">
        {title && <p className="text-sm font-semibold">{title}</p>}
        {children && <div className={cn('text-xs', title && 'mt-1')}>{children}</div>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * Error boundary
 * ------------------------------------------------------------------ */

interface BoundaryProps {
  children: React.ReactNode;
  /** Changing this value resets the boundary — e.g. on tab change. */
  resetKey?: unknown;
  label?: string;
}

interface BoundaryState {
  error: Error | null;
}

/**
 * The app previously had no boundary at all: one malformed record anywhere in
 * the tree blanked the entire screen with no way back.
 */
export class ErrorBoundary extends React.Component<BoundaryProps, BoundaryState> {
  state: BoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): BoundaryState {
    return { error };
  }

  componentDidUpdate(prev: BoundaryProps) {
    if (prev.resetKey !== this.props.resetKey && this.state.error) {
      this.setState({ error: null });
    }
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error(`[MedTrace] ${this.props.label ?? 'view'} crashed`, error, info.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="rounded-card border border-danger-200 bg-danger-50 p-6">
        <div className="flex items-start gap-3">
          <AlertTriangle className="mt-0.5 size-5 shrink-0 text-danger-600" aria-hidden />
          <div className="min-w-0 flex-1">
            <h2 className="text-base font-semibold text-danger-700">
              This section could not be displayed
            </h2>
            <p className="mt-1 text-xs text-danger-700/80">
              The rest of MedTrace is unaffected and your data has not been changed. Retry, or move
              to another section and come back.
            </p>
            <pre className="mt-3 max-h-32 overflow-auto rounded-control border border-danger-200 bg-surface p-3 font-mono text-2xs text-ink-soft">
              {this.state.error.message}
            </pre>
            <div className="mt-3 flex gap-2">
              <Button variant="danger" size="sm" onClick={() => this.setState({ error: null })}>
                Retry
              </Button>
              <Button variant="secondary" size="sm" onClick={() => window.location.reload()}>
                Reload application
              </Button>
            </div>
          </div>
        </div>
      </div>
    );
  }
}
