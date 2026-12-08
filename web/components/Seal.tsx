// The wax seal, drawn the same way as the realm's SVG badge.

const EDGE =
  "M182.0 100.0Q196.8 115.3 178.0 125.3Q187.3 144.5 166.3 148.2Q169.3 169.3 148.2 166.3Q144.5 187.3 125.3 178.0Q115.3 196.8 100.0 182.0Q84.7 196.8 74.7 178.0Q55.5 187.3 51.8 166.3Q30.7 169.3 33.7 148.2Q12.7 144.5 22.0 125.3Q3.2 115.3 18.0 100.0Q3.2 84.7 22.0 74.7Q12.7 55.5 33.7 51.8Q30.7 30.7 51.8 33.7Q55.5 12.7 74.7 22.0Q84.7 3.2 100.0 18.0Q115.3 3.2 125.3 22.0Q144.5 12.7 148.2 33.7Q169.3 30.7 166.3 51.8Q187.3 55.5 178.0 74.7Q196.8 84.7 182.0 100.0Z";

const TIERS: Record<string, [string, string, string]> = {
  dnssec: ["#C9A227", "#8A6D12", "#F3DD8A"],
  witnessed: ["#9AA3AD", "#5F6870", "#DDE3E8"],
  seeded: ["#B0652A", "#6E3A14", "#E3A06A"],
  wax: ["#9B1C1C", "#5E0E0E", "#D9534F"],
};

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
  const n = Math.max(label.length, 1);
  const px = label.length <= 2 ? 64 : Math.max(9, Math.min(24, Math.floor(170 / n)));
  const fit = px * n * 0.6 > 104 ? { textLength: 104, lengthAdjust: "spacingAndGlyphs" as const } : {};
  return (
    <svg viewBox="0 0 200 200" width={size} height={size} className={className} role="img" aria-label={`Cachet seal ${label}`}>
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
          {tier !== "wax" && (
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
