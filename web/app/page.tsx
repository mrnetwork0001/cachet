import Link from "next/link";
import { Seal } from "@/components/Seal";
import { LiveFeed, LiveStats } from "@/components/Live";
import { config, realmUrl } from "@/lib/config";

export default function Home() {
  return (
    <div className="space-y-20">
      <section className="grid items-center gap-10 md:grid-cols-[1.4fr_1fr]">
        <div>
          <p className="mb-3 text-sm font-medium uppercase tracking-[0.18em] text-wax">DKIM, verified inside GnoVM</p>
          <h1 className="font-serif text-5xl font-semibold leading-[1.05] tracking-tight sm:text-6xl">
            Send GNOT to any email.
            <br />
            <span className="text-ink-soft">Gate any realm by domain.</span>
          </h1>
          <p className="mt-5 max-w-xl text-lg text-ink-soft">
            Every email you send is already signed by your provider. Cachet checks that signature on chain, so an inbox becomes a wallet
            you can pay and an <code className="font-mono text-base">@mit.edu</code> becomes a credential any realm can trust. No oracle, no
            bot, no backend.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/send" className="rounded-xl bg-wax px-5 py-3 font-medium text-white shadow-[inset_0_-2px_0_rgba(0,0,0,.25)] hover:bg-wax-dark">
              Send to an email
            </Link>
            <Link href="/badge" className="rounded-xl bg-ink px-5 py-3 font-medium text-paper hover:bg-black">
              Get a domain badge
            </Link>
            <Link href="/verify" className="rounded-xl border border-line bg-white/70 px-5 py-3 font-medium hover:bg-white">
              Verify an email
            </Link>
          </div>
        </div>
        <div className="flex justify-center">
          <Seal label="@mit.edu" tier="seeded" size={300} className="seal-float drop-shadow-[0_20px_25px_rgba(90,40,10,.25)]" />
        </div>
      </section>

      <section className="space-y-4">
        <LiveStats />
      </section>

      <section>
        <h2 className="font-serif text-3xl font-semibold">How it works</h2>
        <div className="mt-6 grid gap-5 md:grid-cols-3">
          {[
            [
              "1. Send",
              "Pick an email and an amount. Your browser hashes the address with a random salt; only the hash goes on chain. The salt travels in the claim link you share.",
            ],
            [
              "2. Prove",
              "The recipient emails themselves with the subject cachet:<their address> and drops the .eml in. Only the signed headers leave the browser; the body never does.",
            ],
            [
              "3. Claim",
              "The realm checks the DKIM signature with crypto/modexp, matches the From address to the hash, and pays out. The same proof mints a domain badge.",
            ],
          ].map(([t, d]) => (
            <div key={t} className="paper-card p-6">
              <h3 className="font-serif text-xl font-semibold">{t}</h3>
              <p className="mt-2 text-ink-soft">{d}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="grid gap-8 md:grid-cols-2">
        <div>
          <h2 className="font-serif text-3xl font-semibold">Why nobody can steal a claim</h2>
          <ul className="mt-4 space-y-3 text-ink-soft">
            <li>
              <b className="text-ink">The subject names you.</b> It is signed, and the realm requires it to contain the caller&apos;s
              address, so a copied email or a front-run transaction is worthless to anyone else.
            </li>
            <li>
              <b className="text-ink">Only signed headers count.</b> Prepended or altered unsigned headers are ignored or rejected.
            </li>
            <li>
              <b className="text-ink">Keys are public.</b> Every provider key in the registry can be checked against DNS with one{" "}
              <code className="font-mono text-sm">dig</code>.
            </li>
          </ul>
          <Link href="/integrate" className="mt-5 inline-block underline">
            Use badges in your realm →
          </Link>
        </div>
        <pre className="mono-block paper-card overflow-auto !bg-ink p-5 !text-[13px] text-paper">{`import "${config.pkg}"

func Join(cur realm) {
    caller := cur.Previous().Address()
    if !cachet.HasDomainSuffix(caller, ".edu") {
        panic("students only")
    }
    // ...
}`}</pre>
      </section>

      <section className="space-y-4">
        <h2 className="font-serif text-3xl font-semibold">Live from {config.chainId}</h2>
        <LiveFeed />
        <p className="text-sm text-ink-soft">
          Also readable straight from the chain on{" "}
          <a className="underline" href={realmUrl()}>
            gnoweb
          </a>
          .
        </p>
      </section>
    </div>
  );
}
