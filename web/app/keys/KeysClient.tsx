"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Button, Card, CopyButton, Field, Notice, Spinner, inputCls } from "@/components/ui";
import { call } from "@/lib/adena";
import { parseKeyRecord } from "@/lib/dkim";
import { getKeys, type KeyInfo } from "@/lib/gno";
import { loadRegistry } from "@/lib/registry";
import { UGNOT } from "@/lib/config";
import { useNow } from "@/lib/hooks";

const WINDOW = 24 * 3600;

/** Looks a DKIM key up over DNS-over-HTTPS. The realm doesn't trust this: it's a convenience. */
async function lookupTXT(domain: string, selector: string): Promise<string> {
  const name = `${selector}._domainkey.${domain}`;
  const r = await fetch(`https://dns.google/resolve?name=${encodeURIComponent(name)}&type=TXT`);
  const j = await r.json();
  const txt = (j.Answer ?? [])
    .filter((a: { type: number }) => a.type === 16)
    .map((a: { data: string }) => a.data.replace(/^"|"$/g, "").replace(/"\s*"/g, ""))
    .find((d: string) => /p=/.test(d));
  if (!txt) throw new Error(`No DKIM TXT record at ${name}`);
  return txt;
}

export function KeysClient() {
  const params = useSearchParams();
  const [keys, setKeys] = useState<KeyInfo[] | null>(null);
  const now = useNow();
  const [domain, setDomain] = useState(params.get("domain") ?? "");
  const [selector, setSelector] = useState(params.get("selector") ?? "");
  const [txt, setTxt] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  const load = useCallback(() => {
    getKeys()
      .then(setKeys)
      .catch((e) => setMsg({ kind: "error", text: e.message }));
  }, []);
  useEffect(load, [load]);

  const act = async (label: string, f: () => Promise<unknown>, ok: string) => {
    setBusy(label);
    setMsg(null);
    try {
      await f();
      setMsg({ kind: "ok", text: ok });
      await loadRegistry(true);
      load();
    } catch (e) {
      setMsg({ kind: "error", text: (e as Error).message });
    } finally {
      setBusy(null);
    }
  };

  let parsed: string | null = null;
  if (txt) {
    try {
      const k = parseKeyRecord(txt);
      parsed = k.revoked ? "revoked (empty p=)" : `${k.keyType}-${k.bits}`;
    } catch (e) {
      parsed = `invalid: ${(e as Error).message}`;
    }
  }


  return (
    <div className="space-y-8">
      {/* On phones the table keeps its columns and scrolls sideways instead of squeezing them. */}
      <div className="-mx-5 overflow-x-auto px-5 sm:mx-0 sm:px-0">
        <table className="w-full min-w-[680px] text-left text-sm whitespace-nowrap [&_td]:pr-4 [&_th]:pr-4">
          <thead className="text-ink-soft">
            <tr>
              <th className="py-2">Key</th>
              <th>Tier</th>
              <th>Status</th>
              <th>Type</th>
              <th>Uses</th>
              <th>Check it yourself</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {keys === null && (
              <tr>
                <td className="py-3 text-ink-soft" colSpan={7}>
                  Loading…
                </td>
              </tr>
            )}
            {keys?.map((k) => {
              const dig = `dig TXT ${k.selector}._domainkey.${k.domain} +short`;
              const id = `${k.domain}/${k.selector}`;
              return (
                <tr key={id} className="border-t border-line align-middle">
                  <td className="py-2 font-mono">{id}</td>
                  <td>
                    <TierDot tier={k.tier} /> {k.tier}
                  </td>
                  <td>{k.status}</td>
                  <td>
                    {k.type}-{k.bits}
                  </td>
                  <td>{k.uses}</td>
                  <td>
                    <span className="inline-flex items-center gap-2">
                      <code className="hidden font-mono text-xs lg:inline">{dig}</code>
                      <CopyButton text={dig} label="dig" />
                    </span>
                  </td>
                  <td className="space-x-2 text-right whitespace-nowrap">
                    {k.status === "pending" && now > 0 && now > k.proposedAt + WINDOW && (
                      <button
                        className="rounded-lg border border-line bg-paper-2 px-3 py-1.5"
                        onClick={() => act(id, () => call({ func: "ActivateKey", args: [k.domain, k.selector] }), `${id} is active.`)}
                      >
                        Activate
                      </button>
                    )}
                    {k.status === "pending" && (
                      <button
                        className="rounded-lg border border-red-400/40 bg-paper-2 px-3 py-1.5 text-red-300 hover:bg-red-500/10"
                        onClick={() =>
                          act(id, () => call({ func: "DisputeKey", args: [k.domain, k.selector], send: UGNOT }), `Dispute filed for ${id}.`)
                        }
                      >
                        Dispute (1 GNOT)
                      </button>
                    )}
                    {busy === id && <Spinner />}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <Card className="space-y-4">
        <h2 className="font-serif text-2xl font-semibold">Propose a provider key</h2>
        <p className="text-sm text-ink-soft">
          Find the selector in any email from that provider: it&apos;s the <code>s=</code> of its DKIM-Signature (the{" "}
          <a className="underline" href="/verify">
            Verify
          </a>{" "}
          page shows it).
        </p>
        <div className="grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <Field label="Domain (d=)">
            <input className={inputCls} placeholder="mit.edu" value={domain} onChange={(e) => setDomain(e.target.value.trim().toLowerCase())} />
          </Field>
          <Field label="Selector (s=)">
            <input className={inputCls} placeholder="selector1" value={selector} onChange={(e) => setSelector(e.target.value.trim())} />
          </Field>
          <Button
            variant="ghost"
            disabled={!domain || !selector || busy === "dns"}
            onClick={async () => {
              setBusy("dns");
              setMsg(null);
              try {
                setTxt(await lookupTXT(domain, selector));
              } catch (e) {
                setMsg({ kind: "error", text: (e as Error).message });
              } finally {
                setBusy(null);
              }
            }}
          >
            {busy === "dns" ? <Spinner /> : null} Fetch from DNS
          </Button>
        </div>
        <Field label="TXT record" hint={parsed ? `Parsed as ${parsed}` : "v=DKIM1; k=rsa; p=…"}>
          <textarea className={`${inputCls} mono-block`} rows={4} value={txt} onChange={(e) => setTxt(e.target.value)} />
        </Field>
        <Button
          disabled={!domain || !selector || !txt || !!parsed?.startsWith("invalid") || busy === "propose"}
          onClick={() =>
            act(
              "propose",
              () => call({ func: "ProposeKey", args: [domain, selector, txt], send: UGNOT }),
              `Proposed ${domain}/${selector}. Anyone can activate it in 24 hours if nobody disputes it.`,
            )
          }
        >
          {busy === "propose" ? <Spinner /> : null} Propose with a 1 GNOT bond
        </Button>
      </Card>
      {msg && <Notice kind={msg.kind}>{msg.text}</Notice>}
    </div>
  );
}

function TierDot({ tier }: { tier: string }) {
  const c = { dnssec: "bg-gold", seeded: "bg-bronze", witnessed: "bg-silver" }[tier] ?? "bg-line";
  return <span className={`mr-1 inline-block h-2.5 w-2.5 rounded-full ${c}`} />;
}
