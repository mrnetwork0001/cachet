// Small hand-drawn icons, used instead of generic emoji. Outlines use
// currentColor (ink by default); accents use the theme's accent and gold, and
// a failed check is always red.

type P = { size?: number; className?: string; title?: string };

const WAX = "var(--color-wax)";
const WAX_DARK = "var(--color-wax-dark)";
const GOLD = "var(--color-gold)";
const PAPER = "var(--color-paper)";
const OK = "var(--color-ok)";
const BAD = "var(--color-bad)";

function Svg({ size = 20, className = "", title, children }: P & { children: React.ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`inline-block shrink-0 ${className}`}
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
    >
      {children}
    </svg>
  );
}

// A scalloped wax-seal outline centred at (cx, cy).
function scallop(cx: number, cy: number, r: number, bumps = 12, depth = 0.12): string {
  const pts: string[] = [];
  const n = bumps * 2;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2 - Math.PI / 2;
    const rr = i % 2 === 0 ? r : r * (1 - depth);
    pts.push(`${(cx + rr * Math.cos(a)).toFixed(2)} ${(cy + rr * Math.sin(a)).toFixed(2)}`);
  }
  return `M${pts.join(" L")}Z`;
}
const SEAL_SMALL = scallop(12, 15.5, 4.2, 10, 0.14);
const SEAL_BIG = scallop(12, 12, 10, 14, 0.1);

/** Sealed envelope: a drop waiting to be claimed. */
export function EnvelopeIcon(p: P) {
  return (
    <Svg {...p}>
      <rect x="2.5" y="5" width="19" height="14" rx="2" fill={PAPER} />
      <path d="M3 6.5 12 13l9-6.5" />
      <path d={SEAL_SMALL} fill={WAX} stroke={WAX_DARK} strokeWidth={0.8} transform="translate(0 -2.5)" />
    </Svg>
  );
}

/** Opened envelope with a coin coming out: a claimed drop. */
export function EnvelopeOpenIcon(p: P) {
  return (
    <Svg {...p}>
      <path d="M3 11.5 12 4.5l9 7" fill={PAPER} />
      <circle cx="12" cy="10.2" r="3.6" fill={GOLD} strokeWidth={1.2} />
      <path d="M10.7 10.2h2.6" strokeWidth={1.2} />
      <path d="M3 11.5V19a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7.5l-9 6z" fill={PAPER} />
    </Svg>
  );
}

/** Curved arrow back to the sender: a refunded drop. */
export function RefundIcon(p: P) {
  return (
    <Svg {...p}>
      <path d="M9 14 4 9l5-5" />
      <path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
      <circle cx="17.5" cy="5.5" r="2.5" fill={GOLD} strokeWidth={1.1} />
    </Svg>
  );
}

/** Wax rosette with a check: a domain badge. */
export function BadgeIcon(p: P) {
  return (
    <Svg {...p}>
      <path d="m8.5 15.5-2 6 3-1.2 1.6 2.2 1.4-5.5M15.5 15.5l2 6-3-1.2-1.6 2.2" stroke={WAX_DARK} strokeWidth={1.2} />
      <path d={scallop(12, 10, 7.5, 12, 0.12)} fill={WAX} stroke={WAX_DARK} strokeWidth={0.9} />
      <circle cx="12" cy="10" r="4.6" fill="none" stroke={GOLD} strokeWidth={0.9} />
      <path d="m9.9 10.1 1.5 1.5 2.8-3" stroke={PAPER} strokeWidth={1.6} />
    </Svg>
  );
}

/** Key with a gold bow: a key added to the registry. */
export function KeyIcon(p: P) {
  return (
    <Svg {...p}>
      <circle cx="7.5" cy="12" r="4.5" fill={GOLD} />
      <circle cx="7.5" cy="12" r="1.5" fill={PAPER} strokeWidth={1.1} />
      <path d="M12 12h9.5M18 12v3.5M21 12v2.5" />
    </Svg>
  );
}

/** Green seal with a check: a check that passed. */
export function SealCheckIcon(p: P) {
  return (
    <Svg {...p}>
      <path d={SEAL_BIG} fill={OK} stroke="none" />
      <path d="m7.8 12.2 2.8 2.8 5.6-6" stroke={PAPER} strokeWidth={2.2} />
    </Svg>
  );
}

/** Wax seal with a cross: a check that failed. */
export function SealCrossIcon(p: P) {
  return (
    <Svg {...p}>
      <path d={SEAL_BIG} fill={BAD} stroke="none" />
      <path d="m8.6 8.6 6.8 6.8M15.4 8.6l-6.8 6.8" stroke={PAPER} strokeWidth={2.2} />
    </Svg>
  );
}

/** Plain check mark, inherits colour. */
export function CheckIcon(p: P) {
  return (
    <Svg {...p}>
      <path d="m5 12.5 4.5 4.5L19 7.5" strokeWidth={2.4} />
    </Svg>
  );
}

/** Neutral dot for unknown feed entries. */
export function DotIcon(p: P) {
  return (
    <Svg {...p}>
      <circle cx="12" cy="12" r="3" fill="currentColor" stroke="none" />
    </Svg>
  );
}

/** Strongbox with a wax seal on the door: a recoverable vault. */
export function VaultIcon(p: P) {
  return (
    <Svg {...p}>
      <rect x="3" y="4" width="18" height="15" rx="2" fill={PAPER} />
      <path d="M6 19v2M18 19v2" />
      <path d={scallop(12, 11.5, 4.4, 10, 0.14)} fill={WAX} stroke={WAX_DARK} strokeWidth={0.8} />
      <circle cx="12" cy="11.5" r="1.4" fill={GOLD} stroke="none" />
    </Svg>
  );
}
