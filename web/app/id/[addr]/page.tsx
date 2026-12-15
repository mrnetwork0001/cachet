import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { EnvelopeOpenIcon, SealCheckIcon, SealCrossIcon, VaultIcon } from "@/components/Icons";
import { Seal } from "@/components/Seal";
import { Card, CopyButton, Notice } from "@/components/ui";
import { config, realmUrl } from "@/lib/config";
import { formatGnot, getBadge } from "@/lib/gno";
import { TIER_TEXT, getProfile, isAddress, type Profile } from "@/lib/profile";
import { Embed } from "./Embed";

const shortAddr = (a: string) => `${a.slice(0, 8)}…${a.slice(-4)}`;
const day = (t: number) => new Date(t * 1000).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" });

export async function generateMetadata({ params }: PageProps<"/id/[addr]">): Promise<Metadata> {
  const { addr } = await params;
  if (!isAddress(addr)) notFound();
  const badge = await getBadge(addr).catch(() => null);
  const title = badge ? `${shortAddr(addr)} is verified @${badge.domain} · Cachet` : `${shortAddr(addr)} · Cachet`;
  const description = badge
    ? `This Gno.land address proved it can send mail from @${badge.domain}. The DKIM signature was checked inside GnoVM; the mailbox itself stays private.`
    : `What ${addr} has proven on Gno.land with Cachet.`;
  return { title, description, openGraph: { title, description, type: "profile" }, twitter: { card: "summary_large_image", title, description } };
}

export default function IdPage({ params }: PageProps<"/id/[addr]">) {
  return (
    <Suspense fallback={<p className="text-ink-soft">Reading the chain…</p>}>
      <ProfileView params={params} />
    </Suspense>
  );
}

async function ProfileView({ params }: { params: PageProps<"/id/[addr]">["params"] }) {
  const { addr } = await params;
  if (!isAddress(addr)) notFound();
  let p: Profile;
  try {
    p = await getProfile(addr);
  } catch {
    return <Notice kind="error">Couldn&apos;t reach the Gno.land RPC to read this address. Try again in a moment.</Notice>;
  }
  const b = p.badge;
  const sent = p.drops.reduce((n, d) => n + d.amount, 0);
  const claimed = p.drops.filter((d) => d.status === "claimed").length;
  const held = p.vaults.reduce((n, v) => n + v.balance, 0);
  const capped = p.drops.length >= 50; // DropsBySenderJSON returns the newest 50

  return (
    <div className="space-y-8">
      <Card className="grid items-center gap-8 md:grid-cols-[auto_1fr]">
        <Seal label={b ? `@${b.domain}` : "?"} tier={b ? b.tier : "none"} size={200} className={`mx-auto ${b ? "seal-press" : ""}`} />
        <div className="space-y-3">
          <p className="font-mono text-[11px] tracking-[0.16em] text-wax uppercase">Cachet verification</p>
          <h1 className="font-serif text-4xl font-semibold tracking-tight sm:text-5xl">{b ? `Verified @${b.domain}` : "No domain badge"}</h1>
          <div className="flex flex-wrap items-center gap-2">
            <code className="rounded-lg border border-line bg-paper-2 px-3 py-1.5 font-mono text-sm break-all">{addr}</code>
            <CopyButton text={addr} label="Copy" />
          </div>
          {b ? (
            <p className="text-ink-soft">
              Proved on <b className="text-ink">{day(b.claimedAt)}</b> with a DKIM-signed email from @{b.domain}, checked inside GnoVM against
              the key <code className="font-mono text-sm">{b.key}</code> ({TIER_TEXT[b.tier] ?? b.tier}).{" "}
              {p.domainCount > 1 ? `One of ${p.domainCount} addresses verified @${b.domain}.` : `The first address verified @${b.domain}.`}
            </p>
          ) : (
            <p className="text-ink-soft">
              This address hasn&apos;t proven an email domain yet. If it&apos;s yours, <Link className="underline" href="/badge">claim a badge</Link>{" "}
              with one email.
            </p>
          )}
        </div>
      </Card>

      <div className="grid gap-5 md:grid-cols-3">
        <Stat icon={b ? <SealCheckIcon size={28} /> : <SealCrossIcon size={28} className="opacity-40 grayscale" />} label="Domain" value={b ? `@${b.domain}` : "none"}>
          {b ? (
            <>
              Any realm can check it: <code className="font-mono text-xs break-all">cachet.HasDomain(addr, &quot;{b.domain}&quot;)</code>
            </>
          ) : (
            "Realms gated by domain won't admit it yet."
          )}
        </Stat>
        <Stat icon={<EnvelopeOpenIcon size={28} />} label="Sent to emails" value={`${formatGnot(sent)}${capped ? "+" : ""}`}>
          {p.drops.length === 0
            ? "No drops sent."
            : capped
              ? `50+ drops; the newest 50 are counted, ${claimed} of them claimed.`
              : `${p.drops.length} drop${p.drops.length === 1 ? "" : "s"}, ${claimed} claimed.`}
        </Stat>
        <Stat icon={<VaultIcon size={28} />} label="In recovery vaults" value={formatGnot(held)}>
          {p.vaults.length === 0
            ? "No email recovery vault."
            : `${p.vaults.length} vault${p.vaults.length === 1 ? "" : "s"}, recoverable by email${p.vaults.some((v) => v.recovery) ? " (a recovery is pending)" : ""}.`}
        </Stat>
      </div>

      {p.drops.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-serif text-2xl font-semibold">Recent drops</h2>
          <div className="overflow-x-auto rounded-2xl border border-line bg-paper-2/70">
            <table className="w-full text-left text-sm">
              <thead className="text-ink-soft">
                <tr>
                  <th className="px-4 py-2">#</th>
                  <th>Amount</th>
                  <th>Status</th>
                  <th>Sent</th>
                  <th className="pr-4">Note</th>
                </tr>
              </thead>
              <tbody>
                {p.drops.slice(0, 10).map((d) => (
                  <tr key={d.id} className="border-t border-line">
                    <td className="px-4 py-2">{d.id}</td>
                    <td>{formatGnot(d.amount)}</td>
                    <td>{d.status === "claimed" ? `claimed via @${d.domain}` : d.status}</td>
                    <td>{day(d.createdAt)}</td>
                    <td className="max-w-xs truncate pr-4 text-ink-soft">{d.memo}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-ink-soft">Recipients are salted hashes on chain, so nobody can tell who was paid.</p>
        </section>
      )}

      {b && <Embed addr={addr} domain={b.domain} />}

      <p className="text-sm text-ink-soft">
        Everything on this page is read live from the{" "}
        <a className="underline" href={realmUrl(b ? `badge/${addr}` : "")}>
          Cachet realm
        </a>{" "}
        on {config.chainName}. Look up another address on <Link className="underline" href="/id">the verification page</Link>.
      </p>
    </div>
  );
}

function Stat({ icon, label, value, children }: { icon: React.ReactNode; label: string; value: string; children: React.ReactNode }) {
  return (
    <Card className="space-y-2">
      <div className="flex items-center gap-2 text-sm text-ink-soft">
        {icon} {label}
      </div>
      <p className="font-serif text-2xl font-semibold">{value}</p>
      <p className="text-sm text-ink-soft">{children}</p>
    </Card>
  );
}
