"use client";

import { byteLen } from "@/lib/text";
import { useCallback, useEffect, useState } from "react";
import { useWallet } from "@/components/wallet";
import { Button, Card, CopyButton, Field, Notice, Spinner, inputCls } from "@/components/ui";
import { Seal } from "@/components/Seal";
import { call } from "@/lib/adena";
import { dropCommitment, isEmail, newSalt, normEmail } from "@/lib/commitment";
import { formatGnot, getDropsBySender, type Drop } from "@/lib/gno";
import { claimLink, findLocal, loadLocalDrops, saveLocalDrop, type LocalDrop } from "@/lib/localDrops";
import { UGNOT, config } from "@/lib/config";
import { useNow } from "@/lib/hooks";

const MIN_GNOT = 0.01;

const unixNow = () => Math.floor(Date.now() / 1000);

const DEPOSIT = 400_000; // ugnot: measured storage deposit (~0.35) plus gas

export function SendForm() {
  const { address, balance, connect, refresh } = useWallet();
  const [email, setEmail] = useState("");
  const [amount, setAmount] = useState("1");
  const [days, setDays] = useState("30");
  const [memo, setMemo] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<LocalDrop | null>(null);

  const ugnot = Math.round(Number(amount) * UGNOT);
  const valid = isEmail(email) && ugnot >= MIN_GNOT * UGNOT && Number(days) >= 1 && Number(days) <= 365 && byteLen(memo) <= 140;

  const submit = async () => {
    setError(null);
    setBusy(true);
    try {
      const from = address ?? (await connect());
      if (!from) throw new Error("Connect Adena first.");
      const salt = newSalt();
      const commitment = await dropCommitment(email, salt);
      // Keep the salt before signing: if the read-back below fails, or the tab closes,
      // the claim link can still be rebuilt from "Your drops".
      const pending = { id: 0, email: normEmail(email), salt, amount: ugnot, createdAt: unixNow(), commitment };
      saveLocalDrop(pending);
      await call({ func: "CreateDrop", args: [commitment, String(Math.floor(Number(days))), memo], send: ugnot });
      // The id is the sender's newest drop with this commitment.
      let found: Drop | undefined;
      for (let i = 0; i < 10 && !found; i++) {
        const mine = await getDropsBySender(from).catch(() => [] as Drop[]);
        found = mine.find((d) => d.commitment === commitment);
        if (!found) await new Promise((r) => setTimeout(r, 1500));
      }
      if (!found) throw new Error("The transaction went through, but the drop could not be found yet. Reload in a moment: it will appear below with its link.");
      const d = { ...pending, id: found.id, createdAt: found.createdAt };
      saveLocalDrop(d);
      setSent(d);
      refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (sent) return <Sent drop={sent} onAgain={() => setSent(null)} />;

  return (
    <div className="grid gap-8 md:grid-cols-[1.3fr_1fr]">
      <Card className="space-y-5">
        <Field label="Recipient email" hint="Lowercased and trimmed before hashing. Write it exactly as they'll send from it.">
          <input className={inputCls} type="email" placeholder="friend@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Amount (GNOT)" hint={`At least ${MIN_GNOT}`}>
            <input className={inputCls} type="number" min={MIN_GNOT} step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </Field>
          <Field label="Refundable after (days)" hint="1 to 365">
            <input className={inputCls} type="number" min={1} max={365} value={days} onChange={(e) => setDays(e.target.value)} />
          </Field>
        </div>
        <Field label="Note (public, optional)" hint={`${byteLen(memo)}/140 bytes`}>
          <input className={inputCls} maxLength={140} placeholder="Happy birthday!" value={memo} onChange={(e) => setMemo(e.target.value)} />
        </Field>
        <Button onClick={submit} disabled={!valid || busy}>
          {busy ? <Spinner /> : null} {address ? `Seal ${ugnot > 0 ? formatGnot(ugnot) : ""}` : "Connect & seal"}
        </Button>
        {address && balance !== null && ugnot > 0 && balance < ugnot + DEPOSIT && (
          <Notice kind="warn">
            You have {(balance / 1e6).toFixed(2)} GNOT. Sealing {formatGnot(ugnot)} also takes about 0.4 GNOT of storage deposit and gas.
          </Notice>
        )}
        <p className="text-xs text-ink-soft">
          Gno charges a storage deposit (about 0.35 GNOT per drop) on top of the amount and a small gas fee.
        </p>
        {error && <Notice kind="error">{error}</Notice>}
      </Card>
      <div className="space-y-4 text-sm text-ink-soft">
        <div className="flex justify-center">
          <Seal label="C" size={140} className="seal-float" />
        </div>
        <p>
          <b className="text-ink">What goes on chain:</b> the amount, your note, the expiry and{" "}
          <code className="font-mono">sha256(&quot;cachet-drop:v1:&quot; + email + &quot;:&quot; + salt)</code>. Not the email.
        </p>
        <p>
          <b className="text-ink">What you share:</b> a link holding the drop number and the 128-bit salt, after the <code>#</code> so it
          never reaches any server.
        </p>
        <p>
          <b className="text-ink">If nobody claims:</b> after the expiry you can take it back below.
        </p>
      </div>
      <div className="md:col-span-2">
        <MyDrops />
      </div>
    </div>
  );
}

function Sent({ drop, onAgain }: { drop: LocalDrop; onAgain: () => void }) {
  const link = claimLink(window.location.origin, drop.id, drop.salt);
  const body = `I sent you ${formatGnot(drop.amount)} on Gno.land with Cachet. Claim it here:\n\n${link}\n\nYou'll prove this inbox is yours by sending one email from it.`;
  return (
    <Card className="space-y-5 text-center">
      <Seal label="C" size={150} className="seal-press mx-auto" />
      <h2 className="font-serif text-3xl font-semibold tracking-tight">Sealed. Drop #{drop.id}</h2>
      <p className="text-ink-soft">
        {formatGnot(drop.amount)} waits for <b className="text-ink">{drop.email}</b>. Send them this link. It is the only copy of the salt
        besides this browser.
      </p>
      <div className="mx-auto flex max-w-2xl items-center gap-2 rounded-xl border border-line bg-paper-2 p-2">
        <code className="flex-1 truncate px-2 text-left font-mono text-sm">{link}</code>
        <CopyButton text={link} label="Copy link" />
      </div>
      <div className="flex flex-wrap justify-center gap-3">
        <a
          className="rounded-xl bg-wax px-5 py-2.5 font-medium text-paper hover:bg-wax-dark"
          href={`mailto:${encodeURIComponent(drop.email)}?subject=${encodeURIComponent("You've got GNOT")}&body=${encodeURIComponent(body)}`}
        >
          Email it to {drop.email}
        </a>
        <button className="rounded-xl border border-line bg-paper-2 px-5 py-2.5" onClick={onAgain}>
          Send another
        </button>
      </div>
    </Card>
  );
}

function MyDrops() {
  const { address } = useWallet();
  const [drops, setDrops] = useState<Drop[] | null>(null);
  const [local, setLocal] = useState<LocalDrop[]>([]);
  const now = useNow();
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(() => {
    if (!address) return;
    getDropsBySender(address)
      .catch(() => [] as Drop[])
      .then((d) => {
        setLocal(loadLocalDrops());
        setDrops(d);
      });
  }, [address]);
  useEffect(load, [load]);

  if (!address || !drops || drops.length === 0) return null;
  return (
    <section className="mt-4">
      <h2 className="font-serif text-2xl font-semibold">Your drops</h2>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="text-ink-soft">
            <tr>
              <th className="py-2">#</th>
              <th>To</th>
              <th>Amount</th>
              <th>Status</th>
              <th>Expires</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {drops.map((d) => {
              const l = findLocal(local, d);
              const expired = now > 0 && now > d.expiresAt;
              return (
                <tr key={d.id} className="border-t border-line">
                  <td className="py-2">{d.id}</td>
                  <td>{l?.email ?? <span className="text-ink-soft">(another browser)</span>}</td>
                  <td>{formatGnot(d.amount)}</td>
                  <td>{d.status === "claimed" ? `claimed via @${d.domain}` : d.status}</td>
                  <td>{new Date(d.expiresAt * 1000).toLocaleDateString()}</td>
                  <td className="space-x-2 text-right">
                    {d.status === "open" && l && <CopyButton text={claimLink(window.location.origin, d.id, l.salt)} label="Link" />}
                    {d.status === "open" && expired && (
                      <button
                        className="rounded-lg border border-line bg-paper-2 px-3 py-1.5"
                        onClick={async () => {
                          setMsg(null);
                          try {
                            await call({ func: "RefundDrop", args: [String(d.id)] });
                            load();
                          } catch (e) {
                            setMsg((e as Error).message);
                          }
                        }}
                      >
                        Refund
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {msg && <Notice kind="error">{msg}</Notice>}
      <p className="mt-2 text-xs text-ink-soft">
        Links live only in this browser. Drops are also visible on{" "}
        <a className="underline" href={`${config.gnoweb}/${config.pkg.replace("gno.land/", "")}`}>
          gnoweb
        </a>
        .
      </p>
    </section>
  );
}
