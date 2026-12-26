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
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700 ring-1 ring-inset ring-emerald-200">
        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
        Valid
      </span>
    );
  }
  if (status === 'valid_with_warnings') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800 ring-1 ring-inset ring-amber-200">
        <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
        Warning
      </span>
    );
  }
  if (status === 'recognized_other') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2 py-0.5 text-xs font-medium text-sky-800 ring-1 ring-inset ring-sky-200">
        <span className="h-1.5 w-1.5 rounded-full bg-sky-500" />
        {kind}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-xs font-medium text-rose-700 ring-1 ring-inset ring-rose-200">
      <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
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
    () => (activeTab === 'duplicates' ? [] : filteredItems.slice(startIndex, startIndex + PAGE_SIZE)),
    [activeTab, filteredItems, startIndex],
  );

  const pageDuplicates = useMemo(
    () =>
      activeTab === 'duplicates' ? filteredDuplicates.slice(startIndex, startIndex + PAGE_SIZE) : [],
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
      triggerCsvDownload(`cin-llpin-duplicates-${stamp}.csv`, buildDuplicatesCsv(filteredDuplicates));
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

  const pills: Array<{ id: FilterTab; label: string; count: number; tone: string }> = [
    {
      id: 'all',
      label: 'All',
      count: batch.summary.uniqueCount,
      tone: 'slate',
    },
    {
      id: 'valid',
      label: 'Valid',
      count: batch.summary.validCount,
      tone: 'emerald',
    },
    {
      id: 'warnings',
      label: 'Warnings',
      count: batch.summary.warningCount,
      tone: 'amber',
    },
    {
      id: 'invalid',
      label: 'Invalid',
      count: batch.summary.invalidCount,
      tone: 'rose',
    },
    {
      id: 'duplicates',
      label: 'Duplicates',
      count: batch.summary.duplicateCount,
      tone: 'indigo',
    },
  ];

  if (batch.summary.otherCount > 0) {
    pills.splice(4, 0, {
      id: 'other',
      label: 'Other (FCRN)',
      count: batch.summary.otherCount,
      tone: 'sky',
    });
  }

  const pillClasses = (isActive: boolean, tone: string) => {
    if (isActive) {
      switch (tone) {
        case 'emerald':
          return 'border-emerald-600 bg-emerald-600 text-white';
        case 'amber':
          return 'border-amber-600 bg-amber-600 text-white';
        case 'rose':
          return 'border-rose-600 bg-rose-600 text-white';
        case 'indigo':
          return 'border-indigo-600 bg-indigo-600 text-white';
        case 'sky':
          return 'border-sky-600 bg-sky-600 text-white';
        default:
          return 'border-slate-900 bg-slate-900 text-white';
      }
    }
    return 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50';
  };

  return (
    <section className="space-y-4">
      {allInvalid && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50/80 px-3.5 py-3 text-sm leading-relaxed text-rose-950 sm:px-4">
          <div className="min-w-0">
            <span className="font-semibold">
              All {batch.summary.invalidCount.toLocaleString()} unique{' '}
              {batch.summary.invalidCount === 1 ? 'line needs' : 'lines need'} attention.
            </span>{' '}
            <span className="text-rose-900">
              Tap any {batch.summary.invalidCount === 1 ? 'item' : 'row'} below to inspect which
              characters failed.
            </span>
          </div>
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        {/* Toolbar: filter pills + actions */}
        <div className="space-y-3 border-b border-slate-200 p-3.5 sm:p-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div
              className="flex flex-wrap items-center gap-1.5 sm:gap-2"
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
                    className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-1 sm:min-h-0 ${pillClasses(
                      isActive,
                      pill.tone,
                    )}`}
                  >
                    <span>{pill.label}</span>
                    <span
                      className={`rounded-full px-1.5 py-0.5 font-mono text-[11px] tabular-nums leading-none ${
                        isActive ? 'bg-white/25 text-white' : 'bg-slate-100 text-slate-700'
                      }`}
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
                className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-45 sm:min-h-0 sm:py-1.5"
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
                className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg border border-slate-900 bg-slate-900 px-3 py-2 text-xs font-medium text-white transition hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-45 sm:min-h-0 sm:py-1.5"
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
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-500"
              >
                <circle cx="9" cy="9" r="5.5" />
                <path strokeLinecap="round" d="m13.2 13.2 3.3 3.3" />
              </svg>
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter by ID, state/ROC, or error…"
                className="min-h-[42px] w-full rounded-lg border border-slate-300 bg-slate-50/70 py-2 pr-3 pl-9 text-base text-slate-900 placeholder:text-slate-500 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/25 sm:min-h-0 sm:py-1.5 sm:text-sm"
              />
            </div>

            <div className="text-xs text-slate-600 tabular-nums">
              {activeListLength === 0
                ? '0 matching rows'
                : `Showing ${(startIndex + 1).toLocaleString()}–${Math.min(
                    startIndex + PAGE_SIZE,
                    activeListLength,
                  ).toLocaleString()} of ${activeListLength.toLocaleString()}`}
              {activeTab === 'all' && batch.summary.duplicateCount > 0 && (
                <span className="ml-1.5 text-slate-500">
                  ({batch.summary.totalNonEmpty.toLocaleString()} pasted)
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Content: stacked cards under 768px, table on desktop (md+) */}
        {activeTab === 'duplicates' ? (
          pageDuplicates.length === 0 ? (
            <div className="px-4 py-10 text-center text-sm text-slate-600">
              {batch.summary.duplicateCount === 0
                ? 'No duplicate lines found.'
                : 'No duplicates match your search filter.'}
            </div>
          ) : (
            <>
              {/* Mobile stacked cards (< 768px) */}
              <ul className="divide-y divide-slate-200 md:hidden">
                {pageDuplicates.map((dup) => {
                  const variants = Array.from(new Set(dup.rawValues.map((v) => v.trim())));
                  return (
                    <li key={dup.normalized} className="min-w-0 space-y-2 p-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="break-all font-mono text-[13px] font-semibold text-slate-900 tabular-nums">
                          {dup.normalized}
                        </span>
                        <span className="shrink-0 rounded-full bg-indigo-50 px-2 py-0.5 text-xs font-semibold text-indigo-800 ring-1 ring-inset ring-indigo-200 tabular-nums">
                          ×{1 + dup.duplicateLines.length}
                        </span>
                      </div>

                      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600 tabular-nums">
                        <span>
                          First: <strong className="font-mono text-slate-800">#{dup.firstLine}</strong>
                        </span>
                        <span>
                          Repeated:{' '}
                          <strong className="font-mono text-indigo-700">
                            {formatLineList(dup.duplicateLines)}
                          </strong>
                        </span>
                      </div>

                      <p className="break-all font-mono text-[11px] leading-relaxed text-slate-600">
                        Seen as: {variants.slice(0, 3).join(' · ')}
                        {variants.length > 3 ? ` (+${variants.length - 3} more)` : ''}
                      </p>
                    </li>
                  );
                })}
              </ul>

              {/* Desktop table (>= 768px) */}
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full min-w-[680px] border-collapse text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                    <tr>
                      <th className="px-4 py-2.5">Normalized ID</th>
                      <th className="px-3 py-2.5">First line</th>
                      <th className="px-3 py-2.5">Duplicate line(s)</th>
                      <th className="px-3 py-2.5">Total</th>
                      <th className="px-4 py-2.5">Seen as</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {pageDuplicates.map((dup) => {
                      const variants = Array.from(new Set(dup.rawValues.map((v) => v.trim())));
                      return (
                        <tr key={dup.normalized} className="hover:bg-slate-50/70">
                          <td className="px-4 py-2.5 font-mono text-xs font-semibold text-slate-900 tabular-nums">
                            {dup.normalized}
                          </td>
                          <td className="px-3 py-2.5 font-mono text-xs text-slate-700 tabular-nums">
                            #{dup.firstLine}
                          </td>
                          <td className="px-3 py-2.5 font-mono text-xs font-medium text-indigo-700 tabular-nums">
                            {formatLineList(dup.duplicateLines)}
                          </td>
                          <td className="px-3 py-2.5 text-xs font-semibold text-slate-800 tabular-nums">
                            ×{1 + dup.duplicateLines.length}
                          </td>
                          <td className="px-4 py-2.5 font-mono text-xs text-slate-600">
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
          <div className="px-4 py-10 text-center text-sm text-slate-600">
            No rows match this filter.
          </div>
        ) : (
          <>
            {/* Mobile stacked cards (< 768px) */}
            <ul className="divide-y divide-slate-200 md:hidden">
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
                    className={isExpanded ? 'bg-indigo-50/30' : 'bg-white'}
                  >
                    <button
                      type="button"
                      aria-expanded={isExpanded}
                      onClick={() => toggleRow(rowKey)}
                      className="flex w-full min-w-0 flex-col gap-2 px-3.5 py-3 text-left transition active:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-500"
                    >
                      <div className="flex w-full min-w-0 items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono text-[11px] font-medium text-slate-500 tabular-nums">
                              #{item.lineNumber}
                            </span>
                            {res.kind !== 'UNKNOWN' && (
                              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
                                {res.kind}
                              </span>
                            )}
                            {item.occurrences > 1 && (
                              <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700 tabular-nums">
                                ×{item.occurrences}
                              </span>
                            )}
                          </div>
                          <div className="mt-1 break-all font-mono text-[13px] font-semibold leading-snug text-slate-900 tabular-nums">
                            {res.normalized || item.raw.trim()}
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-1.5 pt-0.5">
                          <StatusBadge status={res.status} kind={res.kind} />
                          <svg
                            aria-hidden="true"
                            viewBox="0 0 20 20"
                            fill="currentColor"
                            className={`h-4 w-4 text-slate-500 transition-transform ${
                              isExpanded ? 'rotate-90 text-indigo-700' : ''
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
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-700">
                          {stateText && <span className="min-w-0 break-words">{stateText}</span>}
                          {yearText && (
                            <span className="font-mono text-slate-600 tabular-nums">
                              Inc. {yearText}
                            </span>
                          )}
                        </div>
                      )}

                      {summaryText && (
                        <p
                          className={`min-w-0 break-words text-xs leading-relaxed ${
                            res.status === 'invalid'
                              ? 'text-rose-800'
                              : res.status === 'valid_with_warnings'
                                ? 'text-amber-900'
                                : 'text-slate-600'
                          } ${isExpanded ? 'hidden' : 'line-clamp-2'}`}
                        >
                          {summaryText}
                        </p>
                      )}
                    </button>

                    {isExpanded && (
                      <div className="border-t border-slate-200 bg-slate-50/70 px-3.5 py-3.5">
                        <CinBreakdown result={res} />
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>

            {/* Desktop table (>= 768px) */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[740px] border-collapse text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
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
                <tbody className="divide-y divide-slate-100">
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
                          className={`cursor-pointer transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-500 ${
                            isExpanded
                              ? 'bg-indigo-50/40'
                              : res.status === 'invalid'
                                ? 'hover:bg-rose-50/40'
                                : res.status === 'valid_with_warnings'
                                  ? 'hover:bg-amber-50/40'
                                  : 'hover:bg-slate-50/80'
                          }`}
                        >
                          <td className="px-3 py-2.5 text-slate-500">
                            <svg
                              aria-hidden="true"
                              viewBox="0 0 20 20"
                              fill="currentColor"
                              className={`h-4 w-4 transition-transform ${
                                isExpanded ? 'rotate-90 text-indigo-700' : ''
                              }`}
                            >
                              <path
                                fillRule="evenodd"
                                d="M7.21 14.77a.75.75 0 0 1 .02-1.06L11.168 10 7.23 6.29a.75.75 0 1 1 1.04-1.08l4.5 4.25a.75.75 0 0 1 0 1.08l-4.5 4.25a.75.75 0 0 1-1.06-.02Z"
                                clipRule="evenodd"
                              />
                            </svg>
                          </td>
                          <td className="px-2 py-2.5 font-mono text-xs text-slate-500 tabular-nums">
                            #{item.lineNumber}
                          </td>
                          <td className="px-3 py-2.5 font-mono text-xs font-semibold text-slate-900 tabular-nums">
                            <span className="inline-flex items-center gap-1.5">
                              <span>{res.normalized || item.raw.trim()}</span>
                              {item.occurrences > 1 && (
                                <span
                                  title={`Appeared ${item.occurrences} times`}
                                  className="rounded bg-indigo-50 px-1.5 py-0.5 font-sans text-[10px] font-semibold text-indigo-700"
                                >
                                  ×{item.occurrences}
                                </span>
                              )}
                            </span>
                          </td>
                          <td className="px-2 py-2.5 text-xs font-medium text-slate-700">
                            {res.kind === 'UNKNOWN' ? '—' : res.kind}
                          </td>
                          <td className="px-2 py-2.5 text-xs text-slate-700">
                            <span className="block max-w-[9.5rem] truncate" title={stateCell}>
                              {stateCell}
                            </span>
                          </td>
                          <td className="px-2 py-2.5 font-mono text-xs text-slate-700 tabular-nums">
                            {yearCell}
                          </td>
                          <td className="px-2 py-2.5">
                            <StatusBadge status={res.status} kind={res.kind} />
                          </td>
                          <td
                            className={`px-4 py-2.5 text-xs ${
                              res.status === 'invalid'
                                ? 'text-rose-800'
                                : res.status === 'valid_with_warnings'
                                  ? 'text-amber-900'
                                  : 'text-slate-600'
                            }`}
                          >
                            <span className="line-clamp-1">{getRowSummaryText(item)}</span>
                          </td>
                        </tr>

                        {isExpanded && (
                          <tr className="bg-slate-50/70">
                            <td colSpan={8} className="border-t border-slate-200 px-6 py-4">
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
          <div className="flex flex-col items-stretch gap-2.5 border-t border-slate-200 bg-slate-50/70 px-3.5 py-3 text-xs text-slate-700 sm:flex-row sm:items-center sm:justify-between sm:px-4">
            <span className="text-center tabular-nums sm:text-left">
              Page <strong>{safePage}</strong> of <strong>{totalPages}</strong> · {PAGE_SIZE} rows
              per page
            </span>

            <div className="flex items-center justify-center gap-1.5 sm:justify-end sm:gap-2">
              <button
                type="button"
                onClick={() => setPage(1)}
                disabled={safePage === 1}
                className="hidden rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:cursor-not-allowed disabled:opacity-45 sm:inline-flex"
              >
                First
              </button>
              <button
                type="button"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={safePage === 1}
                className="min-h-[38px] rounded-md border border-slate-300 bg-white px-3.5 py-1.5 font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:cursor-not-allowed disabled:opacity-45 sm:min-h-0 sm:px-2.5 sm:py-1"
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
                  className="min-h-[38px] w-16 rounded-md border border-slate-300 bg-white px-2 py-1 text-center font-mono text-base tabular-nums focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 sm:min-h-0 sm:w-14 sm:text-xs"
                />
              </label>
              <button
                type="button"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={safePage === totalPages}
                className="min-h-[38px] rounded-md border border-slate-300 bg-white px-3.5 py-1.5 font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:cursor-not-allowed disabled:opacity-45 sm:min-h-0 sm:px-2.5 sm:py-1"
              >
                Next
              </button>
              <button
                type="button"
                onClick={() => setPage(totalPages)}
                disabled={safePage === totalPages}
                className="hidden rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:cursor-not-allowed disabled:opacity-45 sm:inline-flex"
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
