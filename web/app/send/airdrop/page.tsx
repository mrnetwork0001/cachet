import type { Metadata } from "next";
import { AirdropClient } from "./AirdropClient";

export const metadata: Metadata = { title: "Email airdrop · Cachet" };

export default function AirdropPage() {
  return (
    <div className="space-y-8">
      <header className="max-w-3xl">
        <p className="mb-2 font-mono text-[11px] tracking-[0.16em] text-wax uppercase">Email airdrop</p>
        <h1 className="font-serif text-4xl font-semibold tracking-tight sm:text-5xl">Pay a whole list of inboxes</h1>
        <p className="mt-3 text-ink-soft">
          Paste a list of emails and amounts: hackathon winners, a newsletter, your team. Cachet seals one drop per person, up to 20 in
          a single Adena approval, and gives you a claim link for each. Nobody needs a wallet first, and nothing on chain reveals who
          was on the list.
        </p>
      </header>
      <AirdropClient />
    </div>
  );
}
