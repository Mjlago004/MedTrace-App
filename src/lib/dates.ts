/**
 * Date utilities.
 *
 * Every screen previously hard-coded `const todayStr = '2026-07-29'`, so overdue
 * counts silently froze in time. All date reasoning now flows through here, and
 * "today" is injectable so behaviour is deterministic under test.
 */

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const MS_PER_DAY = 86_400_000;

/** `YYYY-MM-DD` in the *local* timezone (never UTC-shifted by toISOString). */
export function toISODate(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Today as `YYYY-MM-DD`. */
export function today(): string {
  return toISODate(new Date());
}

export function isValidISODate(value: unknown): value is string {
  if (typeof value !== 'string' || !ISO_DATE.test(value)) return false;
  const parsed = parseISODate(value);
  return parsed !== null && toISODate(parsed) === value;
}

/** Parses `YYYY-MM-DD` at local midnight. Returns null for anything malformed. */
export function parseISODate(value: string | undefined | null): Date | null {
  if (!value || !ISO_DATE.test(value)) return null;
  const [y, m, d] = value.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  if (Number.isNaN(date.getTime())) return null;
  // Rejects impossible calendar dates such as 2026-02-31 that Date rolls over.
  if (date.getFullYear() !== y || date.getMonth() !== m - 1 || date.getDate() !== d) return null;
  return date;
}

/** Whole days from `from` to `to`. Negative when `to` precedes `from`. */
export function daysBetween(from: string, to: string): number | null {
  const a = parseISODate(from);
  const b = parseISODate(to);
  if (!a || !b) return null;
  return Math.round((b.getTime() - a.getTime()) / MS_PER_DAY);
}

/** True when `dueDate` is strictly before `asOf`. Invalid dates are never overdue. */
export function isOverdue(dueDate: string | undefined | null, asOf: string = today()): boolean {
  if (!dueDate || !isValidISODate(dueDate)) return false;
  return dueDate < asOf;
}

/** How many days past due, clamped at 0. */
export function daysOverdue(dueDate: string | undefined | null, asOf: string = today()): number {
  if (!dueDate || !isValidISODate(dueDate)) return 0;
  const diff = daysBetween(dueDate, asOf);
  return diff === null ? 0 : Math.max(0, diff);
}

/** True when `dueDate` falls within the next `days` (and is not already past). */
export function isDueWithin(
  dueDate: string | undefined | null,
  days: number,
  asOf: string = today(),
): boolean {
  if (!dueDate || !isValidISODate(dueDate)) return false;
  const diff = daysBetween(asOf, dueDate);
  return diff !== null && diff >= 0 && diff <= days;
}

export function addDays(isoDate: string, days: number): string {
  const base = parseISODate(isoDate) ?? new Date();
  base.setDate(base.getDate() + days);
  return toISODate(base);
}

/** "22 Jul 2026" — unambiguous for an international site workforce. */
export function formatDate(value: string | undefined | null): string {
  const date = parseISODate(value ?? '');
  if (!date) return '—';
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

/** "22 Jul 2026, 14:32" from a full ISO timestamp. */
export function formatDateTime(value: string | undefined | null): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
}

/** "in 5 days" / "3 days ago" / "today". */
export function formatRelativeDay(value: string | undefined | null, asOf: string = today()): string {
  if (!value || !isValidISODate(value)) return '—';
  const diff = daysBetween(asOf, value);
  if (diff === null) return '—';
  if (diff === 0) return 'today';
  if (diff === 1) return 'tomorrow';
  if (diff === -1) return 'yesterday';
  return diff > 0 ? `in ${diff} days` : `${Math.abs(diff)} days ago`;
}
