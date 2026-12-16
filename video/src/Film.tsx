import React from "react";
import { AbsoluteFill, Audio, Sequence, interpolate, staticFile } from "remotion";
import { T, scene, wordAt } from "./timing";
import { C } from "./theme";
import { clamp } from "./ui/motion";
import { markOf } from "./ui/Footage";
import { Open, NoWallet, Trust, Signed, Dkim, Chain } from "./scenes/Story";
import { Gno, GnoVM, Cachet } from "./scenes/Gno";
import { Send, Claim, Verify, Forge, Badge } from "./scenes/Demo";
import { Gates, More, Keys, Live } from "./scenes/More";
import { LineScene, Close } from "./scenes/End";

const SCENES: Record<string, React.FC> = {
  open: Open, nowallet: NoWallet, trust: Trust, signed: Signed, dkim: Dkim, chain: Chain, gno: Gno, gnovm: GnoVM, cachet: Cachet,
  send: Send, claim: Claim, verify: Verify, forge: Forge, badge: Badge, gates: Gates, more: More, keys: Keys, live: Live, line: LineScene, close: Close,
};

// Music sits under the voice: ducked while a line plays.
const LINES = T.scenes.flatMap((s) => s.lines.map((l) => [l.startFrame, l.words[l.words.length - 1].end] as const));
const DUCK: number[] = (() => {
  const v = new Array<number>(T.totalFrames + 1).fill(0);
  for (let f = 0; f <= T.totalFrames; f++) {
    let d = 0;
    for (const [a, b] of LINES) d = Math.max(d, interpolate(f, [a - 10, a, b, b + 14], [0, 1, 1, 0], clamp));
    v[f] = d;
  }
  return v;
})();
const musicVolume = (f: number) => {
  const end = T.totalFrames;
  return (0.6 - 0.42 * DUCK[Math.min(end, Math.max(0, f))]) * interpolate(f, [0, 20], [0, 1], clamp) * interpolate(f, [end - 60, end], [1, 0], clamp);
};

interface Fx { file: string; at: number; vol: number; dur?: number }
/** Every sound has a visible cause on screen. */
function effects(): Fx[] {
  const sc = (id: string) => scene(id).from;
  const w = (id: string, word: string, n = 0) => wordAt(id, word, n);
  const tickRun = (at: number, n = 3) => Array.from({ length: n }, (_, i) => ({ file: "tick", at: at + i * 5, vol: 0.28 - i * 0.03 }));
  const send = sc("send"), sendFrom = markOf("send", "send_type");
  const verify = sc("verify"), vStart = markOf("claim", "claim_valid") + 20;
  return [
    { file: "typing", at: w("open", "The") - 2, vol: 0.18, dur: 40 },
    { file: "message", at: w("open", "what's") - 2, vol: 0.4 },
    { file: "message", at: w("nowallet", "Most") + 4, vol: 0.35 },
    { file: "pop", at: w("nowallet", "email.") - 8, vol: 0.35 },
    ...["screenshot,", "bot,", "server."].map((x) => ({ file: "pop", at: w("trust", x) - 6, vol: 0.3 })),
    ...[0, 6, 12].map((d) => ({ file: "click", at: w("trust", "server.") + 22 + d, vol: 0.3 })),
    { file: "chime", at: w("signed", "signed.") - 4, vol: 0.3 },
    ...["Gmail,", "Outlook", "Proton", "sign"].map((x) => ({ file: "pop", at: w("dkim", x) - 6, vol: 0.28 })),
    { file: "pop", at: w("dkim", "publish") - 4, vol: 0.3 },
    { file: "whoosh", at: w("chain", "check") - 8, vol: 0.3 },
    { file: "riser", at: sc("gno") - 75, vol: 0.3 },
    { file: "impact", at: w("gno", "Gno.land.") - 4, vol: 0.45 },
    ...["Go", "deterministic", "RSA", "Ed25519."].map((x) => ({ file: "pop", at: w("gnovm", x) - 4, vol: 0.26 })),
    { file: "whoosh", at: w("gnovm", "So") - 10, vol: 0.25 },
    ...["Readable", "oracle,", "bot."].map((x) => ({ file: "tick", at: w("gnovm", x) + 6, vol: 0.3 })),
    { file: "seal", at: w("cachet", "Cachet.") - 1, vol: 0.6 },
    { file: "typing", at: send + 2, vol: 0.16, dur: Math.round((markOf("send", "send_seal") - sendFrom) / 2) - 10 },
    { file: "click", at: send + Math.round((markOf("send", "send_seal") - sendFrom) / 2), vol: 0.4 },
    { file: "chime", at: send + Math.round((markOf("send", "send_sealed") - sendFrom) / 2), vol: 0.3 },
    { file: "drop", at: w("claim", "drops"), vol: 0.45 },
    { file: "chime", at: w("claim", "drops") + (markOf("claim", "claim_valid") - markOf("claim", "claim_drop")), vol: 0.25 },
    { file: "click", at: verify + markOf("claim", "claim_click") - vStart, vol: 0.4 },
    { file: "coin", at: verify + markOf("claim", "claim_paid") - vStart, vol: 0.45 },
    { file: "click", at: w("forge", "rejected.") - (markOf("forge", "forge_rejected") - markOf("forge", "forge_type")), vol: 0.35 },
    { file: "denied", at: w("forge", "rejected."), vol: 0.32 },
    { file: "pop", at: w("badge", "Any") - 4, vol: 0.28 },
    ...["faucet.", "DAO", "allowlist,"].map((x) => ({ file: "pop", at: w("gates", x) - 6, vol: 0.3 })),
    ...["vault", "bounty", "Airdrops"].map((x) => ({ file: "whoosh", at: w("more", x) - 14, vol: 0.22 })),
    { file: "typing", at: w("keys", "Seeded") - 8, vol: 0.15, dur: 18 },
    { file: "chime", at: w("keys", "Seeded") + 14, vol: 0.25 },
    ...tickRun(w("live", "Live") + 4), ...tickRun(w("live", "real")), ...tickRun(w("live", "Gmail")), ...tickRun(w("live", "proofs.")),
    { file: "seal", at: w("close", "Cachet.") - 1, vol: 0.55 },
  ].filter((x) => x.at >= 0 && x.at < T.totalFrames);
}

export const Film: React.FC = () => (
  <AbsoluteFill style={{ background: C.bg }}>
    {T.scenes.map((s) => {
      const S = SCENES[s.id];
      return S ? <Sequence key={s.id} from={s.from} durationInFrames={s.durationInFrames} name={s.id}><S /></Sequence> : null;
    })}
    <Audio src={staticFile("audio/music.mp3")} volume={musicVolume} />
    {T.scenes.flatMap((s) => s.lines).map((l, i) => (
      <Sequence key={`vo${i}`} from={l.startFrame} durationInFrames={l.durationFrames} name={`vo ${l.text.slice(0, 18)}`}>
        <Audio src={staticFile(l.file)} volume={1} />
      </Sequence>
    ))}
    {effects().map((x, i) => (
      <Sequence key={`fx${i}`} from={x.at} durationInFrames={x.dur ?? 150} name={`fx ${x.file}`}>
        <Audio src={staticFile(`audio/sfx/${x.file}.mp3`)} volume={x.vol} />
      </Sequence>
    ))}
  </AbsoluteFill>
);
