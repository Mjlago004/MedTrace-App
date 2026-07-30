import { useCallback, useMemo, useState } from 'react';
import { Download, Lock, Search, ShieldAlert, ShieldCheck, Unlock } from 'lucide-react';
import type { AuditAction, AuditLog } from '../../types';
import { downloadTextFile, matchesQuery, toCsv } from '../../lib/utils';
import { useDebouncedValue } from '../../lib/hooks';
import { formatDateTime, today } from '../../lib/dates';
import { isStrongHashingAvailable, shortHash, verifyChain, type ChainVerification } from '../../lib/audit';
import { Card } from '../ui/Card';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Input, Select } from '../ui/Field';
import { Alert, EmptyState, Spinner } from '../ui/Feedback';
import { DataTable, type Column } from '../ui/DataTable';
import { StatCard } from '../ui/Stat';
import { PageBody, PageHeader } from '../layout/PageHeader';

const ACTIONS: AuditAction[] = [
  'CREATE',
  'UPDATE',
  'DELETE',
  'IMPORT',
  'ESCALATE',
  'RESTRICTION_CHANGE',
  'FITNESS_CHANGE',
  'CALL_LOGGED',
  'AI_ANALYSIS',
];

const ACTION_TONE: Partial<Record<AuditAction, 'brand' | 'warn' | 'danger' | 'ok' | 'accent'>> = {
  CREATE: 'ok',
  IMPORT: 'brand',
  ESCALATE: 'danger',
  FITNESS_CHANGE: 'warn',
  RESTRICTION_CHANGE: 'warn',
  DELETE: 'danger',
  AI_ANALYSIS: 'accent',
};

export interface AuditTrailViewProps {
  /** Chronological order, oldest first — the order the chain was built in. */
  auditLogs: AuditLog[];
  sealing: boolean;
  /** Non-null when sealing failed repeatedly and stopped retrying. */
  sealError: string | null;
}

