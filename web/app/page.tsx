import Link from "next/link";
import type { ReactNode } from "react";
import { Seal } from "@/components/Seal";
import { Mark } from "@/components/Mark";
import { Forge } from "@/components/Forge";
import { ProofLog } from "@/components/ProofLog";
import { LiveFeed, LiveStats } from "@/components/Live";
import { config, pkgUrl, realmUrl } from "@/lib/config";

// The domains whose keys scripts/seed-providers.sh puts on chain.
const PROVIDERS = ["gmail.com", "outlook.com", "hotmail.com", "live.com", "yahoo.com", "proton.me", "protonmail.com", "pm.me", "github.com"];

const MODULES: { span: string; href: string; title: string; call: string; body: string }[] = [
  {
    span: "md:col-span-4",
    href: "/send",
    title: "Email drops",
    call: "cachet.CreateDrop(commitment, days, memo)",
    body: "Pay someone who has never heard of Gno.land. Lock any amount from 0.01 GNOT and share one link: only someone who can send mail from that address can claim it. Unclaimed after the days you choose? Take it back.",
  },
  {
    span: "md:col-span-2",
    href: "/badge",
    title: "Domain badges",
    call: "cachet.HasDomain(addr, domain)",
    body: "One email from your inbox turns @yourschool.edu into an on-chain credential. The address itself is never stored.",
  },
  {
    span: "md:col-span-2",
    href: "/vault",
    title: "Recovery vault",
    call: "vault.StartRecovery(id, salt, headers)",
    body: "Lose your key, keep your funds: your inbox moves the vault to a new wallet after a delay you set.",
  },
  {
    span: "md:col-span-2",
    href: "/escrow",
    title: "Email-oracle escrow",
    call: "escrow.Release(id, headers, body, at)",
    body: "A bounty that pays out when anyone submits GitHub's signed \"merged\" email for the pull request.",
  },
  {
    span: "md:col-span-2",
    href: "/send/airdrop",
    title: "Airdrops",
    call: "20 drops per approval",
    body: "Paste up to 200 emails and amounts. Each recipient gets their own claim link.",
  },
  {
    span: "md:col-span-2",
    href: "/verify",
    title: "Verify playground",
    call: "cachet.VerifyHeaders(headers)",
    body: "Drop in any .eml and see DKIM checked in your browser and by the realm. No wallet, no transaction.",
  },
  {
    span: "md:col-span-2",
    href: "/keys",
    title: "Key registry",
    call: "cachet.ProposeKey(domain, selector, txt)",
    body: "Every provider key, its trust tier and who added it. Missing your university? Propose its key.",
  },
  {
    span: "md:col-span-2",
    href: "/id",
    title: "Public profiles",
    call: "/id/<address>",
    body: "A verification page for any address, and a live seal to embed in a README or a website.",
  },
];

const STEPS = [
  ["01", "Send", "Pick an email and an amount. Your browser hashes the address with a random salt; only the hash goes on chain. The salt travels in the claim link you share."],
  ["02", "Prove", "The recipient sends one email from that inbox, subject cachet:<their address>, to another inbox they own, and drops the .eml in. Only the signed headers leave the browser; the body never does."],
  ["03", "Claim", "The realm checks the DKIM signature with crypto/modexp, matches the From address to the hash, and pays out. The same kind of email, on /badge, earns a domain badge."],
];

const PUBLIC = [
  ["When you send a drop", "the amount, your note, the expiry and a salted SHA-256 hash of the recipient's address. Not the address."],
  ["When someone claims", "the signed headers of their proof email, including the From address. The app warns before signing."],
  ["When you claim a badge", "your wallet, the email's domain and a one-way hash of the mailbox, so one inbox backs one badge. The full address appears once, in the claim transaction."],
];

const PRIVATE = [
  ["The email body", "is stripped in your browser before anything is sent. Cachet never needs it."],
  ["Unsigned headers", "such as Received lines, routing and spam scores, are removed in your browser."],
  ["The claim salt", "stays after the # in the link, a part browsers never send to any server."],
  ["Your files", "are read locally. Cachet has no backend: the app talks only to the chain and your wallet."],
];

