import type { CinParseResult, ParsedResult, ValidationIssue } from '../lib/parseIdentifier.ts';

interface CinBreakdownProps {
  result: ParsedResult;
}

type SegmentId =
  | 'listingStatus'
  | 'nicCode'
  | 'stateRoc'
  | 'incorporationYear'
  | 'companyType'
  | 'registrationNumber';

interface SegmentMeta {
  id: SegmentId;
  label: string;
  range: string;
  start: number;
  length: number;
}

const CIN_SEGMENTS: SegmentMeta[] = [
  { id: 'listingStatus', label: 'Listing', range: '1', start: 0, length: 1 },
  { id: 'nicCode', label: 'NIC Code', range: '2–6', start: 1, length: 5 },
  { id: 'stateRoc', label: 'State / ROC', range: '7–8', start: 6, length: 2 },
  { id: 'incorporationYear', label: 'Year', range: '9–12', start: 8, length: 4 },
  { id: 'companyType', label: 'Company Type', range: '13–15', start: 12, length: 3 },
  { id: 'registrationNumber', label: 'Reg. No.', range: '16–21', start: 15, length: 6 },
];

function issueTargetsSegment(issue: ValidationIssue, segmentId: SegmentId): boolean {
  if (issue.field === segmentId) return true;
  if (!issue.position) return false;

  const pos = issue.position.replace(/\s+/g, '');
  if (segmentId === 'listingStatus') return /(^|\/)1($|\/)/.test(pos);
  if (segmentId === 'nicCode') return pos.includes('2-6');
  if (segmentId === 'stateRoc') return pos.includes('7-8');
  if (segmentId === 'incorporationYear') return pos.includes('9-12');
  if (segmentId === 'companyType') return pos.includes('13-15');
  if (segmentId === 'registrationNumber') return pos.includes('16-21');
  return false;
}

function getSegmentSummary(result: CinParseResult, segmentId: SegmentId): string {
  switch (segmentId) {
    case 'listingStatus':
      return result.fields.listingStatus?.info?.label ?? 'Invalid code';
    case 'nicCode':
      return 'Raw 5 digits';
    case 'stateRoc': {
      const info = result.fields.stateRoc?.info;
      if (!info) return 'Unknown code';
      return info.rocLabel ?? info.name;
    }
    case 'incorporationYear': {
      const val = result.fields.incorporationYear?.value;
      return val !== undefined ? String(val) : 'Invalid year';
    }
    case 'companyType':
      return result.fields.companyType?.info?.label ?? 'Unknown type';
    case 'registrationNumber':
      return result.fields.registrationNumber?.raw === '000000'
        ? 'Invalid (000000)'
        : 'RoC sequence';
  }
}

function CinLengthMismatchView({ result }: { result: CinParseResult }) {
  const chars = result.normalized.split('');
  const expected = 21;
  const isShort = chars.length < expected;
  const displayCount = Math.max(chars.length, expected);

  return (
    <div className="min-w-0 space-y-3">
      <div className="flex flex-col items-start gap-1.5 text-xs sm:flex-row sm:flex-wrap sm:items-center sm:gap-2">
        <span className="shrink-0 rounded border border-ledger-invalid-border bg-ledger-invalid-bg px-2 py-0.5 font-mono font-semibold text-ledger-invalid-text tabular-nums">
          Length error: {chars.length} / {expected}
        </span>
        {result.errors.map((err, i) => (
          <span key={i} className="min-w-0 break-words leading-relaxed text-ledger-invalid-text">
            {err.message}
          </span>
        ))}
      </div>

      {/* Audit-sheet character strip: wraps cleanly under 768px */}
      <div className="flex flex-wrap items-stretch overflow-hidden rounded-lg border border-ledger-border bg-ledger-surface md:inline-flex md:flex-nowrap md:divide-x md:divide-ledger-border">
        {Array.from({ length: displayCount }, (_, idx) => {
          const char = chars[idx];
          const isMissing = char === undefined;
          const isExtra = idx >= expected;

          const cellBg = isMissing
            ? 'bg-ledger-invalid-bg text-ledger-invalid-text'
            : isExtra
              ? 'bg-ledger-invalid-bg text-ledger-invalid-text'
              : 'bg-ledger-surface text-ledger-ink';

          const posClass =
            isMissing || isExtra
              ? 'font-semibold text-ledger-invalid-text border-ledger-invalid-border'
              : 'text-ledger-muted border-ledger-border';

          return (
            <div
              key={idx}
              className={`flex w-7 flex-col items-center border-r border-b border-ledger-border last:border-r-0 md:w-7 md:border-b-0 ${cellBg}`}
            >
              <span
                className={`flex h-9 w-full items-center justify-center font-mono text-xs font-semibold tabular-nums sm:text-sm ${
                  isMissing ? 'border-b border-dashed border-ledger-invalid-text/50' : ''
                }`}
              >
                {isMissing ? '?' : char}
              </span>
              <span
                className={`w-full border-t py-0.5 text-center font-mono text-[10px] tabular-nums ${posClass}`}
              >
                {idx + 1}
              </span>
            </div>
          );
        })}
      </div>

      <p className="text-xs leading-relaxed text-ledger-muted">
        {isShort
          ? 'Missing position(s) marked with ?. A valid CIN always has 21 characters.'
          : 'Extra character(s) past position 21 highlighted. A valid CIN always has 21 characters.'}
      </p>
    </div>
  );
}

