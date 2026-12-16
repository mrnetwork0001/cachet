# Cachet

[![Cachet: watch the demo](docs/images/banner.png)](https://www.youtube.com/watch?v=eWJ44zzz8Dg)

**Send GNOT to any email address. Gate any realm by email domain.**
DKIM signatures, verified inside GnoVM: no oracle, no bot, no backend.

| | |
| --- | --- |
| Web app | https://cachet-dkim.vercel.app |
| Demo video (2:51) | https://www.youtube.com/watch?v=eWJ44zzz8Dg |
| Realm (gnoweb) | https://onyx.testnets.gno.land/r/g14c68dk4thcz9kp832xxz88eyn37kwrgdq96k6m/cachet |
| DKIM library | https://onyx.testnets.gno.land/p/g14c68dk4thcz9kp832xxz88eyn37kwrgdq96k6m/dkim |
| Demo consumer | https://onyx.testnets.gno.land/r/g14c68dk4thcz9kp832xxz88eyn37kwrgdq96k6m/edufaucet |
| Recovery vault | https://onyx.testnets.gno.land/r/g14c68dk4thcz9kp832xxz88eyn37kwrgdq96k6m/vault |
| Email-oracle escrow | https://onyx.testnets.gno.land/r/g14c68dk4thcz9kp832xxz88eyn37kwrgdq96k6m/escrow |
| Chain | Gno.land Onyx testnet (`onyx-1`) |
| Mainnet (`gnoland-1`) DKIM library | https://gno.land/p/g14c68dk4thcz9kp832xxz88eyn37kwrgdq96k6m/dkim (live since 2026-12-16) |
| Mainnet (`gnoland-1`) realms | `gno.land/r/g14c68dk4thcz9kp832xxz88eyn37kwrgdq96k6m/{cachet,edufaucet,vault,escrow}`: submitted 2026-12-16, waiting for mainnet's package approvers to enable them |

**Status.** Deployed code can't be changed, so the Onyx realms run the code from
before the final audit. Mainnet is deployed from this repository's current code,
which adds the audit fixes listed under [Threat model](#threat-model). Mainnet
reviews all new code: a submitted package is parked until one of the chain's
package approvers enables it. `p/dkim` was enabled on 2026-12-16; the four realms
are in the queue. The web app switches to mainnet once `r/cachet` is live.

## Why

Your email is already a cryptographic identity. Gmail, Outlook, Proton, GitHub and
every university mail server sign each message they send (DKIM, RFC 6376), and
they publish the public key in DNS. Cachet checks that signature on chain. That
means:

- **An inbox becomes a wallet you can pay.** Send 5 GNOT to `friend@uni.edu`.
  They don't need a wallet yet. They claim it by sending one email from that inbox.
- **A domain becomes a credential any realm can check.** Prove you control an
  `@mit.edu` mailbox once; afterwards any realm can call
  `cachet.HasDomainSuffix(addr, ".edu")`.

## What you can build on a signed email

| Feature | Page | What it does |
| --- | --- | --- |
| **Email drops** | `/send` | Pay any inbox. The recipient claims by sending one email from that inbox. |
| **Email airdrop** | `/send/airdrop` | Paste a list of emails and amounts; up to 20 drops per Adena approval, one claim link each. |
| **Domain badges** | `/badge` | Prove `@company.com` once; any realm checks `cachet.HasDomain(addr, "company.com")`. |
| **Edu faucet** | `/faucet` | 1 GNOT a week for holders of a university badge (`.edu`, `.ac.uk`, `.edu.au`, `.ac.jp`), built on `cachet.HasDomainSuffix`. |
| **Verification pages** | `/id/<addr>` | A public page per address with a share image and an embeddable seal (`/id/<addr>/seal.svg`) drawn live from the chain. |
| **Recovery vault** | `/vault` | GNOT you can recover with your inbox: from a new wallet, send one email from your recovery address and the vault moves after a delay you chose, unless the old wallet cancels. |
| **Email-oracle escrow** | `/escrow` | Lock a bounty that pays out when a DKIM-signed email proves the event, e.g. GitHub's "Merged #42 into main". The body hash is verified too. |

## Screenshots

Recorded on the live app on Onyx, with a real Gmail proof. The sender's address is blurred.

| | |
| --- | --- |
| ![Claiming a drop: the signed email is checked in the browser before the claim](docs/images/claim.jpg) | ![A domain badge, verified @gmail.com](docs/images/badge.jpg) |
| **Claim with one email.** Drop in the `.eml`; the signature is checked in your browser, then by the realm. | **Domain badge.** Any realm can check it with `cachet.HasDomain` or `cachet.HasDomainSuffix`. |
| ![Edit one byte of a signed email and it is rejected](docs/images/forge.jpg) | ![The public DKIM key registry](docs/images/keys.jpg) |
| **Edit one byte, it's rejected.** The landing page's forge uses the same rules as the realm. | **Public key registry.** Every key can be checked against DNS with one `dig`. |

## Try it in 60 seconds

1. Install [Adena](https://adena.app), switch to Onyx and get test GNOT from the
   [faucet](https://faucet.gno.land).
2. Open [/verify](https://cachet-dkim.vercel.app/verify) and drop in any `.eml` you
   have (Gmail: ⋮ → *Download message*). The signature is checked twice: in
   your browser, and on chain via a free query. Press **Flip one byte** and both
   checks fail.
3. Open [/badge](https://cachet-dkim.vercel.app/badge). From the inbox you want
   to prove, send an email with the subject it shows (`cachet:<your address>`) to
   **another** inbox you own, in Bcc. Download it there and drop it in. (Gmail
   doesn't sign mail you send to your own address, so that copy can't be
   verified.) You get a domain badge with an SVG seal on gnoweb.
4. Open [/send](https://cachet-dkim.vercel.app/send) and send 1 GNOT to a friend's
   email. Share the link and watch them claim it.

## How it works

```mermaid
sequenceDiagram
    participant S as Sender
    participant R as r/cachet
    participant C as Recipient
    participant M as Mail provider
    S->>R: CreateDrop(sha256("cachet-drop:v1:" + email + ":" + salt)) + GNOT
    S-->>C: link /claim/<id>#<salt> (the salt never touches a server)
    C->>M: email from that inbox (Bcc to another), Subject "cachet:<wallet address>"
    M-->>C: message signed with DKIM
    Note over C: browser strips the body and unsigned headers,<br/>checks the signature locally, shows what will be sent
    C->>R: ClaimDrop(id, salt, signed headers)
    R->>R: p/dkim verifies RSA/Ed25519 signature against registry key
    R->>R: Subject names the caller, From hashes to the commitment
    R-->>C: GNOT
```

**Email drops.** The sender locks GNOT behind a salted hash of the recipient's
address. Only that hash goes on chain. The salt rides in the link fragment
(after `#`), which browsers never send to a server. To claim, the recipient
submits DKIM-signed headers whose From address hashes to the commitment. If
nobody claims before the expiry, the sender takes the GNOT back.

**Domain badges.** The same kind of proof, minus the drop, records
`address → domain` (one badge per mailbox, re-claimable with a fresh email
within 30 days). The realm stores the domain only, never the full address.

**Key registry.** DKIM keys live in DNS, which a chain cannot read, so keys are
registered on chain with a visible trust tier:

| Tier | How the key got there | Who can add it |
| --- | --- | --- |
| `seeded` | Copied from public DNS by the admin; anyone can re-check it with one `dig` | admin |
| `witnessed` | Proposed with a 1 GNOT bond, active after a 24 h dispute window | anyone |
| `dnssec` | Proven from the DNSSEC chain of trust (roadmap) | anyone |

Every badge records which key and tier it used, so a consumer can require, for
example, `BadgeTier(addr) != "witnessed"`. Nobody can propose a witnessed key
for a domain that already has seeded keys (gmail.com, github.com, …), and the
escrow and the edu faucet accept only `seeded` and `dnssec` keys, because they
move funds on a proof.

**The edu faucet** (`r/edufaucet`) is a working consumer: 1 GNOT a week to any
address with a `.edu`, `.ac.uk`, `.edu.au` or `.ac.jp` badge. The weekly limit
is per mailbox (`BadgeMailbox`), since one inbox can move its badge to a new
address.

## Integrate in two lines

```go
import "gno.land/r/g14c68dk4thcz9kp832xxz88eyn37kwrgdq96k6m/cachet"

func Join(cur realm) {
    if !cachet.HasDomainSuffix(cur.Previous().Address(), ".edu") {
        panic("students only")
    }
    // ...
}
```

Also available: `HasDomain(addr, "mit.edu")`, `DomainOf(addr)`,
`BadgeTier(addr)`, `BadgeSince(addr)`, `DomainCount(domain)`, and
`VerifyHeaders(headers)` for a free read-only check. Use `p/dkim` directly to
verify anything else that is DKIM-signed.

## Technical deep dive

`p/dkim` is a from-scratch DKIM verifier in Gno (≈1,250 lines):

- **Canonicalization:** RFC 6376 *simple* and *relaxed* for headers. Signed
  header instances are picked bottom-up from `h=`. The verified signature is
  excluded, and its own `b=` value is blanked for the signing input.
- **RSA-SHA256:** PKCS#1 v1.5 using GnoVM's native `crypto/modexp`. The whole
  encoded block (`00 01 FF… 00 DigestInfo hash`) is compared, not just the hash.
  Keys of 1024 to 4096 bits are accepted. `rsa-sha1` is rejected.
- **Ed25519-SHA256** (RFC 8463): `crypto/ed25519` over the SHA-256 of the
  signing input.
- **DER:** a small parser for SubjectPublicKeyInfo and bare PKCS#1 RSA keys.
- **Policy checks:** `from` must be signed, and there must be exactly one From
  header. The From domain must equal `d=` or sit under it. `i=` must sit within
  `d=` (exactly `d=` when the key has `t=s`). Expired signatures (`x=`) are
  rejected, as are revoked keys (`p=`).
- **Body hash is deliberately not checked.** The body never leaves the user's
  browser. Everything Cachet relies on (From, Subject, Date) is in the signed
  headers, and `l=` body-length tricks have nothing to attack.

The same algorithm is ported to TypeScript with WebCrypto (`web/lib/dkim.ts`).
The app therefore shows exactly what the realm will decide before anyone signs
a transaction.

### Gas

Verification gas is from the `p/dkim` benchmarks. The rest was measured on a
local gno 1.8.1 node, whose stdlibs are byte-identical to Onyx's, and checked
on Onyx itself by `web/e2e/onyx.mjs` (Dec 15, 2026): `CreateDrop` 9.6 M,
`CreateVault` 6.7 M, `Deposit` 5.6 M, `Withdraw` 5.5 M, `CreateEscrow` 9.6 M.

| Operation | Gas | Storage deposit |
| --- | --- | --- |
| Verify RSA-2048 (stripped headers) | ≈ 9.4 M | — |
| Verify Ed25519 | ≈ 6.3 M | — |
| `ClaimBadge` | ≈ 27 M | ≈ 0.64 GNOT |
| `ClaimDrop` | ≈ 27 M | ≈ 0.02 GNOT |
| `CreateDrop` | ≈ 10–14 M | ≈ 0.35 GNOT |
| `ProposeKey` | ≈ 17 M | ≈ 0.46 GNOT |
| Airdrop, 20 `CreateDrop` in one tx | ≈ 50–64 M | ≈ 0.35 GNOT each |
| `CreateVault` / `StartRecovery` | ≈ 7–10 M / ≈ 32 M | — |
| `CreateEscrow` / `Release` (10 KB body) | ≈ 10–13 M / ≈ 35 M | — |
| Deploy `p/dkim` / `r/cachet` (Onyx) | 116 M / 90 M | 7.4 / 11.3 GNOT |
| Deploy `r/vault` / `r/escrow` (Onyx) | 41 M / 59 M | ≈ 7.1 GNOT together |

Getting verification from ~52 M down to ~9 M meant working around the
interpreter's costs. Bytes are sliced, not appended one at a time. Base64 is
decoded in a single pass with a lookup table. Headers are parsed in one scan.
Registry keys are stored pre-parsed, so a claim never re-parses DER.
The escrow takes the body already canonicalized plus the byte offset of its
phrase: the chain hashes it natively and compares a few bytes. If the hash
equals `bh=`, the bytes are exactly what the domain signed, so nothing is lost,
and a GitHub-sized body costs ≈ 34 M gas instead of 600 M+.

## Threat model

| Threat | Defense |
| --- | --- |
| A copied email or transaction is replayed by another address | The signed Subject must be exactly `cachet:<caller address>` |
| An auto-reply or reply ("Re: cachet:g1attacker") from the victim's inbox | Same: a Subject that merely contains the address is refused |
| Front-running a claim from the mempool | Same: the proof only works for the address it names |
| Header injection (an extra From above the signed one) | Bottom-up instance selection; exactly one From header allowed |
| Altering an unsigned header | Only signed header values are ever read |
| `l=` body-length tricks | Drops, badges and the vault never use the body; the escrow refuses `l=` signatures and checks `bh=` |
| A comment imitating a GitHub merge notification | Escrow conditions can require the signed Message-ID (`/issue_event/`), which comments don't have |
| A look-alike repository (`xacme/widgets` merging a PR titled "[acme/widgets]") | The GitHub template anchors the Message-ID at its start: `<acme/widgets/pull/7/issue_event/` |
| A hacked inbox draining a vault | Recovery waits out a 1–30 day delay during which the owner can cancel |
| A fake key in the registry | Tiers (seeded / witnessed with bond and dispute / dnssec), shown on every badge; no witnessed keys for seeded domains; the escrow and the edu faucet pay out only on seeded or dnssec keys |
| Weak crypto | No `rsa-sha1`, no keys under 1024 bits, exact PKCS#1 v1.5 padding |
| Guessing who a drop is for | Only `sha256(prefix + email + 128-bit salt)` is stored |
| Key rotation | Keys are indexed by (domain, selector); badges remember which key they used |

**Honest limitations**

- **Claiming reveals your address.** The From header is part of the
  transaction data. The app says this before you sign. A zk-email mode is on
  the roadmap.
- **Gmail, GitHub and Outlook keys can't be proven trustlessly yet.** `.com` is
  signed with ECDSA P-256, which GnoVM lacks natively, and `gmail.com` has no DS
  record at all. Those keys are therefore `seeded` (checkable with `dig`, but
  admin-added) or `witnessed`.
- **Compromised email accounts** are out of scope, just as with Web2 email
  recovery.
- **DKIM keys rotate.** An email signed with a retired selector fails until the
  new key is registered (anyone can propose it).
- **Witnessed keys are only as good as their dispute window.** Drops, badges and
  the vault accept them so that any domain works, not only seeded ones. A fake
  key that nobody disputes within 24 h could forge mail for its (unseeded)
  domain. Stealing a drop that way would still need the claim link's secret
  salt, and a vault recovery can still be cancelled during its delay. The escrow
  and the edu faucet accept only seeded and DNSSEC keys. A consumer that cares
  checks `BadgeTier`.
- **Addresses are matched exactly.** A drop sent to `john.smith@gmail.com` can't
  be claimed with mail from `johnsmith@gmail.com`; Gmail's dot and `+tag`
  aliases are not folded. An unclaimed drop goes back to the sender at expiry.

## Tests

```sh
cd gno && gno test ./p/dkim ./r/cachet ./r/edufaucet ./r/vault ./r/escrow
cd web && npm test                                      # browser port vs the same vectors
cd tools/vectorgen && go run .                          # regenerate vectors
```

- **Vectors are generated, not hand-written.** `tools/vectorgen` signs messages
  with fixed test keys and checks each expected result with
  [go-msgauth](https://github.com/emersion/go-msgauth), a widely used Go DKIM
  library. The suite covers relaxed and simple canonicalization, Ed25519,
  multiple signatures, folded headers, tampered headers and signatures,
  expiry, wrong `i=`, unsigned From, and header injection. In three cases
  Cachet is deliberately stricter than go-msgauth (prepended From, misaligned
  From, look-alike domain); each is documented.
- **The browser port must match.** The TypeScript port is tested against the
  same vectors. Its header stripping is checked byte-for-byte against the Go
  implementation.
- **End to end.** The scripts in `web/e2e/` drive the real UI in headless
  Chrome against a local `gnodev` chain, with two wallets signing through
  local gnokey keys (`harness.mjs`). `flow.mjs` covers send, claim, refused
  double claim, wrong recipient, verify and tamper, and badge. `vault.mjs`
  covers a recovery started from a second wallet and cancelled by the owner.
  `airdrop.mjs` sends 23 drops in two transactions and claims one.
  `profile.mjs` covers verification pages and embeds. `escrow.mjs` checks that
  a comment imitating a merge is refused and that the real notification pays
  the bounty. `onyx.mjs` runs against the live testnet with a separate funded
  wallet: a drop, a two-drop airdrop, a vault opened, topped up and emptied, an
  escrow, and the profile, keys and verify pages.

## Deploy

The same key deploys the same paths on both networks. Every step is simulated
first (free), then paid at the measured gas plus 10%. Packages that already
exist are skipped, so the scripts are safe to rerun.

Mainnet runs the `inert` code-submission policy: `addpkg` only parks a package
(listed by the `vm/qinertpaths` query) until a package approver enables it, and
the storage deposit is charged at that point. `deploy.sh` treats a parked package
as submitted and moves on. Approvers must enable `p/dkim` before the realms,
which import it. Provider keys can only be seeded once `r/cachet` is live.

```sh
scripts/deploy.sh                              # Onyx testnet (onyx-1)
scripts/seed-providers.sh                      # register the provider keys

NETWORK=mainnet scripts/deploy.sh              # Gno.land mainnet (gnoland-1)
NETWORK=mainnet scripts/seed-providers.sh
```

The web app reads `NEXT_PUBLIC_NETWORK` (`testnet` or `mainnet`); see
`web/.env.example`. It is a Next.js app that keeps no server state; Vercel or
any Node host works.

## Repository

```
gno/p/dkim         DKIM verifier library
gno/r/cachet       drops, badges, key registry, gnoweb pages and SVG seals
gno/r/edufaucet    demo consumer
gno/r/vault        email recovery vault
gno/r/escrow       email-oracle escrow (verifies the body hash)
web/               Next.js app (no backend; Adena + JSON-RPC)
tools/vectorgen    test-vector generator (Go, go-msgauth)
scripts/deploy.sh  idempotent deploy to onyx-1, or gnoland-1 with NETWORK=mainnet
scripts/seed-providers.sh  registers the 12 provider DKIM keys from DNS
```

## Roadmap

1. **DNSSEC tier.** `proton.me` is RSA (algorithm 8) from the root down, so it
   can be proven today with `crypto/modexp`.
2. **P-256 in pure Gno.** This would make `.com` DNSSEC chains trustless.
3. **zk-email privacy mode.** Claim without revealing the address.
4. **Email recovery for multisigs.**

## License

MIT. See [LICENSE](LICENSE). Not affiliated with Gno.land or NewTendermint.
