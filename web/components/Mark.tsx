// Cachet's mark: the outline of the wax seal the realm draws for every badge,
// in one colour, with the C pressed into it.

import { EDGE } from "@/lib/seal";

export function Mark({ size = 28, className = "" }: { size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 200 200" width={size} height={size} className={className} aria-hidden>
      <path d={EDGE} fill="currentColor" fillOpacity=".12" stroke="currentColor" strokeWidth="9" strokeLinejoin="round" />
      <circle cx="100" cy="100" r="58" fill="none" stroke="currentColor" strokeWidth="7" opacity=".55" />
      <path d="M124 76a34 34 0 1 0 0 48" fill="none" stroke="currentColor" strokeWidth="15" strokeLinecap="round" />
    </svg>
  );
}
