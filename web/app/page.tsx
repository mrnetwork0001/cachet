import Link from "next/link";
import { Seal } from "@/components/Seal";
import { LiveFeed, LiveStats } from "@/components/Live";
import { config, pkgUrl, realmUrl } from "@/lib/config";

const FEATURES: { title: string; href: string; cta: string; lead: string; points: string[] }[] = [
  {
    title: "Email drops",
    href: "/send",
    cta: "Send GNOT",
    lead: "Pay someone who has never heard of Gno.land. All you need is their email address.",
    points: [
      "Lock any amount from 0.01 GNOT, with an optional public note.",
      "Share one link. Only someone who can send mail from that address can claim it.",
      "Unclaimed after 1 to 365 days (you choose)? Take it back.",
    ],
  },
  {
    title: "Domain badges",
    href: "/badge",
    cta: "Get a badge",
    lead: "Turn @yourcompany.com or @yourschool.edu into an on-chain credential tied to your wallet.",
    points: [
      "One email to yourself, sent within the last 30 days.",
      "Only the domain is stored, never the full address.",
      "One badge per mailbox: proving it from another wallet moves the badge. You can remove it any time.",
    ],
  },
  {
    title: "Verify playground",
    href: "/verify",
    cta: "Verify an email",
    lead: "See DKIM work with no wallet and no transaction.",
    points: [
      "Drop in any .eml. It is checked in your browser and by the realm, in a free read-only query.",
      "Flip one byte of the Subject and watch both checks reject it.",
    ],
  },
  {
    title: "Key registry",
    href: "/keys",
    cta: "Browse keys",
    lead: "The public keys of mail providers, kept on chain where anyone can inspect them.",
    points: [
      "Every key shows its trust tier, the address that added it and how often it has been used.",
      "Missing your university? Propose its key with a 1 GNOT bond, refunded when the key activates.",
    ],
  },
];

const PUBLIC = [
  ["When you send a drop", "the amount, your note, the expiry and a salted SHA-256 hash of the recipient's address. Not the address."],
  ["When someone claims", "the signed headers of their proof email, including the From address. The app warns before signing."],
  ["When you claim a badge", "your wallet and the email's domain. The full address appears once, in the claim transaction."],
];

const PRIVATE = [
  ["The email body", "is stripped in your browser before anything is sent. Cachet never needs it."],
  ["Unsigned headers", "such as Received lines, routing and spam scores, are removed in your browser."],
  ["The claim salt", "stays after the # in the link, a part browsers never send to any server."],
  ["Your files", "are read locally. Cachet has no backend: the app talks only to the chain and your wallet."],
];

const TIERS = [
  ["seeded", "Copied from public DNS when the realm was deployed. Anyone can re-check it with one dig command."],
  ["witnessed", "Proposed by anyone with a 1 GNOT bond. It activates after a 24-hour window in which anyone can dispute it, and the winner of a dispute takes both bonds."],
  ["dnssec", "Proven from DNSSEC signatures, so it can be checked with no trust at all. On the roadmap."],
];

const TECH = [
  ["RSA-SHA256", "PKCS#1 v1.5 signatures checked with GnoVM's native crypto/modexp. The whole padded block is compared, for keys of 1024 to 4096 bits."],
  ["Ed25519-SHA256", "The newer DKIM algorithm (RFC 8463), checked with crypto/ed25519."],
  ["RFC 6376 canonicalization", "Relaxed and simple header canonicalization. Signed headers are picked bottom-up, which defeats injected From lines."],
  ["About 9M gas per check", "A full verification costs about 9 million gas (RSA-2048). A whole claim transaction is about 27 million."],
  ["36 cross-checked vectors", "Test emails are generated and checked against go-msgauth, a widely used Go DKIM library. The same vectors test the browser port."],
  ["Same verdict before you sign", "The verifier also runs in your browser (WebCrypto), so you see the chain's answer before you approve anything."],
];

