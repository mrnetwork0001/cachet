"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ProofFlow, type Proof } from "@/components/ProofFlow";
import { Seal } from "@/components/Seal";
import { Button, Card, Notice } from "@/components/ui";
import { useWallet } from "@/components/wallet";
import { call } from "@/lib/adena";
import { getBadge, type Badge } from "@/lib/gno";
import { loadRegistry } from "@/lib/registry";
import { config, realmUrl } from "@/lib/config";

const MAX_AGE = 30 * 86400;

export function BadgeClient() {
  const { address } = useWallet();
  // Keyed by address so a stale or unloaded lookup never flashes the claim form.
  const [loaded, setLoaded] = useState<{ addr: string; badge: Badge | null } | null>(null);
  const badge = address && loaded?.addr === address ? loaded.badge : null;
  const loading = !!address && loaded?.addr !== address;
  const [again, setAgain] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(() => {
    if (address)
      getBadge(address)
        .then((b) => setLoaded({ addr: address, badge: b }))
        .catch(() => setLoaded({ addr: address, badge: null }));
  }, [address]);
  useEffect(load, [load]);

  const check = useCallback(async (p: Proof) => {
    const t = p.result.sig.timestamp;
    const now = Date.now() / 1000;
    if (t && now - t > MAX_AGE) return "This email is more than 30 days old. Send yourself a fresh one.";
    if (t && t > now + 86400) return "This email's timestamp is in the future.";
    return null;
  }, []);

  const submit = useCallback(
    async (p: Proof) => {
      await call({ func: "ClaimBadge", args: [p.stripped.headers] });
      await loadRegistry(true);
      setAgain(false);
      load();
    },
    [load],
  );

  const shareText = badge
    ? `I verified @${badge.domain} on Gno.land with Cachet: DKIM checked inside GnoVM, no oracle.`
    : "";

  return (
    <div className="space-y-8">
      <header>
        <h1 className="font-serif text-4xl font-semibold tracking-tight sm:text-5xl">Get a domain badge</h1>
        <p className="mt-2 max-w-2xl text-ink-soft">
          Prove you can send mail from <code className="font-mono">@yourcompany.com</code> or <code className="font-mono">@yourschool.edu</code>.
          Any realm can then check it with <code className="font-mono">cachet.HasDomain(addr, &quot;mit.edu&quot;)</code>. The badge
          stores the domain and a one-way hash of the mailbox, never the address; the address appears once, in the claim transaction.
        </p>
      </header>

      {loading ? (
        <p className="text-ink-soft">Looking up your badge…</p>
      ) : badge && !again ? (
        <Card className="grid items-center gap-8 md:grid-cols-[auto_1fr]">
          <Seal label={`@${badge.domain}`} tier={badge.tier} size={220} className="seal-press mx-auto" />
          <div className="space-y-3">
            <h2 className="font-serif text-3xl font-semibold tracking-tight">Verified @{badge.domain}</h2>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
              <dt className="text-ink-soft">Key</dt>
              <dd>
                <code>{badge.key}</code> ({badge.tier})
              </dd>
              <dt className="text-ink-soft">Claimed</dt>
              <dd>{new Date(badge.claimedAt * 1000).toLocaleString()}</dd>
            </dl>
            <div className="flex flex-wrap gap-3 pt-2">
              <a
                className="rounded-xl bg-ink px-4 py-2 text-sm font-medium text-paper"
                href={`https://x.com/intent/post?text=${encodeURIComponent(shareText)}&url=${encodeURIComponent(`${config.site}/id/${badge.addr}`)}`}
                target="_blank"
                rel="noreferrer"
              >
                Share on X
              </a>
              <Link className="rounded-xl border border-line bg-paper-2 px-4 py-2 text-sm" href={`/id/${badge.addr}`}>
                Public page and embed
              </Link>
              <a className="rounded-xl border border-line bg-paper-2 px-4 py-2 text-sm" href={realmUrl(`badge/${badge.addr}`)}>
                View on chain
              </a>
              <Button variant="ghost" className="!px-4 !py-2 text-sm" onClick={() => setAgain(true)}>
                Use another email
              </Button>
              <Button
                variant="ghost"
                className="!px-4 !py-2 text-sm"
                onClick={async () => {
                  setMsg(null);
                  try {
                    await call({ func: "RevokeBadge", args: [] });
                    setLoaded({ addr: address!, badge: null });
                  } catch (e) {
                    setMsg((e as Error).message);
                  }
                }}
              >
                Remove badge
              </Button>
            </div>
            {msg && <Notice kind="error">{msg}</Notice>}
          </div>
        </Card>
      ) : (
        <div className="grid gap-10 md:grid-cols-[1.6fr_1fr]">
          <ProofFlow
            emailHint={<>Send it from the mailbox whose domain you want on your badge, within the last 30 days.</>}
            actionLabel="Claim badge"
            check={check}
            submit={submit}
          />
          <aside className="space-y-4 text-sm text-ink-soft">
            <Seal label="@your.edu" tier="seeded" size={200} className="seal-float mx-auto" />
            <p>
              <b className="text-ink">One mailbox, one badge.</b> Claiming with the same inbox from another address moves the badge.
              <code> +tags</code> and Gmail dots count as the same inbox.
            </p>
            <p>
              <b className="text-ink">Tiers</b> show how the provider key got into the registry: <b>seeded</b> (copied from public DNS),{" "}
              <b>witnessed</b> (bonded and unchallenged), <b>dnssec</b> (proven, coming).
            </p>
            <p>A gmail.com badge says little; an organisation&apos;s domain says a lot.</p>
          </aside>
        </div>
      )}
    </div>
  );
}
