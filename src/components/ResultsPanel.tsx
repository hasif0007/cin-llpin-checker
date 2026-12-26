import { Fragment, useDeferredValue, useEffect, useMemo, useState } from 'react';
import type { BatchItem, BatchParseResult, DuplicateEntry } from '../lib/parseIdentifier.ts';
import {
  buildDuplicatesCsv,
  buildInvalidLinesText,
  buildResultsCsv,
  triggerCsvDownload,
} from '../lib/exportResults.ts';
import { CinBreakdown } from './CinBreakdown.tsx';

type FilterTab = 'all' | 'valid' | 'warnings' | 'invalid' | 'duplicates' | 'other';

const PAGE_SIZE = 50;

interface ResultsPanelProps {
  batch: BatchParseResult;
}

interface SearchableItem {
  item: BatchItem;
  searchBlob: string;
}

function buildSearchBlob(item: BatchItem): string {
  const res = item.result;
  const parts: string[] = [res.normalized, item.raw, res.kind, res.status];

  if (res.kind === 'CIN') {
    if (res.fields.stateRoc?.raw) parts.push(res.fields.stateRoc.raw);
    if (res.fields.stateRoc?.info?.name) parts.push(res.fields.stateRoc.info.name);
    if (res.fields.stateRoc?.info?.rocLabel) parts.push(res.fields.stateRoc.info.rocLabel);
    if (res.fields.companyType?.raw) parts.push(res.fields.companyType.raw);
    if (res.fields.companyType?.info?.label) parts.push(res.fields.companyType.info.label);
    if (res.fields.incorporationYear?.raw) parts.push(res.fields.incorporationYear.raw);
  }

  for (const err of res.errors) parts.push(err.message, err.code);
  for (const warn of res.warnings) parts.push(warn.message, warn.code);
  for (const note of res.notes) parts.push(note);

  return parts.join(' ').toLowerCase();
}

function StatusBadge({ status, kind }: { status: BatchItem['result']['status']; kind: string }) {
  if (status === 'valid') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-ledger-valid-border bg-ledger-valid-bg px-2 py-0.5 text-xs font-medium text-ledger-valid-text">
        <span className="h-1.5 w-1.5 rounded-full bg-ledger-valid-text" />
        Valid
      </span>
    );
  }
  if (status === 'valid_with_warnings') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-ledger-warn-border bg-ledger-warn-bg px-2 py-0.5 text-xs font-medium text-ledger-warn-text">
        <span className="h-1.5 w-1.5 rounded-full bg-ledger-warn-text" />
        Warning
      </span>
    );
  }
  if (status === 'recognized_other') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-ledger-border bg-ledger-canvas px-2 py-0.5 text-xs font-medium text-ledger-ink">
        <span className="h-1.5 w-1.5 rounded-full bg-ledger-muted" />
        {kind}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-ledger-invalid-border bg-ledger-invalid-bg px-2 py-0.5 text-xs font-medium text-ledger-invalid-text">
      <span className="h-1.5 w-1.5 rounded-full bg-ledger-invalid-text" />
      Invalid
    </span>
  );
}

function getRowSummaryText(item: BatchItem): string {
  const res = item.result;
  if (res.errors.length > 0) {
    return res.errors.length > 1
      ? `${res.errors[0].message} (+${res.errors.length - 1} more)`
      : res.errors[0].message;
  }
  if (res.warnings.length > 0) {
    return res.warnings.length > 1
      ? `${res.warnings[0].message} (+${res.warnings.length - 1} more)`
      : res.warnings[0].message;
  }
  if (res.kind === 'CIN') {
    const typeLabel = res.fields.companyType?.info?.label ?? res.fields.companyType?.raw ?? '';
    return typeLabel;
  }
  if (res.kind === 'LLPIN') {
    return res.fields.hadHyphen ? 'Valid LLPIN' : `Normalized from ${item.raw.trim()}`;
  }
  if (res.kind === 'FCRN') {
    return 'Foreign Company Reg. No. (not CIN/LLPIN)';
  }
  return '';
}

function formatLineList(lines: number[]): string {
  if (lines.length <= 8) return lines.join(', ');
  return `${lines.slice(0, 8).join(', ')} +${lines.length - 8} more`;
}

