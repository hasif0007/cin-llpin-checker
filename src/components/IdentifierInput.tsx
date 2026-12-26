import { useMemo } from 'react';
import type { KeyboardEvent } from 'react';

interface IdentifierInputProps {
  value: string;
  onChange: (value: string) => void;
  onCheck: () => void;
  onClear: () => void;
  isPending: boolean;
}

const SAMPLE_BATCH = [
  '"  u62013mh2023ptc411571  "',
  '"U17299CT2020PTC010517",',
  'U62011UW2026PTC200001',
  'U26999WB2020FLC241728',
  'AAA1234',
  'F01304',
  'L17110MH1973PTC019786',
  'U62011UW2024PTC200001',
  'R17110MH1973PLC019786',
  'U62013XX2023PTC411571',
  'U17299CG2020PTC010517',
  'U62013MH2031PTC411571',
  'U62013MH2023XYZ411571',
  'U62013MH2023PTC000000',
  'U62013MH2023PTC41157',
  'U62013MH2023PTC4115719',
  'U62013MH2023PTC411571',
  'aaa-1234',
].join('\n');

export function IdentifierInput({
  value,
  onChange,
  onCheck,
  onClear,
  isPending,
}: IdentifierInputProps) {
  const approxLines = useMemo(() => {
    if (!value.trim()) return 0;
    return value.split(/\r?\n/).filter((line) => line.trim().length > 0).length;
  }, [value]);

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      onCheck();
    }
  };

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs sm:p-5">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-1.5">
        <label htmlFor="id-input" className="text-sm font-medium text-slate-800">
          Paste one or more CINs / LLPINs
        </label>
        <span className="text-xs text-slate-600 tabular-nums">
          {approxLines > 0
            ? `${approxLines.toLocaleString()} non-empty line${approxLines === 1 ? '' : 's'}`
            : 'One per line or comma-separated'}
        </span>
      </div>

      <textarea
        id="id-input"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={handleKeyDown}
        rows={5}
        spellCheck={false}
        autoCapitalize="characters"
        autoCorrect="off"
        placeholder={'e.g.\nU62013MH2023PTC411571\nU62011UW2026PTC200001\nAAA-1234'}
        className="w-full resize-y rounded-lg border border-slate-300 bg-slate-50/60 px-3 py-2.5 font-mono text-base leading-relaxed text-slate-900 placeholder:text-slate-500 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/25 sm:px-3.5 sm:text-sm"
      />

      <div className="mt-3 flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onCheck}
            disabled={!value.trim() || isPending}
            className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white shadow-xs transition hover:bg-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-0 sm:flex-none sm:py-2"
          >
            {isPending ? 'Checking…' : 'Check IDs'}
          </button>

          <button
            type="button"
            onClick={() => onChange(SAMPLE_BATCH)}
            className="min-h-[42px] rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 sm:min-h-0 sm:px-3 sm:py-2"
          >
            Load sample
          </button>

          {value.length > 0 && (
            <button
              type="button"
              onClick={onClear}
              className="min-h-[42px] rounded-lg px-3 py-2.5 text-sm font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 sm:min-h-0 sm:py-2"
            >
              Clear
            </button>
          )}
        </div>

        <p className="hidden text-xs text-slate-600 sm:block">
          Shortcut:{' '}
          <kbd className="rounded border border-slate-300 bg-slate-100 px-1.5 py-0.5 font-sans text-[11px] font-medium text-slate-700">
            Ctrl/Cmd + Enter
          </kbd>
        </p>
      </div>
    </section>
  );
}
