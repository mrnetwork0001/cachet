// Half-scale stills of every scene (at 35%, 70% and 95% of its length) -> .cache/stills/.
//   ONLY=send,claim node scripts/stills.mjs
import { bundle } from "@remotion/bundler";
import { renderStill, selectComposition } from "@remotion/renderer";
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
const ROOT = new URL("..", import.meta.url).pathname;
const T = JSON.parse(readFileSync(join(ROOT, "src/timing.json"), "utf8"));
const only = process.env.ONLY?.split(",");
const out = join(ROOT, ".cache/stills");
mkdirSync(out, { recursive: true });
const serveUrl = await bundle({ entryPoint: join(ROOT, "src/index.ts") });
const composition = await selectComposition({ serveUrl, id: "Cachet" });
const at = (process.env.AT ?? "0.35,0.7,0.95").split(",").map(Number);
for (const s of T.scenes) {
  if (only && !only.includes(s.id)) continue;
  for (const [i, p] of at.entries()) {
    const frame = s.from + Math.min(s.durationInFrames - 1, Math.round(s.durationInFrames * p));
    await renderStill({ composition, serveUrl, frame, output: join(out, `${s.id}-${i}.jpg`), imageFormat: "jpeg", scale: 0.5 });
  }
  console.log(s.id);
}
