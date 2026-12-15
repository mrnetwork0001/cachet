// Turns a downloaded .eml into the header block Cachet sends on chain: only
// the header fields the chosen DKIM-Signature covers, plus that signature, in
// their original order and bytes. The body and every unsigned header (Received,
// X-*, ARC-*, other signatures...) are dropped before anything leaves the
// browser. Mirrors stripped() in tools/vectorgen.

import { DkimError, parseHeaders, parseSignature, relaxedValue, value, type Header, type Signature } from "./dkim.ts";

export type Stripped = {
  headers: string; // what goes on chain
  sig: Signature;
  keyId: string; // "domain/selector"
  from: string; // unfolded signed From value, for display
  subject: string;
  kept: string[]; // header names kept, in order
  droppedCount: number;
  originalBytes: number;
};

/** Reads an uploaded file as UTF-8 text (the same bytes the chain will hash). */
export async function readEml(file: Blob): Promise<string> {
  const buf = await file.arrayBuffer();
  return new TextDecoder("utf-8").decode(buf);
}

/**
 * Picks the DKIM-Signature to use: the first whose key is active in the
 * registry (isKnown), else the first whose d= the From domain sits under,
 * else the first that parses.
 */
export function chooseSignature(hs: Header[], isKnown: (keyId: string) => boolean): { idx: number; sig: Signature } {
  const cands: { idx: number; sig: Signature }[] = [];
  for (let i = 0; i < hs.length; i++) {
    if (hs[i].lname !== "dkim-signature") continue;
    try {
      cands.push({ idx: i, sig: parseSignature(hs[i]) });
    } catch {
      /* skip unparsable signatures */
    }
  }
  if (cands.length === 0) {
    throw new DkimError("This email has no DKIM signature. If you sent it to your own address, your provider may never have signed it: send it to another inbox you own (in Bcc) and download it from there. Otherwise, download it with all headers (\"Show original\").");
  }
  const known = cands.find((c) => isKnown(`${c.sig.domain}/${c.sig.selector.toLowerCase()}`));
  if (known) return known;
  const fromH = hs.find((h) => h.lname === "from");
  const fromDomain = fromH ? relaxedValue(value(fromH)).replace(/.*@/, "").replace(/>.*$/, "").toLowerCase() : "";
  const aligned = cands.find((c) => fromDomain === c.sig.domain || fromDomain.endsWith("." + c.sig.domain));
  return aligned ?? cands[0];
}

export function stripEml(msg: string, isKnown: (keyId: string) => boolean = () => false): Stripped {
  const hs = parseHeaders(msg);
  const { idx, sig } = chooseSignature(hs, isKnown);
  const keep = new Set<number>([idx]);
  const used = new Set<number>();
  for (const name of sig.signedHeaders) {
    for (let j = hs.length - 1; j >= 0; j--) {
      if (used.has(j) || j === idx || hs[j].lname !== name) continue;
      used.add(j);
      keep.add(j);
      break;
    }
  }
  const kept: string[] = [];
  let headers = "";
  hs.forEach((h, i) => {
    if (keep.has(i)) {
      headers += h.raw;
      kept.push(h.name);
    }
  });
  const signedVal = (n: string) => {
    for (let j = hs.length - 1; j >= 0; j--) {
      if (used.has(j) && hs[j].lname === n) return relaxedValue(value(hs[j]));
    }
    return "";
  };
  return {
    headers,
    sig,
    keyId: `${sig.domain}/${sig.selector.toLowerCase()}`,
    from: signedVal("from"),
    subject: signedVal("subject"),
    kept,
    droppedCount: hs.length - keep.size,
    originalBytes: msg.length,
  };
}

/** Extracts the bare address from a From value, lowercased; "" if none. */
export function addressOf(from: string): string {
  const m = from.match(/<([^<>]+)>\s*$/);
  return (m ? m[1] : from).trim().toLowerCase();
}

/** The message body: everything after the first empty line, bytes as saved. */
export function bodyOf(msg: string): string {
  const m = /\r?\n\r?\n/.exec(msg);
  return m ? msg.slice(m.index + m[0].length) : "";
}
