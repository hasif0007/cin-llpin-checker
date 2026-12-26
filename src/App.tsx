import { useState, useTransition } from 'react';
import { parseBatch } from './lib/parseIdentifier.ts';
import type { BatchParseResult } from './lib/parseIdentifier.ts';
import { IdentifierInput } from './components/IdentifierInput.tsx';
import { ResultsPanel } from './components/ResultsPanel.tsx';
import { DisclaimerFooter } from './components/DisclaimerFooter.tsx';

export function App() {
  const [input, setInput] = useState('');
  const [batch, setBatch] = useState<BatchParseResult | null>(null);
  const [isPending, startTransition] = useTransition();

  const runCheck = (rawValue: string) => {
    startTransition(() => {
      if (!rawValue.trim()) {
        setBatch(null);
        return;
      }
      setBatch(parseBatch(rawValue));
    });
  };

  const handleCheck = () => {
    runCheck(input);
  };

  const handleClear = () => {
    setInput('');
    setBatch(null);
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <div className="mx-auto max-w-6xl px-3.5 py-5 sm:px-6 sm:py-8 lg:px-8">
        <header className="mb-5 sm:mb-6">
          <div className="flex flex-wrap items-start justify-between gap-2.5 sm:items-baseline">
            <div className="min-w-0">
              <h1 className="text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl">
                Indian CIN &amp; LLPIN Checker
              </h1>
              <p className="mt-1 text-sm leading-relaxed text-slate-600">
                Instant format validation, MCA code decoding, and bulk deduplication — 100% in your
                browser.
              </p>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-800">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />
              No backend · Private
            </span>
          </div>
        </header>

        <main className="space-y-5 sm:space-y-6">
          <IdentifierInput
            value={input}
            onChange={setInput}
            onCheck={handleCheck}
            onClear={handleClear}
            isPending={isPending}
          />

          {batch && <ResultsPanel batch={batch} />}
        </main>

        <DisclaimerFooter />
      </div>
    </div>
  );
}

export default App;