function CinFullBreakdown({ result }: { result: CinParseResult }) {
  if (result.normalized.length !== 21) {
    return <CinLengthMismatchView result={result} />;
  }

  const segmentStates = CIN_SEGMENTS.map((seg) => {
    const hasError = result.errors.some((issue) => issueTargetsSegment(issue, seg.id));
    const hasWarning = result.warnings.some((issue) => issueTargetsSegment(issue, seg.id));
    const tone: 'error' | 'warning' | 'ok' = hasError ? 'error' : hasWarning ? 'warning' : 'ok';

    return {
      seg,
      slice: result.normalized.slice(seg.start, seg.start + seg.length),
      tone,
      summary: getSegmentSummary(result, seg.id),
    };
  });

  const activeIssues = [
    ...result.errors.map((issue) => ({ severity: 'error' as const, issue })),
    ...result.warnings.map((issue) => ({ severity: 'warning' as const, issue })),
  ];

  return (
    <div className="min-w-0 space-y-3.5">
      {/* Audit-sheet segment grid: wraps on mobile/tablet, single ruled ledger row on desktop */}
      <div className="lg:overflow-x-auto">
        <div className="flex flex-wrap gap-2 lg:inline-flex lg:flex-nowrap lg:gap-0 lg:divide-x lg:divide-ledger-border lg:overflow-hidden lg:rounded-lg lg:border lg:border-ledger-border lg:bg-ledger-surface">
        {segmentStates.map(({ seg, slice, tone, summary }) => {
          const groupSurface =
            tone === 'error'
              ? 'border-ledger-invalid-border bg-ledger-invalid-bg'
              : tone === 'warning'
                ? 'border-ledger-warn-border bg-ledger-warn-bg'
                : 'border-ledger-border bg-ledger-surface';

          const labelColor =
            tone === 'error'
              ? 'text-ledger-invalid-text'
              : tone === 'warning'
                ? 'text-ledger-warn-text'
                : 'text-ledger-ink';

          const posColor =
            tone === 'error'
              ? 'text-ledger-invalid-text'
              : tone === 'warning'
                ? 'text-ledger-warn-text'
                : 'text-ledger-muted';

          const cellDivider =
            tone === 'error'
              ? 'divide-ledger-invalid-border border-ledger-invalid-border'
              : tone === 'warning'
                ? 'divide-ledger-warn-border border-ledger-warn-border'
                : 'divide-ledger-border border-ledger-border';

          const charColor =
            tone === 'error'
              ? 'text-ledger-invalid-text'
              : tone === 'warning'
                ? 'text-ledger-warn-text'
                : 'text-ledger-ink';

          const summaryColor =
            tone === 'error'
              ? 'text-ledger-invalid-text'
              : tone === 'warning'
                ? 'text-ledger-warn-text'
                : 'text-ledger-muted';

          return (
            <div
              key={seg.id}
              className={`flex max-w-full flex-col rounded-lg border px-2.5 py-2 lg:rounded-none lg:border-0 lg:px-3 lg:py-2.5 ${groupSurface}`}
            >
              <div className="mb-1.5 flex items-baseline justify-between gap-3">
                <span className={`text-[11px] font-semibold tracking-tight ${labelColor}`}>
                  {seg.label}
                </span>
                <span className={`font-mono text-[10px] tabular-nums ${posColor}`}>
                  #{seg.range}
                </span>
              </div>

              <div
                className={`inline-flex w-fit items-stretch divide-x overflow-hidden rounded border bg-ledger-surface ${cellDivider}`}
              >
                {slice.split('').map((ch, idx) => (
                  <div key={idx} className="flex w-7 flex-col items-center sm:w-7.5">
                    <span
                      className={`flex h-8 w-full items-center justify-center font-mono text-xs font-semibold tabular-nums sm:text-sm ${charColor}`}
                    >
                      {ch}
                    </span>
                    <span
                      className={`w-full border-t py-0.5 text-center font-mono text-[10px] tabular-nums ${cellDivider} ${posColor}`}
                    >
                      {seg.start + idx + 1}
                    </span>
                  </div>
                ))}
              </div>

              <p
                className={`mt-1.5 max-w-[11.5rem] break-words text-[11px] leading-snug ${summaryColor}`}
              >
                {summary}
              </p>
            </div>
          );
        })}
        </div>
      </div>

      {activeIssues.length > 0 && (
        <ul className="space-y-2">
          {activeIssues.map(({ severity, issue }, idx) => (
            <li
              key={`${issue.code}-${idx}`}
              className={`flex min-w-0 flex-col items-start gap-1.5 rounded-lg border px-3 py-2.5 text-xs leading-relaxed sm:flex-row sm:flex-wrap sm:items-baseline sm:gap-x-2.5 sm:py-2 ${
                severity === 'error'
                  ? 'border-ledger-invalid-border bg-ledger-invalid-bg text-ledger-invalid-text'
                  : 'border-ledger-warn-border bg-ledger-warn-bg text-ledger-warn-text'
              }`}
            >
              <span
                className={`shrink-0 rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tabular-nums ${
                  severity === 'error'
                    ? 'border-ledger-invalid-border bg-ledger-surface text-ledger-invalid-text'
                    : 'border-ledger-warn-border bg-ledger-surface text-ledger-warn-text'
                }`}
              >
                {severity === 'error' ? 'Error' : 'Warning'}
                {issue.position ? ` · pos ${issue.position}` : ''}
              </span>
              <span className="min-w-0 break-words">{issue.message}</span>
            </li>
          ))}
        </ul>
      )}

      {result.notes.length > 0 && (
        <ul className="space-y-1.5 rounded-lg border border-ledger-border bg-ledger-surface px-3 py-2.5 text-xs leading-relaxed text-ledger-muted">
          {result.notes.map((note, idx) => (
            <li key={idx} className="flex min-w-0 gap-2">
              <span
                aria-hidden="true"
                className="mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-ledger-border bg-ledger-canvas font-mono text-[10px] font-semibold text-ledger-ink"
              >
                i
              </span>
              <span className="min-w-0 break-words">{note}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function LlpinBreakdown({ result }: { result: Extract<ParsedResult, { kind: 'LLPIN' }> }) {
  const digitsInvalid = result.errors.some((e) => e.code === 'INVALID_LLPIN_SEQUENCE');
  const seqDivider = digitsInvalid
    ? 'divide-ledger-invalid-border border-ledger-invalid-border'
    : 'divide-ledger-border border-ledger-border';

  return (
    <div className="min-w-0 space-y-3">
      <div className="inline-flex flex-wrap items-stretch divide-x divide-ledger-border overflow-hidden rounded-lg border border-ledger-border bg-ledger-surface">
        <div className="px-3 py-2.5">
          <div className="mb-1.5 flex items-baseline justify-between gap-3">
            <span className="text-[11px] font-semibold text-ledger-ink">Prefix</span>
            <span className="font-mono text-[10px] text-ledger-muted tabular-nums">#1–3</span>
          </div>
          <div className="inline-flex divide-x divide-ledger-border overflow-hidden rounded border border-ledger-border bg-ledger-surface">
            {result.fields.letters.split('').map((ch, idx) => (
              <div key={idx} className="flex w-7 flex-col items-center sm:w-7.5">
                <span className="flex h-8 w-full items-center justify-center font-mono text-xs font-semibold text-ledger-ink tabular-nums sm:text-sm">
                  {ch}
                </span>
                <span className="w-full border-t border-ledger-border py-0.5 text-center font-mono text-[10px] text-ledger-muted tabular-nums">
                  {idx + 1}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-center bg-ledger-subtle px-2.5 font-mono text-base font-semibold text-ledger-muted">
          -
        </div>

        <div className={`px-3 py-2.5 ${digitsInvalid ? 'bg-ledger-invalid-bg' : 'bg-ledger-surface'}`}>
          <div className="mb-1.5 flex items-baseline justify-between gap-3">
            <span
              className={`text-[11px] font-semibold ${
                digitsInvalid ? 'text-ledger-invalid-text' : 'text-ledger-ink'
              }`}
            >
              Sequence
            </span>
            <span
              className={`font-mono text-[10px] tabular-nums ${
                digitsInvalid ? 'text-ledger-invalid-text' : 'text-ledger-muted'
              }`}
            >
              #5–8
            </span>
          </div>
          <div
            className={`inline-flex divide-x overflow-hidden rounded border bg-ledger-surface ${seqDivider}`}
          >
            {result.fields.digits.split('').map((ch, idx) => (
              <div key={idx} className="flex w-7 flex-col items-center sm:w-7.5">
                <span
                  className={`flex h-8 w-full items-center justify-center font-mono text-xs font-semibold tabular-nums sm:text-sm ${
                    digitsInvalid ? 'text-ledger-invalid-text' : 'text-ledger-ink'
                  }`}
                >
                  {ch}
                </span>
                <span
                  className={`w-full border-t py-0.5 text-center font-mono text-[10px] tabular-nums ${seqDivider} ${
                    digitsInvalid ? 'text-ledger-invalid-text' : 'text-ledger-muted'
                  }`}
                >
                  {idx + 5}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {result.errors.map((err, i) => (
        <div
          key={i}
          className="break-words rounded-lg border border-ledger-invalid-border bg-ledger-invalid-bg px-3 py-2 text-xs leading-relaxed text-ledger-invalid-text"
        >
          {err.message}
        </div>
      ))}

      {result.notes.length > 0 && (
        <ul className="space-y-1 rounded-lg border border-ledger-border bg-ledger-surface px-3 py-2 text-xs leading-relaxed text-ledger-muted">
          {result.notes.map((note, idx) => (
            <li key={idx} className="break-words">
              {note}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function CinBreakdown({ result }: CinBreakdownProps) {
  if (result.kind === 'CIN') {
    return <CinFullBreakdown result={result} />;
  }

  if (result.kind === 'LLPIN') {
    return <LlpinBreakdown result={result} />;
  }

  if (result.kind === 'FCRN') {
    return (
      <div className="min-w-0 space-y-3">
        <div className="inline-flex flex-wrap items-stretch divide-x divide-ledger-border overflow-hidden rounded-lg border border-ledger-border bg-ledger-surface">
          <div className="px-3 py-2.5">
            <span className="mb-1.5 block text-[11px] font-semibold text-ledger-ink">Prefix</span>
            <div className="inline-flex overflow-hidden rounded border border-ledger-border bg-ledger-surface">
              <div className="flex w-7 flex-col items-center sm:w-7.5">
                <span className="flex h-8 w-full items-center justify-center font-mono text-xs font-semibold text-ledger-ink sm:text-sm">
                  {result.fields.prefix}
                </span>
                <span className="w-full border-t border-ledger-border py-0.5 text-center font-mono text-[10px] text-ledger-muted tabular-nums">
                  1
                </span>
              </div>
            </div>
          </div>
          <div className="px-3 py-2.5">
            <span className="mb-1.5 block text-[11px] font-semibold text-ledger-ink">
              Sequence (5 digits)
            </span>
            <div className="inline-flex divide-x divide-ledger-border overflow-hidden rounded border border-ledger-border bg-ledger-surface">
              {result.fields.digits.split('').map((ch, idx) => (
                <div key={idx} className="flex w-7 flex-col items-center sm:w-7.5">
                  <span className="flex h-8 w-full items-center justify-center font-mono text-xs font-semibold text-ledger-ink tabular-nums sm:text-sm">
                    {ch}
                  </span>
                  <span className="w-full border-t border-ledger-border py-0.5 text-center font-mono text-[10px] text-ledger-muted tabular-nums">
                    {idx + 2}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
        <div className="break-words rounded-lg border border-ledger-border bg-ledger-surface px-3 py-2 text-xs leading-relaxed text-ledger-muted">
          {result.notes[0]}
        </div>
      </div>
    );
  }

  return (
    <div className="min-w-0 space-y-2">
      <div className="break-all font-mono text-xs font-semibold text-ledger-invalid-text tabular-nums sm:text-sm">
        {result.normalized || result.raw}
      </div>
      {result.errors.map((err, i) => (
        <div
          key={i}
          className="break-words rounded-lg border border-ledger-invalid-border bg-ledger-invalid-bg px-3 py-2 text-xs leading-relaxed text-ledger-invalid-text"
        >
          {err.message}
        </div>
      ))}
    </div>
  );
}
