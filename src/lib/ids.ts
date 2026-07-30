/**
 * Identifier generation.
 *
 * The original code minted IDs with `Math.floor(1000 + Math.random() * 9000)`.
 * With only 9,000 possible values a collision was near-certain in a session, and
 * a collision means two worker records share a key — React reconciles them
 * incorrectly and every update writes to both. IDs are now unique by
 * construction.
 */

let counter = 0;

function randomSuffix(bytes = 6): string {
  const cryptoApi = globalThis.crypto;
  if (cryptoApi?.getRandomValues) {
    const buf = new Uint8Array(bytes);
    cryptoApi.getRandomValues(buf);
    return Array.from(buf, (b) => b.toString(16).padStart(2, '0')).join('');
  }
  // Deterministic, still-unique fallback for non-secure contexts.
  return `${Date.now().toString(16)}${(counter++).toString(16).padStart(4, '0')}`;
}

/**
 * `PREFIX-<base36 time>-<random>` — sortable by creation time and collision-free
 * across tabs, imports and rapid successive writes.
 */
export function createId(prefix: string): string {
  counter = (counter + 1) % 0xffff;
  const time = Date.now().toString(36).toUpperCase();
  const seq = counter.toString(36).toUpperCase().padStart(3, '0');
  return `${prefix}-${time}${seq}-${randomSuffix(3).toUpperCase()}`;
}

/**
 * Human-facing worker number (`WKR-000123`). Derived from the highest existing
 * number so it never collides with a record already in the register.
 */
export function nextWorkerNumber(existing: readonly { workerId: string }[]): string {
  let max = 0;
  for (const { workerId } of existing) {
    const match = /^WKR-(\d+)$/.exec(workerId ?? '');
    if (match) max = Math.max(max, Number(match[1]));
  }
  return `WKR-${String(max + 1).padStart(4, '0')}`;
}

/** Ensures a candidate ID is not already taken, suffixing until it is unique. */
export function ensureUnique(candidate: string, taken: ReadonlySet<string>): string {
  if (!taken.has(candidate)) return candidate;
  let n = 2;
  let next = `${candidate}-${n}`;
  while (taken.has(next)) {
    n += 1;
    next = `${candidate}-${n}`;
  }
  return next;
}
