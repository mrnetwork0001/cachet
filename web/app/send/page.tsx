import type { Metadata } from "next";
import Link from "next/link";
import { SendForm } from "./SendForm";

export const metadata: Metadata = { title: "Send GNOT to an email · Cachet" };

export default function SendPage() {
  return (
    <div className="space-y-8">
      <header>
        <h1 className="font-serif text-4xl font-semibold tracking-tight sm:text-5xl">Send GNOT to an email</h1>
        <p className="mt-2 max-w-2xl text-ink-soft">
          The recipient doesn&apos;t need a wallet yet. Only a salted hash of their address goes on chain; you share the claim link, and
          they prove the inbox is theirs with one email. Paying many people?{" "}
          <Link className="underline" href="/send/airdrop">
            Airdrop to a list
          </Link>
          .
        </p>
      </header>
      <SendForm />
    </div>
  );
}
