// The wax seal, drawn the same way as the realm's SVG badge.

import { EDGE, TIERS, labelFit } from "@/lib/seal";

export function Seal({
  label = "C",
  tier = "wax",
  size = 180,
  className = "",
}: {
  label?: string;
  tier?: string;
  size?: number;
  className?: string;
}) {
  const [wax, shade, hi] = TIERS[tier] ?? TIERS.wax;
  const id = `g-${tier}`;
  const { px, squeeze } = labelFit(label);
  const fit = squeeze ? { textLength: 104, lengthAdjust: "spacingAndGlyphs" as const } : {};
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width={size} height={size} className={className} role="img" aria-label={`Cachet seal ${label}`}>
      <defs>
        <radialGradient id={id} cx="38%" cy="32%" r="75%">
          <stop offset="0" stopColor={hi} />
          <stop offset=".45" stopColor={wax} />
          <stop offset="1" stopColor={shade} />
        </radialGradient>
      </defs>
      <path d={EDGE} fill={`url(#${id})`} stroke={shade} strokeWidth="1.5" />
      <circle cx="100" cy="100" r="62" fill="none" stroke={shade} strokeWidth="3" opacity=".55" />
      <circle cx="100" cy="100" r="56" fill="none" stroke={hi} strokeWidth="1" opacity=".6" />
      {label.length > 2 ? (
        <>
          <text x="100" y="78" textAnchor="middle" fontFamily="Georgia,serif" fontSize="11" letterSpacing="3" fill={shade}>
            CACHET
          </text>
          <text x="100" y="109" textAnchor="middle" fontFamily="Georgia,serif" fontWeight="bold" fontSize={px} fill="#FFF8EE" {...fit}>
            {label}
          </text>
          {tier in TIERS && tier !== "wax" && tier !== "none" && (
            <text x="100" y="134" textAnchor="middle" fontFamily="Georgia,serif" fontSize="10" letterSpacing="2" fill={shade}>
              {tier.toUpperCase()}
            </text>
          )}
        </>
      ) : (
        <text x="100" y="122" textAnchor="middle" fontFamily="Georgia,serif" fontWeight="bold" fontSize={px} fill="#FFF8EE">
          {label}
        </text>
      )}
    </svg>
  );
}
