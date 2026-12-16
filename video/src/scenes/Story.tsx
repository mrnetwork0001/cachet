import React from "react";
import { interpolate, useCurrentFrame } from "remotion";
import { C, mono, sans } from "../theme";
import { K, Line, Meta, Row, Shot, Tile, ease, springAt } from "../ui/v2";
import { clamp } from "../ui/motion";
import { D, Note, Says, sentences, useCue } from "./common";

/** A chat bubble. Text arrives word by word at `times` (local frames) when given. */
const Bubble: React.FC<{ side: "me" | "them"; at: number; text: string; times?: number[]; y: number; mode: "dark" | "light"; typingFrom?: number }> = ({ side, at, text, times, y, mode, typingFrom }) => {
  const f = useCurrentFrame();
  const words = text.split(" ");
  const p = springAt(f, at, 15, 170);
  const me = side === "me";
  const bg = me ? (mode === "dark" ? "#e6edf0" : "#111413") : mode === "dark" ? "#1a2026" : "#e4e1da";
  const fg = me ? (mode === "dark" ? "#0b0d0f" : "#f2f0eb") : mode === "dark" ? "#e6edf0" : "#111413";
  const typing = typingFrom != null && f >= typingFrom && f < at;
  const box: React.CSSProperties = { position: "absolute", top: y, [me ? "right" : "left"]: 380, maxWidth: 1000, padding: "30px 40px", borderRadius: 40, [me ? "borderBottomRightRadius" : "borderBottomLeftRadius"]: 10, background: bg, color: fg, fontFamily: sans, fontSize: 60, letterSpacing: "-0.02em", lineHeight: 1.2 };
  if (typing) {
    return (
      <div style={{ ...box, display: "flex", gap: 12, padding: "30px 34px" }}>
        {[0, 1, 2].map((i) => <span key={i} style={{ width: 14, height: 14, borderRadius: 7, background: fg, opacity: 0.3 + 0.7 * Math.max(0, Math.sin((f - i * 4) / 4)) }} />)}
      </div>
    );
  }
  if (f < at) return null;
  return (
    <div style={{ ...box, opacity: Math.min(1, p * 1.5), transform: `translateY(${(1 - p) * 30}px) scale(${0.92 + 0.08 * p})`, transformOrigin: me ? "100% 100%" : "0% 100%" }}>
      {words.map((w, i) => <span key={i} style={{ opacity: times ? ease(f, times[i] - 3, 6) : 1 }}>{w} </span>)}
    </div>
  );
};

