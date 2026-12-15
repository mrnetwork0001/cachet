"use client";

import { byteLen } from "@/lib/text";
import Link from "next/link";
import { useMemo, useState } from "react";
import { EnvelopeIcon } from "@/components/Icons";
import { Button, Card, CopyButton, Field, Notice, Spinner, inputCls } from "@/components/ui";
import { useWallet } from "@/components/wallet";
import { callMany } from "@/lib/adena";
import { BATCH, MAX_RECIPIENTS, chunks, parseRecipients, toCsv, type Row } from "@/lib/airdrop";
import { dropCommitment, newSalt } from "@/lib/commitment";
import { UGNOT } from "@/lib/config";
import { formatGnot, getDropsBySender, type Drop } from "@/lib/gno";
import { claimLink, saveLocalDrop, saveLocalDrops } from "@/lib/localDrops";

const DEPOSIT_PER_DROP = 400_000; // ugnot: measured storage deposit (~0.35) plus gas, as on /send
const EXTRA_DROP_GAS = 8_000_000;
const unixNow = () => Math.floor(Date.now() / 1000);

type Job = { email: string; amount: number; salt: string; commitment: string; id?: number };

const SAMPLE = `email, amount
alice@gmail.com, 2
bob@proton.me, 0.5
Carol Doe <carol@outlook.com>, 1`;

