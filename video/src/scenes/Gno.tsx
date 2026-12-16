import React from "react";
import { useCurrentFrame } from "remotion";
import { C, mono, sans } from "../theme";
import { K, Panel, Pill, Row, Shot, ease, springAt } from "../ui/v2";
import { Browser } from "../ui/Footage";
import { Logo, Note, PressMark, Says, useCue } from "./common";

/** That's why it's built on Gno.land. */
export const Gno: React.FC = () => {
  const { f, rel } = useCue("gno");
  const p = springAt(f, rel("Gno.land.") - 4, 15, 150);
  return (
    <Shot from={0} mode="dark">
      <div style={{ position: "absolute", left: 0, right: 0, top: 360, display: "flex", justifyContent: "center", opacity: Math.min(1, p * 1.4), transform: `scale(${0.9 + 0.1 * p})` }}>
        <Logo src="logos/gnoland-on-dark.svg" h={150} />
      </div>
      <Says id="gno" mode="dark" y={640} size={56} />
    </Shot>
  );
};

/** Go in a deterministic VM with native crypto; the verifier is a readable Gno package. */
export const GnoVM: React.FC = () => {
  const { f, rel } = useCue("gnovm");
  const s2 = rel("So") - 6, s3 = rel("Readable") - 6;
  const chips = [
    { t: "Go", at: rel("Go") },
    { t: "deterministic VM", at: rel("deterministic") },
    { t: "crypto/modexp → RSA", at: rel("RSA") },
    { t: "crypto/ed25519", at: rel("Ed25519.") },
    { t: "crypto/sha256", at: rel("Ed25519.") + 8 },
  ];
  return (
    <>
      <Shot from={0} to={s2} mode="dark">
        <div style={{ position: "absolute", left: 0, right: 0, top: 150, display: "flex", justifyContent: "center", opacity: ease(f, 0, 14) }}>
          <Logo src="logos/gnoland-on-dark.svg" h={54} />
        </div>
        <Says id="gnovm" mode="dark" y={300} size={52} pick={[0]} width={1500} />
        <div style={{ position: "absolute", left: 0, right: 0, top: 560, display: "flex", justifyContent: "center", gap: 18, flexWrap: "wrap", padding: "0 200px" }}>
          {chips.map((c) => {
            const p = springAt(f, c.at - 4, 14, 170);
            return <div key={c.t} style={{ opacity: Math.min(1, p * 1.4), transform: `translateY(${(1 - p) * 14}px)` }}><Pill mode="dark" style={{ fontSize: 30, padding: "14px 26px" }}>{c.t}</Pill></div>;
          })}
        </div>
        <Note y={760} mode="dark" at={rel("Ed25519.") + 14}>native GnoVM packages imported by p/dkim</Note>
      </Shot>
      <Shot from={s2} to={s3} mode="dark">
        <Says id="gnovm" mode="dark" y={46} size={46} pick={[1]} />
        <Browser name="pdkim" url="onyx.testnets.gno.land/p/g14c68…/dkim $source" width={1440} left={240} top={150} hold={s2} enter={s2} startFrom={0} cams={[{ f: 0, rect: { x: 40, y: 80, w: 1100, h: 640 }, z: 1.45 }]} />
      </Shot>
      <Shot from={s3} mode="dark">
        <Panel mode="dark" x={510} y={270} w={900} at={s3} title="p/dkim" meta="gno.land/p/g14c68…/dkim">
          <Row mode="dark" at={rel("Readable")} done={rel("Readable") + 8} state="ok" label="Readable on chain: every line of the verifier" strong />
          <Row mode="dark" at={rel("oracle,")} done={rel("oracle,") + 6} state="ok" label="No oracle" strong />
          <Row mode="dark" at={rel("bot.")} done={rel("bot.") + 6} state="ok" label="No bot, no backend" strong />
        </Panel>
        <Says id="gnovm" mode="dark" y={720} size={52} pick={[2]} />
      </Shot>
    </>
  );
};

/** The mark presses in. */
export const Cachet: React.FC = () => {
  const { f, rel } = useCue("cachet");
  const at = rel("Cachet.");
  return (
    <Shot from={0} mode="dark">
      <PressMark at={at} size={250} x={960} y={360} />
      <div style={{ position: "absolute", left: 0, right: 0, top: 540, textAlign: "center", fontFamily: sans, fontWeight: 600, fontSize: 120, letterSpacing: "-0.045em", color: C.ink, opacity: ease(f, at + 4, 14) }}>Cachet</div>
      <Says id="cachet" mode="dark" y={760} size={54} pick={[1]} />
      <div style={{ position: "absolute", left: 0, right: 0, top: 870, textAlign: "center", fontFamily: mono, fontSize: 18, color: K.gray, opacity: ease(f, at + 30, 14) }}>cachet (n.): a seal on a letter that proves who sent it</div>
    </Shot>
  );
};
