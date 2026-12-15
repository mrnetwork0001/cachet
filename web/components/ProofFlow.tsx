"use client";

import { useEffect, useMemo, useState } from "react";
import { useWallet } from "@/components/wallet";
import { Button, CopyButton, Notice, Spinner, Step } from "@/components/ui";
import { EmlInput, HowToDownload } from "@/components/EmlInput";
import { stripEml, type Stripped } from "@/lib/eml";
import { verify, type Result } from "@/lib/dkim";
import { loadRegistry, type Registry } from "@/lib/registry";
import { SUBJECT_PREFIX, config } from "@/lib/config";
import { SealCheckIcon } from "@/components/Icons";

export type Proof = { stripped: Stripped; result: Result; address: string };

/**
 * The shared "prove a mailbox" wizard: connect, send the proof email, drop the .eml,
 * preview what goes on chain, submit. `check` adds flow-specific rules (drop
 * recipient, badge freshness); `submit` sends the transaction.
 */
export function ProofFlow({
  emailHint,
  actionLabel,
  check,
  submit,
  done,
}: {
  emailHint: React.ReactNode;
  actionLabel: string;
  check?: (p: Proof) => Promise<string | null>;
  submit: (p: Proof) => Promise<void>;
  done?: React.ReactNode;
}) {
  const { address, balance, connect, connecting, installed, error: walletError } = useWallet();
  const [registry, setRegistry] = useState<Registry | null>(null);
  const [regError, setRegError] = useState<string | null>(null);
  const [raw, setRaw] = useState<{ text: string; name: string } | null>(null);
  const [proof, setProof] = useState<Proof | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [sending, setSending] = useState(false);
  const [txError, setTxError] = useState<string | null>(null);
  const [finished, setFinished] = useState(false);

  useEffect(() => {
    loadRegistry()
      .then(setRegistry)
      .catch((e) => setRegError(e.message));
  }, []);

  const subject = address ? SUBJECT_PREFIX + address : "";

  useEffect(() => {
    if (!raw || !registry || !address) return;
    let live = true;
    (async () => {
      setChecking(true);
      setProblem(null);
      setProof(null);
      setTxError(null);
      try {
        const stripped = stripEml(raw.text, registry.isKnown);
        if (!registry.isKnown(stripped.keyId)) {
          throw new Error(
            `This email is signed by ${stripped.keyId}, which is not in Cachet's key registry yet. Anyone can propose it on the Keys page.`,
          );
        }
        const result = await verify(stripped.headers, registry.lookup);
        const subj = result.signed.subject;
        if (subj === undefined) throw new Error("The DKIM signature does not cover the Subject, so it cannot bind the proof to you.");
        // The realm requires exactly this Subject: a reply or auto-reply to someone else's message
        // ("Re: cachet:g1…") is not a proof.
        if (subj.trim().toLowerCase() !== subject) {
          throw new Error(`The signed Subject is “${subj}”. It must be exactly ${subject} (your connected address), in a new email you write.`);
        }
        const p = { stripped, result, address };
        const extra = check ? await check(p) : null;
        if (extra) throw new Error(extra);
        if (live) setProof(p);
      } catch (e) {
        if (live) setProblem((e as Error).message.replace(/^dkim: /, "DKIM check failed: "));
      } finally {
        if (live) setChecking(false);
      }
    })();
    return () => {
      live = false;
    };
  }, [raw, registry, address, subject, check]);

  const mailto = useMemo(() => `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent("Proof for Cachet.")}`, [subject]);

  const go = async () => {
    if (!proof) return;
    setSending(true);
    setTxError(null);
    try {
      await submit(proof);
      setFinished(true);
    } catch (e) {
      setTxError((e as Error).message);
    } finally {
      setSending(false);
    }
  };

  if (finished && done) return <>{done}</>;

  return (
    <div className="space-y-8">
      <Step n={1} title="Connect your wallet" done={!!address} active={!address}>
        {address ? (
          <p className="text-sm text-ink-soft">
            Connected as <code className="font-mono text-ink">{address}</code>
          </p>
        ) : !installed ? (
          <Notice kind="warn">
            Adena isn&apos;t detected. <a className="underline" href="https://adena.app">Install Adena</a>, create a wallet,{" "}
            {config.testnet ? (
              <>
                get test GNOT from the <a className="underline" href={config.faucet}>faucet</a>,
              </>
            ) : (
              "add a little GNOT for gas,"
            )}{" "}
            then reload.
          </Notice>
        ) : (
          <Button onClick={connect} disabled={connecting}>
            {connecting ? <Spinner /> : null} Connect Adena
          </Button>
        )}
        {walletError && <Notice kind="error">{walletError}</Notice>}
      </Step>

      <Step n={2} title="Send the proof email" active={!!address && !proof} done={!!proof}>
        <p className="text-ink-soft">{emailHint}</p>
        <div className="flex flex-wrap items-center gap-2">
          <code className="rounded-lg border border-line bg-paper-2 px-3 py-2 font-mono text-sm break-all">{subject}</code>
          <CopyButton text={subject} label="Copy subject" />
          <a href={mailto} className="rounded-lg border border-line bg-paper-2 px-3 py-1.5 text-sm hover:bg-paper-2">
            Open in mail app
          </a>
        </div>
        <p className="text-sm text-ink-soft">
          Use that exact Subject; the body can say anything. Send it to <b>another inbox you can open</b>, in <b>Bcc</b> so that inbox stays
          off chain, and download it from there. Mail you send to your own address may never leave your provider, so it carries no
          signature.
        </p>
      </Step>

      <Step n={3} title="Drop the email here" active={!!address && !proof} done={!!proof}>
        <HowToDownload />
        {regError && <Notice kind="error">Could not load the key registry: {regError}</Notice>}
        <EmlInput onLoad={(text, name) => setRaw({ text, name })} />
        {checking && (
          <p className="flex items-center gap-2 text-sm text-ink-soft">
            <Spinner /> Checking the signature in your browser…
          </p>
        )}
        {problem && <Notice kind="error">{problem}</Notice>}
      </Step>

      <Step n={4} title="Review what goes on chain" active={!!proof} done={finished}>
        {proof && <ProofPreview proof={proof} />}
        {proof && balance !== null && balance < LOW_BALANCE && (
          <Notice kind="warn">
            Your wallet has {(balance / 1e6).toFixed(2)} GNOT. This transaction needs about 0.1 GNOT of gas plus a storage deposit of up
            to 0.7 GNOT.{" "}
            {config.testnet ? (
              <>
                Get free test GNOT from the <a className="underline" href={config.faucet}>faucet</a> first.
              </>
            ) : (
              "Top up the wallet first."
            )}
          </Notice>
        )}
        {proof && (
          <div className="flex flex-wrap items-center gap-3">
            <Button onClick={go} disabled={sending}>
              {sending ? <Spinner /> : null} {actionLabel}
            </Button>
            <span className="text-sm text-ink-soft">Adena will ask you to approve. The realm re-checks everything on chain.</span>
          </div>
        )}
        {txError && <Notice kind="error">{txError}</Notice>}
      </Step>
    </div>
  );
}

