// Email-oracle escrows (r/escrow): GNOT released by a DKIM-signed email,
// body included, that proves an event such as a GitHub merge.

import { config } from "./config.ts";
import { gnoString, qeval, qjson } from "./gno.ts";

export type Condition = { domain: string; from: string; subject: string[]; messageId: string; body: string };

export type Escrow = {
  id: number;
  funder: string;
  payee: string;
  amount: number;
  title: string;
  cond: Condition;
  createdAt: number;
  deadline: number;
  status: "open" | "released" | "refunded";
  settledAt: number;
  proof: { key: string; from: string; subject: string; signedAt: number; submitter: string } | null;
};

export type EscrowStats = { escrows: number; locked: number; released: number; paid: number; refunded: number };

const pkg = () => config.escrowPkg;
export const getEscrow = (id: number) => qjson<Escrow | null>(`EscrowJSON(${id})`, pkg());
export const getEscrowsFor = (addr: string) => qjson<Escrow[]>(`EscrowsJSON(address(${gnoString(addr)}))`, pkg());
export const getRecentEscrows = () => qjson<Escrow[]>("RecentJSON()", pkg());
export const getEscrowStats = () => qjson<EscrowStats>("StatsJSON()", pkg());

/** Runs the realm's own matcher, free: "" if the email would release the escrow, else why not.
 *  body is canonicalized and at is the phrase's byte offset (prepareBody). */
export async function checkRelease(id: number, headers: string, body: string, at: number): Promise<string> {
  const [r] = await qeval(`Check(${id}, ${gnoString(headers)}, ${gnoString(body)}, ${at})`, pkg());
  return r;
}

export type Template = {
  key: string;
  label: string;
  blurb: string;
  fields: { name: string; label: string; placeholder: string; pattern?: RegExp; hint?: string }[];
  build: (v: Record<string, string>) => Condition & { title: string };
};

export const TEMPLATES: Template[] = [
  {
    key: "github-merge",
    label: "GitHub pull request merged",
    blurb:
      "Pays when GitHub emails that the pull request was merged. Anyone watching the repository receives that notification, so the contributor, a maintainer or you can submit it.",
    fields: [
      { name: "repo", label: "Repository", placeholder: "owner/repo", pattern: /^[\w.-]+\/[\w.-]+$/ },
      { name: "pr", label: "Pull request number", placeholder: "123", pattern: /^\d{1,7}$/ },
    ],
    build: ({ repo, pr }) => ({
      title: `Bounty: ${repo}#${pr} merged`,
      domain: "github.com",
      from: "notifications@github.com",
      // Comments on the PR share its Subject; only the merge event's Message-ID has /issue_event/.
      // The leading "<" anchors the owner: "<xacme/widgets/…" does not contain "<acme/widgets/…".
      subject: [`[${repo}]`, `(PR #${pr})`],
      messageId: `<${repo}/pull/${pr}/issue_event/`,
      body: `Merged #${pr} into`,
    }),
  },
  {
    key: "custom",
    label: "Custom email",
    blurb: "Describe any email a service sends when the event happens: a payment receipt, a signed contract, a shipping notice.",
    fields: [],
    build: () => ({ title: "", domain: "", from: "", subject: [], messageId: "", body: "" }),
  },
];

/** Plain-language list of what the releasing email must show. */
export function describe(c: Condition): string[] {
  const out = [`DKIM-signed by ${c.domain}${c.from ? `, from ${c.from}` : ""}, after the escrow was created`];
  for (const s of c.subject) out.push(`“${s}” in the Subject`);
  if (c.messageId) out.push(`“${c.messageId}” in the Message-ID`);
  if (c.body) out.push(`“${c.body}” in the body`);
  return out;
}

/**
 * Body canonicalization, RFC 6376 §3.4.3 (simple) and §3.4.4 (relaxed). The
 * realm only hashes the body, so the browser canonicalizes it first: if the
 * hash then equals bh=, these are exactly the bytes the domain signed.
 */
export function canonBody(body: string, canon: string): string {
  let lines = body.replace(/\r\n/g, "\n").split("\n");
  if (canon === "relaxed") lines = lines.map((l) => l.replace(/[ \t]+/g, " ").replace(/ +$/, ""));
  let n = lines.length;
  while (n > 0 && lines[n - 1] === "") n--;
  if (n === 0) return canon === "relaxed" ? "" : "\r\n";
  return lines.slice(0, n).join("\r\n") + "\r\n";
}

/** Canonical body and the UTF-8 byte offset of `phrase` in it (-1 if absent), as Release takes them. */
export function prepareBody(raw: string, bodyCanon: string, phrase: string): { body: string; at: number } {
  const body = canonBody(raw, bodyCanon);
  if (!phrase) return { body, at: 0 };
  const i = body.indexOf(phrase);
  return { body, at: i < 0 ? -1 : new TextEncoder().encode(body.slice(0, i)).length };
}
