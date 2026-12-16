# Cachet: demo film, draft 1

Length: about 2 min 35 s. Narrator: Michael Onoja (ElevenLabs, as Sequitur).
Style: Sequitur/Truvian rules. One idea per shot, short sentence-case lines, black and
off-white grounds, one accent (Cachet green #5cf2a5), red only on a rejection.
Real footage of https://cachet-dkim.vercel.app on Onyx, real logos, word-synced captions.

| # | Time | Narration | On screen |
|---|---|---|---|
| 1 | 0:00 | "You want to send a friend some crypto. The first thing you ask is: what's your wallet address?" | Black. A chat bubble types: "what's your wallet address?" |
| 2 | 0:07 | "Most people don't have one. But everyone has an email." | Off-white. The bubble answers "…I have an email?" An `@` settles in the centre. |
| 3 | 0:13 | "And when a community asks who's really a student, it trusts a screenshot, a bot, or someone's server." | Three cards slide in and get crossed out: a screenshot of a student ID, a Discord bot, a server icon. |
| 4 | 0:21 | "Here's the thing. Every email you send is already signed." | Black. A real email header; the `DKIM-Signature:` line lights up. |
| 5 | 0:27 | "Gmail, Outlook and Proton sign each message with a private key, and publish the public key in DNS. It's called DKIM." | Real Gmail, Outlook, Proton, GitHub logos. A line from each to a DNS record: `20260707._domainkey.gmail.com`. |
| 6 | 0:36 | "A blockchain can check that signature. If the contract can do real cryptography." | The signature line travels into a block. |
| 7 | 0:42 | "That's why Cachet is built on Gno.land." | Gno.land logo card. |
| 8 | 0:45 | "Gno.land runs Go in a deterministic VM, with native RSA and Ed25519. So the whole DKIM verifier is a Gno package. Readable on chain, no oracle, no bot." | `p/dkim` source scrolling on gnoweb (real page). Three ticks: no oracle · no bot · no backend. |
| 9 | 0:55 | "Cachet. Email is the identity layer you already have." | Cachet seal mark presses in and lifts. Wordmark + line. |
| 10 | 1:00 | "Send GNOT to any email. Only a salted hash of the address goes on chain. The secret travels in the link." | Footage: /send, type an email, 0.1 GNOT, Seal. The envelope and claim link appear. |
| 11 | 1:10 | "The recipient sends one email from that inbox, with their wallet in the subject, and drops it in." | Footage: claim page, Subject `cachet:g1…`, the .eml dropped in, "DKIM signature valid". |
| 12 | 1:19 | "The realm verifies Gmail's RSA signature itself, in one transaction, and pays out." | Footage: Claim → "0.1 GNOT is yours". Gas counter ticks to 29M. |
| 13 | 1:26 | "Change a single byte, and it's rejected." | Footage: the home page forge. Edit the From line: VALID flips to REJECTED (red). |
| 14 | 1:32 | "The same proof earns a domain badge. Any realm can check it in one line." | Footage: /badge "Verified @gmail.com". Then code: `cachet.HasDomainSuffix(caller, ".edu")`. |
| 15 | 1:41 | "A student faucet. A DAO seat. An allowlist, by real internet domain." | Three short cards: /faucet, a DAO join, an allowlist. |
| 16 | 1:47 | "And it's more than payments. A vault you recover with your inbox. A bounty that pays when GitHub emails that your pull request merged. Airdrops to a list of emails." | Quick cuts of /vault, /escrow (GitHub logo), /send/airdrop. |
| 17 | 2:00 | "Every key is public. Seeded from DNS, or proposed by anyone with a bond and a dispute window." | /keys table; a `dig` command and its matching key. |
| 18 | 2:09 | "Live on Gno.land's Onyx testnet, with real Gmail proofs. Mainnet goes live after Wednesday's review, as soon as the mainnet GNOT arrives." | Live numbers from the chain (claims, badges, keys) on split-flap counters. Onyx → "mainnet: after the Wednesday review". |
| 19 | 2:18 | "Don't ask for a screenshot. Ask for a signature." | Black. Line 1 white, line 2 green. |
| 20 | 2:24 | "Cachet. On Gno.land." | Seal mark, `cachet-dkim.vercel.app`, Gno.land logo, GitHub repo. Hold 6 s. |

Word count: about 330 (about 2:35 at the narrator's pace).

## Footage to record (live site, Onyx, test wallet)
- /send: a 0.1 GNOT drop to the throwaway Gmail (real transaction, about 0.5 test GNOT including the storage deposit)
- /claim/<id>: claiming it with the real Gmail proof (real transaction)
- /badge: the Gmail badge (already claimed; re-shown)
- Home page: the forge VALID → REJECTED
- /keys, /vault, /escrow/1, /send/airdrop, /faucet, gnoweb p/dkim

Privacy: the throwaway address is blurred wherever it appears in footage.

## Logos (official files only)
Gno.land, Gmail, Outlook, Proton Mail, GitHub, Adena.