const TIERS = [
  ["seeded", "Copied from public DNS by the registry admin. Anyone can re-check it with one dig command."],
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

const FAQ: [string, ReactNode][] = [
  [
    "What is DKIM?",
    <>
      DomainKeys Identified Mail. Your mail provider signs every message it sends with a private key, and publishes the matching public
      key in DNS. Receiving servers use it to reject forged mail. Cachet uses the same signature as proof that you control an address.
    </>,
  ],
  [
    "Why do I have to send an email?",
    <>
      A signed email shows that someone with access to the mailbox sent it. Putting <code className="font-mono text-sm">cachet:&lt;your wallet&gt;</code>{" "}
      in the Subject ties that proof to your wallet. The Subject is signed too, so no one else can reuse your email, not even by copying
      your transaction. Send it to another inbox you own, in Bcc: mail sent to your own address may never leave your provider, and then
      it carries no signature.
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
      to check it. A badge stores the domain and a one-way hash of the mailbox, not the address itself. Use a mailbox you are happy to link to your wallet. A zero-knowledge mode that hides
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
        This site runs on the Gno.land Onyx testnet ({config.chainId}), where test GNOT has no value. On mainnet (gnoland-1), the DKIM library{" "}
        <a className="underline" href="https://gno.land/p/g14c68dk4thcz9kp832xxz88eyn37kwrgdq96k6m/dkim">
          is live
        </a>
        . The realms are submitted with the same key at the same paths. They go live when mainnet&apos;s package approvers enable them, as
        mainnet does for all new code. This site then switches to mainnet.
      </>
    ) : (
      <>
        Yes. This site runs on Gno.land mainnet ({config.chainId}), and the GNOT is real. An earlier version of the same realms runs on the
        Onyx testnet for trying things out with free test GNOT.
      </>
    ),
  ],
];

function SectionTitle({ n, kicker, title, children }: { n: string; kicker: string; title: ReactNode; children?: ReactNode }) {
  return (
    <div className="max-w-3xl">
      <p className="flex items-center gap-3 font-mono text-[11px] tracking-[0.16em] text-ink-soft uppercase">
        <span className="text-wax">{n}</span>
        <span className="h-px w-8 bg-line" />
        {kicker}
      </p>
      <h2 className="mt-3 text-4xl font-semibold tracking-tight sm:text-5xl">{title}</h2>
      {children && <p className="mt-4 leading-relaxed text-ink-soft">{children}</p>}
    </div>
  );
}

