import type { Metadata } from "next";
import { RecoverClient } from "./RecoverClient";

export const metadata: Metadata = { title: "Recover a vault · Cachet" };

export default function RecoverPage() {
  return (
    <div className="space-y-8">
      <header className="max-w-3xl">
        <p className="mb-2 text-xs font-medium uppercase tracking-[0.18em] text-wax">Email Recovery Vault</p>
        <h1 className="font-serif text-4xl font-semibold">Recover a vault</h1>
        <p className="mt-3 text-ink-soft">
          Lost the wallet that owns a vault? Connect a new one, paste your recovery kit, and prove your inbox with one email to
          yourself. The vault moves to the new wallet when its countdown ends.
        </p>
      </header>
      <RecoverClient />
    </div>
  );
}
