import type { Metadata } from "next";
import { Suspense } from "react";
import { KeysClient } from "./KeysClient";

export const metadata: Metadata = { title: "DKIM key registry · Cachet" };

export default function KeysPage() {
  return (
    <div className="space-y-8">
      <header>
        <h1 className="font-serif text-4xl font-semibold tracking-tight sm:text-5xl">DKIM key registry</h1>
        <p className="mt-2 max-w-2xl text-ink-soft">
          Every proof is checked against a provider key stored on chain. Anyone can compare each key with DNS, and anyone can add a
          provider by bonding 1 GNOT: if nobody disputes it within 24 hours, it goes live and the bond comes back.
        </p>
      </header>
      <Suspense fallback={<p className="text-ink-soft">Loading…</p>}>
        <KeysClient />
      </Suspense>
    </div>
  );
}
