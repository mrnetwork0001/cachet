"use client";

// The hero's terminal: it prints, line by line, what the realm checks for a
// few kinds of proof email, then clears and runs the next one, forever.

import { useEffect, useState } from "react";
import { config } from "@/lib/config";

// "ok" and "no" are the verdict lines, printed after "=" in green or red.
type Line = [prompt: "$" | ">" | "ok" | "no", key: string, value?: string];

const NAMES = ["badge claim", "drop claim", "forged sender", "escrow release"];

const RUNS: Line[][] = [
  [
    ["$", "cachet claim-badge ./alice.eml"],
    [">", "headers", "From, To, Subject, Date, Message-ID"],
    [">", "dkim-sig", "d=example.com  s=rsa2048  a=rsa-sha256"],
    [">", "key", "example.com/rsa2048 · seeded from DNS"],
    [">", "canonicalize", "relaxed/relaxed"],
    [">", "rsa-sha256", "signature matches"],
    [">", "subject", "cachet:g1v9kx…zd40gh"],
    ["ok", "VALID", "badge @example.com → g1v9kx…zd40gh"],
  ],
  [
    ["$", "cachet claim-drop 7 ./bob.eml"],
    [">", "dkim-sig", "d=gmail.com  s=20260707  a=rsa-sha256"],
    [">", "key", "gmail.com/20260707 · seeded from DNS"],
    [">", "rsa-sha256", "signature matches"],
    [">", "from", "sha256(salt, address) = drop #7"],
    [">", "subject", "cachet:g1f730…9mt27v"],
    ["ok", "PAID", "0.25 GNOT → g1f730…9mt27v"],
  ],
  [
    ["$", "cachet claim-badge ./mallory.eml"],
    [">", "dkim-sig", "d=example.com  s=rsa2048  a=rsa-sha256"],
    [">", "key", "example.com/rsa2048 · seeded from DNS"],
    [">", "canonicalize", "relaxed/relaxed"],
    [">", "rsa-sha256", "signature does not match"],
    ["no", "REJECTED", "From was changed after signing"],
  ],
  [
    ["$", "cachet release-escrow 1 ./merged.eml"],
    [">", "dkim-sig", "d=github.com  s=pf2023  a=rsa-sha256"],
    [">", "key", "github.com/pf2023 · seeded from DNS"],
    [">", "body hash", "bh= matches the signed body"],
    [">", "message-id", "<acme/widgets/pull/7/issue_event/…>"],
    [">", "phrase", "“Merged #7 into” found"],
    ["ok", "RELEASED", "3 GNOT → payee"],
  ],
];

const STEP = 420; // ms per printed line
const HOLD = 2600; // ms the finished run stays on screen

export function ProofLog() {
  const [run, setRun] = useState(0);
  const [shown, setShown] = useState(0);
  const lines = RUNS[run];

  useEffect(() => {
    const done = shown >= lines.length;
    const t = setTimeout(
      () => {
        if (done) {
          setRun((r) => (r + 1) % RUNS.length);
          setShown(0);
        } else setShown((n) => n + 1);
      },
      done ? HOLD : shown === 0 ? 500 : STEP,
    );
    return () => clearTimeout(t);
  }, [shown, lines.length]);

  return (
    <figure className="min-w-0">
      <div className="overflow-hidden rounded-xl border border-line bg-paper-2">
        <div className="flex items-center justify-between border-b border-line px-4 py-2.5 font-mono text-[11px] text-ink-soft">
          <span>proof.log</span>
          <span className="flex items-center gap-3">
            <span>
              {String(run + 1).padStart(2, "0")}/{String(RUNS.length).padStart(2, "0")} {NAMES[run]}
            </span>
            <span className="text-line">|</span>
            <span>{config.chainId}</span>
          </span>
        </div>
        {/* Fixed height so the hero doesn't jump as runs of different lengths print. */}
        <div className="relative h-[276px] overflow-hidden sm:h-[296px]" aria-hidden>
          <div className="scan pointer-events-none absolute inset-x-0 top-0 h-1/3 bg-gradient-to-b from-transparent via-wax/[.03] to-transparent" />
          <div className="space-y-2.5 p-4 font-mono text-[12px] leading-[18px] sm:p-5 sm:text-[13px] sm:leading-5">
            {lines.slice(0, shown).map(([p, k, v], i) => {
              const tone = p === "ok" ? "text-wax" : p === "no" ? "text-red-400" : null;
              return (
                <div key={`${run}-${i}`} className="line-in flex gap-3">
                  <span className={`w-3 shrink-0 ${tone ?? (p === "$" ? "text-cyan" : "text-ink-soft/60")}`}>{tone ? "=" : p}</span>
                  {p === "$" ? (
                    <span>{k}</span>
                  ) : (
                    <>
                      <span className={`w-24 shrink-0 sm:w-32 ${tone ? `font-semibold ${tone}` : ""}`}>{k}</span>
                      <span className={`truncate ${tone ?? "text-ink-soft"}`}>{v}</span>
                    </>
                  )}
                </div>
              );
            })}
            <div className="flex gap-3">
              <span className="w-3 text-cyan">$</span>
              <span className="caret inline-block h-4 w-2 translate-y-0.5 bg-wax" />
            </div>
          </div>
        </div>
      </div>
      <figcaption className="mt-3 font-mono text-[11px] leading-relaxed text-ink-soft">
        The checks the realm runs on every proof email, inside one claim transaction of about 27M gas. There is no off-chain verifier.
      </figcaption>
    </figure>
  );
}
