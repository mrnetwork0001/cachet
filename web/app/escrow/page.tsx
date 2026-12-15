import type { Metadata } from "next";
import { EscrowClient } from "./EscrowClient";

export const metadata: Metadata = { title: "Email-oracle escrow · Cachet" };

export default function EscrowPage() {
  return (
    <div className="space-y-8">
      <header className="max-w-3xl">
        <p className="mb-2 font-mono text-[11px] tracking-[0.16em] text-wax uppercase">Email-oracle escrow</p>
        <h1 className="font-serif text-4xl font-semibold tracking-tight sm:text-5xl">Pay when the email arrives</h1>
        <p className="mt-3 text-ink-soft">
          Lock GNOT for someone and say which email releases it: GitHub&apos;s &ldquo;Merged #42 into main&rdquo;, a receipt, a signed
          contract. The DKIM signature becomes the oracle, verified inside GnoVM with no bridge, no API key and no trusted server. If
          the email never comes, you take the GNOT back after the deadline.
        </p>
      </header>
      <EscrowClient />
    </div>
  );
}