export function AirdropClient() {
  const { address, balance, connect, refresh } = useWallet();
  const [text, setText] = useState("");
  const [def, setDef] = useState("1");
  const [days, setDays] = useState("30");
  const [memo, setMemo] = useState("");
  const [jobs, setJobs] = useState<Job[] | null>(null);
  const [progress, setProgress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const rows = useMemo(() => parseRecipients(text, Number(def) || 0), [text, def]);
  const good = rows.filter((r) => !r.error);
  const bad = rows.filter((r) => r.error);
  const total = good.reduce((n, r) => n + Math.round(r.amount * UGNOT), 0);
  const cost = total + good.length * DEPOSIT_PER_DROP;
  const d = Math.floor(Number(days));
  const valid = good.length > 0 && bad.length === 0 && good.length <= MAX_RECIPIENTS && d >= 1 && d <= 365 && byteLen(memo) <= 140;
  const batches = Math.ceil(good.length / BATCH);

  // Sends every job that has no id yet, BATCH at a time. Safe to call again after a failure:
  // drops that already reached the chain (say a batch went through but its read-back timed
  // out) are found by commitment first and never sent twice.
  const run = async (list: Job[]) => {
    setError(null);
    try {
      const from = address ?? (await connect());
      if (!from) throw new Error("Connect Adena first.");
      if (list.some((j) => j.id === undefined)) {
        setProgress("Checking which drops are already on chain…");
        const onChain = await getDropsBySender(from);
        for (const j of list) {
          const x = j.id === undefined ? onChain.find((f) => f.commitment === j.commitment) : undefined;
          if (!x) continue;
          j.id = x.id;
          saveLocalDrop({ id: x.id, email: j.email, salt: j.salt, amount: Math.round(j.amount * UGNOT), createdAt: x.createdAt, commitment: j.commitment });
        }
        setJobs([...list]);
      }
      const pending = chunks(
        list.filter((j) => j.id === undefined),
        BATCH,
      );
      let n = 0;
      for (const batch of pending) {
        n++;
        // Keep every salt before signing, so no claim link is lost if the tab closes.
        const stamp = unixNow();
        saveLocalDrops(
          batch.map((j) => ({ id: 0, email: j.email, salt: j.salt, amount: Math.round(j.amount * UGNOT), createdAt: stamp, commitment: j.commitment })),
        );
        setProgress(`Batch ${n} of ${pending.length}: approve ${batch.length} drops in Adena…`);
        await callMany(
          batch.map((j, i) => ({
            func: "CreateDrop",
            args: [j.commitment, String(d), memo],
            send: Math.round(j.amount * UGNOT),
            // The whole fee is charged, so budget per message: in one tx, drops after the first
            // measured ~2.5M gas each (20 drops: 49M on a local chain).
            gasWanted: i === 0 ? undefined : EXTRA_DROP_GAS,
          })),
        );
        setProgress(`Batch ${n} of ${pending.length}: reading back drop numbers…`);
        const want = new Set(batch.map((j) => j.commitment));
        let found: Drop[] = [];
        for (let i = 0; i < 20 && found.length < want.size; i++) {
          if (i) await new Promise((r) => setTimeout(r, 1500));
          const mine = await getDropsBySender(from).catch(() => [] as Drop[]);
          found = mine.filter((x) => want.has(x.commitment));
        }
        for (const j of batch) {
          const x = found.find((f) => f.commitment === j.commitment);
          if (!x) continue;
          j.id = x.id;
          saveLocalDrop({ id: x.id, email: j.email, salt: j.salt, amount: Math.round(j.amount * UGNOT), createdAt: x.createdAt, commitment: j.commitment });
        }
        setJobs([...list]);
        if (found.length < want.size) {
          throw new Error(
            "That batch went through, but not every drop could be read back yet. Wait a few seconds and press Retry: drops already found are kept.",
          );
        }
      }
      refresh();
    } catch (e) {
      setError((e as Error).message);
      refresh();
    } finally {
      setProgress(null);
    }
  };

  const start = async () => {
    const list: Job[] = await Promise.all(
      good.map(async (r: Row) => {
        const salt = newSalt();
        return { email: r.email, amount: r.amount, salt, commitment: await dropCommitment(r.email, salt) };
      }),
    );
    setJobs(list);
    await run(list);
  };

  if (jobs) return <Results jobs={jobs} progress={progress} error={error} memo={memo} onRetry={() => run(jobs)} onReset={() => setJobs(null)} />;

  return (
    <div className="grid gap-8 lg:grid-cols-[1.4fr_1fr]">
      <Card className="space-y-5">
        <Field label="Recipients" hint={`One per line: email, amount. Paste from a spreadsheet, CSV or contact list. Up to ${MAX_RECIPIENTS}.`}>
          <textarea
            className={`${inputCls} h-56 font-mono text-sm`}
            placeholder={SAMPLE}
            value={text}
            onChange={(e) => setText(e.target.value)}
            spellCheck={false}
          />
        </Field>
        <div className="flex flex-wrap gap-3 text-sm">
          <button className="underline" onClick={() => setText(SAMPLE)}>
            Use the sample
          </button>
          <label className="cursor-pointer underline">
            Load a .csv file
            <input
              type="file"
              accept=".csv,.txt,text/csv,text/plain"
              className="hidden"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (f) setText(await f.text());
              }}
            />
          </label>
        </div>
        <div className="grid grid-cols-3 gap-4">
          <Field label="Default amount" hint="GNOT, when a line has none">
            <input className={inputCls} type="number" min={0.01} step="0.01" value={def} onChange={(e) => setDef(e.target.value)} />
          </Field>
          <Field label="Refundable after" hint="days, 1 to 365">
            <input className={inputCls} type="number" min={1} max={365} value={days} onChange={(e) => setDays(e.target.value)} />
          </Field>
          <Field label="Note (public)" hint={`${byteLen(memo)}/140 bytes`}>
            <input className={inputCls} maxLength={140} placeholder="Welcome aboard" value={memo} onChange={(e) => setMemo(e.target.value)} />
          </Field>
        </div>
        <Button onClick={start} disabled={!valid}>
          <EnvelopeIcon size={18} className="text-paper" />{" "}
          {address ? `Seal ${good.length || ""} drop${good.length === 1 ? "" : "s"}` : "Connect & seal"}
          {batches > 1 ? ` in ${batches} transactions` : ""}
        </Button>
        {good.length > MAX_RECIPIENTS && <Notice kind="error">At most {MAX_RECIPIENTS} recipients per airdrop.</Notice>}
        {address && balance !== null && good.length > 0 && balance < cost && (
          <Notice kind="warn">
            You have {(balance / 1e6).toFixed(2)} GNOT; this airdrop needs about {(cost / 1e6).toFixed(2)} GNOT.
          </Notice>
        )}
      </Card>

      <div className="space-y-4">
        <Card className="space-y-3">
          <h2 className="font-serif text-xl font-semibold">Preview</h2>
          {rows.length === 0 ? (
            <p className="text-sm text-ink-soft">Paste a list to see who gets what.</p>
          ) : (
            <>
              <dl className="grid grid-cols-2 gap-y-1 text-sm">
                <dt className="text-ink-soft">Recipients</dt>
                <dd>{good.length}</dd>
                <dt className="text-ink-soft">Total sent</dt>
                <dd>{formatGnot(total)}</dd>
                <dt className="text-ink-soft">Deposit and gas</dt>
                <dd>about {formatGnot(good.length * DEPOSIT_PER_DROP)}</dd>
                <dt className="text-ink-soft">Approvals in Adena</dt>
                <dd>{batches}</dd>
              </dl>
              {bad.length > 0 && (
                <Notice kind="error">
                  Fix {bad.length} line{bad.length === 1 ? "" : "s"} first:
                  <ul className="mt-1 list-disc pl-5">
                    {bad.slice(0, 8).map((r) => (
                      <li key={r.line}>
                        line {r.line}: {r.error}
                      </li>
                    ))}
                  </ul>
                </Notice>
              )}
              <div className="max-h-64 overflow-y-auto rounded-xl border border-line bg-paper-2">
                <table className="w-full text-left text-sm">
                  <tbody>
                    {good.map((r) => (
                      <tr key={r.line} className="border-t border-line first:border-0">
                        <td className="px-3 py-1.5">{r.email}</td>
                        <td className="px-3 py-1.5 text-right whitespace-nowrap">{formatGnot(Math.round(r.amount * UGNOT))}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </Card>
        <p className="text-sm text-ink-soft">
          Each recipient gets their own drop and their own claim link, exactly as on <Link className="underline" href="/send">Send</Link>.
          Only salted hashes go on chain, so the list of who you paid stays private. Unclaimed drops come back to you after the expiry.
        </p>
      </div>
    </div>
  );
}

function Results({
  jobs,
  progress,
  error,
  memo,
  onRetry,
  onReset,
}: {
  jobs: Job[];
  progress: string | null;
  error: string | null;
  memo: string;
  onRetry: () => void;
  onReset: () => void;
}) {
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const done = jobs.filter((j) => j.id !== undefined);
  const left = jobs.length - done.length;
  const link = (j: Job) => claimLink(origin, j.id!, j.salt);
  const csv = toCsv(
    ["email", "amount_gnot", "drop", "claim_link"],
    done.map((j) => [j.email, j.amount, j.id!, link(j)]),
  );
  const body = (j: Job) =>
    `${memo ? memo + "\n\n" : ""}I sent you ${formatGnot(Math.round(j.amount * UGNOT))} on Gno.land with Cachet. Claim it here:\n\n${link(j)}\n\n` +
    `You'll prove this inbox is yours by sending one email from it.`;

  return (
    <div className="space-y-6">
      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-serif text-3xl font-semibold tracking-tight">
              {left === 0 ? `Sealed ${done.length} drops` : `Sealed ${done.length} of ${jobs.length}`}
            </h2>
            <p className="text-ink-soft">
              {formatGnot(done.reduce((n, j) => n + Math.round(j.amount * UGNOT), 0))} waiting for {done.length} inbox
              {done.length === 1 ? "" : "es"}. Each link is the only copy of its salt besides this browser: keep the list private.
            </p>
          </div>
          {progress ? (
            <p className="text-sm">
              <Spinner /> {progress}
            </p>
          ) : left > 0 ? (
            <Button onClick={onRetry}>Retry the remaining {left}</Button>
          ) : (
            <Button variant="ghost" onClick={onReset}>
              New airdrop
            </Button>
          )}
        </div>
        {error && <Notice kind="error">{error}</Notice>}
        {done.length > 0 && (
          <div className="flex flex-wrap gap-3">
            <CopyButton text={csv} label="Copy as CSV" />
            <a
              className="rounded-lg border border-line bg-paper-2 px-3 py-1.5 text-sm hover:bg-paper-2"
              download="cachet-airdrop.csv"
              href={`data:text/csv;charset=utf-8,${encodeURIComponent(csv)}`}
            >
              Download CSV for mail merge
            </a>
          </div>
        )}
      </Card>

      <div className="overflow-x-auto rounded-2xl border border-line bg-paper-2/70">
        <table className="w-full text-left text-sm" data-testid="airdrop-results">
          <thead className="text-ink-soft">
            <tr>
              <th className="px-4 py-2">To</th>
              <th>Amount</th>
              <th>Drop</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {jobs.map((j) => (
              <tr key={j.commitment} className="border-t border-line">
                <td className="px-4 py-2">{j.email}</td>
                <td>{formatGnot(Math.round(j.amount * UGNOT))}</td>
                <td>{j.id !== undefined ? `#${j.id}` : <span className="text-ink-soft">pending</span>}</td>
                <td className="space-x-2 px-4 text-right whitespace-nowrap">
                  {j.id !== undefined && (
                    <>
                      <CopyButton text={link(j)} label="Link" />
                      <a
                        className="rounded-lg bg-wax px-3 py-1.5 text-paper hover:bg-wax-dark"
                        href={`mailto:${encodeURIComponent(j.email)}?subject=${encodeURIComponent("You've got GNOT")}&body=${encodeURIComponent(body(j))}`}
                      >
                        Email
                      </a>
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
