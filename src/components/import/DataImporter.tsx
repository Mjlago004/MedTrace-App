import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Papa from 'papaparse';
import {
  AlertCircle,
  CheckCircle2,
  Copy,
  FileCheck,
  FileSpreadsheet,
  RotateCcw,
  Upload,
  X,
} from 'lucide-react';
import type { Contractor, ImportValidationRow, Worker } from '../../types';
import {
  ACCEPTED_EXTENSIONS,
  summarise,
  validateFile,
  validateRows,
} from '../../lib/importer';
import { cn } from '../../lib/utils';
import { Card, CardBody, CardHeader } from '../ui/Card';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Alert, EmptyState, Spinner } from '../ui/Feedback';
import { DataTable, type Column } from '../ui/DataTable';
import { ConfirmDialog } from '../ui/Modal';
import { StatCard } from '../ui/Stat';
import { PageBody, PageHeader } from '../layout/PageHeader';
import { useToast } from '../ui/Toast';

const DEMO_CSV = `WorkerID,CivilID,FullName,Gender,Age,Nationality,Contractor,TradeJobTitle,SiteLocation,FitnessStatus,Conditions,BPSystolic,BPDiastolic,Glucose
WKR-8901,784-1990-1102938-1,hamad bin rashid,Male,42,UAE,Petro-Tech Engineering & Construction,Safety Supervisor,Process Plant Sector 3,Fit,Hypertension,135,85,110
WKR-8902,784-1985-5549201-9,GANESH SUBRAMANIAN,Male,39,India,Gulf Marine Offshore Services,Offshore Rig Welder,Offshore Platform Alpha,Fit with Restrictions,Diabetes Type 2,148,92,195
WKR-1001,784-1984-4920193-1,Mohammad Farooq Shah,Male,44,Pakistan,Petro-Tech Engineering & Construction,Senior Pipefitter,Process Plant Sector 3,Fit with Restrictions,Hypertension,158,98,215
WKR-8904,784-1996-8810293-3,Carlos Mendoza,Male,30,Philippines,Oasis Energy Maintenance,Instrumentation Technician,South Utilities,Fit,None,120,78,95
WKR-8905,INVALID-CIVIL-ID,Tariq Abdullah,Male,99,Jordan,Al-Jaber Heavy Infrastructure,Heavy Vehicle Driver,Corridor B,Pending Review,Cardiac Disease,210,120,310
WKR-8906,784-1993-7742019-5,Yusuf Demir,Male,33,Türkiye,Unknown Contracting LLC,Scaffolder,Corridor B,Fit,Asthma,124,80,102`;

export interface DataImporterProps {
  existingWorkers: Worker[];
  contractors: Contractor[];
  onCommit: (workers: Worker[], sourceName: string) => void;
  readOnly: boolean;
}

