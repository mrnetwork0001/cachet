"use client";

// "Try to break it": a real DKIM-signed header block (test key, example.com)
// verified in the browser with WebCrypto, the same checks the realm runs.
// Edit the From or the Subject and the signature stops matching.

import { useEffect, useMemo, useState } from "react";
import fx from "@/lib/fixtures/forge.json";
import { parseKeyRecord, verify } from "@/lib/dkim";

const lineOf = (name: string) => fx.headers.split("\r\n").find((l) => l.toLowerCase().startsWith(name + ":"))!;
const valueOf = (name: string) => lineOf(name).slice(name.length + 1).trim();
const ORIGINAL = { from: valueOf("from"), subject: valueOf("subject") };

type Verdict = { ok: boolean; detail: string } | null;

function useForge() {
  const [from, setFrom] = useState(ORIGINAL.from);
  const [subject, setSubject] = useState(ORIGINAL.subject);
  const [verdict, setVerdict] = useState<Verdict>(null);
  const headers = useMemo(
    () => fx.headers.replace(lineOf("from"), "From: " + from).replace(lineOf("subject"), "Subject: " + subject),
    [from, subject],
  );
  useEffect(() => {
    let live = true;
    const t = setTimeout(() => {
      verify(headers, (d, s) => (`${d}/${s}` === fx.key ? parseKeyRecord(fx.record) : null))
        .then((r) => live && setVerdict({ ok: true, detail: `Signed by ${r.sig.domain} for ${r.from}` }))
        .catch((e: Error) => live && setVerdict({ ok: false, detail: e.message.replace(/^dkim: /, "") }));
    }, 120);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [headers]);
  return { from, setFrom, subject, setSubject, verdict };
}

export function Forge() {
  const f = useForge();
  const ok = f.verdict?.ok;
  return (
    <div className="overflow-hidden rounded-xl border border-line bg-paper-2">
      <div className="grid lg:grid-cols-[1.3fr_1fr]">
        <div className="space-y-4 border-b border-line p-6 font-mono text-sm lg:border-r lg:border-b-0">
          <Field label="From" value={f.from} onChange={f.setFrom} changed={f.from !== ORIGINAL.from} />
          <Field label="Subject" value={f.subject} onChange={f.setSubject} changed={f.subject !== ORIGINAL.subject} />
          <div className="flex gap-3 pt-2">
            <button onClick={() => f.setFrom(ORIGINAL.from.replace("alice@", "mallory@"))} className="rounded-lg bg-red-500/15 px-4 py-2 font-sans text-red-300 hover:bg-red-500/25">
              Spoof the sender
            </button>
            <button
              onClick={() => {
                f.setFrom(ORIGINAL.from);
                f.setSubject(ORIGINAL.subject);
              }}
              className="rounded-lg border border-line px-4 py-2 font-sans hover:border-ink-soft"
            >
              Reset
            </button>
          </div>
        </div>
        <div className={`flex flex-col justify-center p-8 transition-colors duration-500 ${ok ? "bg-wax/[.06]" : ok === false ? "bg-red-500/[.07]" : ""}`}>
          <p className="font-mono text-xs text-ink-soft">result</p>
          <p className={`mt-2 font-mono text-5xl font-semibold tracking-tight ${ok ? "text-wax" : ok === false ? "text-red-400" : ""}`} aria-live="polite">
            {f.verdict === null ? "…" : ok ? "VALID" : "REJECTED"}
          </p>
          <p className="mt-3 text-sm break-words text-ink-soft">{f.verdict?.detail}</p>
        </div>
      </div>
    </div>
  );
}

function Field({ label, value, onChange, changed }: { label: string; value: string; onChange: (v: string) => void; changed: boolean }) {
  return (
    <label className="block">
      <span className="text-xs text-ink-soft">
        {label}: {changed && <span className="text-red-300">modified</span>}
      </span>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        spellCheck={false}
        className={`mt-1.5 w-full rounded-lg border bg-paper px-3 py-2.5 outline-none ${changed ? "border-red-400/50" : "border-line focus:border-wax/60"}`}
      />
    </label>
  );
}
