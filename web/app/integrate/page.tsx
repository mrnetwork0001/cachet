import type { Metadata } from "next";
import { config, pkgUrl, realmUrl } from "@/lib/config";

export const metadata: Metadata = { title: "Use Cachet in your realm · Cachet" };

const Code = ({ children }: { children: string }) => (
  <pre className="mono-block overflow-auto rounded-2xl border border-line bg-paper-2 p-5 !text-[13px] text-ink">{children}</pre>
);

export default function Integrate() {
  return (
    <div className="max-w-3xl space-y-10">
      <header>
        <h1 className="font-serif text-4xl font-semibold tracking-tight sm:text-5xl">Use Cachet in your realm</h1>
        <p className="mt-2 text-ink-soft">
          Gate a DAO seat, a bounty board, an airdrop or a faucet by real email domain. Reads are plain function calls: no crossing, no
          fees beyond your own transaction.
        </p>
      </header>

      <section className="space-y-3">
        <h2 className="font-serif text-2xl font-semibold">Two lines</h2>
        <Code>{`import "${config.pkg}"

func Join(cur realm) {
    caller := cur.Previous().Address()
    if !cachet.HasDomain(caller, "mit.edu") { // mit.edu or any subdomain
        panic("MIT only")
    }
    // ...
}`}</Code>
      </section>

      <section className="space-y-3">
        <h2 className="font-serif text-2xl font-semibold">API</h2>
        <table className="w-full text-left text-sm">
          <tbody>
            {[
              ["HasDomain(addr, \"mit.edu\") bool", "badge at mit.edu or a subdomain"],
              ["HasDomainSuffix(addr, \".edu\") bool", "badge domain ends with the suffix"],
              ["DomainOf(addr) string", "the verified domain, or \"\""],
              ["BadgeTier(addr) string", "\"seeded\", \"witnessed\" or \"dnssec\""],
              ["BadgeSince(addr) int64", "unix time of the claim"],
              ["BadgeMailbox(addr) string", "opaque ID of the inbox behind the badge: rate-limit per person with it"],
              ["KeyTier(key) string", "tier of a registry key; accept only \"seeded\"/\"dnssec\" before moving funds"],
              ["DomainCount(domain) int", "how many addresses hold that exact domain"],
              ["VerifyHeaders(headers) (from, key, err string)", "check any DKIM header block, no state change"],
            ].map(([f, d]) => (
              <tr key={f} className="border-t border-line">
                <td className="py-2 pr-4 font-mono">{f}</td>
                <td className="text-ink-soft">{d}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="space-y-3">
        <h2 className="font-serif text-2xl font-semibold">A complete example</h2>
        <p className="text-ink-soft">
          <a className="underline" href={pkgUrl(config.faucetPkg)}>
            r/edufaucet
          </a>{" "}
          pays 1 GNOT a week to anyone with a university badge. It keys its weekly limit on the mailbox, because one inbox
          can move its badge to a fresh address:
        </p>
        <Code>{`var Suffixes = []string{".edu", ".ac.uk", ".edu.au", ".ac.jp"}

func Eligible(addr address) bool {
    if t := cachet.BadgeTier(addr); t != "seeded" && t != "dnssec" {
        return false // only keys taken from DNS
    }
    for _, s := range Suffixes {
        if cachet.HasDomainSuffix(addr, s) {
            return true
        }
    }
    return false
}

// in Claim: one claim per inbox per week
mbox := cachet.BadgeMailbox(caller)
if v := lastClaim.Get(mbox); v != nil && now-v.(int64) < Period {
    panic("this email address already claimed this week")
}`}</Code>
      </section>

      <section className="space-y-3">
        <h2 className="font-serif text-2xl font-semibold">Just the verifier</h2>
        <p className="text-ink-soft">
          The DKIM verifier is a pure package with no state. Bring your own key lookup:
        </p>
        <Code>{`import "${config.dkimPkg}"

res, err := dkim.Verify(headers, func(domain, selector string) (*dkim.PublicKey, bool) {
    return myKeys(domain, selector)
})
if err != nil { panic(err) }
from := res.FromAddress()          // signed From, lowercased
subject, _ := res.Header("subject") // only signed headers are returned`}</Code>
        <p className="text-sm text-ink-soft">
          RSA-SHA256 through <code>crypto/modexp</code> (about 9M gas for a 2048-bit key), Ed25519-SHA256 natively, relaxed and
          simple canonicalization, and strict From handling. Source:{" "}
          <a className="underline" href={pkgUrl(config.dkimPkg)}>
            p/dkim
          </a>
          , realm:{" "}
          <a className="underline" href={realmUrl("docs")}>
            r/cachet
          </a>
          .
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="font-serif text-2xl font-semibold">What a badge means</h2>
        <ul className="list-disc space-y-1 pl-5 text-ink-soft">
          <li>The holder sent mail from a mailbox at that domain within 30 days before claiming, with a subject naming their address.</li>
          <li>One mailbox backs one address at a time.</li>
          <li>For open providers (gmail.com, outlook.com) it proves little; for organisation domains it proves membership.</li>
          <li>The tier tells you how the provider key was trusted. Check it if it matters to you.</li>
        </ul>
      </section>
    </div>
  );
}
