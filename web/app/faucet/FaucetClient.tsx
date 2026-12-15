"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Button, Card, Field, Notice, Spinner, inputCls } from "@/components/ui";
import { useWallet } from "@/components/wallet";
import { call, cleanError } from "@/lib/adena";
import { UGNOT, config, pkgUrl } from "@/lib/config";
import { FAUCET_AMOUNT, FAUCET_SUFFIXES, getFaucet, isEligible, type FaucetState } from "@/lib/faucet";
import { formatGnot, getBadge, type Badge } from "@/lib/gno";

type Me = { addr: string; badge: Badge | null; eligible: boolean };

const isUni = (domain: string) => FAUCET_SUFFIXES.some((s) => domain.endsWith(s));

export function FaucetClient() {
  const { address, connect, connecting, refresh } = useWallet();
  const [faucet, setFaucet] = useState<FaucetState | null>(null);
  const [faucetErr, setFaucetErr] = useState(false);
  const [me, setMe] = useState<Me | null>(null);
  const [busy, setBusy] = useState<"claim" | "donate" | null>(null);
  const [msg, setMsg] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [gift, setGift] = useState("1");

  const loadFaucet = useCallback(() => {
    getFaucet().then(
      (f) => {
        setFaucet(f);
        setFaucetErr(false);
      },
      () => setFaucetErr(true),
    );
  }, []);
  useEffect(loadFaucet, [loadFaucet]);

  const loadMe = useCallback(() => {
    if (!address) return;
    Promise.all([getBadge(address).catch(() => null), isEligible(address).catch(() => false)]).then(([badge, eligible]) =>
      setMe({ addr: address, badge, eligible }),
    );
  }, [address]);
  useEffect(loadMe, [loadMe]);

  // Ignore a lookup for a wallet that is no longer connected.
  const mine = me && me.addr === address ? me : null;
  const empty = faucet !== null && faucet.balance < FAUCET_AMOUNT;

  async function run(kind: "claim" | "donate", f: () => Promise<unknown>, ok: string) {
    setBusy(kind);
    setMsg(null);
    try {
      await f();
      setMsg({ kind: "ok", text: ok });
      loadFaucet();
      loadMe();
      refresh();
    } catch (e) {
      setMsg({ kind: "error", text: cleanError((e as Error).message) });
    } finally {
      setBusy(null);
    }
  }

  const giftUgnot = Math.round(Number(gift) * UGNOT);
  const giftOk = Number.isFinite(giftUgnot) && giftUgnot >= 10_000;

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[1.25fr_1fr]">
      <Card className="min-w-0 space-y-6">
        <h2 className="font-serif text-2xl font-semibold tracking-tight">Claim</h2>
        <ol className="space-y-5">
          <Check n="01" done={!!address} title="Connect a wallet">
            {address ? (
              <code className="font-mono text-sm break-all text-ink-soft">{address}</code>
            ) : (
              <Button variant="ink" onClick={connect} disabled={connecting}>
                {connecting ? <Spinner /> : null} Connect Adena
              </Button>
            )}
          </Check>

          <Check n="02" done={!!mine?.eligible} title="Hold a university badge">
            {!address ? (
              <p className="text-sm text-ink-soft">The faucet accepts badges for {FAUCET_SUFFIXES.join(", ")} domains.</p>
            ) : !mine ? (
              <p className="flex items-center gap-2 text-sm text-ink-soft">
                <Spinner /> Reading your badge…
              </p>
            ) : mine.eligible ? (
              <p className="text-sm text-ink-soft">
                Verified <b className="text-ink">@{mine.badge?.domain}</b> ({mine.badge?.tier}).
              </p>
            ) : !mine.badge ? (
              <p className="text-sm text-ink-soft">
                This wallet has no badge yet.{" "}
                <Link href="/badge" className="text-ink underline underline-offset-4">
                  Get one with your university email
                </Link>
                , then come back.
              </p>
            ) : !isUni(mine.badge.domain) ? (
              <p className="text-sm text-ink-soft">
                Your badge is for <b className="text-ink">@{mine.badge.domain}</b>. The faucet only accepts {FAUCET_SUFFIXES.join(", ")}{" "}
                domains.{" "}
                <Link href="/badge" className="text-ink underline underline-offset-4">
                  Prove a university address
                </Link>{" "}
                instead.
              </p>
            ) : (
              <p className="text-sm text-ink-soft">
                Your <b className="text-ink">@{mine.badge.domain}</b> badge was proven with a {mine.badge.tier} key. The faucet only trusts keys
                taken from DNS, so ask for your university&apos;s key to be seeded.
              </p>
            )}
          </Check>

          <Check n="03" done={false} title={`Receive ${formatGnot(FAUCET_AMOUNT)}`}>
            <div className="flex flex-wrap items-center gap-3">
              <Button
                onClick={() => run("claim", () => call({ func: "Claim", args: [], pkg: config.faucetPkg }), `${formatGnot(FAUCET_AMOUNT)} is in your wallet.`)}
                disabled={!mine?.eligible || empty || busy !== null}
              >
                {busy === "claim" ? <Spinner /> : null} Claim {formatGnot(FAUCET_AMOUNT)}
              </Button>
              <span className="text-sm text-ink-soft">{empty ? "The faucet is empty right now." : "Once a week per email address."}</span>
            </div>
          </Check>
        </ol>
        {msg && <Notice kind={msg.kind}>{msg.text}</Notice>}
      </Card>

      <div className="min-w-0 space-y-6">
        <Card>
          <div className="flex items-baseline justify-between">
            <h2 className="font-mono text-[11px] tracking-[0.16em] text-ink-soft uppercase">Faucet</h2>
            <a href={pkgUrl(config.faucetPkg)} className="font-mono text-xs text-ink-soft hover:text-ink">
              view realm
            </a>
          </div>
          {faucetErr ? (
            <p className="mt-4 text-sm text-ink-soft">Couldn&apos;t reach the Gno.land RPC. Try again in a moment.</p>
          ) : (
            <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-5">
              {(
                [
                  ["Balance", faucet && formatGnot(faucet.balance)],
                  ["Claims", faucet && String(faucet.claims)],
                  ["Paid out", faucet && formatGnot(faucet.paid)],
                  ["Donated", faucet && formatGnot(faucet.donated)],
                ] as const
              ).map(([k, v]) => (
                <div key={k}>
                  <dt className="text-xs text-ink-soft">{k}</dt>
                  <dd className="mt-1 font-mono text-2xl tracking-tight">{v ?? "…"}</dd>
                </div>
              ))}
            </dl>
          )}
        </Card>

        <Card className="space-y-4">
          <h2 className="font-serif text-xl font-semibold tracking-tight">Top it up</h2>
          <p className="text-sm text-ink-soft">Anyone can refill the faucet. Every GNOT you send goes to a verified student.</p>
          <div className="flex items-end gap-3">
            <div className="flex-1">
              <Field label="Amount (GNOT)">
                <input className={inputCls} inputMode="decimal" value={gift} onChange={(e) => setGift(e.target.value)} />
              </Field>
            </div>
            <Button
              variant="ghost"
              disabled={!giftOk || busy !== null}
              onClick={() =>
                run(
                  "donate",
                  async () => {
                    if (!address) await connect();
                    return call({ func: "Donate", args: [], send: giftUgnot, pkg: config.faucetPkg });
                  },
                  `Thank you: ${formatGnot(giftUgnot)} added to the faucet.`,
                )
              }
            >
              {busy === "donate" ? <Spinner /> : null} Donate
            </Button>
          </div>
        </Card>

        <div className="overflow-hidden rounded-xl border border-line bg-paper-2">
          <p className="border-b border-line px-4 py-2.5 font-mono text-xs text-ink-soft">edufaucet.gno</p>
          <pre className="overflow-x-auto p-4 font-mono text-[12px] leading-relaxed">{`func Claim(cur realm) {
    caller := cur.Previous().Address()
    if !Eligible(caller) {   // a .edu badge, key from DNS
        panic("get a Cachet badge for your university email first")
    }
    // once a week, then 1 GNOT to caller
}`}</pre>
          <p className="border-t border-line px-4 py-3 text-sm text-ink-soft">
            Your realm can do the same.{" "}
            <Link href="/integrate" className="text-ink underline underline-offset-4">
              Integration guide
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}

function Check({ n, done, title, children }: { n: string; done: boolean; title: string; children: React.ReactNode }) {
  return (
    <li className="grid grid-cols-[2.25rem_1fr] gap-x-3">
      <span className={`font-mono text-sm leading-7 ${done ? "text-wax" : "text-ink-soft"}`}>{n}</span>
      <div className="space-y-2">
        <h3 className={`text-lg leading-7 font-semibold ${done ? "text-ink" : ""}`}>{title}</h3>
        {children}
      </div>
    </li>
  );
}
