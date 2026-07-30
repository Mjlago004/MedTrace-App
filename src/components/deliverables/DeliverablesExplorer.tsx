import React, { useEffect, useMemo, useState } from 'react';
import { BookOpen, ChevronRight, Search, Workflow } from 'lucide-react';
import type { DeliverableDoc } from '../../types';
import { SYSTEM_DELIVERABLES } from '../../mockData';
import { cn, matchesQuery } from '../../lib/utils';
import { Card, CardBody, CardHeader } from '../ui/Card';
import { Badge } from '../ui/Badge';
import { Input, Select } from '../ui/Field';
import { EmptyState } from '../ui/Feedback';
import { PageBody, PageHeader } from '../layout/PageHeader';
import { ArchitectureDiagram, EntityDiagram, EscalationDiagram, TraceabilityDiagram } from './Diagrams';

const CATEGORIES = [
  'Strategy & Architecture',
  'Workflows & Specs',
  'Governance & Security',
  'Operations & Roadmap',
] as const;

const DIAGRAMS = {
  architecture: ArchitectureDiagram,
  traceability: TraceabilityDiagram,
  entities: EntityDiagram,
  escalation: EscalationDiagram,
} as const;

/**
 * Minimal, safe Markdown renderer.
 *
 * The original dumped `contentMarkdown` into a `whitespace-pre-line` div, so
 * headings rendered as literal "### 1. Executive Vision" and `**bold**` showed
 * its asterisks. This parses the small subset the documents use and renders
 * real elements — text only, never `dangerouslySetInnerHTML`.
 */
