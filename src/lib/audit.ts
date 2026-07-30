/**
 * Tamper-evident audit chain.
 *
 * The UI advertises "immutable cryptographic SHA-256 audit entries", but every
 * hash was produced by `Array.from({length: 64}, () => Math.floor(Math.random() * 16))`.
 * Random hex proves nothing: an altered record still "verifies", because nothing
 * was ever verified. This module computes a genuine SHA-256 over a canonical
 * serialisation of each entry, chained to its predecessor, so any edit to a
 * record — or any removal or reordering of entries — is detectable.
 */

import type { AuditLog } from '../types';

export const GENESIS_HASH = '0'.repeat(64);

/**
 * Deterministic serialisation. Key order must not depend on object literal
 * order, or the same entry would hash differently on different code paths.
 */
export function canonicalise(entry: Omit<AuditLog, 'verificationHash'>, prevHash: string): string {
  const payload = {
    action: entry.action,
    details: entry.details,
    entityId: entry.entityId,
    entityName: entry.entityName,
    entityType: entry.entityType,
    id: entry.id,
    changes: (entry.changes ?? []).map((c) => ({
      field: c.field,
      newVal: c.newVal,
      oldVal: c.oldVal,
    })),
    prevHash,
    sourceDocument: entry.sourceDocument ?? '',
    timestamp: entry.timestamp,
    userId: entry.userId,
    userName: entry.userName,
    userRole: entry.userRole,
  };
  return JSON.stringify(payload);
}

function toHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer), (b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Non-cryptographic fallback (FNV-1a ×4) used only when `crypto.subtle` is
 * unavailable — i.e. an insecure origin. Clearly marked so the UI can tell the
 * operator that chain verification is degraded rather than silently pretending.
 */
function weakDigest(input: string): string {
  const seeds = [0x811c9dc5, 0x01000193, 0x9e3779b9, 0x85ebca6b];
  return seeds
    .map((seed) => {
      let hash = seed >>> 0;
      for (let i = 0; i < input.length; i += 1) {
        hash ^= input.charCodeAt(i);
        hash = Math.imul(hash, 0x01000193) >>> 0;
      }
      for (let round = 0; round < 4; round += 1) {
        hash ^= hash >>> 13;
        hash = Math.imul(hash, 0x5bd1e995) >>> 0;
      }
      return hash.toString(16).padStart(8, '0');
    })
    .join('')
    .padEnd(64, '0')
    .slice(0, 64);
}

export const isStrongHashingAvailable = (): boolean =>
  typeof globalThis.crypto?.subtle?.digest === 'function';

/** SHA-256 of a UTF-8 string, hex-encoded. */
export async function sha256(input: string): Promise<string> {
  if (!isStrongHashingAvailable()) return weakDigest(input);
  const bytes = new TextEncoder().encode(input);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return toHex(digest);
}

/** Hash for a single entry, bound to the previous entry's hash. */
export function hashEntry(
  entry: Omit<AuditLog, 'verificationHash'>,
  prevHash: string,
): Promise<string> {
  return sha256(canonicalise(entry, prevHash));
}

/**
 * Recomputes the whole chain and reports the first entry that fails.
 * `entries` must be in chronological order (oldest first).
 */
export interface ChainVerification {
  valid: boolean;
  checked: number;
  brokenAt: { index: number; id: string; expected: string; actual: string } | null;
  degraded: boolean;
}

export async function verifyChain(entries: readonly AuditLog[]): Promise<ChainVerification> {
  let prevHash = GENESIS_HASH;
  for (let index = 0; index < entries.length; index += 1) {
    const entry = entries[index];
    const { verificationHash, ...rest } = entry;
    const expected = await hashEntry(rest, prevHash);
    if (expected !== verificationHash) {
      return {
        valid: false,
        checked: index + 1,
        brokenAt: { index, id: entry.id, expected, actual: verificationHash },
        degraded: !isStrongHashingAvailable(),
      };
    }
    prevHash = verificationHash;
  }
  return {
    valid: true,
    checked: entries.length,
    brokenAt: null,
    degraded: !isStrongHashingAvailable(),
  };
}

/**
 * Seals a batch of unhashed entries onto the end of an existing chain.
 * Entries are processed oldest-first so each hash commits to its predecessor.
 */
export async function sealEntries(
  unsealed: readonly Omit<AuditLog, 'verificationHash'>[],
  tipHash: string,
): Promise<AuditLog[]> {
  const sealed: AuditLog[] = [];
  let prevHash = tipHash;
  for (const entry of unsealed) {
    const verificationHash = await hashEntry(entry, prevHash);
    sealed.push({ ...entry, verificationHash });
    prevHash = verificationHash;
  }
  return sealed;
}

/** Short display form: `e3b0c442…7852b855`. */
export function shortHash(hash: string): string {
  if (!hash || hash.length < 16) return hash || '—';
  return `${hash.slice(0, 8)}…${hash.slice(-8)}`;
}
