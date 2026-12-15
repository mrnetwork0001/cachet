// Email airdrops: one Cachet drop per recipient, created in batches of
// CreateDrop messages that each go out as a single transaction.

import { isEmail, normEmail } from "./commitment.ts";

/** Drops per transaction. 20 x 25M gas stays far below Onyx's 3B block limit,
 *  and the sender's 50 newest drops (DropsBySenderJSON) always cover a batch. */
export const BATCH = 20;
export const MAX_RECIPIENTS = 200;

export type Row = { line: number; email: string; amount: number; error?: string };

/**
 * Parses a pasted list: one recipient per line, as `email`, `email, amount`,
 * `email<TAB>amount` (a spreadsheet column pair) or `Name <email>, amount`.
 * Blank lines, `#` comments and a header row without an @ are skipped.
 * Amounts are in GNOT; a missing amount means `defaultGnot`.
 */
export function parseRecipients(text: string, defaultGnot: number): Row[] {
  const rows: Row[] = [];
  const seen = new Map<string, number>();
  text.split(/\r?\n/).forEach((raw, i) => {
    const line = raw.trim();
    if (!line || line.startsWith("#")) return;
    if (!line.includes("@") && rows.length === 0) return; // header
    const cells = line.split(/\s*[,;\t]\s*/).filter(Boolean);
    let email = cells[0] ?? "";
    const angle = line.match(/<([^<>\s]+@[^<>\s]+)>/);
    if (angle) email = angle[1];
    else if (cells.length === 1 && /\s/.test(email)) {
      // "a@b.c 2.5": space-separated
      const parts = email.split(/\s+/);
      email = parts[0];
      cells.push(...parts.slice(1));
    }
    const rest = cells.slice(1).filter((c) => !c.includes("@") && !c.includes("<"));
    const numbers = rest.filter((c) => /^\d[\d.]*\s*(gnot)?$/i.test(c));
    const amountCell = numbers[0] ?? rest[0];
    const amount = amountCell === undefined ? defaultGnot : Number(amountCell.replace(/gnot$/i, "").trim());
    const r: Row = { line: i + 1, email: normEmail(email), amount };
    if (!isEmail(email)) r.error = "not an email address";
    // "1,5" or "1,000" split on the comma into two numbers: refuse to guess.
    else if (numbers.length > 1) r.error = "two numbers on this line: write amounts with a dot (1.5) and no thousands separator";
    else if (!Number.isFinite(amount) || amount < 0.01) r.error = "amount must be at least 0.01 GNOT";
    else if (seen.has(r.email)) r.error = `duplicate of line ${seen.get(r.email)}`;
    if (!r.error) seen.set(r.email, r.line);
    rows.push(r);
  });
  return rows;
}

export function chunks<T>(xs: T[], n: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < xs.length; i += n) out.push(xs.slice(i, i + n));
  return out;
}

const csvCell = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);

export function toCsv(header: string[], rows: (string | number)[][]): string {
  return [header, ...rows].map((r) => r.map((c) => csvCell(String(c))).join(",")).join("\n") + "\n";
}
