import React from "react";
import { AbsoluteFill } from "remotion";
import { C, mono, sans } from "./theme";
import { Logo, Mark } from "./scenes/common";

/** README banner (1600x640): links to the demo video. */
export const Banner: React.FC = () => (
  <AbsoluteFill style={{ background: C.bg, fontFamily: sans, color: C.ink }}>
    <div style={{ position: "absolute", left: 120, top: 150, display: "flex", alignItems: "center", gap: 44 }}>
      <Mark size={210} />
      <div>
        <div style={{ fontSize: 128, fontWeight: 600, letterSpacing: "-0.045em", lineHeight: 1 }}>Cachet</div>
        <div style={{ fontSize: 40, marginTop: 18, color: C.ink, letterSpacing: "-0.02em" }}>Send GNOT to any email. Gate any realm by email domain.</div>
        <div style={{ fontFamily: mono, fontSize: 22, marginTop: 16, color: C.inkSoft }}>DKIM signatures verified inside GnoVM · no oracle · no bot · no backend</div>
      </div>
    </div>
    <div style={{ position: "absolute", left: 120, bottom: 70, display: "flex", alignItems: "center", gap: 18 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 14, background: C.wax, color: "#07090b", padding: "14px 26px 14px 20px", borderRadius: 999, fontSize: 28, fontWeight: 600 }}>
        <svg width={26} height={26} viewBox="0 0 26 26"><path d="M7 4.5v17l14-8.5z" fill="#07090b" /></svg>
        Watch the demo · 2:51
      </div>
    </div>
    <div style={{ position: "absolute", right: 120, bottom: 82, display: "flex", alignItems: "center", gap: 18 }}>
      <span style={{ fontSize: 28, color: C.inkSoft }}>Built on</span>
      <Logo src="logos/gnoland-on-dark.svg" h={46} />
    </div>
  </AbsoluteFill>
);
