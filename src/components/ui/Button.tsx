import React, { forwardRef } from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from '../../lib/utils';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'success' | 'accent' | 'subtle';
type Size = 'sm' | 'md' | 'lg' | 'icon';

/**
 * Variant maps never emit two competing utilities for the same CSS property,
 * so class order can't silently decide the winner (the old nav mixed
 * `bg-emerald-900/60` with a conditional `bg-emerald-600` on one element).
 */
const VARIANTS: Record<Variant, string> = {
  primary:
    'bg-brand-600 text-white shadow-card hover:bg-brand-500 active:bg-brand-700 border border-brand-700/40',
  secondary:
    'bg-surface text-ink border border-line-strong shadow-card hover:bg-surface-sunken active:bg-canvas',
  ghost: 'bg-transparent text-ink-soft border border-transparent hover:bg-surface-sunken hover:text-ink',
  danger:
    'bg-danger-600 text-white shadow-card hover:bg-danger-500 active:bg-danger-700 border border-danger-700/40',
  success:
    'bg-ok-600 text-white shadow-card hover:bg-ok-500 active:bg-ok-700 border border-ok-700/40',
  accent:
    'bg-accent-600 text-white shadow-card hover:bg-accent-500 active:bg-accent-700 border border-accent-700/40',
  subtle: 'bg-surface-sunken text-ink-soft border border-line hover:bg-canvas hover:text-ink',
};

const SIZES: Record<Size, string> = {
  sm: 'h-8 px-3 text-xs gap-1.5 rounded-control',
  md: 'h-9.5 px-4 text-sm gap-2 rounded-control',
  lg: 'h-11 px-5 text-base gap-2 rounded-control',
  icon: 'h-9 w-9 justify-center rounded-control',
};

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  /** Rendered before the label; hidden while `loading`. */
  icon?: React.ReactNode;
  iconRight?: React.ReactNode;
  fullWidth?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    variant = 'secondary',
    size = 'md',
    loading = false,
    icon,
    iconRight,
    fullWidth,
    className,
    children,
    disabled,
    type = 'button',
    ...rest
  },
  ref,
) {
  const isDisabled = disabled || loading;
  return (
    <button
      ref={ref}
      type={type}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      className={cn(
        'inline-flex items-center font-semibold whitespace-nowrap',
        'transition-[background-color,box-shadow,transform,color] duration-150 ease-out',
        'active:translate-y-px disabled:pointer-events-none disabled:opacity-50',
        VARIANTS[variant],
        SIZES[size],
        fullWidth && 'w-full justify-center',
        className,
      )}
      {...rest}
    >
      {loading ? (
        <Loader2 className="size-4 shrink-0 animate-spin" aria-hidden />
      ) : (
        icon && <span className="shrink-0 [&>svg]:size-4">{icon}</span>
      )}
      {size !== 'icon' && children}
      {!loading && iconRight && <span className="shrink-0 [&>svg]:size-4">{iconRight}</span>}
    </button>
  );
});

/** Anchor styled as a button, for links that must look like actions. */
export function LinkButton({
  className,
  children,
  ...rest
}: React.AnchorHTMLAttributes<HTMLAnchorElement>) {
  return (
    <a
      className={cn(
        'inline-flex items-center gap-1.5 text-sm font-semibold text-brand-600',
        'underline-offset-4 transition-colors hover:text-brand-700 hover:underline',
        className,
      )}
      {...rest}
    >
      {children}
    </a>
  );
}
