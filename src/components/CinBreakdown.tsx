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
        <span className="shrink-0 rounded bg-rose-100 px-2 py-0.5 font-semibold text-rose-800">
          Length error: {chars.length} / {expected} characters
        </span>
        {result.errors.map((err, i) => (
          <span key={i} className="min-w-0 break-words leading-relaxed text-rose-800">
            {err.message}
          </span>
        ))}
      </div>

      <div className="flex flex-wrap items-start gap-1 md:overflow-x-auto md:pb-1">
        {Array.from({ length: displayCount }, (_, idx) => {
          const char = chars[idx];
          const isMissing = char === undefined;
          const isExtra = idx >= expected;
          const boxClass = isMissing
            ? 'border-dashed border-rose-500 bg-rose-50 text-rose-700'
            : isExtra
              ? 'border-rose-500 bg-rose-100 text-rose-900 ring-1 ring-rose-300'
              : 'border-slate-300 bg-white text-slate-900';

          return (
            <div key={idx} className="flex flex-col items-center gap-0.5">
              <div
                className={`flex h-8 w-6.5 items-center justify-center rounded border font-mono text-xs font-semibold tabular-nums sm:h-9 sm:w-7 sm:text-sm ${boxClass}`}
              >
                {isMissing ? '?' : char}
              </div>
              <span
                className={`font-mono text-[10px] tabular-nums ${
                  isMissing || isExtra ? 'font-semibold text-rose-700' : 'text-slate-500'
                }`}
              >
                {idx + 1}
              </span>
            </div>
          );
        })}
      </div>

      <p className="text-xs leading-relaxed text-slate-600">
        {isShort
          ? 'Missing character(s) highlighted in dashed red. A valid CIN always has 21 characters.'
          : 'Extra character(s) past position 21 highlighted in red. A valid CIN always has 21 characters.'}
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
      {/* Wraps cleanly into multi-row groups under 768px; single strip on desktop */}
      <div className="md:overflow-x-auto md:pb-1">
        <div className="flex flex-wrap items-stretch gap-2 md:inline-flex md:flex-nowrap md:gap-2.5">
          {segmentStates.map(({ seg, slice, tone, summary }) => {
            const groupBorder =
              tone === 'error'
                ? 'border-rose-300 bg-rose-50/80'
                : tone === 'warning'
                  ? 'border-amber-300 bg-amber-50/80'
                  : 'border-slate-200 bg-white';

            const labelColor =
              tone === 'error'
                ? 'text-rose-800'
                : tone === 'warning'
                  ? 'text-amber-900'
                  : 'text-slate-700';

            const posColor =
              tone === 'error'
                ? 'text-rose-700'
                : tone === 'warning'
                  ? 'text-amber-800'
                  : 'text-slate-500';

            const charClass =
              tone === 'error'
                ? 'border-rose-500 bg-white text-rose-900 ring-1 ring-rose-200'
                : tone === 'warning'
                  ? 'border-amber-500 bg-white text-amber-950 ring-1 ring-amber-200'
                  : 'border-slate-300 bg-slate-50/60 text-slate-900';

            const summaryColor =
              tone === 'error'
                ? 'text-rose-800'
                : tone === 'warning'
                  ? 'text-amber-900'
                  : 'text-slate-600';

            return (
              <div
                key={seg.id}
                className={`flex max-w-full flex-col rounded-lg border px-2.5 py-2 ${groupBorder}`}
              >
                <div className="mb-1.5 flex items-baseline justify-between gap-2">
                  <span className={`text-[11px] font-semibold tracking-tight ${labelColor}`}>
                    {seg.label}
                  </span>
                  <span className={`font-mono text-[10px] tabular-nums ${posColor}`}>
                    #{seg.range}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-1">
                  {slice.split('').map((ch, idx) => (
                    <div key={idx} className="flex flex-col items-center gap-0.5">
                      <span
                        className={`flex h-8 w-6.5 items-center justify-center rounded border font-mono text-xs font-semibold tabular-nums sm:h-9 sm:w-7 sm:text-sm ${charClass}`}
                      >
                        {ch}
                      </span>
                      <span className={`font-mono text-[10px] tabular-nums ${posColor}`}>
                        {seg.start + idx + 1}
                      </span>
                    </div>
                  ))}
                </div>

                <p className={`mt-1.5 max-w-[11rem] break-words text-[11px] leading-snug ${summaryColor}`}>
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
              className={`flex min-w-0 flex-col items-start gap-1 rounded-lg border px-3 py-2.5 text-xs leading-relaxed sm:flex-row sm:flex-wrap sm:items-baseline sm:gap-x-2 sm:py-2 ${
                severity === 'error'
                  ? 'border-rose-200 bg-rose-50 text-rose-900'
                  : 'border-amber-200 bg-amber-50 text-amber-950'
              }`}
            >
              <span
                className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase ${
                  severity === 'error'
                    ? 'bg-rose-200/70 text-rose-900'
                    : 'bg-amber-200/70 text-amber-950'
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
        <ul className="space-y-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-xs leading-relaxed text-slate-700">
          {result.notes.map((note, idx) => (
            <li key={idx} className="flex min-w-0 gap-2">
              <span
                aria-hidden="true"
                className="mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-slate-200 text-[10px] font-bold text-slate-700"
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

  return (
    <div className="min-w-0 space-y-3">
      <div className="flex flex-wrap items-stretch gap-2">
        <div className="rounded-lg border border-slate-200 bg-white px-2.5 py-2">
          <div className="mb-1.5 flex items-baseline justify-between gap-2">
            <span className="text-[11px] font-semibold text-slate-700">Prefix</span>
            <span className="font-mono text-[10px] text-slate-500">#1–3</span>
          </div>
          <div className="flex gap-1">
            {result.fields.letters.split('').map((ch, idx) => (
              <span
                key={idx}
                className="flex h-8 w-6.5 items-center justify-center rounded border border-slate-300 bg-slate-50/60 font-mono text-xs font-semibold text-slate-900 sm:h-9 sm:w-7 sm:text-sm"
              >
                {ch}
              </span>
            ))}
          </div>
        </div>

        <div className="flex items-center pt-4 font-mono text-lg font-bold text-slate-500">-</div>

        <div
          className={`rounded-lg border px-2.5 py-2 ${
            digitsInvalid ? 'border-rose-300 bg-rose-50/80' : 'border-slate-200 bg-white'
          }`}
        >
          <div className="mb-1.5 flex items-baseline justify-between gap-2">
            <span
              className={`text-[11px] font-semibold ${
                digitsInvalid ? 'text-rose-800' : 'text-slate-700'
              }`}
            >
              Sequence
            </span>
            <span
              className={`font-mono text-[10px] ${
                digitsInvalid ? 'text-rose-700' : 'text-slate-500'
              }`}
            >
              #5–8
            </span>
          </div>
          <div className="flex gap-1">
            {result.fields.digits.split('').map((ch, idx) => (
              <span
                key={idx}
                className={`flex h-8 w-6.5 items-center justify-center rounded border font-mono text-xs font-semibold tabular-nums sm:h-9 sm:w-7 sm:text-sm ${
                  digitsInvalid
                    ? 'border-rose-500 bg-white text-rose-900 ring-1 ring-rose-200'
                    : 'border-slate-300 bg-slate-50/60 text-slate-900'
                }`}
              >
                {ch}
              </span>
            ))}
          </div>
        </div>
      </div>

      {result.errors.map((err, i) => (
        <div
          key={i}
          className="break-words rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs leading-relaxed text-rose-900"
        >
          {err.message}
        </div>
      ))}

      {result.notes.length > 0 && (
        <ul className="space-y-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs leading-relaxed text-slate-700">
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
        <div className="flex flex-wrap items-stretch gap-2">
          <div className="rounded-lg border border-sky-200 bg-sky-50/70 px-2.5 py-2">
            <span className="mb-1.5 block text-[11px] font-semibold text-sky-900">Prefix</span>
            <span className="flex h-8 w-6.5 items-center justify-center rounded border border-sky-300 bg-white font-mono text-xs font-semibold text-sky-950 sm:h-9 sm:w-7 sm:text-sm">
              {result.fields.prefix}
            </span>
          </div>
          <div className="rounded-lg border border-sky-200 bg-sky-50/70 px-2.5 py-2">
            <span className="mb-1.5 block text-[11px] font-semibold text-sky-900">
              Sequence (5 digits)
            </span>
            <div className="flex gap-1">
              {result.fields.digits.split('').map((ch, idx) => (
                <span
                  key={idx}
                  className="flex h-8 w-6.5 items-center justify-center rounded border border-sky-300 bg-white font-mono text-xs font-semibold text-sky-950 tabular-nums sm:h-9 sm:w-7 sm:text-sm"
                >
                  {ch}
                </span>
              ))}
            </div>
          </div>
        </div>
        <div className="break-words rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-xs leading-relaxed text-sky-950">
          {result.notes[0]}
        </div>
      </div>
    );
  }

  return (
    <div className="min-w-0 space-y-2">
      <div className="break-all font-mono text-xs font-semibold text-rose-900 sm:text-sm">
        {result.normalized || result.raw}
      </div>
      {result.errors.map((err, i) => (
        <div
          key={i}
          className="break-words rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs leading-relaxed text-rose-900"
        >
          {err.message}
        </div>
      ))}
    </div>
  );
}
