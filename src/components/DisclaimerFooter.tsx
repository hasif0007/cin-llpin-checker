export function DisclaimerFooter() {
  return (
    <footer className="mt-8 border-t border-slate-200 pt-5 text-xs leading-relaxed text-slate-600 sm:mt-10">
      <p>
        <strong className="text-slate-800">Client-side only:</strong> All parsing and validation run
        locally in your browser — no CINs, LLPINs, or client lists are uploaded to any server.
      </p>
      <p className="mt-1.5">
        This tool verifies format and encoded MCA master codes (including Notification{' '}
        <span className="font-mono text-slate-800">S.O. 4850(E)</span> ROC codes effective 16 Feb
        2026). It does not check live Active/Strike Off status or company names — always confirm on
        the official{' '}
        <a
          href="https://www.mca.gov.in"
          target="_blank"
          rel="noopener noreferrer"
          className="rounded-sm font-medium text-indigo-700 underline decoration-indigo-300 underline-offset-2 hover:text-indigo-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2"
        >
          MCA portal
        </a>
        . NIC 5-digit codes are shown raw without an unverified industry table.
      </p>
    </footer>
  );
}
