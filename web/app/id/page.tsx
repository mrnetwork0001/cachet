import type { Metadata } from "next";
import { Lookup } from "./Lookup";

export const metadata: Metadata = { title: "Verify an address · Cachet" };

export default function IdIndex() {
  return (
    <div className="space-y-8">
      <header className="max-w-3xl">
        <p className="mb-2 text-xs font-medium uppercase tracking-[0.18em] text-wax">Verification pages</p>
        <h1 className="font-serif text-4xl font-semibold">Who is behind this address?</h1>
        <p className="mt-3 text-ink-soft">
          Every Gno.land address has a public page showing the email domain it has proven, the GNOT it has sent to inboxes and whether
          its funds are protected by an email recovery vault. Share yours, or check someone before you trust them.
        </p>
      </header>
      <Lookup />
    </div>
  );
}
