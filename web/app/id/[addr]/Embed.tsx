"use client";

import { useSyncExternalStore } from "react";
import { Card, CopyButton } from "@/components/ui";
import { config } from "@/lib/config";

const origin = () => window.location.origin;

/** Snippets for showing the seal on a README, a profile or a website. */
export function Embed({ addr, domain }: { addr: string; domain: string }) {
  const base = useSyncExternalStore(
    () => () => {},
    origin,
    () => config.site,
  );
  const page = `${base}/id/${addr}`;
  const img = `${page}/seal.svg`;
  const alt = `Cachet: verified @${domain}`;
  const snippets = [
    { label: "Markdown", code: `[![${alt}](${img})](${page})` },
    { label: "HTML", code: `<a href="${page}"><img src="${img}" width="96" height="96" alt="${alt}"></a>` },
    { label: "Link", code: page },
  ];
  return (
    <section className="space-y-3">
      <h2 className="font-serif text-2xl font-semibold">Show it anywhere</h2>
      <Card className="grid items-center gap-6 md:grid-cols-[auto_1fr]">
        {/* eslint-disable-next-line @next/next/no-img-element -- the live embed, exactly as others will see it */}
        <img src={`/id/${addr}/seal.svg`} width={112} height={112} alt={alt} className="mx-auto" />
        <div className="min-w-0 space-y-3">
          <p className="text-sm text-ink-soft">
            The seal is drawn live from the chain: if the badge is ever removed, every embed turns into a grey “no badge” seal. Paste it into a GitHub README, a
            forum signature or your site.
          </p>
          {snippets.map((s) => (
            <div key={s.label} className="flex items-center gap-2">
              <span className="w-20 shrink-0 text-sm font-medium">{s.label}</span>
              <code className="min-w-0 flex-1 truncate rounded-lg border border-line bg-paper-2 px-3 py-1.5 font-mono text-xs">{s.code}</code>
              <CopyButton text={s.code} />
            </div>
          ))}
        </div>
      </Card>
    </section>
  );
}
