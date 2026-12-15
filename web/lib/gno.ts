// Read-only chain access over the Tendermint JSON-RPC (abci_query): vm/qeval
// evaluates an expression in a realm for free, without a transaction.

import { config } from "./config.ts";

function b64(s: string): string {
  const bytes = new TextEncoder().encode(s);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

function unb64(s: string): string {
  const bin = atob(s);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

export class QueryError extends Error {}

export async function abciQuery(path: string, data: string, rpc = config.rpc): Promise<string> {
  const res = await fetch(rpc, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "abci_query", params: { path, data: b64(data) } }),
    signal: AbortSignal.timeout(20_000), // a stalled RPC shows an error instead of loading forever
  });
  if (!res.ok) throw new QueryError(`RPC ${res.status}`);
  const j = await res.json();
  if (j.error) throw new QueryError(j.error.message ?? "RPC error");
  const base = j.result?.response?.ResponseBase;
  if (!base) throw new QueryError("unexpected RPC response");
  if (base.Error) throw new QueryError(base.Log || JSON.stringify(base.Error));
  return base.Data ? unb64(base.Data) : "";
}

/** Unquotes a Go %q string literal. */
export function goUnquote(q: string): string {
  // Go escapes that JSON lacks: \x.., \a, \b, \f, \v, \'
  const js = q
    .replace(/\\x([0-9a-fA-F]{2})/g, "\\u00$1")
    .replace(/\\a/g, "\\u0007")
    .replace(/\\v/g, "\\u000b")
    .replace(/\\'/g, "'")
    .replace(/\\U([0-9a-fA-F]{8})/g, (_, h) => {
      const cp = parseInt(h, 16);
      return JSON.stringify(String.fromCodePoint(cp)).slice(1, -1);
    });
  return JSON.parse(js);
}

/** Parses qeval output such as `("abc" string)\n(1 uint64)` into raw values. */
export function parseQevalResults(out: string): string[] {
  const vals: string[] = [];
  const re = /\(("(?:[^"\\]|\\.)*"|[^\s()]+) ([^()]+)\)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(out))) {
    vals.push(m[1].startsWith('"') ? goUnquote(m[1]) : m[1]);
  }
  return vals;
}

export async function qeval(expr: string, pkg = config.pkg): Promise<string[]> {
  return parseQevalResults(await abciQuery("vm/qeval", `${pkg}.${expr}`));
}

/** Calls a realm getter that returns a JSON string. */
export async function qjson<T>(expr: string, pkg = config.pkg): Promise<T> {
  const [s] = await qeval(expr, pkg);
  return JSON.parse(s) as T;
}

/** A Gno string literal for use inside a qeval expression. */
export const gnoString = (s: string) => JSON.stringify(s);

export async function balanceOf(addr: string): Promise<number> {
  const out = await abciQuery(`bank/balances/${addr}`, "");
  const m = out.match(/(\d+)ugnot/);
  return m ? Number(m[1]) : 0;
}

/** Current minimum gas price in ugnot per gas unit (falls back to the floor). */
export async function gasPrice(): Promise<number> {
  try {
    const out = await abciQuery("auth/gasprice", "");
    const j = JSON.parse(out);
    const gas = Number(j.gas ?? j.Gas);
    const price = String(j.price ?? j.Price ?? "");
    const amt = Number(price.replace(/ugnot$/, ""));
    if (gas > 0 && amt > 0) return amt / gas;
  } catch {
    /* fall through */
  }
  return 0.001;
}

// ---------------------------------------------------------------- realm types

export type Stats = {
  drops: number;
  dropsClaimed: number;
  dropsRefunded: number;
  ugnotSent: number;
  ugnotClaimed: number;
  badges: number;
  verifications: number;
  keys: number;
  domains: number;
};

export type Drop = {
  id: number;
  sender: string;
  commitment: string;
  amount: number;
  createdAt: number;
  expiresAt: number;
  memo: string;
  status: "open" | "claimed" | "refunded";
  claimedBy: string;
  claimedAt: number;
  domain: string;
};

export type Badge = { addr: string; domain: string; key: string; tier: string; claimedAt: number; emailTime: number };

export type KeyInfo = {
  domain: string;
  selector: string;
  tier: string;
  status: string;
  type: string;
  bits: number;
  uses: number;
  proposedAt: number;
  proposer: string;
  txt: string;
};

export type Activity = { kind: string; text: string; time: number };

export const getStats = () => qjson<Stats>("StatsJSON()");
export const getDrop = (id: number) => qjson<Drop | null>(`DropJSON(${id})`);
export const getBadge = (addr: string) => qjson<Badge | null>(`BadgeJSON(address(${gnoString(addr)}))`);
export const getKeys = () => qjson<KeyInfo[]>("KeysJSON()");
export const getFeed = () => qjson<Activity[]>("FeedJSON()");
export const getDomains = () => qjson<{ domain: string; count: number }[]>("DomainsJSON()");
export const getDropsBySender = (addr: string) => qjson<Drop[]>(`DropsBySenderJSON(address(${gnoString(addr)}))`);

export async function verifyOnChain(headers: string): Promise<{ from: string; key: string; error: string }> {
  const [from, key, error] = await qeval(`VerifyHeaders(${gnoString(headers)})`);
  return { from, key, error };
}

export function formatGnot(ugnot: number): string {
  const g = ugnot / 1_000_000;
  return `${g.toLocaleString(undefined, { maximumFractionDigits: 6 })} GNOT`;
}
