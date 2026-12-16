import React from "react";
import { useCurrentFrame } from "remotion";
import { C, mono, sans } from "../theme";
import { Flap, K, Line, Meta, Panel, Pill, Row, Shot, Tile, ease, springAt } from "../ui/v2";
import { Browser } from "../ui/Footage";
import { Code, D, Note, Says, useCue } from "./common";

const URL = "cachet-dkim.vercel.app";

/** Three gates, by real internet domain. */
export const Gates: React.FC = () => {
  const { f, rel } = useCue("gates");
  const cards = [
    { at: rel("faucet."), title: "Student faucet", code: 'HasDomainSuffix(caller, ".edu")', meta: "r/edufaucet · live on Onyx" },
    { at: rel("DAO"), title: "DAO seat", code: 'HasDomain(caller, "acme.org")', meta: "illustration" },
    { at: rel("allowlist,"), title: "Allowlist", code: "DomainOf(caller)", meta: "illustration" },
  ];
  return (
    <Shot from={0} mode="light">
      <Says id="gates" mode="light" y={130} size={56} />
      {cards.map((c, i) => {
        const p = springAt(f, c.at - 6, 15, 160);
        return (
          <div key={c.title} style={{ position: "absolute", left: 200 + i * 520, top: 380, width: 480, height: 330, borderRadius: 24, background: "#ffffff", boxShadow: "0 0 0 1px #e3e0d8", padding: "36px 36px", opacity: Math.min(1, p * 1.4), transform: `translateY(${(1 - p) * 26}px)` }}>
            <div style={{ fontFamily: sans, fontSize: 44, letterSpacing: "-0.03em", color: K.inkDark }}>{c.title}</div>
            <div style={{ marginTop: 40, fontFamily: mono, fontSize: 22, color: C.waxOnLight, background: "#f2f0eb", padding: "14px 16px", borderRadius: 10 }}>cachet.{c.code}</div>
            <div style={{ marginTop: 34 }}><Meta mode="light">{c.meta}</Meta></div>
          </div>
        );
      })}
    </Shot>
  );
};

/** More than payments: vault, bounty, airdrop (live footage). */
export const More: React.FC = () => {
  const { f, rel } = useCue("more");
  const s1 = rel("vault") - 10, s2 = rel("bounty") - 10, s3 = rel("Airdrops") - 8;
  const gh = springAt(f, rel("GitHub") - 4, 14, 170);
  return (
    <>
      <Shot from={0} to={s1} mode="dark">
        <Line text="And it's more than payments." at={rel("And")} times={[rel("And"), rel("it's"), rel("more"), rel("than"), rel("payments.")]} mode="dark" y={470} size={70} />
      </Shot>
      <Shot from={s1} to={s2} mode="dark">
        <Says id="more" mode="dark" y={46} size={48} pick={[1]} />
        <Browser name="vault" url={`${URL}/vault`} width={1500} left={210} top={150} hold={s1} enter={s1} />
      </Shot>
      <Shot from={s2} to={s3} mode="dark">
        <Says id="more" mode="dark" y={46} size={42} width={1760} pick={[2]} />
        <Browser name="escrow" url={`${URL}/escrow`} width={1500} left={210} top={150} hold={s2} enter={s2} />
        <div style={{ position: "absolute", left: 1500, top: 830, display: "flex", alignItems: "center", gap: 16, opacity: Math.min(1, gh * 1.4), transform: `scale(${0.8 + 0.2 * gh})`, background: "#ffffff", padding: "14px 22px 14px 14px", borderRadius: 18, boxShadow: "0 20px 50px rgba(0,0,0,0.5)" }}>
          <Tile src="logos/github.svg" size={64} mode="light" />
          <span style={{ fontFamily: mono, fontSize: 20, color: K.inkDark }}>“merged” email,<br />signed by github.com</span>
        </div>
      </Shot>
      <Shot from={s3} mode="dark">
        <Says id="more" mode="dark" y={46} size={48} pick={[3]} />
        <Browser name="airdrop" url={`${URL}/send/airdrop`} width={1500} left={210} top={150} hold={s3} enter={s3} />
      </Shot>
    </>
  );
};