export default function Home() {
  return (
    <div className="space-y-28">
      {/* HERO */}
      <section className="grid items-center gap-12 pt-4 lg:grid-cols-[1.05fr_1fr] lg:pt-10">
        <div className="min-w-0">
          <p className="font-mono text-xs text-ink-soft">DKIM signatures, verified inside GnoVM</p>
          <h1 className="mt-6 text-[40px] leading-[1.04] font-semibold tracking-[-0.035em] sm:text-7xl">
            Email is the
            <br />
            <span className="text-wax">identity layer</span>
            <br />
            you already have.
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-ink-soft">
            Send GNOT to any email. Gate any realm by domain. Every email you send is already signed by your provider; Cachet checks that
            signature on chain, so an inbox becomes a wallet you can pay and an <code className="font-mono text-base text-ink">@mit.edu</code>{" "}
            becomes a credential any realm can trust.
          </p>
          <div className="mt-9 grid gap-3 text-center sm:flex sm:flex-wrap sm:text-left">
            <Link href="/send" className="rounded-lg bg-wax px-5 py-3 font-semibold text-paper hover:bg-wax-dark">
              Send to an email
            </Link>
            <Link href="/badge" className="rounded-lg bg-ink px-5 py-3 font-medium text-paper hover:bg-white">
              Get a domain badge
            </Link>
            <Link href="/integrate" className="rounded-lg border border-line px-5 py-3 font-medium hover:border-ink-soft">
              For developers
            </Link>
          </div>
          <dl className="mt-12 grid max-w-lg grid-cols-3 border-t border-line pt-5 text-sm">
            {[
              ["Verifier", "the realm"],
              ["Oracles", "none"],
              ["Keys", "public DNS"],
            ].map(([k, v]) => (
              <div key={k}>
                <dt className="font-mono text-[11px] tracking-[0.12em] text-ink-soft uppercase">{k}</dt>
                <dd className="mt-1 font-medium">{v}</dd>
              </div>
            ))}
          </dl>
        </div>
        <ProofLog />
      </section>

      {/* PROVIDERS + STATS */}
      <section className="space-y-10">
        <div className="flex flex-col gap-4 border-y border-line py-5 md:flex-row md:items-center md:gap-8">
          <p className="shrink-0 font-mono text-[11px] tracking-[0.12em] text-ink-soft uppercase">Provider keys on chain</p>
          <ul className="flex flex-wrap gap-x-6 gap-y-2 font-mono text-sm text-ink">
            {PROVIDERS.map((p) => (
              <li key={p}>{p}</li>
            ))}
            <li className="text-ink-soft">
              any other domain, via the{" "}
              <Link href="/keys" className="underline underline-offset-4 hover:text-ink">
                registry
              </Link>
            </li>
          </ul>
        </div>
        <LiveStats />
      </section>

      {/* THE IDEA */}
      <section className="grid items-start gap-10 md:grid-cols-[1fr_1.1fr]">
        <SectionTitle n="01" kicker="the idea" title="Your inbox already has a private key.">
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
            <b className="text-ink">Cachet verifies those signatures inside GnoVM.</b> Proving you control an address takes one email. There is no bot to trust, no server holding your data and no off-chain attestation. The realm runs the RSA or Ed25519
            math itself.
          </p>
          <p>
            <b className="text-ink">The result is two building blocks:</b> money that can be sent to an email address, and an
            &ldquo;owns an @domain mailbox&rdquo; check any realm can call.
          </p>
        </div>
      </section>

      {/* MODULES */}
      <section>
        <SectionTitle n="02" kicker="modules" title="Eight tools, one proof." />
        <div className="mt-10 grid gap-4 md:grid-cols-6">
          {MODULES.map((m) => (
            <Link
              key={m.href}
              href={m.href}
              className={`group rounded-xl border border-line bg-paper-2 p-6 transition hover:border-ink-soft/50 hover:bg-[#10151a] ${m.span}`}
            >
              <span className="font-mono text-xs text-ink-soft">{m.href}</span>
              <h3 className="mt-4 text-xl font-semibold group-hover:text-wax">{m.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-ink-soft">{m.body}</p>
              <p className="mt-5 truncate font-mono text-xs text-cyan/80">{m.call}</p>
            </Link>
          ))}
        </div>
      </section>

      {/* HOW A DROP WORKS */}
      <section>
        <SectionTitle n="03" kicker="step by step" title="How a drop works." />
        <div className="mt-10 grid gap-4 md:grid-cols-3">
          {STEPS.map(([n, t, d]) => (
            <div key={n} className="paper-card p-6">
              <p className="font-mono text-sm text-wax">{n}</p>
              <h3 className="mt-3 text-xl font-semibold">{t}</h3>
              <p className="mt-2 text-sm leading-relaxed text-ink-soft">{d}</p>
            </div>
          ))}
        </div>
      </section>

      {/* FORGE */}
      <section>
        <SectionTitle n="04" kicker="try to break it" title="Edit one byte. Watch it fail.">
          A DKIM-signed test email (signed with a demo key for example.com), checked in your browser with the same rules the realm runs. Change the sender or the subject.
        </SectionTitle>
        <div className="mt-10">
          <Forge />
        </div>
      </section>

      {/* PRIVACY */}
      <section>
        <SectionTitle n="05" kicker="privacy" title="What goes on chain, and what never leaves your browser." />
        <div className="mt-10 grid gap-4 md:grid-cols-2">
          {(
            [
              ["Public on chain", PUBLIC],
              ["Stays with you", PRIVATE],
            ] as const
          ).map(([h, rows]) => (
            <div key={h} className="paper-card p-6">
              <h3 className="font-mono text-[11px] tracking-[0.12em] text-wax uppercase">{h}</h3>
              <dl className="mt-4 space-y-3 text-sm text-ink-soft">
                {rows.map(([k, v]) => (
                  <div key={k}>
                    <dt className="font-medium text-ink">{k}</dt>
                    <dd className="mt-0.5 leading-relaxed">{v}</dd>
                  </div>
                ))}
              </dl>
            </div>
          ))}
        </div>
      </section>

      {/* SECURITY + TRUST */}
      <section className="grid gap-12 md:grid-cols-2">
        <div>
          <SectionTitle n="06" kicker="security" title="Why nobody can steal a claim." />
          <ul className="mt-6 space-y-4 text-ink-soft">
            {[
              [
                "The subject names you.",
                "It is signed, and the realm requires it to be exactly cachet: plus the caller's address, so a copied email, a front-run transaction or a tricked auto-reply is worthless to anyone else.",
              ],
              ["Only signed headers count.", "Prepended or altered unsigned headers are ignored or rejected, and a message must carry exactly one From line."],
              ["The From domain must match the signer.", "A key for one domain cannot vouch for another."],
              ["Weak crypto and stale proofs are refused.", "No rsa-sha1, no keys under 1024 bits, no revoked keys, and old emails expire: a badge needs one from the last 30 days, a vault recovery one from the last 7."],
              ["Keys are public.", "Every provider key in the registry can be checked against DNS with one dig."],
            ].map(([b, t]) => (
              <li key={b} className="flex gap-3">
                <span className="mt-[9px] h-px w-3 shrink-0 bg-wax" />
                <span>
                  <b className="text-ink">{b}</b> {t}
                </span>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <SectionTitle n="07" kicker="trust" title="Where the keys come from.">
            A chain can&apos;t query DNS, so provider keys are registered on chain. Each key carries a tier, and every badge records the tier
            it was minted with, so a realm can decide which tiers it accepts.
          </SectionTitle>
          <div className="mt-6 space-y-3">
            {TIERS.map(([t, d]) => (
              <div key={t} className="flex gap-4 rounded-xl border border-line bg-paper-2 p-4">
                <Seal label={t} tier={t} size={56} />
                <div>
                  <p className="font-mono text-sm text-ink">{t}</p>
                  <p className="mt-0.5 text-sm text-ink-soft">{d}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* BUILDERS */}
      <section className="grid items-center gap-10 lg:grid-cols-2">
        <div>
          <SectionTitle n="08" kicker="integrate" title="An allowlist in two lines.">
            Cachet is a realm, not an SDK. HasDomain checks an exact domain and HasDomainSuffix a suffix such as .edu or .ac.uk; DomainOf,
            BadgeTier and BadgeSince say which domain, at what trust level and since when. The{" "}
            <Link className="text-ink underline underline-offset-4" href="/faucet">
              edu faucet
            </Link>{" "}
            is a working example: 1 GNOT a week for verified students.
          </SectionTitle>
          <div className="mt-6 flex flex-wrap gap-5 font-mono text-sm">
            <Link href="/integrate" className="text-wax hover:underline">
              Integration guide
            </Link>
            <a href={pkgUrl(config.dkimPkg)} className="text-wax hover:underline">
              p/dkim library
            </a>
          </div>
        </div>
        <div className="min-w-0 overflow-hidden rounded-xl border border-line bg-paper-2">
          <div className="flex items-center gap-2 border-b border-line px-4 py-2.5 font-mono text-xs text-ink-soft">
            <span>students.gno</span>
          </div>
          <pre className="overflow-x-auto p-5 font-mono text-[13px] leading-relaxed">
            <span className="text-[#c792ea]">import</span> <span className="text-[#f2c56b]">&quot;{config.pkg}&quot;</span>
            {"\n\n"}
            <span className="text-[#c792ea]">func</span> <span className="text-cyan">Join</span>(cur realm) {"{"}
            {"\n    "}caller := cur.Previous().Address()
            {"\n    "}
            <span className="text-[#c792ea]">if</span> !cachet.<span className="text-cyan">HasDomainSuffix</span>(caller,{" "}
            <span className="text-[#f2c56b]">&quot;.edu&quot;</span>) {"{"}
            {"\n        "}
            <span className="text-cyan">panic</span>(<span className="text-[#f2c56b]">&quot;students only&quot;</span>)
            {"\n    }"}
            {"\n    "}
            <span className="text-ink-soft">{"// ..."}</span>
            {"\n}"}
          </pre>
        </div>
      </section>

      {/* TECH */}
      <section>
        <SectionTitle n="09" kicker="under the hood" title="Real cryptography, inside the VM." />
        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {TECH.map(([t, d]) => (
            <div key={t} className="rounded-lg border border-line bg-paper-2 p-5">
              <p className="font-mono text-sm text-ink">{t}</p>
              <p className="mt-2 text-sm leading-relaxed text-ink-soft">{d}</p>
            </div>
          ))}
        </div>
      </section>

      {/* FAQ */}
      <section>
        <SectionTitle n="10" kicker="faq" title="Questions people ask." />
        <div className="mt-8 divide-y divide-line rounded-2xl border border-line bg-paper-2">
          {FAQ.map(([q, a]) => (
            <details key={q} name="faq" className="group px-6 py-4">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium">
                {q}
                <span className="font-mono text-wax transition group-open:rotate-45">+</span>
              </summary>
              <div className="mt-2 max-w-3xl leading-relaxed text-ink-soft">{a}</div>
            </details>
          ))}
        </div>
      </section>

      {/* LIVE */}
      <section className="space-y-6">
        <SectionTitle n="11" kicker="live" title={<>Live from {config.chainId}.</>} />
        <LiveFeed />
        <p className="text-sm text-ink-soft">
          Also readable straight from the chain on{" "}
          <a className="text-ink underline underline-offset-4" href={realmUrl()}>
            gnoweb
          </a>
          .
        </p>
      </section>

      {/* CTA */}
      <section className="border-t border-line pt-20 pb-4 text-center">
        <Mark size={44} className="mx-auto text-wax" />
        <h2 className="mt-8 text-4xl font-semibold tracking-tight sm:text-6xl">
          Don&apos;t ask for a screenshot.
          <br />
          <span className="text-ink-soft">Ask for a signature.</span>
        </h2>
        <div className="mt-8 grid gap-3 sm:flex sm:flex-wrap sm:justify-center">
          <Link href="/badge" className="rounded-lg bg-wax px-5 py-3 font-semibold text-paper hover:bg-wax-dark">
            Get a badge
          </Link>
          <Link href="/verify" className="rounded-lg border border-line px-5 py-3 hover:border-ink-soft">
            Verify an email
          </Link>
        </div>
      </section>
    </div>
  );
}
