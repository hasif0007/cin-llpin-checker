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
    <div className="min-h-screen bg-ledger-canvas text-ledger-ink">
      {/* Crisp 3px deep forest top bar with short muted brass highlight */}
      <div className="flex h-[3px] w-full bg-ledger-ink" aria-hidden="true">
        <div className="h-full w-20 bg-ledger-brass sm:w-28" />
      </div>

      <div className="mx-auto max-w-6xl px-3.5 py-5 sm:px-6 sm:py-8 lg:px-8">
        <header className="mb-5 border-b border-ledger-border pb-4 sm:mb-6 sm:pb-5">
          <div className="flex flex-wrap items-start justify-between gap-2.5 sm:items-baseline">
            <div className="min-w-0">
              <h1 className="text-xl font-semibold tracking-tight text-ledger-ink sm:text-2xl">
                Indian CIN &amp; LLPIN Checker
              </h1>
              <p className="mt-1 text-sm leading-relaxed text-ledger-muted">
                Instant format validation, MCA code decoding, and bulk deduplication — 100% in your
                browser.
              </p>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-ledger-valid-border bg-ledger-valid-bg px-2.5 py-1 text-xs font-medium text-ledger-valid-text">
              <span className="h-1.5 w-1.5 rounded-full bg-ledger-valid-text" />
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