function renderInline(text: string, keyPrefix: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  const pattern = /(\*\*[^*]+\*\*|`[^`]+`)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let index = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) nodes.push(text.slice(lastIndex, match.index));
    const token = match[0];
    if (token.startsWith('**')) {
      nodes.push(
        <strong key={`${keyPrefix}-b${index}`} className="font-semibold text-ink">
          {token.slice(2, -2)}
        </strong>,
      );
    } else {
      nodes.push(
        <code
          key={`${keyPrefix}-c${index}`}
          className="rounded border border-line bg-surface-sunken px-1 py-0.5 font-mono text-2xs text-ink"
        >
          {token.slice(1, -1)}
        </code>,
      );
    }
    lastIndex = match.index + token.length;
    index += 1;
  }
  if (lastIndex < text.length) nodes.push(text.slice(lastIndex));
  return nodes;
}

function Markdown({ source }: { source: string }) {
  const blocks = useMemo(() => {
    const lines = source.split('\n');
    const out: React.ReactNode[] = [];
    let listBuffer: string[] = [];

    const flushList = (key: string) => {
      if (listBuffer.length === 0) return;
      out.push(
        <ul key={key} className="my-2 space-y-1.5 pl-1">
          {listBuffer.map((item, index) => (
            <li key={index} className="flex items-start gap-2 text-sm text-ink-soft">
              <span className="mt-1.5 size-1 shrink-0 rounded-full bg-brand-500" aria-hidden />
              <span>{renderInline(item, `${key}-${index}`)}</span>
            </li>
          ))}
        </ul>,
      );
      listBuffer = [];
    };

    lines.forEach((rawLine, index) => {
      const line = rawLine.trimEnd();
      const key = `b${index}`;

      if (/^\s*[-*]\s+/.test(line)) {
        listBuffer.push(line.replace(/^\s*[-*]\s+/, ''));
        return;
      }
      flushList(`${key}-list`);

      if (!line.trim()) return;

      const heading = /^(#{1,4})\s+(.*)$/.exec(line);
      if (heading) {
        const level = heading[1].length;
        const content = renderInline(heading[2], key);
        out.push(
          level <= 2 ? (
            <h3 key={key} className="mt-5 mb-1.5 text-base font-semibold text-ink first:mt-0">
              {content}
            </h3>
          ) : (
            <h4 key={key} className="mt-4 mb-1 text-sm font-semibold text-ink first:mt-0">
              {content}
            </h4>
          ),
        );
        return;
      }

      out.push(
        <p key={key} className="my-2 text-sm leading-relaxed text-ink-soft">
          {renderInline(line, key)}
        </p>,
      );
    });

    flushList('tail-list');
    return out;
  }, [source]);

  return <div className="max-w-none">{blocks}</div>;
}

export function DeliverablesExplorer() {
  const [selectedId, setSelectedId] = useState<string>(SYSTEM_DELIVERABLES[0]?.id ?? '');
  const [category, setCategory] = useState<string>('ALL');
  const [search, setSearch] = useState('');

  const filtered = useMemo(
    () =>
      SYSTEM_DELIVERABLES.filter((doc) => {
        if (category !== 'ALL' && doc.category !== category) return false;
        return matchesQuery(search, doc.title, doc.summary, doc.category, doc.contentMarkdown);
      }),
    [category, search],
  );

  // Filtering used to leave an out-of-scope document on screen with nothing
  // highlighted in the index. Keep the selection inside the visible list.
  useEffect(() => {
    if (filtered.length === 0) return;
    if (!filtered.some((doc) => doc.id === selectedId)) {
      setSelectedId(filtered[0].id);
    }
  }, [filtered, selectedId]);

  const selected: DeliverableDoc | undefined =
    SYSTEM_DELIVERABLES.find((doc) => doc.id === selectedId) ?? filtered[0];

  const Diagram = selected?.diagram ? DIAGRAMS[selected.diagram] : null;

  return (
    <PageBody>
      <PageHeader
        eyebrow={<>Solution documentation</>}
        title="Architecture, workflows & governance"
        description="The full technical specification and architectural blueprint for industrial-scale occupational health traceability."
        actions={
          <Badge tone="ok" size="md" icon={<BookOpen />}>
            {SYSTEM_DELIVERABLES.length} deliverables
          </Badge>
        }
      />

      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-12">
        {/* ---- Index ---- */}
        <Card className="xl:sticky xl:top-40 xl:col-span-4">
          <CardBody className="space-y-3">
            <label htmlFor="deliverable-search" className="sr-only">
              Search deliverables
            </label>
            <Input
              id="deliverable-search"
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search deliverables…"
              leadingIcon={<Search />}
            />

            <label htmlFor="deliverable-category" className="sr-only">
              Filter by category
            </label>
            <Select
              id="deliverable-category"
              value={category}
              onChange={(event) => setCategory(event.target.value)}
            >
              <option value="ALL">All categories</option>
              {CATEGORIES.map((entry) => (
                <option key={entry} value={entry}>
                  {entry}
                </option>
              ))}
            </Select>

            <div className="scrollbar-slim max-h-[60vh] space-y-1 overflow-y-auto pr-1">
              {filtered.length === 0 ? (
                <EmptyState
                  title="No deliverables match"
                  description="Try a different search term or category."
                />
              ) : (
                filtered.map((doc) => {
                  const active = doc.id === selected?.id;
                  return (
                    <button
                      key={doc.id}
                      type="button"
                      aria-current={active ? 'true' : undefined}
                      onClick={() => setSelectedId(doc.id)}
                      className={cn(
                        'flex w-full items-start gap-2.5 rounded-control border p-2.5 text-left transition-colors',
                        active
                          ? 'border-brand-200 bg-brand-50'
                          : 'border-transparent hover:bg-surface-sunken',
                      )}
                    >
                      <span
                        className={cn(
                          'grid size-6 shrink-0 place-items-center rounded font-mono text-2xs font-bold',
                          active ? 'bg-brand-600 text-white' : 'bg-surface-sunken text-ink-muted',
                        )}
                        aria-hidden
                      >
                        {doc.number}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span
                          className={cn(
                            'block truncate text-xs font-semibold',
                            active ? 'text-brand-700' : 'text-ink',
                          )}
                        >
                          {doc.title}
                        </span>
                        <span className="mt-0.5 line-clamp-2 block text-2xs text-ink-muted">
                          {doc.summary}
                        </span>
                      </span>
                      <ChevronRight
                        className={cn(
                          'mt-0.5 size-3.5 shrink-0',
                          active ? 'text-brand-600' : 'text-ink-faint',
                        )}
                        aria-hidden
                      />
                    </button>
                  );
                })
              )}
            </div>
          </CardBody>
        </Card>

        {/* ---- Reader ---- */}
        <div className="xl:col-span-8">
          {!selected ? (
            <Card>
              <CardBody>
                <EmptyState title="Select a deliverable" description="Choose a document from the index." />
              </CardBody>
            </Card>
          ) : (
            <Card>
              <CardHeader
                title={selected.title}
                description={selected.summary}
                actions={
                  <div className="flex flex-col items-end gap-1">
                    <Badge tone="brand">Deliverable {selected.number}</Badge>
                    <Badge tone="neutral">{selected.category}</Badge>
                  </div>
                }
              />
              <CardBody className="space-y-5">
                {Diagram && (
                  <figure className="overflow-hidden rounded-card border border-line bg-surface-sunken/50">
                    <figcaption className="flex items-center gap-2 border-b border-line px-4 py-2.5 text-2xs font-semibold tracking-wide text-ink-muted uppercase">
                      <Workflow className="size-3.5" aria-hidden />
                      Reference diagram
                    </figcaption>
                    <div className="overflow-x-auto p-4">
                      <Diagram />
                    </div>
                  </figure>
                )}

                <Markdown source={selected.contentMarkdown} />
              </CardBody>
            </Card>
          )}
        </div>
      </div>
    </PageBody>
  );
}
