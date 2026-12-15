"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { VaultIcon } from "@/components/Icons";
import { Seal } from "@/components/Seal";
import { Button, Card, CopyButton, Field, Notice, Spinner, inputCls } from "@/components/ui";
import { useWallet } from "@/components/wallet";
import { call } from "@/lib/adena";
import { isEmail, newSalt, normEmail } from "@/lib/commitment";
import { UGNOT, config, pkgUrl } from "@/lib/config";
import { formatGnot } from "@/lib/gno";
import { useNow } from "@/lib/hooks";
import { encodeKit, getVaultsByOwner, kitFor, loadKits, saveKit, vaultCommitment, type LocalKit, type Vault } from "@/lib/vault";

const MIN_GNOT = 0.01;
const DEPOSIT = 600_000; // ugnot: measured storage deposit for a new vault, plus gas

export function VaultClient() {
  const { address, balance, connect, refresh } = useWallet();
  const [vaults, setVaults] = useState<Vault[] | null>(null);
  const [kits, setKits] = useState<LocalKit[]>([]);
  const [created, setCreated] = useState<LocalKit | null>(null);
  const [tick, setTick] = useState(0);

  const reload = useCallback(() => setTick((x) => x + 1), []);

  useEffect(() => {
    if (!address) return;
    let live = true;
    getVaultsByOwner(address)
      .then((v) => {
        if (!live) return;
        setVaults(v);
        setKits(loadKits());
      })
      .catch(() => live && setVaults([]));
    return () => {
      live = false;
    };
  }, [address, tick]);

  return (
    <div className="space-y-10">
      {created ? (
        <KitCard kit={created} fresh onClose={() => setCreated(null)} />
      ) : (
        <CreateForm
          address={address}
          balance={balance}
          connect={connect}
          onCreated={(k) => {
            setCreated(k);
            refresh();
            reload();
          }}
        />
      )}

      <section className="space-y-4">
        <h2 className="font-serif text-2xl font-semibold">Your vaults</h2>
        {!address ? (
          <p className="text-ink-soft">Connect Adena to see the vaults this wallet owns.</p>
        ) : vaults === null ? (
          <p className="text-ink-soft">
            <Spinner /> Loading…
          </p>
        ) : vaults.length === 0 ? (
          <p className="text-ink-soft">This wallet owns no vaults yet.</p>
        ) : (
          <div className="grid gap-5 lg:grid-cols-2">
            {vaults.map((v) => (
              <div key={v.id} data-vault={v.id}>
                <VaultCard
                  vault={v}
                  kit={kitFor(kits, v)}
                  onChange={() => {
                    refresh();
                    reload();
                  }}
                />
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function CreateForm({
  address,
  balance,
  connect,
  onCreated,
}: {
  address: string | null;
  balance: number | null;
  connect: () => Promise<string | null>;
  onCreated: (k: LocalKit) => void;
}) {
  const [email, setEmail] = useState("");
  const [amount, setAmount] = useState("1");
  const [days, setDays] = useState("3");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const ugnot = Math.round(Number(amount) * UGNOT);
  const delay = Math.floor(Number(days));
  const valid = isEmail(email) && ugnot >= MIN_GNOT * UGNOT && delay >= 1 && delay <= 30;

  const submit = async () => {
    setError(null);
    setBusy(true);
    try {
      const from = address ?? (await connect());
      if (!from) throw new Error("Connect Adena first.");
      const salt = newSalt();
      const commitment = await vaultCommitment(email, salt);
      // Keep the salt before signing: if the read-back below fails, the vault
      // list still finds this kit by its commitment.
      saveKit({ id: 0, salt, email: normEmail(email), commitment });
      await call({ func: "CreateVault", args: [commitment, String(delay)], send: ugnot, pkg: config.vaultPkg });
      let found: Vault | undefined;
      for (let i = 0; i < 10 && !found; i++) {
        const mine = await getVaultsByOwner(from).catch(() => [] as Vault[]);
        found = mine.find((v) => v.commitment === commitment);
        if (!found) await new Promise((r) => setTimeout(r, 1500));
      }
      if (!found) throw new Error("The vault was created, but could not be read back yet. Reload in a moment; its recovery kit is saved in this browser.");
      const kit = { id: found.id, salt, email: normEmail(email), commitment };
      saveKit(kit);
      onCreated(kit);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid gap-8 md:grid-cols-[1.3fr_1fr]">
      <Card className="space-y-5">
        <h2 className="font-serif text-2xl font-semibold">Open a vault</h2>
        <Field label="Recovery email" hint="The inbox you'll prove later. Only a salted hash of it goes on chain.">
          <input className={inputCls} type="email" placeholder="you@proton.me" value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Deposit (GNOT)" hint={`At least ${MIN_GNOT}`}>
            <input className={inputCls} type="number" min={MIN_GNOT} step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </Field>
          <Field label="Recovery delay (days)" hint="1 to 30. Your window to cancel.">
            <input className={inputCls} type="number" min={1} max={30} value={days} onChange={(e) => setDays(e.target.value)} />
          </Field>
        </div>
        {address && balance !== null && ugnot > 0 && balance < ugnot + DEPOSIT && (
          <Notice kind="warn">
            You have {(balance / 1e6).toFixed(2)} GNOT. Opening a vault with {formatGnot(ugnot)} also takes about 0.6 GNOT of storage
            deposit and gas.
          </Notice>
        )}
        <Button onClick={submit} disabled={!valid || busy}>
          {busy ? <Spinner /> : <VaultIcon size={18} className="text-paper" />} {address ? "Open vault" : "Connect & open vault"}
        </Button>
        {error && <Notice kind="error">{error}</Notice>}
      </Card>
      <div className="space-y-4 text-sm text-ink-soft">
        <div className="flex justify-center">
          <Seal label="VAULT" tier="wax" size={150} className="drop-shadow-[0_14px_24px_rgba(0,0,0,.5)]" />
        </div>
        <p>
          <b className="text-ink">On chain:</b> the balance, the delay and{" "}
          <code className="font-mono">sha256(&quot;cachet-vault:v1:&quot; + email + &quot;:&quot; + salt)</code>. Not the email.
        </p>
        <p>
          <b className="text-ink">You keep:</b> a recovery kit (vault number and salt). On its own it can&apos;t move anything, so keeping
          it in your inbox is fine.
        </p>
        <p>
          <b className="text-ink">To recover:</b> from a new wallet, send an email from the recovery address with the subject{" "}
          <code className="font-mono">cachet:&lt;new wallet&gt;</code> and submit it with the kit. The vault moves when the delay ends, unless this wallet cancels.
        </p>
      </div>
    </div>
  );
}

function KitCard({ kit, fresh, onClose }: { kit: LocalKit; fresh?: boolean; onClose?: () => void }) {
  const code = encodeKit(kit.id, kit.salt);
  const link = typeof window !== "undefined" ? `${window.location.origin}/vault/recover#${code}` : "";
  const body =
    `This is the recovery kit for Cachet vault #${kit.id}.\n\n${code}\n\n` +
    `If I lose my wallet: open ${link}, connect a new wallet, and email myself the subject it shows from this address.\n` +
    `The kit alone cannot move anything.`;
  return (
    <Card className="space-y-4">
      <div className="flex items-center gap-3">
        <VaultIcon size={40} />
        <div>
          <h2 className="font-serif text-2xl font-semibold">{fresh ? `Vault #${kit.id} is open` : `Recovery kit for vault #${kit.id}`}</h2>
          <p className="text-sm text-ink-soft">Recovery email: {kit.email}</p>
        </div>
      </div>
      {fresh && (
        <Notice kind="warn">
          Save this kit now. Without it the vault can&apos;t be recovered. This browser keeps a copy, but a lost wallet often means a lost
          browser too.
        </Notice>
      )}
      <div className="flex items-center gap-2 rounded-xl border border-line bg-paper-2 p-2">
        <code className="flex-1 truncate px-2 font-mono text-sm">{code}</code>
        <CopyButton text={code} label="Copy kit" />
      </div>
      <div className="flex flex-wrap gap-3">
        <a
          className="rounded-xl bg-wax px-5 py-2.5 font-medium text-paper hover:bg-wax-dark"
          href={`mailto:${encodeURIComponent(kit.email)}?subject=${encodeURIComponent(`Cachet vault #${kit.id} recovery kit`)}&body=${encodeURIComponent(body)}`}
        >
          Email the kit to {kit.email}
        </a>
        <a
          className="rounded-xl border border-line bg-paper-2 px-5 py-2.5"
          download={`cachet-vault-${kit.id}-kit.txt`}
          href={`data:text/plain;charset=utf-8,${encodeURIComponent(body)}`}
        >
          Download as file
        </a>
        {onClose && (
          <button className="rounded-xl border border-line bg-paper-2 px-5 py-2.5" onClick={onClose}>
            Done
          </button>
        )}
      </div>
    </Card>
  );
}

function VaultCard({ vault: v, kit, onChange }: { vault: Vault; kit?: LocalKit; onChange: () => void }) {
  const now = useNow();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [amount, setAmount] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [showKit, setShowKit] = useState<LocalKit | null>(null);

  const run = async (label: string, f: () => Promise<void>) => {
    setError(null);
    setBusy(label);
    try {
      await f();
      onChange();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const ugnot = Math.round(Number(amount) * UGNOT);
  const r = v.recovery;

  return (
    <Card className="space-y-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h3 className="font-serif text-xl font-semibold">Vault #{v.id}</h3>
          <p className="text-sm text-ink-soft">
            {v.delay / 86400}-day recovery delay · opened {new Date(v.createdAt * 1000).toLocaleDateString()}
          </p>
        </div>
        <p className="font-serif text-2xl font-semibold">{formatGnot(v.balance)}</p>
      </div>

      {r && (
        <Notice kind="error">
          <b>A recovery is in progress.</b> An email from @{r.domain} asked to move this vault to{" "}
          <code className="break-all">{r.newOwner}</code>. It can be finished{" "}
          {now && now < r.readyAt ? `after ${new Date(r.readyAt * 1000).toLocaleString()}` : "now"}. If this wasn&apos;t you, cancel it
          and change the recovery email.
          <div className="mt-3">
            <Button
              disabled={!!busy}
              onClick={() => run("cancel", () => call({ func: "CancelRecovery", args: [String(v.id)], pkg: config.vaultPkg }).then(() => {}))}
            >
              {busy === "cancel" ? <Spinner /> : null} Cancel recovery
            </Button>
          </div>
        </Notice>
      )}

      <div className="flex flex-wrap items-end gap-3">
        <Field label="Amount (GNOT)">
          <input className={`${inputCls} w-36`} type="number" min={0} step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </Field>
        <Button
          variant="ghost"
          disabled={!!busy || ugnot <= 0}
          onClick={() => run("deposit", () => call({ func: "Deposit", args: [String(v.id)], send: ugnot, pkg: config.vaultPkg }).then(() => {}))}
        >
          {busy === "deposit" ? <Spinner /> : null} Deposit
        </Button>
        <Button
          variant="ghost"
          disabled={!!busy || ugnot <= 0 || ugnot > v.balance}
          onClick={() => run("withdraw", () => call({ func: "Withdraw", args: [String(v.id), String(ugnot)], pkg: config.vaultPkg }).then(() => {}))}
        >
          {busy === "withdraw" ? <Spinner /> : null} Withdraw
        </Button>
        <Button
          variant="ghost"
          disabled={!!busy || v.balance === 0}
          onClick={() => run("all", () => call({ func: "Withdraw", args: [String(v.id), "0"], pkg: config.vaultPkg }).then(() => {}))}
        >
          {busy === "all" ? <Spinner /> : null} Withdraw all
        </Button>
      </div>

      <details className="rounded-xl border border-line bg-paper-2/60 px-4 py-3">
        <summary className="cursor-pointer text-sm font-medium">Change recovery email</summary>
        <div className="mt-3 flex flex-wrap items-end gap-3">
          <Field label="New recovery email">
            <input className={`${inputCls} w-64`} type="email" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} />
          </Field>
          <Button
            variant="ghost"
            disabled={!!busy || !isEmail(newEmail)}
            onClick={() =>
              run("email", async () => {
                const salt = newSalt();
                const commitment = await vaultCommitment(newEmail, salt);
                await call({ func: "SetEmail", args: [String(v.id), commitment], pkg: config.vaultPkg });
                const k = { id: v.id, salt, email: normEmail(newEmail), commitment };
                saveKit(k);
                setShowKit(k);
              })
            }
          >
            {busy === "email" ? <Spinner /> : null} Save
          </Button>
        </div>
        <p className="mt-2 text-xs text-ink-soft">This issues a new recovery kit and cancels any recovery in progress.</p>
      </details>

      {(showKit ?? kit) && <KitCard kit={(showKit ?? kit)!} fresh={!!showKit} />}
      {!kit && !showKit && (
        <p className="text-xs text-ink-soft">This browser has no copy of this vault&apos;s recovery kit. Use the one you saved, or set a new email.</p>
      )}
      {error && <Notice kind="error">{error}</Notice>}
      <p className="text-xs text-ink-soft">
        <a className="underline" href={`${pkgUrl(config.vaultPkg)}:${v.id}`}>
          View on gnoweb
        </a>{" "}
        · <Link className="underline" href="/vault/recover">Recovery page</Link>
      </p>
    </Card>
  );
}
