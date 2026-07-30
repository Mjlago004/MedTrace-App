/** Small presentation helpers shared across the UI layer. */

/**
 * Conditional class name joiner. Later entries win only if the caller orders
 * them that way — Tailwind conflicts are avoided by never emitting two
 * competing utilities for the same property (see the `variant` maps in ui/).
 */
export function cn(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}

/** Formats a count with thousands separators. */
export function formatNumber(value: number, options?: Intl.NumberFormatOptions): string {
  if (!Number.isFinite(value)) return '—';
  return new Intl.NumberFormat('en-GB', options).format(value);
}

/** Percentage with one decimal, guarding division by zero. */
export function formatPercent(numerator: number, denominator: number, digits = 1): string {
  if (!denominator) return '0%';
  const pct = (numerator / denominator) * 100;
  if (!Number.isFinite(pct)) return '0%';
  return `${pct.toFixed(digits)}%`;
}

/** Truncates to a maximum length on a word boundary where possible. */
export function truncate(value: string, max = 120): string {
  if (value.length <= max) return value;
  const slice = value.slice(0, max);
  const lastSpace = slice.lastIndexOf(' ');
  return `${slice.slice(0, lastSpace > max * 0.6 ? lastSpace : max).trimEnd()}…`;
}

/** Case-insensitive "does this record match the query" helper. */
export function matchesQuery(query: string, ...fields: Array<string | undefined | null>): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return fields.some((field) => field?.toLowerCase().includes(q));
}

/** Groups by a derived key, preserving insertion order. */
export function groupBy<T, K extends string>(items: readonly T[], keyOf: (item: T) => K) {
  const map = new Map<K, T[]>();
  for (const item of items) {
    const key = keyOf(item);
    const bucket = map.get(key);
    if (bucket) bucket.push(item);
    else map.set(key, [item]);
  }
  return map;
}

/** Counts occurrences of a derived key. */
export function countBy<T, K extends string>(
  items: readonly T[],
  keyOf: (item: T) => K,
): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const item of items) {
    const key = keyOf(item);
    counts[key] = (counts[key] ?? 0) + 1;
  }
  return counts;
}

/** Downloads a string as a file without leaving a leaked object URL behind. */
export function downloadTextFile(filename: string, contents: string, mime = 'text/csv'): void {
  const blob = new Blob([contents], { type: `${mime};charset=utf-8;` });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  // Revoking synchronously can cancel the download in some browsers.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** RFC-4180 CSV cell escaping. */
export function csvCell(value: unknown): string {
  const text = value === null || value === undefined ? '' : String(value);
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function toCsv(rows: readonly (readonly unknown[])[]): string {
  return rows.map((row) => row.map(csvCell).join(',')).join('\r\n');
}
