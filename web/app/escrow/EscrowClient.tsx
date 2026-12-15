"use client";

import { byteLen } from "@/lib/text";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { SealCheckIcon } from "@/components/Icons";
import { Button, Card, Field, Notice, Spinner, inputCls } from "@/components/ui";
import { useWallet } from "@/components/wallet";
import { call } from "@/lib/adena";
import { UGNOT, config } from "@/lib/config";
import { TEMPLATES, describe, getEscrowsFor, getRecentEscrows, type Condition, type Escrow } from "@/lib/escrow";
import { formatGnot } from "@/lib/gno";
import { isAddress } from "@/lib/profile";

const DEPOSIT = 600_000; // ugnot: storage deposit plus gas, roughly

export function EscrowClient() {
  return (
    <div className="space-y-12">
      <CreateForm />
      <Lists />
    </div>
  );
}

function CreateForm() {
  const router = useRouter();
  const { address, balance, connect } = useWallet();
  const [tpl, setTpl] = useState(TEMPLATES[0].key);
  const [vals, setVals] = useState<Record<string, string>>({});
  const [custom, setCustom] = useState({ domain: "", from: "", subject: "", messageId: "", body: "" });
  const [title, setTitle] = useState<string | null>(null);
  const [payee, setPayee] = useState("");
  const [amount, setAmount] = useState("5");
  const [days, setDays] = useState("60");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const t = TEMPLATES.find((x) => x.key === tpl)!;
  const fieldsOk = t.fields.every((f) => !f.pattern || f.pattern.test((vals[f.name] ?? "").trim()));
  const cond: (Condition & { title: string }) | null = useMemo(() => {
    if (t.key === "custom") {
      return {
        title: "",
        domain: custom.domain.trim().toLowerCase(),
        from: custom.from.trim().toLowerCase(),
        subject: custom.subject
          .split("\n")
          .map((s) => s.trim())
          .filter(Boolean),
        messageId: custom.messageId.trim(),
        body: custom.body.trim(),
      };
    }
    if (!fieldsOk) return null;
    return t.build(Object.fromEntries(t.fields.map((f) => [f.name, (vals[f.name] ?? "").trim()])));
  }, [t, vals, custom, fieldsOk]);

  const shownTitle = title ?? cond?.title ?? "";
  const ugnot = Math.round(Number(amount) * UGNOT);
  const d = Math.floor(Number(days));
  const condOk =
    !!cond && /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(cond.domain) && (cond.subject.length > 0 || !!cond.messageId || !!cond.body);
  const valid = condOk && isAddress(payee.trim()) && ugnot >= 10_000 && d >= 1 && d <= 365 && byteLen(shownTitle) <= 140;

  const submit = async () => {
    if (!cond) return;
    setError(null);
    setBusy(true);
    try {
      const from = address ?? (await connect());
      if (!from) throw new Error("Connect Adena first.");
      const p = payee.trim();
      // The new escrow is the matching one that wasn't there before: no reliance on the local clock.
      const before = new Set((await getEscrowsFor(from).catch(() => [] as Escrow[])).map((e) => e.id));
      await call({
        func: "CreateEscrow",
        args: [p, shownTitle, cond.domain, cond.from, cond.subject.join("\n"), cond.messageId, cond.body, String(d)],
        send: ugnot,
        pkg: config.escrowPkg,
      });
      let found: Escrow | undefined;
      for (let i = 0; i < 10 && !found; i++) {
        if (i) await new Promise((r) => setTimeout(r, 1500));
        const mine = await getEscrowsFor(from).catch(() => [] as Escrow[]);
        found = mine.find((e) => e.funder === from && e.payee === p && e.amount === ugnot && !before.has(e.id) && e.title === shownTitle);
      }
      if (!found) throw new Error("The escrow was created, but could not be read back yet. Reload in a moment: it will appear in the list below.");
      router.push(`/escrow/${found.id}`);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  return (
    <div className="grid gap-8 lg:grid-cols-[1.4fr_1fr]">
      <Card className="space-y-5">
        <h2 className="font-serif text-2xl font-semibold">Lock a bounty</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {TEMPLATES.map((x) => (
            <button
              key={x.key}
              type="button"
              onClick={() => {
                setTpl(x.key);
                setTitle(null);
              }}
              className={`rounded-xl border px-4 py-3 text-left text-sm ${tpl === x.key ? "border-wax bg-wax/5 ring-2 ring-wax/15" : "border-line bg-paper-2"}`}
            >
              <b className="block">{x.label}</b>
            </button>
          ))}
        </div>
        <p className="text-sm text-ink-soft">{t.blurb}</p>

        {t.key === "custom" ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Signing domain" hint="The d= of the DKIM signature">
              <input className={inputCls} placeholder="stripe.com" value={custom.domain} onChange={(e) => setCustom({ ...custom, domain: e.target.value })} />
            </Field>
            <Field label="From address (optional)" hint="Exact sender">
              <input className={inputCls} placeholder="receipts@stripe.com" value={custom.from} onChange={(e) => setCustom({ ...custom, from: e.target.value })} />
            </Field>
            <Field label="Subject contains" hint="One per line, all required (up to 5)">
              <textarea className={`${inputCls} h-20`} value={custom.subject} onChange={(e) => setCustom({ ...custom, subject: e.target.value })} />
            </Field>
            <div className="space-y-4">
              <Field label="Message-ID contains (optional)" hint="Start it with < to match from the beginning of the ID, e.g. <owner/repo/">
                <input className={inputCls} value={custom.messageId} onChange={(e) => setCustom({ ...custom, messageId: e.target.value })} />
              </Field>
              <Field label="Body contains (optional)">
                <input className={inputCls} value={custom.body} onChange={(e) => setCustom({ ...custom, body: e.target.value })} />
              </Field>
            </div>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {t.fields.map((f) => (
              <Field key={f.name} label={f.label}>
                <input
                  className={inputCls}
                  placeholder={f.placeholder}
                  value={vals[f.name] ?? ""}
                  onChange={(e) => {
                    setVals({ ...vals, [f.name]: e.target.value });
                    setTitle(null);
                  }}
                />
              </Field>
            ))}
          </div>
        )}

        <Field label="Pay to" hint="The Gno.land address that receives the GNOT. Nobody can change it later.">
          <input className={`${inputCls} font-mono`} placeholder="g1…" value={payee} onChange={(e) => setPayee(e.target.value)} spellCheck={false} />
        </Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Amount (GNOT)" hint="At least 0.01">
            <input className={inputCls} type="number" min={0.01} step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </Field>
          <Field label="Refundable after (days)" hint="If no email releases it by then">
            <input className={inputCls} type="number" min={1} max={365} value={days} onChange={(e) => setDays(e.target.value)} />
          </Field>
        </div>
        <Field label="Title (public)" hint={`${byteLen(shownTitle)}/140 bytes`}>
          <input className={inputCls} maxLength={140} value={shownTitle} onChange={(e) => setTitle(e.target.value)} />
        </Field>
        <Button onClick={submit} disabled={!valid || busy}>
          {busy ? <Spinner /> : null} {address ? `Lock ${ugnot > 0 ? formatGnot(ugnot) : ""}` : "Connect & lock"}
        </Button>
        {payee.trim() && !isAddress(payee.trim()) && <Notice kind="error">The payee isn&apos;t a Gno.land address.</Notice>}
        {address && balance !== null && ugnot > 0 && balance < ugnot + DEPOSIT && (
          <Notice kind="warn">
            You have {(balance / 1e6).toFixed(2)} GNOT; locking {formatGnot(ugnot)} also takes about 0.6 GNOT of storage deposit and gas.
          </Notice>
        )}
        {error && <Notice kind="error">{error}</Notice>}
      </Card>

      <div className="space-y-4">
        <Card className="space-y-3">
          <h3 className="font-serif text-xl font-semibold">Released by an email that is</h3>
          {condOk && cond ? (
            <ul className="space-y-2 text-sm">
              {describe(cond).map((s) => (
                <li key={s} className="flex items-start gap-2">
                  <SealCheckIcon size={18} className="mt-0.5 shrink-0" /> <span>{s}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-ink-soft">Fill in the event to see the conditions.</p>
          )}
        </Card>
        <p className="text-sm text-ink-soft">
          The chain checks the DKIM signature against <Link className="underline" href="/keys">Cachet&apos;s key registry</Link> and,
          unlike drops and badges, hashes the body too, so the phrase really is what the domain sent. The money can only ever go to the
          payee, whoever submits the email.
        </p>
      </div>
    </div>
  );
}

function Lists() {
  const { address } = useWallet();
  const [mine, setMine] = useState<Escrow[] | null>(null);
  const [recent, setRecent] = useState<Escrow[] | null>(null);
  useEffect(() => {
    getRecentEscrows()
      .then(setRecent)
      .catch(() => setRecent([]));
  }, []);
  useEffect(() => {
    if (!address) return;
    getEscrowsFor(address)
      .then(setMine)
      .catch(() => setMine([]));
  }, [address]);
  return (
    <div className="space-y-10">
      {address && mine && mine.length > 0 && <Table title="Yours" rows={mine} me={address} />}
      {recent && recent.length > 0 && <Table title="Recent escrows" rows={recent} />}
    </div>
  );
}

function Table({ title, rows, me }: { title: string; rows: Escrow[]; me?: string }) {
  return (
    <section className="space-y-3">
      <h2 className="font-serif text-2xl font-semibold">{title}</h2>
      <div className="overflow-x-auto rounded-2xl border border-line bg-paper-2/70">
        <table className="w-full text-left text-sm">
          <thead className="text-ink-soft">
            <tr>
              <th className="px-4 py-2">#</th>
              <th>Title</th>
              <th>Amount</th>
              <th>Released by mail from</th>
              <th>Status</th>
              {me && <th className="pr-4">Role</th>}
            </tr>
          </thead>
          <tbody>
            {rows.map((e) => (
              <tr key={e.id} className="border-t border-line">
                <td className="px-4 py-2">
                  <Link className="underline" href={`/escrow/${e.id}`}>
                    {e.id}
                  </Link>
                </td>
                <td className="max-w-xs truncate">{e.title || <span className="text-ink-soft">untitled</span>}</td>
                <td>{formatGnot(e.amount)}</td>
                <td>@{e.cond.domain}</td>
                <td>{e.status}</td>
                {me && <td className="pr-4">{e.funder === me ? (e.payee === me ? "funder, payee" : "funder") : "payee"}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