export function DataImporter({
  existingWorkers,
  contractors,
  onCommit,
  readOnly,
}: DataImporterProps) {
  const [rows, setRows] = useState<ImportValidationRow[]>([]);
  const [sourceName, setSourceName] = useState('');
  const [parsing, setParsing] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [dragging, setDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const readerRef = useRef<FileReader | null>(null);
  const mountedRef = useRef(true);
  const toast = useToast();

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      // A FileReader left running after unmount would call back into a dead tree.
      readerRef.current?.abort();
    };
  }, []);

  const summary = useMemo(() => summarise(rows), [rows]);

  const parseCsv = useCallback(
    (content: string, name: string) => {
      setParsing(true);
      setParseError(null);

      Papa.parse<Record<string, string>>(content, {
        header: true,
        skipEmptyLines: 'greedy',
        // Strips the BOM and stray whitespace that broke header lookup on
        // Excel-exported files.
        transformHeader: (header) => header.replace(/^﻿/, '').trim(),
        transform: (value) => value.trim(),
        complete: (results) => {
          if (!mountedRef.current) return;
          try {
            // Papa reports recoverable issues in `errors`; the original code
            // ignored them entirely and had no `error` callback at all, so a
            // malformed file left the spinner running forever.
            const fatal = results.errors.filter((e) => e.type === 'Delimiter' || e.type === 'Quotes');
            if (results.data.length === 0) {
              setParseError('No data rows were found. Check the file has a header row and content.');
              setRows([]);
              return;
            }

            const validated = validateRows(results.data, {
              existingWorkers,
              contractors,
              sourceName: name,
            });
            setRows(validated);
            setSourceName(name);

            if (fatal.length > 0) {
              toast.warning(
                'File parsed with warnings',
                `${fatal.length} row(s) may be misaligned — review the flagged entries before committing.`,
              );
            }
          } catch (error) {
            setParseError(
              error instanceof Error ? error.message : 'The file could not be validated.',
            );
            setRows([]);
          } finally {
            if (mountedRef.current) setParsing(false);
          }
        },
        error: (error: Error) => {
          if (!mountedRef.current) return;
          setParseError(`Could not read the file: ${error.message}`);
          setRows([]);
          setParsing(false);
        },
      });
    },
    [contractors, existingWorkers, toast],
  );

  const handleFile = useCallback(
    (file: File | undefined | null) => {
      if (!file) return;

      const fileError = validateFile(file);
      if (fileError) {
        setParseError(fileError);
        toast.error('File rejected', fileError);
        return;
      }

      const reader = new FileReader();
      readerRef.current = reader;
      setParsing(true);
      setParseError(null);

      reader.onload = (event) => {
        if (!mountedRef.current) return;
        const text = event.target?.result;
        if (typeof text !== 'string' || text.trim() === '') {
          setParseError('That file appears to be empty.');
          setParsing(false);
          return;
        }
        parseCsv(text, file.name);
      };

      // The original had no error handler: an unreadable file failed silently.
      reader.onerror = () => {
        if (!mountedRef.current) return;
        setParseError('The file could not be read. It may be locked by another application.');
        setParsing(false);
      };

      reader.readAsText(file);
    },
    [parseCsv, toast],
  );

  const reset = () => {
    setRows([]);
    setSourceName('');
    setParseError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const toggleExcluded = (rowNumber: number) =>
    setRows((current) =>
      current.map((row) =>
        row.rowNumber === rowNumber ? { ...row, excluded: !row.excluded } : row,
      ),
    );

  const commit = () => {
    const workers = rows
      .filter((row) => row.isValid && !row.excluded && row.mappedWorker)
      .map((row) => row.mappedWorker!);

    if (workers.length === 0) {
      toast.warning('Nothing to commit', 'Every row is either invalid or excluded.');
      setConfirmOpen(false);
      return;
    }

    onCommit(workers, sourceName || 'Manual import');
    toast.success(
      `${workers.length} worker record${workers.length === 1 ? '' : 's'} committed`,
      'The master register and audit chain have been updated.',
    );
    setConfirmOpen(false);
    reset();
  };

  const columns: Column<ImportValidationRow>[] = useMemo(
    () => [
      {
        id: 'row',
        header: 'Row',
        width: '4rem',
        sortValue: (row) => row.rowNumber,
        cell: (row) => (
          <span className="font-mono text-2xs font-semibold text-ink-faint">{row.rowNumber}</span>
        ),
      },
      {
        id: 'worker',
        header: 'Worker',
        sortValue: (row) => row.mappedWorker?.fullName ?? '',
        cell: (row) => (
          <div className="min-w-0">
            <span className="block truncate text-sm font-medium text-ink">
              {row.mappedWorker?.fullName || row.rawData.FullName || '—'}
            </span>
            <span className="block truncate font-mono text-2xs text-ink-muted">
              {row.mappedWorker?.civilId || row.rawData.CivilID || '—'}
            </span>
          </div>
        ),
      },
      {
        id: 'contractor',
        header: 'Contractor',
        hideBelow: 'lg',
        sortValue: (row) => row.mappedWorker?.contractorName ?? '',
        cell: (row) => (
          <span className="text-xs text-ink-soft">
            {row.mappedWorker?.contractorName || row.rawData.Contractor || '—'}
          </span>
        ),
      },
      {
        id: 'clinical',
        header: 'Clinical',
        hideBelow: 'xl',
        cell: (row) =>
          row.mappedWorker ? (
            <div className="flex flex-wrap gap-1">
              <Badge tone="neutral">{row.mappedWorker.fitnessStatus}</Badge>
              {row.mappedWorker.conditions.map((condition) => (
                <Badge key={condition.id} tone="info">
                  {condition.conditionType}
                </Badge>
              ))}
            </div>
          ) : (
            <span className="text-2xs text-ink-faint">Not mapped</span>
          ),
      },
      {
        id: 'validation',
        header: 'Validation',
        cell: (row) => {
          const errors = row.issues.filter((i) => i.severity === 'error');
          const warnings = row.issues.filter((i) => i.severity === 'warning');
          return (
            <div className="space-y-1">
              {errors.length === 0 && warnings.length === 0 && (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-ok-700">
                  <CheckCircle2 className="size-3.5" aria-hidden />
                  Ready to import
                </span>
              )}
              {errors.map((issue, index) => (
                <p
                  key={`e-${index}`}
                  className="flex items-start gap-1 text-2xs font-medium text-danger-600"
                >
                  <AlertCircle className="mt-px size-3 shrink-0" aria-hidden />
                  {issue.message}
                </p>
              ))}
              {warnings.map((issue, index) => (
                <p
                  key={`w-${index}`}
                  className="flex items-start gap-1 text-2xs text-warn-700"
                >
                  {issue.field === 'duplicate' ? (
                    <Copy className="mt-px size-3 shrink-0" aria-hidden />
                  ) : (
                    <AlertCircle className="mt-px size-3 shrink-0" aria-hidden />
                  )}
                  {issue.message}
                </p>
              ))}
            </div>
          );
        },
      },
      {
        id: 'include',
        header: 'Include',
        align: 'right',
        width: '7rem',
        cell: (row) =>
          !row.isValid ? (
            <Badge tone="danger">Blocked</Badge>
          ) : (
            // Operators can now override the duplicate default per row instead
            // of the importer silently deciding for them.
            <label className="inline-flex cursor-pointer items-center gap-1.5 text-2xs font-medium text-ink-soft">
              <input
                type="checkbox"
                checked={!row.excluded}
                onChange={() => toggleExcluded(row.rowNumber)}
                className="size-3.5 accent-brand-600"
                aria-label={`Include row ${row.rowNumber} in the commit`}
              />
              {row.excluded ? 'Skipped' : 'Include'}
            </label>
          ),
      },
    ],
    [],
  );

  return (
    <PageBody>
      <PageHeader
        eyebrow={<>Data ingestion</>}
        title="Contractor register import"
        description="Validate contractor CSV exports before they reach the master register: identity checks, duplicate detection, condition mapping and vitals range screening."
        actions={
          <>
            {rows.length > 0 && (
              <Button variant="secondary" icon={<RotateCcw />} onClick={reset}>
                Start over
              </Button>
            )}
            <Button
              variant="secondary"
              icon={<FileSpreadsheet />}
              onClick={() => parseCsv(DEMO_CSV, 'demo-contractor-register.csv')}
            >
              Load sample file
            </Button>
          </>
        }
      />

      {parseError && (
        <Alert
          tone="danger"
          title="Import could not proceed"
          action={
            <Button variant="ghost" size="icon" icon={<X />} onClick={() => setParseError(null)} aria-label="Dismiss" />
          }
        >
          {parseError}
        </Alert>
      )}

      {/* ---- Drop zone ---- */}
      {rows.length === 0 && (
        <Card>
          <CardBody>
            <div
              onDragOver={(event) => {
                event.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(event) => {
                event.preventDefault();
                setDragging(false);
                handleFile(event.dataTransfer.files?.[0]);
              }}
              className={cn(
                'flex flex-col items-center gap-3 rounded-card border-2 border-dashed px-6 py-12 text-center transition-colors',
                dragging
                  ? 'border-brand-500 bg-brand-50'
                  : 'border-line-strong bg-surface-sunken/40',
              )}
            >
              {parsing ? (
                <Spinner label="Validating rows…" />
              ) : (
                <>
                  <span
                    className="grid size-14 place-items-center rounded-card bg-surface text-brand-600"
                    aria-hidden
                  >
                    <Upload className="size-6" />
                  </span>
                  <div>
                    <h3 className="text-base font-semibold text-ink">
                      Drop a contractor register here
                    </h3>
                    {/* The old copy claimed .xlsx and 50 MB support while the
                        input only accepted .csv/.txt and enforced no limit. */}
                    <p className="mt-1 text-xs text-ink-muted">
                      Accepts {ACCEPTED_EXTENSIONS.join(', ')} up to 10 MB. Excel workbooks must be
                      saved as CSV first.
                    </p>
                  </div>
                  <Button
                    variant="primary"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={readOnly}
                  >
                    Browse files
                  </Button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept={ACCEPTED_EXTENSIONS.join(',')}
                    className="sr-only"
                    onChange={(event) => handleFile(event.target.files?.[0])}
                  />
                </>
              )}
            </div>
          </CardBody>
        </Card>
      )}

      {/* ---- Validation results ---- */}
      {rows.length > 0 && (
        <>
          <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
            <StatCard
              label="Quality score"
              value={`${summary.qualityScore}%`}
              icon={<FileCheck />}
              tone={summary.qualityScore >= 80 ? 'ok' : summary.qualityScore >= 50 ? 'warn' : 'danger'}
              hint={`${summary.valid} of ${summary.total} rows valid`}
              progress={summary.qualityScore}
            />
            <StatCard
              label="Blocked by errors"
              value={summary.errors}
              icon={<AlertCircle />}
              tone={summary.errors > 0 ? 'danger' : 'ok'}
              hint="Cannot be imported until corrected"
            />
            <StatCard
              label="Duplicates"
              value={summary.duplicates}
              icon={<Copy />}
              tone={summary.duplicates > 0 ? 'warn' : 'ok'}
              hint="Excluded by default — override per row"
            />
            <StatCard
              label="Ready to commit"
              value={summary.committable}
              icon={<CheckCircle2 />}
              tone={summary.committable > 0 ? 'ok' : 'neutral'}
              hint={sourceName || 'Pending source'}
            />
          </div>

          {summary.errors > 0 && (
            <Alert tone="warn" title={`${summary.errors} row(s) cannot be imported`}>
              Rows with validation errors are blocked. Correct them in the source file and re-upload
              — MedTrace will not invent replacement values for missing identity data.
            </Alert>
          )}

          <Card className="overflow-hidden">
            <CardHeader
              title="Validation results"
              description={sourceName ? `Source: ${sourceName}` : undefined}
              actions={
                <Button
                  variant="success"
                  icon={<FileCheck />}
                  onClick={() => setConfirmOpen(true)}
                  disabled={readOnly || summary.committable === 0}
                >
                  Commit {summary.committable} record{summary.committable === 1 ? '' : 's'}
                </Button>
              }
            />
            <DataTable
              rows={rows}
              columns={columns}
              rowKey={(row) => String(row.rowNumber)}
              caption="Import validation results"
              pageSize={20}
              totalLabel={(count) => `${count} row${count === 1 ? '' : 's'} parsed`}
              rowClassName={(row) =>
                !row.isValid
                  ? 'border-l-2 border-l-danger-500 bg-danger-50/30'
                  : row.excluded
                    ? 'opacity-60'
                    : undefined
              }
              empty={<EmptyState title="No rows parsed" />}
            />
          </Card>
        </>
      )}

      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={commit}
        tone="primary"
        title="Commit records to the master register"
        confirmLabel={`Commit ${summary.committable} record${summary.committable === 1 ? '' : 's'}`}
        message={
          <>
            <p>
              {summary.committable} validated record{summary.committable === 1 ? '' : 's'} will be
              written to the unified master register and recorded in the audit chain.
            </p>
            <ul className="mt-3 space-y-1 text-xs text-ink-muted">
              <li>· {summary.errors} row(s) blocked by validation errors will be skipped.</li>
              <li>· {rows.filter((r) => r.excluded).length} row(s) excluded by the operator.</li>
              <li>· Imported conditions are marked “Under investigation” pending clinical review.</li>
            </ul>
          </>
        }
      />
    </PageBody>
  );
}