/** Cold open: the first thing anyone asks. */
export const Open: React.FC = () => {
  const { rel } = useCue("open");
  const [s0, s1] = sentences("open");
  const q = s1.text.split(" ").findIndex((w) => /what's/i.test(w));
  return (
    <Shot from={0} mode="dark">
      <Line text={s0.text} at={s0.at} times={s0.times} mode="dark" y={250} size={54} />
      <Bubble side="me" mode="dark" at={rel("what's") - 2} typingFrom={rel("The") - 4} text={s1.text.split(" ").slice(q).join(" ")} times={s1.times.slice(q)} y={520} />
      <Note y={690} mode="dark" at={rel("address?") + 14}>delivered</Note>
    </Shot>
  );
};

/** Most people have no wallet; everyone has an email. */
export const NoWallet: React.FC = () => {
  const { f, rel } = useCue("nowallet");
  const s2 = rel("But") - 6;
  const at = springAt(f, rel("email.") - 8, 13, 120);
  return (
    <>
      <Shot from={0} to={s2} mode="light">
        <Bubble side="me" mode="light" at={-30} text="what's your wallet address?" y={260} />
        <Bubble side="them" mode="light" at={rel("Most") + 4} typingFrom={0} text="…a what? I don't have one." y={470} />
        <Says id="nowallet" mode="light" y={800} size={50} pick={[0]} />
      </Shot>
      <Shot from={s2} mode="dark">
        <div style={{ position: "absolute", left: 0, right: 0, top: 170, textAlign: "center", fontFamily: sans, fontWeight: 500, fontSize: 420, lineHeight: 1, color: K.wax, opacity: Math.min(1, at * 1.4), transform: `scale(${0.7 + 0.3 * at})` }}>@</div>
        <Says id="nowallet" mode="dark" y={720} size={58} pick={[1]} />
      </Shot>
    </>
  );
};

const Screenshot = () => (
  <svg width={170} height={170} viewBox="0 0 170 170" fill="none" stroke="#111413" strokeWidth={5} strokeLinejoin="round">
    <rect x={45} y={8} width={80} height={154} rx={14} />
    <rect x={58} y={36} width={54} height={36} rx={4} />
    <path d="M58 88h54M58 104h40M58 120h46" />
  </svg>
);
const Bot = () => (
  <svg width={170} height={170} viewBox="0 0 170 170" fill="none" stroke="#111413" strokeWidth={5} strokeLinejoin="round" strokeLinecap="round">
    <rect x={30} y={50} width={110} height={90} rx={22} />
    <circle cx={63} cy={94} r={9} /><circle cx={107} cy={94} r={9} />
    <path d="M85 50V24M85 24h0" /><circle cx={85} cy={20} r={6} />
    <path d="M64 120h42" />
  </svg>
);
const Server = () => (
  <svg width={170} height={170} viewBox="0 0 170 170" fill="none" stroke="#111413" strokeWidth={5} strokeLinejoin="round" strokeLinecap="round">
    {[20, 66, 112].map((y) => <rect key={y} x={30} y={y} width={110} height={38} rx={8} />)}
    {[39, 85, 131].map((y) => <circle key={y} cx={52} cy={y} r={4} />)}
    {[39, 85, 131].map((y) => <path key={y} d={`M80 ${y}h40`} />)}
  </svg>
);

/** Today's answer to "who's really a student?": trust something. */
export const Trust: React.FC = () => {
  const { f, rel } = useCue("trust");
  const cards = [
    { at: rel("screenshot,"), icon: <Screenshot />, label: "a screenshot", meta: "student-id.png" },
    { at: rel("bot,"), icon: <Bot />, label: "a bot", meta: "@verify-bot" },
    { at: rel("server."), icon: <Server />, label: "someone's server", meta: "api.example.com" },
  ];
  const strike = rel("server.") + 22;
  return (
    <Shot from={0} mode="light">
      <Says id="trust" mode="light" y={110} size={50} width={1500} />
      {cards.map((c, i) => {
        const p = springAt(f, c.at - 6, 15, 160);
        const s = ease(f, strike + i * 6, 12);
        return (
          <div key={i} style={{ position: "absolute", left: 250 + i * 490, top: 420, width: 440, height: 400, borderRadius: 26, background: "#ffffff", boxShadow: "0 0 0 1px #e3e0d8", opacity: Math.min(1, p * 1.4) * (1 - 0.5 * s), transform: `translateY(${(1 - p) * 30}px)` }}>
            <div style={{ display: "flex", justifyContent: "center", marginTop: 50 }}>{c.icon}</div>
            <div style={{ textAlign: "center", fontFamily: sans, fontSize: 38, marginTop: 28, color: K.inkDark, letterSpacing: "-0.02em" }}>{c.label}</div>
            <div style={{ textAlign: "center", marginTop: 10 }}><Meta mode="light">{c.meta}</Meta></div>
            <svg width={440} height={400} style={{ position: "absolute", left: 0, top: 0 }}>
              <path d="M40 360L400 40" stroke="#111413" strokeWidth={6} strokeLinecap="round" strokeDasharray={`${482 * s} 999`} />
            </svg>
          </div>
        );
      })}
      <Note y={900} mode="light" at={strike + 10}>illustration · each one asks you to trust someone</Note>
    </Shot>
  );
};

const HDR = D.dkimHeader;

/** Every email is already signed: a real Gmail header, the DKIM-Signature lights up. */
export const Signed: React.FC = () => {
  const { f, rel } = useCue("signed");
  const hi = ease(f, rel("signed.") - 4, 14);
  const p = ease(f, 0, 20);
  const row = (k: string, v: React.ReactNode, i: number) => (
    <div style={{ display: "flex", gap: 24, opacity: ease(f, 4 + i * 3, 10) }}>
      <span style={{ width: 230, color: K.gray }}>{k}</span><span style={{ flex: 1 }}>{v}</span>
    </div>
  );
  const bar = (w: number) => <span style={{ display: "inline-block", width: w, height: 26, borderRadius: 4, background: "#2a3138", verticalAlign: "middle" }} />;
  return (
    <Shot from={0} mode="dark">
      <Says id="signed" mode="dark" y={110} size={54} />
      <div style={{ position: "absolute", left: 210, top: 300, width: 1500, borderRadius: 20, background: C.paper2, boxShadow: `0 0 0 1px ${C.line}`, padding: "34px 44px", fontFamily: mono, fontSize: 27, lineHeight: 1.7, color: C.ink, opacity: p, transform: `translateY(${(1 - p) * 20}px)` }}>
        {row("From:", <>{bar(190)} &lt;{bar(170)}@gmail.com&gt;</>, 0)}
        {row("Subject:", D.subject, 1)}
        {row("Date:", D.date, 2)}
        <div style={{ marginTop: 18, padding: "16px 22px", margin: "18px -22px 0", borderRadius: 12, background: `rgba(92,242,165,${0.1 * hi})`, boxShadow: `inset 4px 0 0 rgba(92,242,165,${hi})`, color: hi > 0.5 ? K.wax : C.ink, opacity: ease(f, 13, 10) }}>
          <div>DKIM-Signature: v=1; a={HDR.a}; c={HDR.c}; d={HDR.d}; s={HDR.s};</div>
          <div style={{ paddingLeft: 40 }}>h={HDR.h};</div>
          <div style={{ paddingLeft: 40 }}>bh={HDR.bh};</div>
          <div style={{ paddingLeft: 40, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>b={HDR.b}</div>
        </div>
      </div>
      <Note y={900} mode="dark" at={rel("signed.") + 8}>the real header of the Gmail proof used in this film · sender redacted</Note>
    </Shot>
  );
};

/** Providers sign with a private key and publish the public key in DNS. */
export const Dkim: React.FC = () => {
  const { f, rel } = useCue("dkim");
  const logos = [
    { src: "logos/gmail.svg", name: "Gmail", at: rel("Gmail,") },
    { src: "logos/outlook.svg", name: "Outlook", at: rel("Outlook") },
    { src: "logos/proton.svg", name: "Proton Mail", at: rel("Proton") },
    { src: "logos/github.svg", name: "GitHub", at: rel("sign") },
  ];
  const lineP = ease(f, rel("public") - 4, 26);
  const rec = springAt(f, rel("publish") - 4, 16, 150);
  const big = ease(f, rel("DKIM.") - 6, 14);
  return (
    <Shot from={0} mode="light">
      <Says id="dkim" mode="light" y={90} size={46} width={1560} pick={[0]} />
      {logos.map((l, i) => {
        const p = springAt(f, l.at - 6, 14, 170);
        return (
          <div key={l.name} style={{ position: "absolute", left: 260, top: 330 + i * 140, display: "flex", alignItems: "center", gap: 26, opacity: Math.min(1, p * 1.4), transform: `translateX(${(1 - p) * -30}px)` }}>
            <Tile src={l.src} size={104} mode="light" />
            <span style={{ fontFamily: sans, fontSize: 34, color: K.inkDark, letterSpacing: "-0.02em" }}>{l.name}</span>
          </div>
        );
      })}
      <svg width={1920} height={1080} style={{ position: "absolute", left: 0, top: 0 }}>
        {logos.map((l, i) => {
          const y0 = 382 + i * 140;
          const d = `M620 ${y0} C 760 ${y0}, 780 560, 930 560`;
          return <path key={i} d={d} fill="none" stroke="#111413" strokeWidth={2.5} strokeDasharray={`${420 * lineP} 999`} opacity={0.5} />;
        })}
      </svg>
      <div style={{ position: "absolute", left: 930, top: 400, width: 760, borderRadius: 22, background: "#ffffff", boxShadow: "0 0 0 1px #e3e0d8, 0 30px 60px rgba(0,0,0,0.06)", padding: "30px 34px", opacity: Math.min(1, rec * 1.4), transform: `translateY(${(1 - rec) * 24}px)` }}>
        <Meta mode="light">DNS · TXT record · public key</Meta>
        <div style={{ fontFamily: mono, fontSize: 28, marginTop: 14, color: K.inkDark }}>{D.dns.name}</div>
        <div style={{ fontFamily: mono, fontSize: 21, marginTop: 16, color: K.grayDark, lineHeight: 1.5, wordBreak: "break-all" }}>{D.dns.txt}…</div>
      </div>
      <div style={{ position: "absolute", left: 930, top: 740, width: 760, display: "flex", alignItems: "baseline", gap: 22, opacity: big, transform: `translateY(${(1 - big) * 16}px)` }}>
        <span style={{ fontFamily: sans, fontWeight: 600, fontSize: 96, letterSpacing: "-0.04em", color: K.inkDark }}>DKIM</span>
        <Meta mode="light">RFC 6376 · on by default at every big provider</Meta>
      </div>
    </Shot>
  );
};

/** A chain can check it, if the contract can do real cryptography. */
export const Chain: React.FC = () => {
  const { f, rel } = useCue("chain");
  const travel = interpolate(f, [rel("check") - 6, rel("signature.") + 6], [0, 1], { ...clamp, easing: (t) => 1 - Math.pow(1 - t, 3) });
  const sig = "b=" + D.dkimHeader.b.slice(0, 26) + "…";
  const blk = springAt(f, 6, 16, 140);
  return (
    <Shot from={0} mode="dark">
      <Says id="chain" mode="dark" y={110} size={52} />
      <div style={{ position: "absolute", left: 1180, top: 360, width: 420, height: 420, borderRadius: 28, boxShadow: `0 0 0 2px ${travel >= 1 ? K.ink : "#2a3138"}`, background: C.paper2, opacity: Math.min(1, blk * 1.4), transform: `scale(${0.92 + 0.08 * blk})` }}>
        <div style={{ position: "absolute", left: 30, top: 26 }}><Meta mode="dark">block · Onyx</Meta></div>
        <div style={{ position: "absolute", left: 30, right: 30, bottom: 30, opacity: ease(f, rel("If") - 4, 12) }}>
          <Row mode="dark" at={rel("If")} done={9999} state="wait" label="RSA-2048 verify" />
          <Row mode="dark" at={rel("real")} done={9999} state="wait" label="SHA-256 body hash" />
        </div>
      </div>
      <div style={{ position: "absolute", left: 240 + travel * 960, top: 520 + travel * -40, fontFamily: mono, fontSize: 30, color: K.wax, opacity: 1 - ease(f, rel("signature.") + 4, 8), transform: `scale(${1 - 0.5 * travel})`, transformOrigin: "0 50%", whiteSpace: "nowrap" }}>{sig}</div>
      <Note y={880} mode="dark" at={rel("If")}>the check has to run inside the contract, on every node: no one to trust in between</Note>
    </Shot>
  );
};