const LOW_BALANCE = 1_000_000; // ugnot: gas (~0.05) + storage deposit (~0.65) with margin

export function ProofPreview({ proof }: { proof: Proof }) {
  const { stripped, result } = proof;
  return (
    <div className="space-y-3">
      <ul className="space-y-1.5 text-sm">
        <li className="flex items-center gap-2">
          <SealCheckIcon size={18} /> <span>DKIM signature valid: <b>{result.sig.algorithm}</b> by <code>{stripped.keyId}</code></span>
        </li>
        <li className="flex items-center gap-2">
          <SealCheckIcon size={18} /> <span>Signed From: <b>{result.from}</b></span>
        </li>
        <li className="flex items-center gap-2">
          <SealCheckIcon size={18} /> <span>Signed Subject names your address</span>
        </li>
      </ul>
      <Notice kind="warn">
        <b>{result.from}</b> becomes public in the transaction data. Use a mailbox you are happy to link to this wallet.
      </Notice>
      <div>
        <p className="mb-1 text-sm text-ink-soft">
          Exactly what is sent ({stripped.headers.length.toLocaleString()} bytes). The body and {stripped.droppedCount} other headers (
          {(stripped.originalBytes - stripped.headers.length).toLocaleString()} bytes) never leave your browser.
        </p>
        <pre className="mono-block max-h-72 overflow-auto rounded-xl border border-line bg-paper-2 p-3">
          {stripped.headers.split(/(\r\n)(?=[^ \t])/).filter((x) => x !== "\r\n").map((line, i) => {
            const isFrom = /^from:/i.test(line);
            return (
              <span key={i} className={isFrom ? "bg-amber-400/20" : /^dkim-signature:/i.test(line) ? "text-ink-soft" : ""}>
                {line.replace(/\r\n/g, "\n")}
                {"\n"}
              </span>
            );
          })}
        </pre>
      </div>
    </div>
  );
}
