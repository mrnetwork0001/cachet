import React from "react";
import { useCurrentFrame } from "remotion";
import { C, mono, sans } from "../theme";
import { K, Line, Shot, ease } from "../ui/v2";
import { Logo, PressMark, sentences, useCue } from "./common";

/** The line. */
export const LineScene: React.FC = () => {
  const [a, b] = sentences("line");
  return (
    <Shot from={0} mode="dark">
      <Line text={a.text} at={a.at} times={a.times} mode="dark" y={390} size={78} />
      <Line text={b.text} at={b.at} times={b.times} mode="dark" y={510} size={78} accent={Object.fromEntries(b.text.split(" ").map((w) => [w, K.wax]))} />
    </Shot>
  );
};

/** End card. */
export const Close: React.FC = () => {
  const { f, rel } = useCue("close");
  const at = rel("Cachet.");
  const on = rel("On");
  return (
    <Shot from={0} mode="dark">
      <PressMark at={at} size={190} x={960} y={290} />
      <div style={{ position: "absolute", left: 0, right: 0, top: 430, textAlign: "center", fontFamily: sans, fontWeight: 600, fontSize: 112, letterSpacing: "-0.045em", color: C.ink, opacity: ease(f, at + 4, 14) }}>Cachet</div>
      <div style={{ position: "absolute", left: 0, right: 0, top: 610, display: "flex", justifyContent: "center", alignItems: "center", gap: 26, opacity: ease(f, on - 4, 14) }}>
        <span style={{ fontFamily: sans, fontSize: 48, color: C.inkSoft, letterSpacing: "-0.02em" }}>On</span>
        <Logo src="logos/gnoland-on-dark.svg" h={62} />
      </div>
      <div style={{ position: "absolute", left: 0, right: 0, top: 810, textAlign: "center", fontFamily: mono, fontSize: 30, color: C.ink, opacity: ease(f, on + 24, 14) }}>cachet-dkim.vercel.app</div>
      <div style={{ position: "absolute", left: 0, right: 0, top: 862, textAlign: "center", fontFamily: mono, fontSize: 22, color: K.gray, opacity: ease(f, on + 34, 14) }}>github.com/mrnetwork0001/cachet</div>
    </Shot>
  );
};
