"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { SealCheckIcon, VaultIcon } from "@/components/Icons";
import { ProofFlow, type Proof } from "@/components/ProofFlow";
import { Button, Card, Field, Notice, Spinner, inputCls } from "@/components/ui";
import { useWallet } from "@/components/wallet";
import { call } from "@/lib/adena";
import { config, pkgUrl } from "@/lib/config";
import { formatGnot } from "@/lib/gno";
import { useHash, useNow } from "@/lib/hooks";
import { MAX_PROOF_AGE, decodeKit, getVault, vaultCommitment, type Vault } from "@/lib/vault";

export function RecoverClient() {
  const hash = useHash();
  const { address, refresh } = useWallet();
  const now = useNow();
  const [typed, setTyped] = useState<string | null>(null);
  const kitText = typed ?? hash;
  const kit = useMemo(() => decodeKit(kitText), [kitText]);
  const [vault, setVault] = useState<Vault | null | undefined>(undefined);
  const [unreachable, setUnreachable] = useState(false);
  const [tick, setTick] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const kitId = kit?.id;
  useEffect(() => {
    if (kitId === undefined) return;
    let live = true;
    getVault(kitId)
      .then((v) => {
        if (!live) return;
        setVault(v);
        setUnreachable(false);
      })
      .catch(() => live && setUnreachable(true)); // the RPC failed: not the same as "doesn't exist"
    return () => {
      live = false;
    };
  }, [kitId, tick]);

  const check = useCallback(
    async (p: Proof) => {
      if (!kit || !vault) return "Load the vault first.";
      const t = p.result.sig.timestamp;
      const nowS = Date.now() / 1000;
      if (!t) return "This email's signature has no timestamp, so its age can't be checked.";
      if (nowS - t > MAX_PROOF_AGE) return "This email is more than 7 days old. Send yourself a fresh one.";
      if ((await vaultCommitment(p.result.from, kit.salt)) !== vault.commitment)
        return `This email is from ${p.result.from}, which isn't the recovery email of vault #${vault.id} (or the kit is wrong).`;
      return null;
    },
    [kit, vault],
  );

  const submit = useCallback(
    async (p: Proof) => {
      if (!kit) return;
      await call({ func: "StartRecovery", args: [String(kit.id), kit.salt, p.stripped.headers], pkg: config.vaultPkg });
      setTick((x) => x + 1);
      refresh();
    },
    [kit, refresh],
  );

  const finish = async () => {
    if (!vault) return;
    setError(null);
    setBusy(true);
    try {
      await call({ func: "FinishRecovery", args: [String(vault.id)], pkg: config.vaultPkg });
      setTick((x) => x + 1);
      refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const r = vault?.recovery;
  const mine = !!(r && address && r.newOwner === address);
  const owned = !!(vault && address && vault.owner === address);

  return (
    <div className="grid gap-10 md:grid-cols-[1fr_1.5fr]">
      <aside className="space-y-4">
        <Card className="space-y-4">
          <Field label="Recovery kit" hint="Looks like cachet-vault:12:0f3a…">
            <input
              className={`${inputCls} font-mono`}
              placeholder="cachet-vault:…"
              value={kitText}
              onChange={(e) => setTyped(e.target.value)}
            />
          </Field>
          {kitText && !kit && <Notice kind="error">That doesn&apos;t look like a recovery kit.</Notice>}
          {kit && vault === undefined && (
            <p className="text-sm text-ink-soft">
              <Spinner /> Loading vault #{kit.id}…
            </p>
          )}
          {kit && vault === null && <Notice kind="error">Vault #{kit.id} doesn&apos;t exist.</Notice>}
          {kit && vault === undefined && unreachable && (
            <Notice kind="error">Couldn&apos;t reach the Gno.land RPC to load vault #{kit.id}. Check your connection and reload.</Notice>
          )}
          {vault && (
            <div className="space-y-3 text-center">
              <VaultIcon size={72} className="mx-auto" />
              <p className="font-serif text-2xl font-semibold">Vault #{vault.id}</p>
              <dl className="grid grid-cols-2 gap-y-1 text-left text-sm">
                <dt className="text-ink-soft">Balance</dt>
                <dd>{formatGnot(vault.balance)}</dd>
                <dt className="text-ink-soft">Owner</dt>
                <dd className="truncate font-mono text-xs leading-5">{vault.owner}</dd>
                <dt className="text-ink-soft">Delay</dt>
                <dd>{days(vault.delay)}</dd>
                <dt className="text-ink-soft">Status</dt>
                <dd>{r ? "recovery pending" : "held"}</dd>
              </dl>
              <a className="text-xs underline" href={`${pkgUrl(config.vaultPkg)}:${vault.id}`}>
                See it on gnoweb
              </a>
            </div>
          )}
        </Card>
      </aside>

      <section className="space-y-6">
        {!vault ? (
          <p className="text-ink-soft">Paste your recovery kit to begin.</p>
        ) : owned ? (
          <Notice kind="ok">
            This wallet already owns vault #{vault.id}. Manage it on the <Link className="underline" href="/vault">vault page</Link>.
          </Notice>
        ) : mine && r ? (
          <Card className="space-y-4">
            <div className="flex items-center gap-3">
              <SealCheckIcon size={32} />
              <h2 className="font-serif text-2xl font-semibold">Recovery in progress</h2>
            </div>
            <p className="text-ink-soft">
              Your email from @{r.domain} was accepted. Vault #{vault.id} ({formatGnot(vault.balance)}) moves to this wallet after{" "}
              <b className="text-ink">{new Date(r.readyAt * 1000).toLocaleString()}</b>, unless the old wallet cancels first.
            </p>
            {now > 0 && now < r.readyAt ? (
              <p className="text-sm text-ink-soft">{countdown(r.readyAt - now)} left. Come back then to finish.</p>
            ) : (
              <Button onClick={finish} disabled={busy}>
                {busy ? <Spinner /> : null} Finish recovery
              </Button>
            )}
            {error && <Notice kind="error">{error}</Notice>}
          </Card>
        ) : (
          <>
            {r && (
              <Notice kind="warn">
                A recovery to another wallet ({r.newOwner.slice(0, 10)}…) is already pending. Starting one from this wallet replaces it
                and restarts the countdown.
              </Notice>
            )}
            <ProofFlow
              emailHint={<>Send it from the vault&apos;s recovery email. It must be less than 7 days old.</>}
              actionLabel={`Start recovery of vault #${vault.id}`}
              check={check}
              submit={submit}
            />
          </>
        )}
      </section>
    </div>
  );
}

function days(s: number): string {
  const d = s / 86400;
  return `${d} day${d === 1 ? "" : "s"}`;
}

function countdown(s: number): string {
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  return d > 0 ? `${d} d ${h} h` : h > 0 ? `${h} h ${m} min` : `${m} min`;
}
