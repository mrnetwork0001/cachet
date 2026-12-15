"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { EmlInput, HowToDownload } from "@/components/EmlInput";
import { Button, Card, Notice, Spinner } from "@/components/ui";
import { verify } from "@/lib/dkim";
import { stripEml, type Stripped } from "@/lib/eml";
import { verifyOnChain } from "@/lib/gno";
import { loadRegistry, type Registry } from "@/lib/registry";
import { SealCheckIcon, SealCrossIcon } from "@/components/Icons";

type Outcome = { ok: boolean; detail: string } | null;

function tamper(headers: string): string {
  // Flip the case of one letter inside the Subject value.
  const m = headers.match(/(^|\r\n)subject:[ \t]*/i);
  if (!m || m.index === undefined) return headers.replace(/(From:[^\r\n]*?)([a-z])/i, (_, a, c) => a + (c === c.toLowerCase() ? c.toUpperCase() : c.toLowerCase()));
  let i = m.index + m[0].length;
  while (i < headers.length && !/[a-z]/i.test(headers[i])) i++;
  const c = headers[i];
  return headers.slice(0, i) + (c === c.toLowerCase() ? c.toUpperCase() : c.toLowerCase()) + headers.slice(i + 1);
}

export function VerifyClient() {
  const [registry, setRegistry] = useState<Registry | null>(null);
  const [stripped, setStripped] = useState<Stripped | null>(null);
  const [headers, setHeaders] = useState("");
  const [tampered, setTampered] = useState(false);
  const [local, setLocal] = useState<Outcome>(null);
  const [chain, setChain] = useState<Outcome>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadRegistry()
      .then(setRegistry)
      .catch((e) => setError(`Could not load the key registry: ${e.message}`));
  }, []);

  const run = async (h: string) => {
    setBusy(true);
    setLocal(null);
    setChain(null);
    const [l, c] = await Promise.allSettled([loadRegistry().then((r) => verify(h, r.lookup)), verifyOnChain(h)]);
    setLocal(l.status === "fulfilled" ? { ok: true, detail: `From ${l.value.from}` } : { ok: false, detail: (l.reason as Error).message });
    setChain(
      c.status === "fulfilled"
        ? c.value.error
          ? { ok: false, detail: c.value.error }
          : { ok: true, detail: `From ${c.value.from} · key ${c.value.key}` }
        : { ok: false, detail: `query failed: ${(c.reason as Error).message}` },
    );
    setBusy(false);
  };

  const load = async (raw: string) => {
    setError(null);
    setTampered(false);
    try {
      // The file can arrive before the registry has loaded; wait for it.
      const reg = registry ?? (await loadRegistry().catch(() => null));
      const s = stripEml(raw, reg?.isKnown ?? (() => false));
      setStripped(s);
      setHeaders(s.headers);
      run(s.headers);
    } catch (e) {
      setStripped(null);
      setError((e as Error).message.replace(/^dkim: /, "Not a signed email: "));
    }
  };

  const known = stripped && registry?.isKnown(stripped.keyId);

  return (
    <div className="space-y-6">
      {!stripped && <HowToDownload />}
      <EmlInput onLoad={load} />
      {error && <Notice kind="error">{error}</Notice>}
      {stripped && (
        <>
          <div className="grid gap-4 md:grid-cols-2">
            <ResultCard title="In your browser (WebCrypto)" outcome={local} busy={busy} />
            <ResultCard title="On chain (r/cachet.VerifyHeaders)" outcome={chain} busy={busy} />
          </div>
          {!known && (
            <Notice kind="warn">
              The key <code>{stripped.keyId}</code> is not in the registry, so both checks stop there.{" "}
              <Link className="underline" href={`/keys?domain=${stripped.sig.domain}&selector=${stripped.sig.selector}`}>
                Propose it
              </Link>
              .
            </Notice>
          )}
          <div className="flex flex-wrap gap-3">
            <Button
              variant={tampered ? "ghost" : "wax"}
              disabled={busy}
              onClick={() => {
                const h = tampered ? stripped.headers : tamper(stripped.headers);
                setTampered(!tampered);
                setHeaders(h);
                run(h);
              }}
            >
              {tampered ? "Restore the original" : "Flip one byte of the Subject"}
            </Button>
          </div>
          <Card className="space-y-3">
            <h2 className="font-serif text-xl font-semibold">The signature</h2>
            <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1 text-sm">
              <dt className="text-ink-soft">Signer (d=)</dt>
              <dd>{stripped.sig.domain}</dd>
              <dt className="text-ink-soft">Selector (s=)</dt>
              <dd>{stripped.sig.selector}</dd>
              <dt className="text-ink-soft">Algorithm</dt>
              <dd>{stripped.sig.algorithm}</dd>
              <dt className="text-ink-soft">Canonicalization</dt>
              <dd>
                {stripped.sig.headerCanon}/{stripped.sig.bodyCanon}
              </dd>
              <dt className="text-ink-soft">Signed headers</dt>
              <dd>{stripped.sig.signedHeaders.join(", ")}</dd>
              <dt className="text-ink-soft">Signed at</dt>
              <dd>{stripped.sig.timestamp ? new Date(stripped.sig.timestamp * 1000).toLocaleString() : "no t= tag"}</dd>
              <dt className="text-ink-soft">Check the key</dt>
              <dd>
                <code className="font-mono text-xs">
                  dig TXT {stripped.sig.selector}._domainkey.{stripped.sig.domain} +short
                </code>
              </dd>
            </dl>
            <p className="text-sm text-ink-soft">
              Checked: {headers.length.toLocaleString()} bytes of signed headers. Removed in your browser: the body and{" "}
              {stripped.droppedCount} unsigned headers.
            </p>
            <pre className="mono-block max-h-80 overflow-auto rounded-xl border border-line bg-paper-2 p-3">{headers.replace(/\r\n/g, "\n")}</pre>
          </Card>
        </>
      )}
    </div>
  );
}

function ResultCard({ title, outcome, busy }: { title: string; outcome: Outcome; busy: boolean }) {
  return (
    <div
      className={`paper-card p-5 ${outcome ? (outcome.ok ? "!border-wax/40 !bg-wax/[.06]" : "!border-red-400/40 !bg-red-500/[.08]") : ""}`}
    >
      <p className="text-sm text-ink-soft">{title}</p>
      <p className="mt-1 font-serif text-2xl font-semibold">
        {busy || !outcome ? (
          <span className="inline-flex items-center gap-2 text-ink-soft">
            <Spinner /> checking…
          </span>
        ) : outcome.ok ? (
          <span className="inline-flex items-center gap-2">
            <SealCheckIcon size={26} /> valid
          </span>
        ) : (
          <span className="inline-flex items-center gap-2">
            <SealCrossIcon size={26} /> rejected
          </span>
        )}
      </p>
      {outcome && !busy && <p className="mt-1 break-words text-sm">{outcome.detail}</p>}
    </div>
  );
}
