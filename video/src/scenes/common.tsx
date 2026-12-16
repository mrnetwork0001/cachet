import React from "react";
import { Img, interpolate, spring, staticFile, useCurrentFrame } from "remotion";
import { scene, wordAt } from "../timing";
import { C, mono, sans } from "../theme";
import { K, Line, Mode, ease } from "../ui/v2";
import { clamp } from "../ui/motion";
import onchain from "../../data/onchain.json";

export const D = onchain;

/** Scene-local frame and word cues: rel("word", n) is when the nth "word" is spoken, scene-local. */
export function useCue(id: string) {
  const s = scene(id);
  const f = useCurrentFrame();
  const rel = (w: string, n = 0) => wordAt(id, w, n) - s.from;
  return { s, f, rel, dur: s.durationInFrames };
}

export interface Sentence { text: string; times: number[]; at: number; end: number }
/** The narration of a scene split into sentences, with each word's scene-local start frame. */
export function sentences(id: string): Sentence[] {
  const s = scene(id);
  const out: Sentence[] = [];
  let cur: { word: string; start: number; end: number }[] = [];
  const words = s.lines.flatMap((l) => l.words);
  words.forEach((w, i) => {
    cur.push(w);
    if (/[.?!]$/.test(w.word) || i === words.length - 1) {
      out.push({ text: cur.map((x) => x.word).join(" "), times: cur.map((x) => x.start - s.from), at: cur[0].start - s.from, end: cur[cur.length - 1].end - s.from });
      cur = [];
    }
  });
  return out;
}

/**
 * The sentence being spoken, as one line of type: words arrive grey and fill as they are said.
 * `pick` limits it to some sentence indices (the others show nothing).
 */
export const Says: React.FC<{ id: string; mode: Mode; y: number; size?: number; width?: number; pick?: number[]; accent?: Record<string, string>; x?: number | "center"; align?: "left" | "center" }> = ({ id, mode, y, size = 50, width = 1560, pick, accent, x, align }) => {
  const f = useCurrentFrame();
  const all = sentences(id);
  const list = all.map((s, i) => ({ s, i })).filter(({ i }) => !pick || pick.includes(i));
  let cur: (typeof list)[number] | undefined;
  for (const c of list) if (f >= c.s.at - 8) cur = c;
  if (!cur) return null;
  return <Line key={cur.i} text={cur.s.text} at={cur.s.at} times={cur.s.times} mode={mode} y={y} size={size} width={width} accent={accent} x={x} align={align} />;
};

/** Cachet's mark: the seal outline with the C pressed into it (web/components/Mark.tsx). */
export const Mark: React.FC<{ size: number; color?: string; style?: React.CSSProperties }> = ({ size, color = C.wax, style }) => (
  <svg viewBox="0 0 200 200" width={size} height={size} style={style}>
    <path d={D.edge} fill={color} fillOpacity={0.12} stroke={color} strokeWidth={9} strokeLinejoin="round" />
    <circle cx={100} cy={100} r={58} fill="none" stroke={color} strokeWidth={7} opacity={0.55} />
    <path d="M124 76a34 34 0 1 0 0 48" fill="none" stroke={color} strokeWidth={15} strokeLinecap="round" />
  </svg>
);

/** The mark comes down like a seal: drops in large, presses (a short squash), and settles. */
export const PressMark: React.FC<{ at: number; size: number; x: number; y: number; color?: string }> = ({ at, size, x, y, color }) => {
  const f = useCurrentFrame();
  const down = interpolate(f, [at - 12, at], [0, 1], { ...clamp, easing: (t) => t * t });
  const settle = spring({ frame: f - at, fps: 30, config: { damping: 11, stiffness: 190, mass: 0.7 } });
  const scale = f < at ? 1.9 - 0.9 * down : 0.93 + 0.07 * settle;
  const ring = interpolate(f, [at, at + 22], [0, 1], clamp);
  return (
    <div style={{ position: "absolute", left: x - size / 2, top: y - size / 2, width: size, height: size, opacity: down }}>
      <div style={{ position: "absolute", inset: -size * 0.25 * ring, borderRadius: "50%", border: `2px solid ${color ?? C.wax}`, opacity: (1 - ring) * 0.7 * (f >= at ? 1 : 0) }} />
      <div style={{ transform: `scale(${scale})` }}><Mark size={size} color={color} /></div>
    </div>
  );
};

/** A logo file, unaltered. */
export const Logo: React.FC<{ src: string; h: number; style?: React.CSSProperties }> = ({ src, h, style }) => (
  <Img src={staticFile(src)} style={{ height: h, width: "auto", display: "block", ...style }} />
);

/** Small mono label, centred on a row. */
export const Note: React.FC<{ y: number; mode: Mode; at: number; children: React.ReactNode; size?: number }> = ({ y, mode, at, children, size = 19 }) => {
  const f = useCurrentFrame();
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top: y, textAlign: "center", fontFamily: mono, fontSize: size, letterSpacing: "0.01em", color: mode === "dark" ? K.gray : K.grayDark, opacity: ease(f, at, 12) }}>{children}</div>
  );
};

/** A code or terminal block in the app's paper-2 panel. */
export const Code: React.FC<{ x: number; y: number; w: number; at: number; lines: { t: string; c?: string; at?: number; hi?: number }[]; size?: number; title?: string }> = ({ x, y, w, at, lines, size = 30, title }) => {
  const f = useCurrentFrame();
  const p = ease(f, at, 16);
  return (
    <div style={{ position: "absolute", left: x, top: y, width: w, borderRadius: 18, background: C.paper2, boxShadow: `0 0 0 1px ${C.line}, 0 40px 80px rgba(0,0,0,0.25)`, opacity: p, transform: `translateY(${(1 - p) * 20}px)`, overflow: "hidden" }}>
      {title ? <div style={{ padding: "16px 26px", borderBottom: `1px solid ${C.line}`, fontFamily: mono, fontSize: 18, color: C.inkSoft }}>{title}</div> : null}
      <div style={{ padding: "24px 30px", fontFamily: mono, fontSize: size, lineHeight: 1.55, color: C.ink, whiteSpace: "pre" }}>
        {lines.map((l, i) => {
          const a = l.at ?? at;
          const hi = l.hi != null ? ease(f, l.hi, 12) : 0;
          return (
            <div key={i} style={{ opacity: ease(f, a, 10), color: l.c ?? C.ink, background: hi ? `rgba(92,242,165,${0.12 * hi})` : undefined, margin: "0 -30px", padding: "0 30px", boxShadow: hi ? `inset 4px 0 0 rgba(92,242,165,${hi})` : undefined }}>{l.t || " "}</div>
          );
        })}
      </div>
    </div>
  );
};

export const fmt = (n: number) => n.toLocaleString("en-US");
export const font = { sans, mono };
