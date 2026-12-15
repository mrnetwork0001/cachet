import type { Metadata } from "next";
import { VerifyClient } from "./VerifyClient";

export const metadata: Metadata = { title: "Verify any email's DKIM signature · Cachet" };

export default function VerifyPage() {
  return (
    <div className="space-y-8">
      <header>
        <h1 className="font-serif text-4xl font-semibold tracking-tight sm:text-5xl">Verify any email</h1>
        <p className="mt-2 max-w-2xl text-ink-soft">
          Drop an .eml and watch its DKIM signature checked twice: here in your browser with WebCrypto, and on chain by the Cachet realm
          through a free query. No wallet, no transaction. Then flip one byte and watch both fail.
        </p>
      </header>
      <VerifyClient />
    </div>
  );
}