export function ResultsPanel({ batch }: ResultsPanelProps) {
  const [activeTab, setActiveTab] = useState<FilterTab>('all');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [expandedKey, setExpandedKey] = useState<string | null>(null);
  const [copiedState, setCopiedState] = useState<'idle' | 'copied' | 'failed'>('idle');

  const deferredQuery = useDeferredValue(query.trim().toLowerCase());

  const searchableItems = useMemo<SearchableItem[]>(
    () => batch.results.map((item) => ({ item, searchBlob: buildSearchBlob(item) })),
    [batch],
  );

  const searchableDuplicates = useMemo(
    () =>
      batch.duplicates.map((dup) => ({
        dup,
        searchBlob: `${dup.normalized} ${dup.rawValues.join(' ')}`.toLowerCase(),
      })),
    [batch],
  );

  const filteredItems = useMemo(() => {
    const byTab =
      activeTab === 'all' || activeTab === 'duplicates'
        ? searchableItems
        : activeTab === 'valid'
          ? searchableItems.filter((s) => s.item.result.status === 'valid')
          : activeTab === 'warnings'
            ? searchableItems.filter((s) => s.item.result.status === 'valid_with_warnings')
            : activeTab === 'invalid'
              ? searchableItems.filter((s) => s.item.result.status === 'invalid')
              : searchableItems.filter((s) => s.item.result.status === 'recognized_other');

    if (!deferredQuery) return byTab.map((s) => s.item);
    return byTab.filter((s) => s.searchBlob.includes(deferredQuery)).map((s) => s.item);
  }, [activeTab, deferredQuery, searchableItems]);

  const filteredDuplicates = useMemo<DuplicateEntry[]>(() => {
    if (!deferredQuery) return batch.duplicates;
    return searchableDuplicates
      .filter((s) => s.searchBlob.includes(deferredQuery))
      .map((s) => s.dup);
  }, [batch.duplicates, deferredQuery, searchableDuplicates]);

  // Reset pagination & expanded row when filter, search, or batch changes.
  useEffect(() => {
    setPage(1);
    setExpandedKey(null);
  }, [activeTab, deferredQuery, batch]);

  const activeListLength =
    activeTab === 'duplicates' ? filteredDuplicates.length : filteredItems.length;
  const totalPages = Math.max(1, Math.ceil(activeListLength / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const startIndex = (safePage - 1) * PAGE_SIZE;

  const pageItems = useMemo(
    () =>
      activeTab === 'duplicates' ? [] : filteredItems.slice(startIndex, startIndex + PAGE_SIZE),
    [activeTab, filteredItems, startIndex],
  );

  const pageDuplicates = useMemo(
    () =>
      activeTab === 'duplicates'
        ? filteredDuplicates.slice(startIndex, startIndex + PAGE_SIZE)
        : [],
    [activeTab, filteredDuplicates, startIndex],
  );

  const allInvalid =
    batch.summary.uniqueCount > 0 &&
    batch.summary.invalidCount === batch.summary.uniqueCount &&
    batch.summary.validCount === 0 &&
    batch.summary.warningCount === 0;

  const handleDownloadCsv = () => {
    const stamp = new Date().toISOString().slice(0, 10);
    if (activeTab === 'duplicates') {
      triggerCsvDownload(
        `cin-llpin-duplicates-${stamp}.csv`,
        buildDuplicatesCsv(filteredDuplicates),
      );
      return;
    }
    const suffix = activeTab === 'all' && !deferredQuery ? 'results' : activeTab;
    triggerCsvDownload(`cin-llpin-${suffix}-${stamp}.csv`, buildResultsCsv(filteredItems));
  };

  const handleCopyInvalid = async () => {
    const text = buildInvalidLinesText(batch.results);
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedState('copied');
    } catch {
      setCopiedState('failed');
    }
    window.setTimeout(() => setCopiedState('idle'), 2000);
  };

  const toggleRow = (key: string) => {
    setExpandedKey((prev) => (prev === key ? null : key));
  };

  const pills: Array<{ id: FilterTab; label: string; count: number; countClass: string }> = [
    {
      id: 'all',
      label: 'All',
      count: batch.summary.uniqueCount,
      countClass: 'border-ledger-border bg-ledger-canvas text-ledger-ink',
    },
    {
      id: 'valid',
      label: 'Valid',
      count: batch.summary.validCount,
      countClass: 'border-ledger-valid-border bg-ledger-valid-bg text-ledger-valid-text',
    },
    {
      id: 'warnings',
      label: 'Warnings',
      count: batch.summary.warningCount,
      countClass: 'border-ledger-warn-border bg-ledger-warn-bg text-ledger-warn-text',
    },
    {
      id: 'invalid',
      label: 'Invalid',
      count: batch.summary.invalidCount,
      countClass: 'border-ledger-invalid-border bg-ledger-invalid-bg text-ledger-invalid-text',
    },
    {
      id: 'duplicates',
      label: 'Duplicates',
      count: batch.summary.duplicateCount,
      countClass: 'border-ledger-border bg-ledger-canvas text-ledger-muted',
    },
  ];

  if (batch.summary.otherCount > 0) {
    pills.splice(4, 0, {
      id: 'other',
      label: 'Other (FCRN)',
      count: batch.summary.otherCount,
      countClass: 'border-ledger-border bg-ledger-canvas text-ledger-ink',
    });
  }

  return (
    <section className="space-y-4">
      {allInvalid && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-ledger-invalid-border bg-ledger-invalid-bg px-3.5 py-3 text-sm leading-relaxed text-ledger-invalid-text sm:px-4">
          <div className="min-w-0">
            <span className="font-semibold">
              All {batch.summary.invalidCount.toLocaleString()} unique{' '}
              {batch.summary.invalidCount === 1 ? 'line needs' : 'lines need'} attention.
            </span>{' '}
            <span>
              Tap any {batch.summary.invalidCount === 1 ? 'item' : 'row'} below to inspect which
              characters failed.
            </span>
          </div>
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-ledger-border bg-ledger-surface">
        {/* Toolbar: ledger filter tabs (brass underline on active) + actions */}
        <div className="space-y-3 border-b border-ledger-border p-3.5 sm:px-4 sm:pt-3 sm:pb-3.5">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
            <div
              className="flex flex-wrap items-center gap-x-1 gap-y-1 border-b border-ledger-border lg:border-b-0"
              role="tablist"
              aria-label="Result filters"
            >
              {pills.map((pill) => {
                const isActive = activeTab === pill.id;
                return (
                  <button
                    key={pill.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setActiveTab(pill.id)}
                    className={`inline-flex min-h-[38px] items-center gap-1.5 border-b-2 px-2.5 py-1.5 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ledger-brass focus-visible:ring-offset-1 focus-visible:ring-offset-ledger-surface sm:min-h-0 sm:px-3 sm:py-2 ${
                      isActive
                        ? 'border-ledger-brass text-ledger-ink font-semibold'
                        : 'border-transparent text-ledger-muted hover:border-ledger-border-strong hover:text-ledger-ink'
                    }`}
                  >
                    <span>{pill.label}</span>
                    <span
                      className={`rounded-full border px-1.5 py-0.5 font-mono text-[11px] leading-none tabular-nums ${pill.countClass}`}
                    >
                      {pill.count.toLocaleString()}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center">
              <button
                type="button"
                onClick={handleCopyInvalid}
                disabled={batch.summary.invalidCount === 0}
                className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg border border-ledger-border bg-ledger-surface px-3 py-2 text-xs font-medium text-ledger-ink transition hover:border-ledger-border-strong hover:bg-ledger-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ledger-brass focus-visible:ring-offset-1 focus-visible:ring-offset-ledger-surface disabled:cursor-not-allowed disabled:opacity-45 sm:min-h-0 sm:py-1.5"
              >
                {copiedState === 'copied'
                  ? 'Copied invalid!'
                  : copiedState === 'failed'
                    ? 'Copy failed'
                    : `Copy invalid (${batch.summary.invalidCount.toLocaleString()})`}
              </button>

              <button
                type="button"
                onClick={handleDownloadCsv}
                disabled={activeListLength === 0}
                className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg bg-ledger-ink px-3 py-2 text-xs font-medium text-white transition hover:bg-ledger-ink-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ledger-brass focus-visible:ring-offset-1 focus-visible:ring-offset-ledger-surface disabled:cursor-not-allowed disabled:opacity-45 sm:min-h-0 sm:py-1.5"
              >
                Download CSV
                {activeTab !== 'all' || deferredQuery
                  ? ` (${activeListLength.toLocaleString()})`
                  : ''}
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
            <div className="relative w-full sm:max-w-sm">
              <svg
                aria-hidden="true"
                viewBox="0 0 20 20"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.75"
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ledger-muted"
              >
                <circle cx="9" cy="9" r="5.5" />
                <path strokeLinecap="round" d="m13.2 13.2 3.3 3.3" />
              </svg>
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter by ID, state/ROC, or error…"
                className="min-h-[42px] w-full rounded-lg border border-ledger-border bg-ledger-surface py-2 pr-3 pl-9 text-base text-ledger-ink placeholder:text-ledger-muted focus:border-ledger-brass focus:outline-none focus:ring-2 focus:ring-ledger-brass/30 sm:min-h-0 sm:py-1.5 sm:text-sm"
              />
            </div>

            <div className="font-mono text-xs text-ledger-muted tabular-nums">
              {activeListLength === 0
                ? '0 matching rows'
                : `Showing ${(startIndex + 1).toLocaleString()}–${Math.min(
                    startIndex + PAGE_SIZE,
                    activeListLength,
                  ).toLocaleString()} of ${activeListLength.toLocaleString()}`}
              {activeTab === 'all' && batch.summary.duplicateCount > 0 && (
                <span className="ml-1.5">
                  ({batch.summary.totalNonEmpty.toLocaleString()} pasted)
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Content: stacked cards under 768px, table on desktop (md+) */}
        {activeTab === 'duplicates' ? (
          pageDuplicates.length === 0 ? (
            <div className="px-4 py-10 text-center text-sm text-ledger-muted">
              {batch.summary.duplicateCount === 0
                ? 'No duplicate lines found.'
                : 'No duplicates match your search filter.'}
            </div>
          ) : (
            <>
              {/* Mobile stacked cards (< 768px) */}
              <ul className="divide-y divide-ledger-border md:hidden">
                {pageDuplicates.map((dup) => {
                  const variants = Array.from(new Set(dup.rawValues.map((v) => v.trim())));
                  return (
                    <li key={dup.normalized} className="min-w-0 space-y-2 bg-ledger-surface p-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="break-all font-mono text-[13px] font-semibold text-ledger-ink tabular-nums">
                          {dup.normalized}
                        </span>
                        <span className="shrink-0 rounded-full border border-ledger-border bg-ledger-canvas px-2 py-0.5 font-mono text-xs font-semibold text-ledger-ink tabular-nums">
                          ×{1 + dup.duplicateLines.length}
                        </span>
                      </div>

                      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ledger-muted tabular-nums">
                        <span>
                          First:{' '}
                          <strong className="font-mono text-ledger-ink">#{dup.firstLine}</strong>
                        </span>
                        <span>
                          Repeated:{' '}
                          <strong className="font-mono text-ledger-ink">
                            {formatLineList(dup.duplicateLines)}
                          </strong>
                        </span>
                      </div>

                      <p className="break-all font-mono text-[11px] leading-relaxed text-ledger-muted">
                        Seen as: {variants.slice(0, 3).join(' · ')}
                        {variants.length > 3 ? ` (+${variants.length - 3} more)` : ''}
                      </p>
                    </li>
                  );
                })}
              </ul>

              {/* Desktop table (>= 768px) */}
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full min-w-[680px] border-collapse bg-ledger-surface text-left text-sm">
                  <thead className="border-b border-ledger-border bg-ledger-subtle text-xs font-semibold text-ledger-muted">
                    <tr>
                      <th className="px-4 py-2.5">Normalized ID</th>
                      <th className="px-3 py-2.5">First line</th>
                      <th className="px-3 py-2.5">Duplicate line(s)</th>
                      <th className="px-3 py-2.5">Total</th>
                      <th className="px-4 py-2.5">Seen as</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-ledger-border">
                    {pageDuplicates.map((dup) => {
                      const variants = Array.from(new Set(dup.rawValues.map((v) => v.trim())));
                      return (
                        <tr key={dup.normalized} className="hover:bg-ledger-subtle">
                          <td className="px-4 py-2.5 font-mono text-xs font-semibold text-ledger-ink tabular-nums">
                            {dup.normalized}
                          </td>
                          <td className="px-3 py-2.5 font-mono text-xs text-ledger-muted tabular-nums">
                            #{dup.firstLine}
                          </td>
                          <td className="px-3 py-2.5 font-mono text-xs font-medium text-ledger-ink tabular-nums">
                            {formatLineList(dup.duplicateLines)}
                          </td>
                          <td className="px-3 py-2.5 font-mono text-xs font-semibold text-ledger-ink tabular-nums">
                            ×{1 + dup.duplicateLines.length}
                          </td>
                          <td className="px-4 py-2.5 font-mono text-xs text-ledger-muted">
                            {variants.slice(0, 3).join('  ·  ')}
                            {variants.length > 3 ? ` (+${variants.length - 3} more)` : ''}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )
        ) : pageItems.length === 0 ? (
          <div className="px-4 py-10 text-center text-sm text-ledger-muted">
            No rows match this filter.
          </div>
        ) : (
          <>
            {/* Mobile stacked cards (< 768px) */}
            <ul className="divide-y divide-ledger-border md:hidden">
              {pageItems.map((item) => {
                const rowKey = `${item.lineNumber}:${item.normalized}`;
                const isExpanded = expandedKey === rowKey;
                const res = item.result;

                const stateText =
                  res.kind === 'CIN' && res.fields.stateRoc
                    ? res.fields.stateRoc.info
                      ? `${res.fields.stateRoc.raw} · ${res.fields.stateRoc.info.name}`
                      : res.fields.stateRoc.raw
                    : null;

                const yearText =
                  res.kind === 'CIN' && res.fields.incorporationYear
                    ? res.fields.incorporationYear.raw
                    : null;

                const summaryText = getRowSummaryText(item);

                return (
                  <li
                    key={rowKey}
                    className={isExpanded ? 'bg-ledger-subtle' : 'bg-ledger-surface'}
                  >
                    <button
                      type="button"
                      aria-expanded={isExpanded}
                      onClick={() => toggleRow(rowKey)}
                      className="flex w-full min-w-0 flex-col gap-2 px-3.5 py-3 text-left transition active:bg-ledger-canvas focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ledger-brass"
                    >
                      <div className="flex w-full min-w-0 items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono text-[11px] font-medium text-ledger-muted tabular-nums">
                              #{item.lineNumber}
                            </span>
                            {res.kind !== 'UNKNOWN' && (
                              <span className="rounded border border-ledger-border bg-ledger-canvas px-1.5 py-0.5 text-[10px] font-semibold text-ledger-ink">
                                {res.kind}
                              </span>
                            )}
                            {item.occurrences > 1 && (
                              <span className="rounded border border-ledger-border bg-ledger-canvas px-1.5 py-0.5 font-mono text-[10px] font-semibold text-ledger-ink tabular-nums">
                                ×{item.occurrences}
                              </span>
                            )}
                          </div>
                          <div className="mt-1 break-all font-mono text-[13px] font-semibold leading-snug text-ledger-ink tabular-nums">
                            {res.normalized || item.raw.trim()}
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-1.5 pt-0.5">
                          <StatusBadge status={res.status} kind={res.kind} />
                          <svg
                            aria-hidden="true"
                            viewBox="0 0 20 20"
                            fill="currentColor"
                            className={`h-4 w-4 text-ledger-muted transition-transform ${
                              isExpanded ? 'rotate-90 text-ledger-brass' : ''
                            }`}
                          >
                            <path
                              fillRule="evenodd"
                              d="M7.21 14.77a.75.75 0 0 1 .02-1.06L11.168 10 7.23 6.29a.75.75 0 1 1 1.04-1.08l4.5 4.25a.75.75 0 0 1 0 1.08l-4.5 4.25a.75.75 0 0 1-1.06-.02Z"
                              clipRule="evenodd"
                            />
                          </svg>
                        </div>
                      </div>

                      {(stateText || yearText) && (
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-ledger-muted">
                          {stateText && <span className="min-w-0 break-words">{stateText}</span>}
                          {yearText && (
                            <span className="font-mono tabular-nums">Inc. {yearText}</span>
                          )}
                        </div>
                      )}

                      {summaryText && (
                        <p
                          className={`min-w-0 break-words text-xs leading-relaxed ${
                            res.status === 'invalid'
                              ? 'text-ledger-invalid-text'
                              : res.status === 'valid_with_warnings'
                                ? 'text-ledger-warn-text'
                                : 'text-ledger-muted'
                          } ${isExpanded ? 'hidden' : 'line-clamp-2'}`}
                        >
                          {summaryText}
                        </p>
                      )}
                    </button>

                    {isExpanded && (
                      <div className="border-t border-ledger-border bg-ledger-canvas/60 px-3.5 py-3.5">
                        <CinBreakdown result={res} />
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>

            {/* Desktop table (>= 768px) */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[740px] border-collapse bg-ledger-surface text-left text-sm">
                <thead className="border-b border-ledger-border bg-ledger-subtle text-xs font-semibold text-ledger-muted">
                  <tr>
                    <th className="w-8 px-3 py-2.5" aria-label="Expand" />
                    <th className="w-16 px-2 py-2.5">Line</th>
                    <th className="px-3 py-2.5">Identifier</th>
                    <th className="w-20 px-2 py-2.5">Type</th>
                    <th className="w-36 px-2 py-2.5">State / ROC</th>
                    <th className="w-16 px-2 py-2.5">Year</th>
                    <th className="w-24 px-2 py-2.5">Status</th>
                    <th className="px-4 py-2.5">Summary / Issue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ledger-border">
                  {pageItems.map((item) => {
                    const rowKey = `${item.lineNumber}:${item.normalized}`;
                    const isExpanded = expandedKey === rowKey;
                    const res = item.result;

                    const stateCell =
                      res.kind === 'CIN' && res.fields.stateRoc
                        ? res.fields.stateRoc.info
                          ? `${res.fields.stateRoc.raw} · ${res.fields.stateRoc.info.name}`
                          : res.fields.stateRoc.raw
                        : '—';

                    const yearCell =
                      res.kind === 'CIN' && res.fields.incorporationYear
                        ? res.fields.incorporationYear.raw
                        : '—';

                    return (
                      <Fragment key={rowKey}>
                        <tr
                          tabIndex={0}
                          role="button"
                          aria-expanded={isExpanded}
                          onClick={() => toggleRow(rowKey)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              toggleRow(rowKey);
                            }
                          }}
                          className={`cursor-pointer transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ledger-brass ${
                            isExpanded
                              ? 'bg-ledger-subtle'
                              : res.status === 'invalid'
                                ? 'hover:bg-ledger-invalid-bg/50'
                                : res.status === 'valid_with_warnings'
                                  ? 'hover:bg-ledger-warn-bg/50'
                                  : 'hover:bg-ledger-subtle'
                          }`}
                        >
                          <td className="px-3 py-2.5 text-ledger-muted">
                            <svg
                              aria-hidden="true"
                              viewBox="0 0 20 20"
                              fill="currentColor"
                              className={`h-4 w-4 transition-transform ${
                                isExpanded ? 'rotate-90 text-ledger-brass' : ''
                              }`}
                            >
                              <path
                                fillRule="evenodd"
                                d="M7.21 14.77a.75.75 0 0 1 .02-1.06L11.168 10 7.23 6.29a.75.75 0 1 1 1.04-1.08l4.5 4.25a.75.75 0 0 1 0 1.08l-4.5 4.25a.75.75 0 0 1-1.06-.02Z"
                                clipRule="evenodd"
                              />
                            </svg>
                          </td>
                          <td className="px-2 py-2.5 font-mono text-xs text-ledger-muted tabular-nums">
                            #{item.lineNumber}
                          </td>
                          <td className="px-3 py-2.5 font-mono text-xs font-semibold text-ledger-ink tabular-nums">
                            <span className="inline-flex items-center gap-1.5">
                              <span>{res.normalized || item.raw.trim()}</span>
                              {item.occurrences > 1 && (
                                <span
                                  title={`Appeared ${item.occurrences} times`}
                                  className="rounded border border-ledger-border bg-ledger-canvas px-1.5 py-0.5 font-mono text-[10px] font-semibold text-ledger-ink tabular-nums"
                                >
                                  ×{item.occurrences}
                                </span>
                              )}
                            </span>
                          </td>
                          <td className="px-2 py-2.5 text-xs font-medium text-ledger-muted">
                            {res.kind === 'UNKNOWN' ? '—' : res.kind}
                          </td>
                          <td className="px-2 py-2.5 text-xs text-ledger-ink">
                            <span className="block max-w-[9.5rem] truncate" title={stateCell}>
                              {stateCell}
                            </span>
                          </td>
                          <td className="px-2 py-2.5 font-mono text-xs text-ledger-ink tabular-nums">
                            {yearCell}
                          </td>
                          <td className="px-2 py-2.5">
                            <StatusBadge status={res.status} kind={res.kind} />
                          </td>
                          <td
                            className={`px-4 py-2.5 text-xs ${
                              res.status === 'invalid'
                                ? 'text-ledger-invalid-text'
                                : res.status === 'valid_with_warnings'
                                  ? 'text-ledger-warn-text'
                                  : 'text-ledger-muted'
                            }`}
                          >
                            <span className="line-clamp-1">{getRowSummaryText(item)}</span>
                          </td>
                        </tr>

                        {isExpanded && (
                          <tr className="bg-ledger-canvas/60">
                            <td colSpan={8} className="border-t border-ledger-border px-6 py-4">
                              <CinBreakdown result={res} />
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}

        {/* Pagination footer */}
        {totalPages > 1 && (
          <div className="flex flex-col items-stretch gap-2.5 border-t border-ledger-border bg-ledger-subtle px-3.5 py-3 text-xs text-ledger-muted sm:flex-row sm:items-center sm:justify-between sm:px-4">
            <span className="text-center font-mono tabular-nums sm:text-left">
              Page <strong className="text-ledger-ink">{safePage}</strong> of{' '}
              <strong className="text-ledger-ink">{totalPages}</strong> · {PAGE_SIZE} rows/page
            </span>

            <div className="flex items-center justify-center gap-1.5 sm:justify-end sm:gap-2">
              <button
                type="button"
                onClick={() => setPage(1)}
                disabled={safePage === 1}
                className="hidden rounded-md border border-ledger-border bg-ledger-surface px-2.5 py-1.5 font-medium text-ledger-ink transition hover:border-ledger-border-strong hover:bg-ledger-canvas focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ledger-brass disabled:cursor-not-allowed disabled:opacity-45 sm:inline-flex"
              >
                First
              </button>
              <button
                type="button"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={safePage === 1}
                className="min-h-[38px] rounded-md border border-ledger-border bg-ledger-surface px-3.5 py-1.5 font-medium text-ledger-ink transition hover:border-ledger-border-strong hover:bg-ledger-canvas focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ledger-brass disabled:cursor-not-allowed disabled:opacity-45 sm:min-h-0 sm:px-2.5 sm:py-1"
              >
                Prev
              </button>
              <label className="inline-flex items-center gap-1.5">
                <span className="sr-only">Go to page</span>
                <input
                  type="number"
                  min={1}
                  max={totalPages}
                  value={safePage}
                  onChange={(e) => {
                    const next = Number(e.target.value);
                    if (!Number.isNaN(next)) {
                      setPage(Math.min(totalPages, Math.max(1, Math.trunc(next))));
                    }
                  }}
                  className="min-h-[38px] w-16 rounded-md border border-ledger-border bg-ledger-surface px-2 py-1 text-center font-mono text-base text-ledger-ink tabular-nums focus:border-ledger-brass focus:outline-none focus:ring-2 focus:ring-ledger-brass/30 sm:min-h-0 sm:w-14 sm:text-xs"
                />
              </label>
              <button
                type="button"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={safePage === totalPages}
                className="min-h-[38px] rounded-md border border-ledger-border bg-ledger-surface px-3.5 py-1.5 font-medium text-ledger-ink transition hover:border-ledger-border-strong hover:bg-ledger-canvas focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ledger-brass disabled:cursor-not-allowed disabled:opacity-45 sm:min-h-0 sm:px-2.5 sm:py-1"
              >
                Next
              </button>
              <button
                type="button"
                onClick={() => setPage(totalPages)}
                disabled={safePage === totalPages}
                className="hidden rounded-md border border-ledger-border bg-ledger-surface px-2.5 py-1.5 font-medium text-ledger-ink transition hover:border-ledger-border-strong hover:bg-ledger-canvas focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ledger-brass disabled:cursor-not-allowed disabled:opacity-45 sm:inline-flex"
              >
                Last
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