const FAQ: [string, React.ReactNode][] = [
  [
    "What is DKIM?",
    <>
      DomainKeys Identified Mail. Your mail provider signs every message it sends with a private key, and publishes the matching public
      key in DNS. Receiving servers use it to reject forged mail. Cachet uses the same signature as proof that you control an address.
    </>,
  ],
  [
    "Why do I have to email myself?",
    <>
      A signed email shows that someone with access to the mailbox sent it. Putting <code className="font-mono text-sm">cachet:&lt;your wallet&gt;</code>{" "}
      in the Subject ties that proof to your wallet. The Subject is signed too, so no one else can reuse your email, not even by copying
      your transaction.
    </>,
  ],
  [
    "Does the recipient of a drop need a wallet?",
    <>
      Not to receive it. Funds wait in the realm until claimed. To claim, they install{" "}
      <a className="underline" href="https://adena.app">
        Adena
      </a>
      {config.testnet ? (
        <>
          , get free test GNOT for gas from the{" "}
          <a className="underline" href={config.faucet}>
            faucet
          </a>
          , and follow the link.
        </>
      ) : (
        <>, add a little GNOT for gas, and follow the link.</>
      )}
    </>,
  ],
  [
    "What does it cost?",
    <>
      Gas is cheap: a claim or badge uses about 27 million gas, about 0.03 GNOT. Gno also charges a storage deposit for new data. That is
      about 0.35 GNOT per drop and about 0.65 GNOT per badge, refunded when the data is deleted (for example when you remove a badge).
    </>,
  ],
  [
    "Which email providers work?",
    <>
      Keys for Gmail, Outlook.com, Hotmail, Live, Yahoo, Proton Mail (including pm.me and protonmail.com) and GitHub are registered. Any
      other domain, such as a university or a company, works once its key is in the <Link className="underline" href="/keys">registry</Link>. Anyone can propose a key, and the app fills in the DNS lookup
      for you.
    </>,
  ],
  [
    "Is my email address made public?",
    <>
      A drop stores only a salted hash. Claiming publishes the From address of your proof email in the transaction, because the realm has
      to check it. A badge stores only the domain. Use a mailbox you are happy to link to your wallet. A zero-knowledge mode that hides
      the address is on the roadmap.
    </>,
  ],
  [
    "Can someone steal a drop if they see the link?",
    <>
      No. The link only says which drop it is. Claiming still needs an email signed by the recipient&apos;s provider, sent from the
      address the drop was made for, with a Subject that names the claimer&apos;s wallet.
    </>,
  ],
  [
    "Is this live on mainnet?",
    config.testnet ? (
      <>
        This site runs on the Gno.land Onyx testnet ({config.chainId}), where test GNOT has no value. The same realms, at the same paths,
        are also deployed on Gno.land mainnet.
      </>
    ) : (
      <>
        Yes. This site runs on Gno.land mainnet ({config.chainId}), and the GNOT is real. The same realms, at the same paths, also run on
        the Onyx testnet for trying things out with free test GNOT.
      </>
    ),
  ],
];

function SectionTitle({ kicker, title, children }: { kicker: string; title: string; children?: React.ReactNode }) {
  return (
    <div className="max-w-3xl">
      <p className="mb-2 text-xs font-medium uppercase tracking-[0.18em] text-wax">{kicker}</p>
      <h2 className="font-serif text-3xl font-semibold">{title}</h2>
      {children && <p className="mt-3 text-ink-soft">{children}</p>}
    </div>
  );
}

