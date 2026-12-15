import { ImageResponse } from "next/og";
import { getBadge, type Badge } from "@/lib/gno";
import { isAddress } from "@/lib/profile";
import { TIERS, sealSvg } from "@/lib/seal";

export const alt = "Cachet verification card";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function Image({ params }: { params: Promise<{ addr: string }> }) {
  const { addr } = await params;
  let badge: Badge | null = null;
  if (isAddress(addr)) badge = await getBadge(addr).catch(() => null);
  const tier = badge?.tier ?? "none";
  const [, shade] = TIERS[tier] ?? TIERS.wax;
  // The share renderer has no fonts for text inside SVG images: draw the wax, then the label on top.
  const wax = `data:image/svg+xml;base64,${Buffer.from(sealSvg({ tier, size: 400 })).toString("base64")}`;
  const label = badge ? `@${badge.domain}` : "?";
  const labelPx = label.length <= 2 ? 120 : Math.max(22, Math.min(52, Math.floor(330 / label.length)));

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", background: "#07090b", padding: "0 72px", gap: 56 }}>
        <div style={{ position: "relative", width: 400, height: 400, display: "flex", alignItems: "center", justifyContent: "center" }}>
          <img src={wax} width={400} height={400} alt="" style={{ position: "absolute", top: 0, left: 0 }} />
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
            <div style={{ fontSize: 20, letterSpacing: 6, color: shade }}>CACHET</div>
            <div style={{ fontSize: labelPx, fontWeight: 700, color: "#FFF8EE", maxWidth: 230, textAlign: "center" }}>{label}</div>
            {badge && <div style={{ fontSize: 18, letterSpacing: 4, color: shade }}>{badge.tier.toUpperCase()}</div>}
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", flex: 1, gap: 18 }}>
          <div style={{ fontSize: 24, letterSpacing: 5, color: "#5cf2a5" }}>CACHET VERIFICATION</div>
          <div style={{ fontSize: badge && badge.domain.length > 16 ? 54 : 68, fontWeight: 700, color: "#e6edf0", lineHeight: 1.05 }}>
            {badge ? `Verified @${badge.domain}` : "No domain badge yet"}
          </div>
          <div style={{ fontSize: 24, color: "#8d9aa3", fontFamily: "monospace", wordBreak: "break-all" }}>{addr}</div>
          <div style={{ fontSize: 26, color: "#8d9aa3", marginTop: 12 }}>
            {badge ? "Proved with a DKIM-signed email, checked inside GnoVM. The mailbox stays private." : "Prove an email domain with one email."}
          </div>
        </div>
      </div>
    ),
    size,
  );
}
