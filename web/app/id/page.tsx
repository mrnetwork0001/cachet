import type { Metadata } from "next";
import { Lookup } from "./Lookup";

export const metadata: Metadata = { title: "Verify an address · Cachet" };

export default function IdIndex() {
  return (
    <div className="space-y-8">
      <header className="max-w-3xl">
        <p className="mb-2 font-mono text-[11px] tracking-[0.16em] text-wax uppercase">Verification pages</p>
        <h1 className="font-serif text-4xl font-semibold tracking-tight sm:text-5xl">Who is behind this address?</h1>
        <p className="mt-3 text-ink-soft">
          Every Gno.land address has a public page showing the email domain it has proven, the GNOT it has sent to inboxes and whether
          its funds are protected by an email recovery vault. Share yours, or check someone before you trust them.
        </p>
      </header>
      <Lookup />
    </div>
  );
}
