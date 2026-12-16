import React from "react";
import { useCurrentFrame } from "remotion";
import { C, mono } from "../theme";
import { K, Meta, Shot, ease } from "../ui/v2";
import { Browser, markOf } from "../ui/Footage";
import { Count } from "../ui/Count";
import { Code, D, Says, useCue } from "./common";

const URL = "cachet-dkim.vercel.app";

/** Footage: a real 0.1 GNOT drop to the proof inbox (address blurred), at double speed. */
export const Send: React.FC = () => {
  const { rel } = useCue("send");
  const RATE = 2;
  const from = markOf("send", "send_type");
  const sealedAt = (markOf("send", "send_sealed") - from) / RATE;
  return (
    <Shot from={0} mode="dark">
      <Says id="send" mode="dark" y={46} size={46} />
      <Browser name="send" url={`${URL}/send`} width={1500} left={210} top={150} startFrom={from} rate={RATE}
        cams={[{ f: 0, rect: { x: 60, y: 110, w: 880, h: 560 }, z: 1.45 }, { f: sealedAt - 10, rect: { x: 60, y: 110, w: 880, h: 560 }, z: 1.45 }, { f: sealedAt + 20, rect: { x: 400, y: 120, w: 800, h: 520 }, z: 1.3 }]} />
      <div style={{ position: "absolute", right: 230, bottom: 70, opacity: ease(useCurrentFrame(), rel("hash") - 4, 12) }}><Meta mode="dark" style={{ background: "rgba(7,9,11,0.85)", padding: "8px 14px", borderRadius: 8 }}>recorded live on Onyx · 2× speed · recipient blurred</Meta></div>
    </Shot>
  );
};

/** Footage: the claim page, the proof email dropped in. */
export const Claim: React.FC = () => {
  const { rel } = useCue("claim");
  const hold = Math.max(0, rel("drops") - markOf("claim", "claim_drop"));
  return (
    <Shot from={0} mode="dark">
      <Says id="claim" mode="dark" y={46} size={44} width={1700} />
      <Browser name="claim" url={`${URL}/claim/${D.drop.id}`} width={1500} left={210} top={150} hold={hold}
        cams={[{ f: 0, rect: { x: 560, y: 60, w: 1000, h: 560 }, z: 1.2 }, { f: rel("subject,") - 10, rect: { x: 700, y: 300, w: 520, h: 120 }, z: 1.75 }, { f: rel("drops") - 12, rect: { x: 700, y: 520, w: 800, h: 300 }, z: 1.4 }]} />
    </Shot>
  );
};

/** Footage: the claim transaction, verified in the realm, paid. */
export const Verify: React.FC = () => {
  const { f, rel } = useCue("verify");
  const start = markOf("claim", "claim_valid") + 20;
  const paid = markOf("claim", "claim_paid") - start;
  const click = markOf("claim", "claim_click") - start;
  return (
    <Shot from={0} mode="dark">
      <Says id="verify" mode="dark" y={46} size={46} width={1700} />
      <Browser name="claim" url={`${URL}/claim/${D.drop.id}`} width={1300} left={110} top={160} startFrom={start}
        cams={[{ f: 0, rect: { x: 700, y: 300, w: 820, h: 500 }, z: 1.3 }, { f: click + 10, rect: { x: 700, y: 300, w: 820, h: 500 }, z: 1.3 }, { f: paid + 6, rect: { x: 660, y: 40, w: 900, h: 360 }, z: 1.4 }]} />
      <div style={{ position: "absolute", left: 1460, top: 300, width: 400 }}>
        <div style={{ opacity: ease(f, click, 12) }}>
          <Meta mode="dark">ClaimDrop · one transaction</Meta>
          <div style={{ fontFamily: mono, fontSize: 84, fontWeight: 500, color: C.ink, marginTop: 10, letterSpacing: "-0.03em" }}>
            <Count to={D.drop.claimGas / 1e6} at={click + 4} dur={Math.max(20, paid - click)} decimals={1} suffix="M" />
          </div>
          <Meta mode="dark">gas, RSA-2048 check included</Meta>
        </div>
        <div style={{ marginTop: 60, opacity: ease(f, paid, 12) }}>
          <Meta mode="dark">paid out</Meta>
          <div style={{ fontFamily: mono, fontSize: 84, fontWeight: 500, color: K.wax, marginTop: 10, letterSpacing: "-0.03em" }}>0.1 GNOT</div>
          <Meta mode="dark">drop #{D.drop.id} · Onyx testnet</Meta>
        </div>
      </div>
    </Shot>
  );
};

/** Footage: the landing page's forge, one byte changed. */
export const Forge: React.FC = () => {
  const { rel } = useCue("forge");
  const startFrom = Math.max(0, markOf("forge", "forge_rejected") - rel("rejected."));
  const hold = Math.max(0, rel("rejected.") - markOf("forge", "forge_rejected"));
  return (
    <Shot from={0} mode="light">
      <Says id="forge" mode="light" y={70} size={56} accent={{ "rejected.": K.redDark }} />
      <Browser name="forge" url={URL} width={1500} left={210} top={200} startFrom={startFrom} hold={hold} light
        cams={[{ f: 0, rect: { x: 92, y: 250, w: 1416, h: 320 }, z: 1.18 }]} />
    </Shot>
  );
};

/** Footage: the domain badge, then the one line any realm uses. */
export const Badge: React.FC = () => {
  const { rel } = useCue("badge");
  const s2 = rel("Any") - 6;
  return (
    <>
      <Shot from={0} to={s2} mode="dark">
        <Says id="badge" mode="dark" y={46} size={48} pick={[0]} />
        <Browser name="badge" url={`${URL}/badge`} width={1500} left={210} top={150} cams={[{ f: 0, rect: { x: 92, y: 200, w: 1416, h: 400 }, z: 1.05 }, { f: 40, rect: { x: 92, y: 270, w: 1000, h: 300 }, z: 1.5 }]} />
      </Shot>
      <Shot from={s2} mode="light">
        <Says id="badge" mode="light" y={140} size={56} pick={[1]} />
        <Code x={360} y={330} w={1200} at={s2 + 2} size={32} title="your_realm.gno"
          lines={[
            { t: 'import "gno.land/r/g14c68…/cachet"' },
            { t: "" },
            { t: "func Join(cur realm) {" },
            { t: "    caller := cur.Previous().Address()" },
            { t: '    if !cachet.HasDomainSuffix(caller, ".edu") {', hi: rel("line.") - 6 },
            { t: '        panic("students only")' },
            { t: "    }" },
            { t: "}" },
          ]} />
      </Shot>
    </>
  );
};
