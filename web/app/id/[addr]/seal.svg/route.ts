// The embeddable seal: /id/<addr>/seal.svg, drawn from the chain on each request
// (cached briefly), so a removed badge disappears from every embed.

import { getBadge } from "@/lib/gno";
import { isAddress } from "@/lib/profile";
import { sealSvg } from "@/lib/seal";

export async function GET(req: Request, { params }: RouteContext<"/id/[addr]/seal.svg">) {
  const { addr } = await params;
  const size = Math.min(512, Math.max(16, Number(new URL(req.url).searchParams.get("size")) || 200));
  let svg: string;
  let maxAge = 300;
  if (!isAddress(addr)) {
    svg = sealSvg({ label: "?", tier: "none", size, caption: "INVALID" });
  } else {
    try {
      const b = await getBadge(addr);
      svg = b ? sealSvg({ label: `@${b.domain}`, tier: b.tier, size }) : sealSvg({ label: "none", tier: "none", size, caption: "NO BADGE" });
    } catch {
      svg = sealSvg({ label: "…", tier: "none", size, caption: "UNAVAILABLE" });
      maxAge = 30;
    }
  }
  return new Response(svg, {
    headers: {
      "content-type": "image/svg+xml; charset=utf-8",
      "cache-control": `public, max-age=${maxAge}, s-maxage=${maxAge}`,
      "access-control-allow-origin": "*",
    },
  });
}