export default function Home() {
  return (
    <div className="space-y-24">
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

      <section className="grid items-start gap-10 md:grid-cols-[1fr_1.1fr]">
        <SectionTitle kicker="The idea" title="Your inbox already has a private key">
          Since the mid-2000s, mail providers have signed outgoing mail with DKIM so receivers can spot forgeries. Gmail, Outlook, Proton,
          universities and companies all do it. The signature covers the From address and Subject, and the public key sits in DNS for
          anyone to fetch.
        </SectionTitle>
        <div className="paper-card space-y-4 p-6 text-ink-soft">
          <p>
            <b className="text-ink">That makes every email a signed statement:</b> this provider confirms the message came from this
            address. Until now, blockchains could not read it.
          </p>
          <p>
            <b className="text-ink">Cachet verifies those signatures inside GnoVM.</b> Proving you control an address takes one email to
            yourself. There is no bot to trust, no server holding your data and no off-chain attestation. The realm runs the RSA or Ed25519
            math itself.
          </p>
          <p>
            <b className="text-ink">The result is two building blocks:</b> money that can be sent to an email address, and an
            &ldquo;owns an @domain mailbox&rdquo; check any realm can call.
          </p>
        </div>
      </section>

      <section>
        <SectionTitle kicker="What you can do" title="Four tools, one proof" />
        <div className="mt-8 grid gap-5 md:grid-cols-2">
          {FEATURES.map((f) => (
            <div key={f.title} className="paper-card flex flex-col p-6">
              <h3 className="font-serif text-2xl font-semibold">{f.title}</h3>
              <p className="mt-2 text-ink">{f.lead}</p>
              <ul className="mt-3 flex-1 list-disc space-y-1.5 pl-5 text-ink-soft marker:text-wax">
                {f.points.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
              <Link href={f.href} className="mt-5 self-start font-medium text-wax underline-offset-4 hover:underline">
                {f.cta} →
              </Link>
            </div>
          ))}
        </div>
      </section>

      <section>
        <SectionTitle kicker="Step by step" title="How a drop works" />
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

      <section>
        <SectionTitle kicker="Privacy" title="What goes on chain, and what never leaves your browser" />
        <div className="mt-8 grid gap-5 md:grid-cols-2">
          <div className="paper-card p-6">
            <h3 className="font-serif text-xl font-semibold">Public on chain</h3>
            <dl className="mt-3 space-y-3 text-ink-soft">
              {PUBLIC.map(([k, v]) => (
                <div key={k}>
                  <dt className="font-medium text-ink">{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
          </div>
          <div className="paper-card p-6">
            <h3 className="font-serif text-xl font-semibold">Stays with you</h3>
            <dl className="mt-3 space-y-3 text-ink-soft">
              {PRIVATE.map(([k, v]) => (
                <div key={k}>
                  <dt className="font-medium text-ink">{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </section>

      <section className="grid gap-8 md:grid-cols-2">
        <div>
          <SectionTitle kicker="Security" title="Why nobody can steal a claim" />
          <ul className="mt-4 space-y-3 text-ink-soft">
            <li>
              <b className="text-ink">The subject names you.</b> It is signed, and the realm requires it to contain the caller&apos;s
              address, so a copied email or a front-run transaction is worthless to anyone else.
            </li>
            <li>
              <b className="text-ink">Only signed headers count.</b> Prepended or altered unsigned headers are ignored or rejected, and a
              message must carry exactly one From line.
            </li>
            <li>
              <b className="text-ink">The From domain must match the signer.</b> A key for one domain cannot vouch for another.
            </li>
            <li>
              <b className="text-ink">Weak crypto is refused.</b> No rsa-sha1, no keys under 1024 bits, and expired or revoked signatures
              fail.
            </li>
            <li>
              <b className="text-ink">Keys are public.</b> Every provider key in the registry can be checked against DNS with one{" "}
              <code className="font-mono text-sm">dig</code>.
            </li>
          </ul>
        </div>
        <div>
          <SectionTitle kicker="Trust" title="Where the keys come from" />
          <p className="mt-3 text-ink-soft">
            A chain can&apos;t query DNS, so provider keys are registered on chain. Each key carries a tier, and every badge records the
            tier it was minted with, so a realm can decide which tiers it accepts.
          </p>
          <div className="mt-4 space-y-3">
            {TIERS.map(([t, d]) => (
              <div key={t} className="flex gap-4 rounded-xl border border-line bg-white/60 p-4">
                <Seal label={t} tier={t} size={56} />
                <div>
                  <p className="font-medium">{t === "dnssec" ? "DNSSEC" : t[0].toUpperCase() + t.slice(1)}</p>
                  <p className="text-sm text-ink-soft">{d}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="grid items-start gap-8 md:grid-cols-2">
        <div>
          <SectionTitle kicker="For builders" title="Gate your realm with two lines">
            Import the realm and call it. HasDomain checks an exact domain, and HasDomainSuffix checks a suffix such as .edu or .ac.uk.
            DomainOf, BadgeTier and BadgeSince tell you which domain, at what trust level, and since when. The{" "}
            <a className="underline" href={pkgUrl(config.faucetPkg)}>
              edu faucet
            </a>{" "}
            is a working example: 1 GNOT a week for verified students.
          </SectionTitle>
          <div className="mt-4 flex flex-wrap gap-4 text-sm">
            <Link href="/integrate" className="font-medium text-wax underline-offset-4 hover:underline">
              Integration guide →
            </Link>
            <a href={pkgUrl(config.dkimPkg)} className="font-medium text-wax underline-offset-4 hover:underline">
              p/dkim library →
            </a>
          </div>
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

      <section>
        <SectionTitle kicker="Under the hood" title="Real cryptography, inside the VM" />
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {TECH.map(([t, d]) => (
            <div key={t} className="rounded-xl border border-line bg-white/60 p-5">
              <p className="font-serif text-lg font-semibold">{t}</p>
              <p className="mt-1 text-sm text-ink-soft">{d}</p>
            </div>
          ))}
        </div>
      </section>

      <section>
        <SectionTitle kicker="FAQ" title="Questions people ask" />
        <div className="mt-6 divide-y divide-line rounded-2xl border border-line bg-white/60">
          {FAQ.map(([q, a]) => (
            <details key={q} name="faq" className="group px-6 py-4">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium">
                {q}
                <span className="text-wax transition group-open:rotate-45">+</span>
              </summary>
              <div className="mt-2 max-w-3xl text-ink-soft">{a}</div>
            </details>
          ))}
        </div>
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
