import React, { forwardRef, useId } from 'react';
import { AlertCircle } from 'lucide-react';
import { cn } from '../../lib/utils';

const CONTROL_BASE =
  'w-full rounded-control border bg-surface px-3 text-sm text-ink placeholder:text-ink-faint ' +
  'transition-[border-color,box-shadow] duration-150 ease-out ' +
  'focus:outline-none focus:ring-3 focus:ring-brand-500/25 ' +
  'disabled:cursor-not-allowed disabled:bg-surface-sunken disabled:text-ink-muted';

const CONTROL_OK = 'border-line-strong focus:border-brand-500';
const CONTROL_ERROR = 'border-danger-500 focus:border-danger-500 focus:ring-danger-500/25';

export interface FieldProps {
  label: React.ReactNode;
  /** Guidance shown under the label; hidden once an error replaces it. */
  hint?: React.ReactNode;
  error?: string | null;
  required?: boolean;
  className?: string;
  children: (props: {
    id: string;
    'aria-invalid': boolean | undefined;
    'aria-describedby': string | undefined;
  }) => React.ReactNode;
}

/** Label + control + hint/error wrapper with correct aria wiring. */
export function Field({ label, hint, error, required, className, children }: FieldProps) {
  const id = useId();
  const messageId = `${id}-msg`;
  const hasMessage = Boolean(error || hint);

  return (
    <div className={cn('space-y-1.5', className)}>
      <label htmlFor={id} className="block text-xs font-semibold text-ink-soft">
        {label}
        {required && (
          <span className="ml-0.5 text-danger-600" aria-hidden>
            *
          </span>
        )}
      </label>
      {children({
        id,
        'aria-invalid': error ? true : undefined,
        'aria-describedby': hasMessage ? messageId : undefined,
      })}
      {hasMessage && (
        <p
          id={messageId}
          className={cn(
            'flex items-start gap-1 text-2xs',
            error ? 'font-medium text-danger-600' : 'text-ink-muted',
          )}
          role={error ? 'alert' : undefined}
        >
          {error && <AlertCircle className="mt-px size-3 shrink-0" aria-hidden />}
          <span>{error || hint}</span>
        </p>
      )}
    </div>
  );
}

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  invalid?: boolean;
  leadingIcon?: React.ReactNode;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { className, invalid, leadingIcon, ...rest },
  ref,
) {
  const control = (
    <input
      ref={ref}
      className={cn(
        CONTROL_BASE,
        'h-9.5',
        invalid ? CONTROL_ERROR : CONTROL_OK,
        leadingIcon && 'pl-9',
        className,
      )}
      {...rest}
    />
  );

  if (!leadingIcon) return control;
  return (
    <div className="relative">
      <span
        className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-ink-faint [&>svg]:size-4"
        aria-hidden
      >
        {leadingIcon}
      </span>
      {control}
    </div>
  );
});

/**
 * Numeric input that reports `null` for an empty value instead of `NaN`.
 * The old vitals form did `setBpSystolic(Number(e.target.value))`, so clearing
 * the field stored NaN and saved it straight into the medical record.
 */
export interface NumberInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type'> {
  value: number | null;
  onValueChange: (value: number | null) => void;
  invalid?: boolean;
  suffix?: string;
}

export const NumberInput = forwardRef<HTMLInputElement, NumberInputProps>(function NumberInput(
  { value, onValueChange, className, invalid, suffix, ...rest },
  ref,
) {
  return (
    <div className="relative">
      <input
        ref={ref}
        type="number"
        inputMode="decimal"
        value={value === null || Number.isNaN(value) ? '' : String(value)}
        onChange={(event) => {
          const raw = event.target.value;
          if (raw.trim() === '') {
            onValueChange(null);
            return;
          }
          const parsed = Number(raw);
          onValueChange(Number.isFinite(parsed) ? parsed : null);
        }}
        className={cn(
          CONTROL_BASE,
          'h-9.5 font-mono',
          invalid ? CONTROL_ERROR : CONTROL_OK,
          suffix && 'pr-14',
          className,
        )}
        {...rest}
      />
      {suffix && (
        <span
          className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-2xs font-medium text-ink-faint"
          aria-hidden
        >
          {suffix}
        </span>
      )}
    </div>
  );
});

export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  invalid?: boolean;
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { className, invalid, children, ...rest },
  ref,
) {
  return (
    <div className="relative">
      <select
        ref={ref}
        className={cn(
          CONTROL_BASE,
          'h-9.5 cursor-pointer appearance-none pr-9',
          invalid ? CONTROL_ERROR : CONTROL_OK,
          className,
        )}
        {...rest}
      >
        {children}
      </select>
      <svg
        className="pointer-events-none absolute inset-y-0 right-3 my-auto size-4 text-ink-faint"
        viewBox="0 0 20 20"
        fill="none"
        aria-hidden
      >
        <path
          d="m6 8 4 4 4-4"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
});

export const Textarea = forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement> & { invalid?: boolean }
>(function Textarea({ className, invalid, rows = 3, ...rest }, ref) {
  return (
    <textarea
      ref={ref}
      rows={rows}
      className={cn(
        CONTROL_BASE,
        'resize-y py-2 leading-relaxed',
        invalid ? CONTROL_ERROR : CONTROL_OK,
        className,
      )}
      {...rest}
    />
  );
});

/** Accessible checkbox row used for restriction pickers. */
export function CheckboxRow({
  checked,
  onChange,
  label,
  description,
  disabled,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: React.ReactNode;
  description?: React.ReactNode;
  disabled?: boolean;
}) {
  return (
    <label
      className={cn(
        'flex cursor-pointer items-start gap-2.5 rounded-control border p-2.5 text-sm',
        'transition-colors duration-150 ease-out',
        checked
          ? 'border-warn-200 bg-warn-50 text-warn-700'
          : 'border-line bg-surface text-ink-soft hover:border-line-strong hover:bg-surface-sunken',
        disabled && 'pointer-events-none opacity-55',
      )}
    >
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
        className="mt-0.5 size-4 shrink-0 rounded border-line-strong text-warn-600 accent-warn-600"
      />
      <span className="min-w-0">
        <span className={cn('block font-medium', checked && 'font-semibold')}>{label}</span>
        {description && <span className="mt-0.5 block text-2xs text-ink-muted">{description}</span>}
      </span>
    </label>
  );
}

/** Radio-like segmented picker for small, mutually exclusive option sets. */
export function OptionGrid<T extends string>({
  options,
  value,
  onChange,
  columns = 3,
  toneFor,
  disabled,
  ariaLabel,
}: {
  options: readonly T[];
  value: T;
  onChange: (value: T) => void;
  columns?: 2 | 3;
  toneFor?: (option: T) => string;
  disabled?: boolean;
  ariaLabel: string;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className={cn('grid gap-2', columns === 2 ? 'sm:grid-cols-2' : 'sm:grid-cols-3')}
    >
      {options.map((option) => {
        const selected = option === value;
        return (
          <button
            key={option}
            type="button"
            role="radio"
            aria-checked={selected}
            disabled={disabled}
            onClick={() => onChange(option)}
            className={cn(
              'rounded-control border px-3 py-2 text-left text-sm font-medium',
              'transition-[background-color,border-color,box-shadow] duration-150 ease-out',
              'disabled:pointer-events-none disabled:opacity-55',
              selected
                ? cn('shadow-card', toneFor?.(option) ?? 'border-brand-500 bg-brand-50 text-brand-700')
                : 'border-line bg-surface text-ink-soft hover:border-line-strong hover:bg-surface-sunken',
            )}
          >
            {option}
          </button>
        );
      })}
    </div>
  );
}
