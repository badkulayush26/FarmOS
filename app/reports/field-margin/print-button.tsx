'use client';

export function PrintButton() {
  return (
    <button type="button" onClick={() => window.print()}
      className="min-h-10 rounded-lg bg-farm-primary px-4 text-sm font-semibold text-white hover:brightness-110 print:hidden">
      Print or save PDF
    </button>
  );
}
