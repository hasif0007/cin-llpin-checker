export function DisclaimerFooter() {
  return (
    <footer className="mt-8 border-t border-ledger-border pt-5 text-xs leading-relaxed text-ledger-muted sm:mt-10">
      <p>
        <strong className="text-ledger-ink">Client-side only:</strong> All parsing and validation
        run locally in your browser — no CINs, LLPINs, or client lists are uploaded to any server.
      </p>
      <p className="mt-1.5">
        This tool verifies format and encoded MCA master codes (including Notification{' '}
        <span className="font-mono text-ledger-ink tabular-nums">S.O. 4850(E)</span> ROC codes
        effective 16 Feb 2026). It does not check live Active/Strike Off status or company names —
        always confirm on the official{' '}
        <a
          href="https://www.mca.gov.in"
          target="_blank"
          rel="noopener noreferrer"
          className="rounded-sm font-medium text-ledger-ink underline decoration-ledger-brass/70 underline-offset-2 transition hover:decoration-ledger-brass focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ledger-brass focus-visible:ring-offset-2 focus-visible:ring-offset-ledger-canvas"
        >
          MCA portal
        </a>
        . NIC 5-digit codes are shown raw without an unverified industry table.
      </p>
    </footer>
  );
}
