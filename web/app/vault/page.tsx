import type { Metadata } from "next";
import Link from "next/link";
import { VaultClient } from "./VaultClient";

export const metadata: Metadata = { title: "Email Recovery Vault · Cachet" };

export default function VaultPage() {
  return (
    <div className="space-y-8">
      <header className="max-w-3xl">
        <p className="mb-2 font-mono text-[11px] tracking-[0.16em] text-wax uppercase">Email Recovery Vault</p>
        <h1 className="font-serif text-4xl font-semibold tracking-tight sm:text-5xl">Your inbox is your backup</h1>
        <p className="mt-3 text-ink-soft">
          Keep GNOT in a vault you can recover with your email. If you lose this wallet, send one email from your recovery address naming a new one, and
          the vault moves there after a countdown you choose. Until it ends, this wallet can cancel, so a hacked inbox alone gets
          nothing. Lost your wallet already? <Link className="underline" href="/vault/recover">Recover a vault</Link>.
        </p>
      </header>
      <VaultClient />
    </div>
  );
}
