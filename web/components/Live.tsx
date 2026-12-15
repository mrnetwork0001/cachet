"use client";

import { useEffect, useState } from "react";
import { getFeed, getStats, getDomains, formatGnot, type Activity, type Stats } from "@/lib/gno";
import { config } from "@/lib/config";
import { BadgeIcon, DotIcon, EnvelopeIcon, EnvelopeOpenIcon, KeyIcon, RefundIcon } from "@/components/Icons";

export function LiveStats() {
  const [s, setS] = useState<Stats | null>(null);
  const [err, setErr] = useState(false);
  useEffect(() => {
    getStats()
      .then(setS)
      .catch(() => setErr(true));
  }, []);
  const cells: [string, string][] = s
    ? [
        ["GNOT sent to emails", formatGnot(s.ugnotSent).replace(" GNOT", "")],
        ["Drops claimed", `${s.dropsClaimed}/${s.drops}`],
        ["Domain badges", String(s.badges)],
        ["Domains", String(s.domains)],
        ["DKIM keys", String(s.keys)],
      ]
    : [];
  if (err) return <p className="text-sm text-ink-soft">Live stats are unavailable right now.</p>;
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-5 [&>*:last-child]:col-span-2 sm:[&>*:last-child]:col-span-1">
      {(s ? cells : Array.from({ length: 5 }, () => ["…", "…"])).map(([label, v], i) => (
        <div key={i} className="paper-card px-4 py-3">
          <div className="font-mono text-3xl font-medium tracking-tight">{v}</div>
          <div className="text-xs text-ink-soft">{label}</div>
        </div>
      ))}
    </div>
  );
}

const icon: Record<string, React.ReactNode> = {
  drop: <EnvelopeIcon size={18} />,
  claim: <EnvelopeOpenIcon size={18} />,
  refund: <RefundIcon size={18} />,
  badge: <BadgeIcon size={18} />,
  key: <KeyIcon size={18} />,
};

function ago(t: number) {
  const d = Date.now() / 1000 - t;
  if (d < 60) return "just now";
  if (d < 3600) return `${Math.floor(d / 60)} min ago`;
  if (d < 86400) return `${Math.floor(d / 3600)} h ago`;
  return `${Math.floor(d / 86400)} d ago`;
}

export function LiveFeed() {
  const [feed, setFeed] = useState<Activity[] | null>(null);
  const [domains, setDomains] = useState<{ domain: string; count: number }[]>([]);
  useEffect(() => {
    getFeed()
      .then(setFeed)
      .catch(() => setFeed([]));
    getDomains()
      .then(setDomains)
      .catch(() => {});
  }, []);
  return (
    <div className="grid gap-6 md:grid-cols-2">
      <div className="paper-card p-5">
        <h3 className="font-serif text-lg font-semibold">On chain, just now</h3>
        <ul className="mt-3 space-y-2 text-sm">
          {feed === null && <li className="text-ink-soft">Loading…</li>}
          {feed?.length === 0 && <li className="text-ink-soft">Nothing yet. Be the first.</li>}
          {feed?.slice(0, 8).map((a, i) => (
            <li key={i} className="flex gap-2">
              <span className="flex w-5 justify-center text-ink">{icon[a.kind] ?? <DotIcon size={18} />}</span>
              <span className="flex-1">{a.text}</span>
              <span className="text-ink-soft">{ago(a.time)}</span>
            </li>
          ))}
        </ul>
      </div>
      <div className="paper-card p-5">
        <h3 className="font-serif text-lg font-semibold">Verified domains</h3>
        <div className="mt-3 flex flex-wrap gap-2">
          {domains.length === 0 && <span className="text-sm text-ink-soft">No badges yet.</span>}
          {domains.map((d) => (
            <span key={d.domain} className="rounded-full border border-line bg-paper-2 px-3 py-1 text-sm">
              @{d.domain} <span className="text-ink-soft">{d.count}</span>
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

/** The latest block height, polled every few seconds: proof the page is talking to the chain. */
export function useBlock(): number | null {
  const [h, setH] = useState<number | null>(null);
  useEffect(() => {
    let live = true;
    const tick = () =>
      fetch(config.rpc.replace(/:443$/, "") + "/status")
        .then((r) => r.json())
        .then((j) => live && setH(Number(j.result.sync_info.latest_block_height)))
        .catch(() => {});
    tick();
    const t = setInterval(tick, 5000);
    return () => {
      live = false;
      clearInterval(t);
    };
  }, []);
  return h;
}

export function BlockChip() {
  const h = useBlock();
  return (
    <span
      className="hidden items-center gap-2 rounded-full border border-line bg-paper-2/60 px-3 py-1.5 font-mono text-xs text-ink-soft md:inline-flex"
      title={`Latest block on ${config.chainId}`}
    >
      <span className="pulse-dot h-1.5 w-1.5 rounded-full bg-wax" />#{h ? h.toLocaleString("en-US") : "……"}
    </span>
  );
}