export function AuditTrailView({ auditLogs, sealing, sealError }: AuditTrailViewProps) {
  const [search, setSearch] = useState('');
  const [actionFilter, setActionFilter] = useState<string>('ALL');
  const [verification, setVerification] = useState<ChainVerification | null>(null);
  const [verifying, setVerifying] = useState(false);
  const debouncedSearch = useDebouncedValue(search, 180);

  const displayed = useMemo(
    () =>
      [...auditLogs]
        .reverse()
        .filter((log) => {
          if (actionFilter !== 'ALL' && log.action !== actionFilter) return false;
          return matchesQuery(
            debouncedSearch,
            log.userName,
            log.entityName,
            log.entityId,
            log.details,
            log.verificationHash,
            log.action,
          );
        }),
    [actionFilter, auditLogs, debouncedSearch],
  );

  /**
   * Real verification: recompute SHA-256 over each entry's canonical form,
   * chained to its predecessor. The previous build filled this field with
   * `Math.random()` hex and displayed a permanent "Hash Verification Engine:
   * Active" badge that verified nothing.
   */
  const runVerification = useCallback(async () => {
    setVerifying(true);
    try {
      setVerification(await verifyChain(auditLogs));
    } finally {
      setVerifying(false);
    }
  }, [auditLogs]);

  const exportCsv = () => {
    const header = [
      'Timestamp',
      'User',
      'Role',
      'Action',
      'Entity type',
      'Entity ID',
      'Entity name',
      'Details',
      'Changes',
      'Verification hash',
    ];
    const body = displayed.map((log) => [
      log.timestamp,
      log.userName,
      log.userRole,
      log.action,
      log.entityType,
      log.entityId,
      log.entityName,
      log.details,
      (log.changes ?? []).map((c) => `${c.field}: ${c.oldVal} -> ${c.newVal}`).join(' | '),
      log.verificationHash,
    ]);
    downloadTextFile(`medtrace-audit-${today()}.csv`, toCsv([header, ...body]));
  };

  const columns: Column<AuditLog>[] = useMemo(
    () => [
      {
        id: 'when',
        header: 'Timestamp & user',
        width: '14rem',
        sortValue: (log) => log.timestamp,
        cell: (log) => (
          <div className="min-w-0">
            <span className="block font-mono text-2xs text-ink-muted">
              {formatDateTime(log.timestamp)}
            </span>
            <span className="mt-0.5 block truncate text-xs font-semibold text-ink">
              {log.userName}
            </span>
            <span className="mt-0.5 inline-block text-2xs text-ink-muted">{log.userRole}</span>
          </div>
        ),
      },
      {
        id: 'action',
        header: 'Action',
        sortValue: (log) => log.action,
        cell: (log) => (
          <div className="space-y-1">
            <Badge tone={ACTION_TONE[log.action] ?? 'neutral'}>{log.action}</Badge>
            <span className="block text-2xs text-ink-muted">{log.entityType}</span>
          </div>
        ),
      },
      {
        id: 'entity',
        header: 'Target',
        hideBelow: 'md',
        sortValue: (log) => log.entityName,
        cell: (log) => (
          <div className="min-w-0">
            <span className="block truncate text-xs font-medium text-ink">{log.entityName}</span>
            <span className="block truncate font-mono text-2xs text-ink-faint">{log.entityId}</span>
          </div>
        ),
      },
      {
        id: 'details',
        header: 'Detail & field deltas',
        cell: (log) => (
          <div className="max-w-md">
            <p className="text-xs text-ink-soft">{log.details}</p>
            {log.changes && log.changes.length > 0 && (
              <ul className="mt-1.5 space-y-0.5 rounded border border-line bg-surface-sunken/70 p-2">
                {log.changes.map((change, index) => (
                  <li key={`${change.field}-${index}`} className="font-mono text-2xs">
                    <span className="font-semibold text-ink">{change.field}</span>{' '}
                    <span className="text-danger-600 line-through">{change.oldVal}</span>
                    {' → '}
                    <span className="font-semibold text-ok-700">{change.newVal}</span>
                  </li>
                ))}
              </ul>
            )}
            {log.sourceDocument && (
              <p className="mt-1 text-2xs text-ink-muted">Source: {log.sourceDocument}</p>
            )}
          </div>
        ),
      },
      {
        id: 'hash',
        header: 'Chain hash',
        hideBelow: 'lg',
        width: '13rem',
        cell: (log) => (
          <span
            title={log.verificationHash}
            className="inline-flex items-center gap-1.5 rounded-control border border-line bg-surface-sunken px-2 py-1 font-mono text-2xs text-ink-soft"
          >
            <Lock className="size-3 shrink-0 text-ok-600" aria-hidden />
            {shortHash(log.verificationHash)}
          </span>
        ),
      },
    ],
    [],
  );

  const strongHashing = isStrongHashingAvailable();

  return (
    <PageBody>
      <PageHeader
        eyebrow={<>Chain of custody</>}
        title="Tamper-evident audit trail"
        description="Every clinical decision, vitals entry, restriction change and escalation is written to a SHA-256 chain. Each entry commits to its predecessor, so any edit, deletion or reordering breaks verification."
        actions={
          <>
            <Button
              variant="secondary"
              icon={<Download />}
              onClick={exportCsv}
              disabled={displayed.length === 0}
            >
              Export
            </Button>
            <Button
              variant="primary"
              icon={<ShieldCheck />}
              onClick={runVerification}
              loading={verifying}
              disabled={auditLogs.length === 0}
            >
              Verify chain
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <StatCard label="Sealed entries" value={auditLogs.length} icon={<Lock />} tone="brand" hint="Hash-chained records" />
        <StatCard
          label="Clinical decisions"
          value={
            auditLogs.filter(
              (l) => l.action === 'FITNESS_CHANGE' || l.action === 'RESTRICTION_CHANGE',
            ).length
          }
          icon={<ShieldCheck />}
          tone="warn"
          hint="Fitness & restriction changes"
        />
        <StatCard
          label="Escalation events"
          value={auditLogs.filter((l) => l.action === 'ESCALATE').length}
          icon={<ShieldAlert />}
          tone="danger"
          hint="Protocol stage transitions"
        />
        <StatCard
          label="Chain status"
          value={
            sealing ? 'Sealing…' : verification ? (verification.valid ? 'Verified' : 'Broken') : 'Unverified'
          }
          icon={verification?.valid === false ? <Unlock /> : <Lock />}
          tone={
            sealing
              ? 'neutral'
              : verification
                ? verification.valid
                  ? 'ok'
                  : 'danger'
                : 'neutral'
          }
          hint={verification ? `${verification.checked} entries checked` : 'Run verification to confirm'}
        />
      </div>

      {!strongHashing && (
        <Alert tone="warn" title="Reduced hashing strength">
          The Web Crypto API is unavailable in this context (typically an insecure origin), so a
          non-cryptographic fallback digest is in use. Serve the application over HTTPS for genuine
          SHA-256 chaining.
        </Alert>
      )}

      {sealError && (
        <Alert tone="danger" icon={<ShieldAlert />} title="Audit entries could not be sealed">
          {sealError}
        </Alert>
      )}

      {sealing && (
        <Alert tone="info" icon={<Spinner />} title="Sealing new audit entries">
          Recent changes are being hash-chained and will appear momentarily.
        </Alert>
      )}

      {verification &&
        (verification.valid ? (
          <Alert tone="ok" icon={<ShieldCheck />} title="Audit chain verified">
            All {verification.checked} entries recomputed to their stored hashes. No record has been
            altered, removed or reordered.
          </Alert>
        ) : (
          <Alert tone="danger" icon={<ShieldAlert />} title="Audit chain verification FAILED">
            <p>
              Entry <span className="font-mono">{verification.brokenAt?.id}</span> (position{' '}
              {(verification.brokenAt?.index ?? 0) + 1}) does not match its recomputed hash. The
              record — or an entry before it — has been modified.
            </p>
            <p className="mt-1 font-mono break-all">
              expected {shortHash(verification.brokenAt?.expected ?? '')} · stored{' '}
              {shortHash(verification.brokenAt?.actual ?? '')}
            </p>
          </Alert>
        ))}

      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center gap-3 border-b border-line p-4">
          <div className="min-w-56 flex-1">
            <label htmlFor="audit-search" className="sr-only">
              Search the audit trail
            </label>
            <Input
              id="audit-search"
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search details, user, entity or hash…"
              leadingIcon={<Search />}
            />
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="audit-action" className="text-2xs font-medium text-ink-muted">
              Action
            </label>
            <Select
              id="audit-action"
              value={actionFilter}
              onChange={(event) => setActionFilter(event.target.value)}
              className="w-52"
            >
              {/* The old filter listed only four of the nine action types, so
                  IMPORT, UPDATE and DELETE could never be isolated. */}
              <option value="ALL">All actions</option>
              {ACTIONS.map((action) => (
                <option key={action} value={action}>
                  {action}
                </option>
              ))}
            </Select>
          </div>
        </div>

        <DataTable
          rows={displayed}
          columns={columns}
          rowKey={(log) => log.id}
          caption="Audit trail entries, most recent first"
          pageSize={20}
          totalLabel={(count) => `${count} audit entr${count === 1 ? 'y' : 'ies'}`}
          empty={
            <EmptyState
              icon={<Lock />}
              title={
                auditLogs.length === 0 ? 'No audit entries yet' : 'No entries match these filters'
              }
              description={
                auditLogs.length === 0
                  ? 'Entries are created automatically as records change.'
                  : 'Try a different search term or action filter.'
              }
            />
          }
        />
      </Card>
    </PageBody>
  );
}
