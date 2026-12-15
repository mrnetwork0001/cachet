"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ProofFlow, type Proof } from "@/components/ProofFlow";
import { Seal } from "@/components/Seal";
import { Card, Notice } from "@/components/ui";
import { useWallet } from "@/components/wallet";
import { call } from "@/lib/adena";
import { dropCommitment } from "@/lib/commitment";
import { formatGnot, getDrop, type Drop } from "@/lib/gno";
import { realmUrl } from "@/lib/config";
import { useHash, useNow } from "@/lib/hooks";

export function ClaimClient({ id }: { id: number }) {
  const { refresh } = useWallet();
  const [drop, setDrop] = useState<Drop | null | undefined>(undefined);
  const salt = useHash();
  const now = useNow();
  const [err, setErr] = useState<string | null>(null);
  const [claimed, setClaimed] = useState(false);

  useEffect(() => {
    if (!Number.isFinite(id) || id < 1) return;
    getDrop(id)
      .then(setDrop)
      .catch((e) => setErr(e.message));
  }, [id]);

  const check = useCallback(
    async (p: Proof) => {
      if (!drop) return "Drop not loaded.";
      const c = await dropCommitment(p.result.from, salt);
      return c === drop.commitment
        ? null
        : `This email is from ${p.result.from}, but drop #${id} was sent to a different address (or the link is incomplete). Use the inbox the link was sent to.`;
    },
    [drop, salt, id],
  );

  const submit = useCallback(
    async (p: Proof) => {
      await call({ func: "ClaimDrop", args: [String(id), salt, p.stripped.headers] });
      setClaimed(true);
      refresh();
      getDrop(id).then(setDrop).catch(() => {});
    },
    [id, salt, refresh],
  );

  if (err) return <Notice kind="error">Could not read the chain: {err}</Notice>;
  if (!Number.isFinite(id) || id < 1) return <Notice kind="error">That isn&apos;t a drop number.</Notice>;
  if (drop === undefined) return <p className="text-ink-soft">Opening the envelope…</p>;
  if (drop === null) return <Notice kind="error">Drop #{id} doesn&apos;t exist.</Notice>;

  const expired = now > 0 && now > drop.expiresAt;
  const saltOk = /^[0-9a-f]{32}$/.test(salt);

  return (
    <div className="grid gap-10 md:grid-cols-[1fr_1.5fr]">
      <aside className="space-y-4">
        <Card className="text-center">
          <Envelope open={drop.status === "claimed"} amount={formatGnot(drop.amount)} />
          {drop.memo && <p className="mt-4 font-serif text-lg italic">“{drop.memo}”</p>}
          <dl className="mt-4 grid grid-cols-2 gap-y-1 text-left text-sm">
            <dt className="text-ink-soft">Drop</dt>
            <dd>#{drop.id}</dd>
            <dt className="text-ink-soft">Status</dt>
            <dd className="font-medium">{drop.status}</dd>
            <dt className="text-ink-soft">Claim before</dt>
            <dd>{new Date(drop.expiresAt * 1000).toLocaleDateString()}</dd>
          </dl>
        </Card>
        <p className="text-sm text-ink-soft">
          Someone sent GNOT to your email address. Prove the inbox is yours by sending one email from it, and it lands in your wallet. Your
          address was never put on chain, only a salted hash of it.{" "}
          <a className="underline" href={realmUrl(`drop/${drop.id}`)}>
            See it on chain
          </a>
          .
        </p>
      </aside>
      <section>
        <h1 className="mb-6 font-serif text-4xl font-semibold tracking-tight sm:text-5xl">Claim {formatGnot(drop.amount)}</h1>
        {drop.status === "claimed" && !claimed ? (
          <Notice kind="ok">Already claimed via @{drop.domain}.</Notice>
        ) : drop.status === "refunded" ? (
          <Notice kind="warn">This drop expired and went back to the sender.</Notice>
        ) : expired ? (
          <Notice kind="warn">This drop has expired. The sender can take it back.</Notice>
        ) : !saltOk ? (
          <Notice kind="error">
            The link is incomplete: the part after <code>#</code> is missing or damaged. Ask the sender to copy the whole link.
          </Notice>
        ) : (
          <ProofFlow
            emailHint={<>Send it from the address this drop was sent to.</>}
            actionLabel={`Claim ${formatGnot(drop.amount)}`}
            check={check}
            submit={submit}
            done={
              <Card className="space-y-4 text-center">
                <Seal label="C" size={150} className="seal-press mx-auto" />
                <h2 className="font-serif text-3xl font-semibold tracking-tight">{formatGnot(drop.amount)} is yours</h2>
                <p className="text-ink-soft">It&apos;s in your wallet now.</p>
                <Link href="/badge" className="inline-block rounded-xl bg-ink px-5 py-2.5 font-medium text-paper">
                  Turn the same email into a domain badge →
                </Link>
              </Card>
            }
          />
        )}
      </section>
    </div>
  );
}

function Envelope({ open, amount }: { open: boolean; amount: string }) {
  return (
    <svg viewBox="0 -24 320 254" className="mx-auto w-full max-w-xs" role="img" aria-label="envelope">
      <rect x="20" y="40" width="280" height="170" rx="6" fill="#FBF4E8" stroke="#C8B79E" strokeWidth="2" />
      <path d="M20 210 L130 120 M300 210 L190 120" stroke="#DCCBB0" strokeWidth="2" />
      {open ? (
        <path d="M20 40 L160 -20 L300 40" fill="#EFE2CC" stroke="#C8B79E" strokeWidth="2" />
      ) : (
        <>
          <path d="M20 40 L160 125 L300 40" fill="#F4E9D8" stroke="#C8B79E" strokeWidth="2" />
          <circle cx="160" cy="122" r="24" fill="#9B1C1C" stroke="#5E0E0E" strokeWidth="2" />
          <circle cx="160" cy="122" r="16" fill="none" stroke="#D9534F" strokeWidth="1.5" />
          <text x="160" y="128" textAnchor="middle" fontFamily="Georgia,serif" fontWeight="bold" fontSize="16" fill="#FFF8EE">
            C
          </text>
        </>
      )}
      <text x="160" y="190" textAnchor="middle" fontFamily="Georgia,serif" fontSize="20" fill="#5B4636">
        {amount}
      </text>
    </svg>
  );
}
