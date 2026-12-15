"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { EmlInput } from "@/components/EmlInput";
import { SealCheckIcon, SealCrossIcon } from "@/components/Icons";
import { Seal } from "@/components/Seal";
import { Button, Card, CopyButton, Notice, Spinner } from "@/components/ui";
import { useWallet } from "@/components/wallet";
import { call } from "@/lib/adena";
import { config, pkgUrl } from "@/lib/config";
import { bodyOf, stripEml } from "@/lib/eml";
import { checkRelease, describe, getEscrow, prepareBody, type Escrow } from "@/lib/escrow";
import { formatGnot } from "@/lib/gno";
import { useNow } from "@/lib/hooks";
import { loadRegistry } from "@/lib/registry";

const when = (t: number) => new Date(t * 1000).toLocaleString();

type Candidate = { headers: string; body: string; at: number; keyId: string; from: string; subject: string; bytes: number };

export function EscrowView({ id }: { id: number }) {
  const { address, connect, refresh } = useWallet();
  const now = useNow();
  const [e, setE] = useState<Escrow | null | undefined>(undefined);
  const [unreachable, setUnreachable] = useState(false);
  const [tick, setTick] = useState(0);
  const [cand, setCand] = useState<Candidate | null>(null);
  const [verdict, setVerdict] = useState<string | null>(null); // "" = would release
  const [checking, setChecking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const validId = Number.isFinite(id) && id >= 1;
  useEffect(() => {
    if (!validId) return;
    let live = true;
    getEscrow(id)
      .then((x) => {
        if (!live) return;
        setE(x);
        setUnreachable(false);
      })
      .catch(() => live && setUnreachable(true)); // the RPC failed: not the same as "doesn't exist"
    return () => {
      live = false;
    };
  }, [id, tick, validId]);

  const load = useCallback(
    async (raw: string) => {
      setError(null);
      setVerdict(null);
      setCand(null);
      setChecking(true);
      try {
        const reg = await loadRegistry();
        const s = stripEml(raw, reg.isKnown);
        if (!reg.isKnown(s.keyId)) throw new Error(`This email is signed by ${s.keyId}, which is not in Cachet's key registry yet.`);
        const ex = e ?? (await getEscrow(id));
        const { body, at } = prepareBody(bodyOf(raw), s.sig.bodyCanon, ex?.cond.body ?? "");
        const c = { headers: s.headers, body, at, keyId: s.keyId, from: s.from, subject: s.subject, bytes: 0 };
        c.bytes = new TextEncoder().encode(c.headers + c.body).length;
        setCand(c);
        setVerdict(await checkRelease(id, c.headers, c.body, c.at));
      } catch (err) {
        setError((err as Error).message.replace(/^dkim: /, "DKIM check failed: "));
      } finally {
        setChecking(false);
      }
    },
    [id, e],
  );

  const run = async (f: () => Promise<unknown>) => {
    setError(null);
    setBusy(true);
    try {
      if (!address && !(await connect())) throw new Error("Connect Adena first.");
      await f();
      setTick((x) => x + 1);
      refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (!validId) return <Notice kind="error">That isn&apos;t an escrow number.</Notice>;
  if (e === undefined && unreachable)
    return <Notice kind="error">Couldn&apos;t reach the Gno.land RPC to load escrow #{id}. Check your connection and reload.</Notice>;
  if (e === undefined) return <p className="text-ink-soft">Opening the escrow…</p>;
  if (e === null) return <Notice kind="error">Escrow #{id} doesn&apos;t exist.</Notice>;

  const open = e.status === "open";
  const refundable = open && now > 0 && now >= e.deadline;
  const github = e.cond.domain === "github.com";

  return (
    <div className="space-y-8">
      <Card className="grid items-center gap-8 md:grid-cols-[auto_minmax(0,1fr)]">
        <Seal label={open ? "OPEN" : e.status === "released" ? "PAID" : "REFUND"} tier={open ? "wax" : e.status === "released" ? "seeded" : "none"} size={150} className="mx-auto" />
        <div className="min-w-0 space-y-3">
          <p className="font-mono text-[11px] tracking-[0.16em] text-wax uppercase">Escrow #{e.id}</p>
          <h1 className="font-serif text-3xl break-words font-semibold tracking-tight sm:text-5xl">{e.title || "Untitled escrow"}</h1>
          <p className="text-2xl">
            <b>{formatGnot(e.amount)}</b>{" "}
            <span className="text-ink-soft">
              {e.status === "open" ? "locked" : e.status === "released" ? "released" : "refunded"}
            </span>
          </p>
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-sm">
            <dt className="text-ink-soft">Pays</dt>
            <dd className="truncate font-mono text-xs leading-5">
              <Link className="underline" href={`/id/${e.payee}`}>
                {e.payee}
              </Link>
            </dd>
            <dt className="text-ink-soft">Funded by</dt>
            <dd className="truncate font-mono text-xs leading-5">
              <Link className="underline" href={`/id/${e.funder}`}>
                {e.funder}
              </Link>
            </dd>
            <dt className="text-ink-soft">Created</dt>
            <dd>{when(e.createdAt)}</dd>
            <dt className="text-ink-soft">Refundable after</dt>
            <dd>{when(e.deadline)}</dd>
          </dl>
        </div>
      </Card>

      <div className="grid gap-8 lg:grid-cols-[1fr_1.4fr] [&>*]:min-w-0">
        <Card className="space-y-3">
          <h2 className="font-serif text-xl font-semibold">Released by an email that is</h2>
          <ul className="space-y-2 text-sm">
            {describe(e.cond).map((s) => (
              <li key={s} className="flex items-start gap-2">
                <SealCheckIcon size={18} className="mt-0.5 shrink-0" /> <span className="min-w-0 [overflow-wrap:anywhere]">{s}</span>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap gap-3 pt-2 text-xs">
            <CopyButton text={typeof window !== "undefined" ? window.location.href : ""} label="Copy link" />
            <a className="self-center underline" href={`${pkgUrl(config.escrowPkg)}:${e.id}`}>
              View on gnoweb
            </a>
          </div>
        </Card>

        {e.status === "released" && e.proof ? (
          <Card className="space-y-3">
            <div className="flex items-center gap-3">
              <SealCheckIcon size={32} />
              <h2 className="font-serif text-2xl font-semibold">Paid out</h2>
            </div>
            <p className="text-ink-soft">
              On {when(e.settledAt)}, {formatGnot(e.amount)} went to the payee after an email from <b className="text-ink">{e.proof.from}</b>{" "}
              signed {when(e.proof.signedAt)} with key <code className="font-mono text-sm">{e.proof.key}</code>.
            </p>
            {e.proof.subject && <p className="text-sm">Subject: “{e.proof.subject}”</p>}
            <p className="text-xs text-ink-soft">Submitted by {e.proof.submitter}.</p>
          </Card>
        ) : e.status === "refunded" ? (
          <Card>
            <p className="text-ink-soft">No matching email arrived before the deadline; the funder took the GNOT back on {when(e.settledAt)}.</p>
          </Card>
        ) : (
          <Card className="space-y-4">
            <h2 className="font-serif text-2xl font-semibold">Release it</h2>
            <p className="text-sm text-ink-soft">
              {github ? (
                <>
                  When the pull request is merged, GitHub emails everyone watching the repository. Open that notification, choose{" "}
                  <b>Show original</b> (Gmail) or <b>Download message</b>, and drop the <code>.eml</code> here. Anyone can submit it; the GNOT
                  goes to the payee.
                </>
              ) : (
                <>Drop the email as an .eml file. Anyone can submit it; the GNOT goes to the payee.</>
              )}
            </p>
            <EmlInput onLoad={(raw) => load(raw)} note="Checked in your browser first. Releasing publishes the signed headers and the body." />
            {checking && (
              <p className="text-sm text-ink-soft">
                <Spinner /> Checking it with the realm…
              </p>
            )}
            {cand && verdict !== null && (
              <div className="space-y-2 text-sm">
                <p className="flex items-center gap-2">
                  <SealCheckIcon size={18} /> Signed by <code>{cand.keyId}</code>, from {cand.from}
                </p>
                {cand.subject && <p className="text-ink-soft">Subject: “{cand.subject}”</p>}
                {verdict === "" ? (
                  <Notice kind="ok">This email meets every condition. Releasing publishes its signed headers and body ({Math.ceil(cand.bytes / 1024)} KB) on chain.</Notice>
                ) : (
                  <Notice kind="error">
                    <span className="flex items-start gap-2">
                      <SealCrossIcon size={18} className="mt-0.5 shrink-0" /> {verdict}
                    </span>
                  </Notice>
                )}
              </div>
            )}
            {github && (
              <p className="text-xs text-ink-soft">
                GitHub&apos;s notification body includes an unsubscribe link for the inbox that received it. Releasing makes it public, so
                whoever submits may want to unwatch the thread afterwards.
              </p>
            )}
            <Button
              disabled={busy || verdict !== "" || !cand}
              onClick={() => run(() => call({ func: "Release", args: [String(e.id), cand!.headers, cand!.body, String(cand!.at)], pkg: config.escrowPkg }))}
            >
              {busy ? <Spinner /> : null} Release {formatGnot(e.amount)} to the payee
            </Button>
          </Card>
        )}
      </div>

      {open && address === e.funder && (
        <Card className="flex flex-wrap items-center justify-between gap-4">
          <p className="text-sm text-ink-soft">
            {refundable ? "The deadline has passed. You can take the GNOT back." : `You funded this escrow. If nothing releases it, you can take it back after ${when(e.deadline)}.`}
          </p>
          <Button variant="ghost" disabled={!refundable || busy} onClick={() => run(() => call({ func: "Refund", args: [String(e.id)], pkg: config.escrowPkg }))}>
            Refund to me
          </Button>
        </Card>
      )}
      {error && <Notice kind="error">{error}</Notice>}
    </div>
  );
}