/** The key registry: public, seeded from DNS or proposed with a bond. */
export const Keys: React.FC = () => {
  const { f, rel } = useCue("keys");
  const s2 = rel("Seeded") - 8;
  const tiers = [
    { t: "seeded", d: "copied from DNS by the registry admin", at: rel("Seeded") },
    { t: "witnessed", d: "anyone, with a 1 GNOT bond and a 24 h dispute window", at: rel("bond") },
    { t: "dnssec", d: "proven from the DNS root (planned for more domains)", at: rel("window.") + 4 },
  ];
  return (
    <>
      <Shot from={0} to={s2} mode="dark">
        <Says id="keys" mode="dark" y={46} size={50} pick={[0]} />
        <Browser name="keys" url={`${URL}/keys`} width={1500} left={210} top={150} cams={[{ f: 0, z: 1 }, { f: 60, rect: { x: 0, y: 200, w: 1600, h: 600 }, z: 1.15 }]} />
      </Shot>
      <Shot from={s2} mode="light">
        <Says id="keys" mode="light" y={80} size={48} pick={[1]} width={1700} />
        <Code x={200} y={230} w={1520} at={s2} size={24} title="terminal"
          lines={[
            { t: `$ dig +short TXT ${D.dns.name}`, c: C.ink },
            { t: `"${D.dns.txt.slice(0, 92)}…"`, c: C.inkSoft, at: s2 + 10 },
            { t: "✓ same key on chain: gmail.com/20260707 (seeded)", c: C.wax, at: s2 + 20 },
          ]} />
        <div style={{ position: "absolute", left: 200, top: 560, width: 1520 }}>
          {tiers.map((t) => {
            const p = ease(f, t.at - 6, 12);
            return (
              <div key={t.t} style={{ display: "flex", alignItems: "center", gap: 28, padding: "22px 0", borderTop: "1px solid #e3e0d8", opacity: p, transform: `translateY(${(1 - p) * 12}px)` }}>
                <Pill mode="light" style={{ fontSize: 24, width: 170, justifyContent: "center" }}>{t.t}</Pill>
                <span style={{ fontFamily: sans, fontSize: 32, color: K.inkDark, letterSpacing: "-0.02em" }}>{t.d}</span>
              </div>
            );
          })}
        </div>
      </Shot>
    </>
  );
};

/** Live numbers from the chain, then where mainnet stands. */
export const Live: React.FC = () => {
  const { f, rel } = useCue("live");
  const s2 = rel("Mainnet") - 8;
  const st = D.stats;
  const cells = [
    { v: String(st.drops), l: "drops sent", at: rel("Live") + 4 },
    { v: String(st.dropsClaimed), l: "claimed by email", at: rel("real") },
    { v: String(st.badges), l: "domain badge", at: rel("Gmail") },
    { v: String(st.keys), l: "provider keys", at: rel("proofs.") },
  ];
  return (
    <>
      <Shot from={0} to={s2} mode="dark">
        <Says id="live" mode="dark" y={150} size={54} pick={[0]} />
        {cells.map((c, i) => (
          <React.Fragment key={c.l}>
            <Flap value={c.v.padStart(2, "0")} at={c.at} mode="dark" size={120} x={250 + i * 380} y={400} />
            <div style={{ position: "absolute", left: 220 + i * 380, width: 260, top: 560, textAlign: "center", opacity: ease(f, c.at + 10, 10) }}><Meta mode="dark" style={{ fontSize: 22 }}>{c.l}</Meta></div>
          </React.Fragment>
        ))}
        <Note y={760} mode="dark" at={rel("proofs.")}>read from {D.network} · cachet.StatsJSON() · 15 Dec 2026, 16:23 UTC</Note>
      </Shot>
      <Shot from={s2} mode="dark">
        <Says id="live" mode="dark" y={150} size={50} pick={[1]} width={1600} />
        <Panel mode="dark" x={460} y={420} w={1000} at={s2 + 4} title="Networks">
          <Row mode="dark" at={s2 + 10} done={s2 + 14} state="ok" label="Onyx testnet · onyx-1" value="live" strong />
          <Row mode="dark" at={rel("review,") - 6} done={99999} state="wait" label="Mainnet · gnoland-1" value="after Wednesday's review" strong />
        </Panel>
        <Note y={720} mode="dark" at={rel("arrives.") - 4}>same deployer key, same code: deploys as soon as mainnet GNOT arrives</Note>
      </Shot>
    </>
  );
};
