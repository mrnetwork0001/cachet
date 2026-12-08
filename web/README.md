# Cachet web app

Next.js front end for the Cachet realms. No backend: it reads the chain over
JSON-RPC (`vm/qeval`) and sends transactions through the Adena wallet. Email
files are parsed and DKIM-checked in the browser (`lib/dkim.ts`, a port of
`gno/p/dkim`); only the signed headers ever leave the page.

```sh
npm install
npm run dev          # http://localhost:3000, talks to the Onyx testnet
npm test             # lib/*.test.ts: the shared DKIM vectors + header stripping
npm run lint
```

## Configuration

All optional; defaults target Onyx (`onyx-1`).

| Variable | Default |
| --- | --- |
| `NEXT_PUBLIC_CHAIN_ID` | `onyx-1` |
| `NEXT_PUBLIC_RPC` | `https://rpc.onyx.testnets.gno.land:443` |
| `NEXT_PUBLIC_GNOWEB` | `https://onyx.testnets.gno.land` |
| `NEXT_PUBLIC_CACHET_PKG` | `gno.land/r/g14c68dk4thcz9kp832xxz88eyn37kwrgdq96k6m/cachet` |

## End-to-end test against a local chain

`e2e/flow.mjs` drives the real UI in headless Chrome against `gnodev`
(send → claim → double-claim refused → wrong recipient caught → verify and
tamper → badge). A test-only stand-in for `window.adena` signs with a local
`gnokey` key, so the app's own transaction building is exercised. See the
comment at the top of the file for the commands.
