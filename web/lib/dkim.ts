// A TypeScript port of gno/p/dkim, using WebCrypto for the signature check.
// It mirrors the on-chain rules exactly so the browser can tell the user,
// before they pay for a transaction, whether the realm will accept a proof.
// The same test vectors run against both (web/lib/dkim.test.ts).

export type Header = { name: string; lname: string; raw: string; vpos: number };

export type Tag = { name: string; value: string; vstart: number; vend: number };

export type Signature = {
  version: string;
  algorithm: string;
  headerCanon: string;
  bodyCanon: string;
  domain: string;
  selector: string;
  signedHeaders: string[];
  bodyHash: Uint8Array;
  sig: Uint8Array;
  auid: string;
  timestamp: number;
  expiration: number;
  bTag: Tag;
};

export type PublicKey = {
  keyType: "rsa" | "ed25519";
  der?: Uint8Array; // SPKI for RSA
  bits: number;
  ed25519?: Uint8Array;
  revoked: boolean;
  strict: boolean;
};

export type Result = {
  sig: Signature;
  from: string;
  fromDomain: string;
  signed: Record<string, string>;
};

export type KeyLookup = (domain: string, selector: string) => Promise<PublicKey | null> | PublicKey | null;

export class DkimError extends Error {}

export const MAX_HEADER_BLOCK = 32 * 1024;
export const MAX_HEADERS = 128;
export const MIN_RSA_BITS = 1024;
export const MAX_RSA_BITS = 4096;
export const MAX_ATTEMPTS = 3;

// ---------------------------------------------------------------- headers

export function normalizeCRLF(s: string): string {
  return s.replace(/\r\n|\r|\n/g, "\r\n");
}

function isFieldName(s: string): boolean {
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c < 33 || c > 126 || c === 58) return false;
  }
  return true;
}

function newHeader(raw: string): Header {
  if (raw[0] === " " || raw[0] === "\t") throw new DkimError("dkim: malformed header field");
  let colon = -1;
  for (let i = 0; i < raw.length; i++) {
    if (raw[i] === ":") {
      colon = i;
      break;
    }
    if (raw[i] === "\r") break;
  }
  if (colon <= 0) throw new DkimError("dkim: malformed header field");
  const name = raw.slice(0, colon).replace(/[ \t]+$/, "");
  if (!name || !isFieldName(name)) throw new DkimError("dkim: malformed header field");
  return { name, lname: name.toLowerCase(), raw, vpos: colon + 1 };
}

export function value(h: Header): string {
  return h.raw.slice(h.vpos);
}

/** Splits a message (or header section) into raw header fields; stops at the first empty line. */
export function parseHeaders(msg: string): Header[] {
  // Only the header section counts toward the limit: a whole .eml with a large
  // body (attachments, HTML, an image signature) is fine.
  const sep = /\r?\n\r?\n/.exec(msg);
  if (sep) msg = msg.slice(0, sep.index + sep[0].length);
  if (msg.length > 2 * MAX_HEADER_BLOCK) throw new DkimError("dkim: header block too large");
  if (/(^|[^\r])\n/.test(msg) || /\r(?!\n)/.test(msg)) msg = normalizeCRLF(msg);
  const hs: Header[] = [];
  let fieldStart = 0;
  let end = -1;
  for (let i = msg.indexOf("\n"); i >= 0; i = msg.indexOf("\n", i + 1)) {
    const next = i + 1;
    if (next - fieldStart === 2) {
      end = fieldStart;
      break;
    }
    if (next < msg.length && (msg[next] === " " || msg[next] === "\t")) continue;
    hs.push(newHeader(msg.slice(fieldStart, next)));
    if (hs.length > MAX_HEADERS) throw new DkimError("dkim: too many header fields");
    fieldStart = next;
  }
  if (end < 0 && fieldStart < msg.length) {
    hs.push(newHeader(msg.slice(fieldStart) + "\r\n"));
    fieldStart = msg.length;
  }
  if (end < 0) end = fieldStart;
  if (hs.length === 0) throw new DkimError("dkim: empty header block");
  if (end > MAX_HEADER_BLOCK) throw new DkimError("dkim: header block too large");
  return hs;
}

/** RFC 6376 relaxed value: drop CR/LF, collapse WSP runs to one space, trim. */
export function relaxedValue(v: string): string {
  // Only SP and HTAB count as whitespace, as in Gno (String.trim would also
  // strip NBSP and other Unicode spaces).
  return v.replace(/[\r\n]/g, "").replace(/[ \t]+/g, " ").replace(/^ /, "").replace(/ $/, "");
}

// ---------------------------------------------------------------- tags

const FWS = /^[ \t\r\n]+|[ \t\r\n]+$/g;
const trimFWS = (s: string) => s.replace(FWS, "");

export function parseTags(s: string): Tag[] {
  const tags: Tag[] = [];
  const seen = new Set<string>();
  let segStart = 0;
  let eq = -1;
  const spec = (i: number) => {
    if (eq < 0) {
      if (trimFWS(s.slice(segStart, i)) === "" && i === s.length && tags.length > 0) return;
      throw new DkimError("dkim: malformed tag list");
    }
    const name = trimFWS(s.slice(segStart, eq));
    if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(name)) throw new DkimError("dkim: malformed tag list");
    if (seen.has(name)) throw new DkimError("dkim: duplicate tag");
    seen.add(name);
    tags.push({ name, value: trimFWS(s.slice(eq + 1, i)), vstart: eq + 1, vend: i });
  };
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === "=") {
      if (eq < 0) eq = i;
    } else if (c === ";") {
      spec(i);
      segStart = i + 1;
      eq = -1;
    }
  }
  spec(s.length);
  return tags;
}

function listHas(list: string, item: string): boolean {
  return list.split(":").some((x) => trimFWS(x) === item);
}

// ---------------------------------------------------------------- base64

export function decodeBase64(s: string): Uint8Array {
  const clean = s.replace(/[ \t\r\n]/g, "");
  if (clean.length % 4 !== 0 || !/^[A-Za-z0-9+/]*={0,2}$/.test(clean)) {
    throw new DkimError("dkim: invalid base64");
  }
  const bin = atob(clean);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

// ---------------------------------------------------------------- DER

function derElem(b: Uint8Array, off: number): { tag: number; start: number; end: number } {
  if (off + 2 > b.length) throw new DkimError("dkim: malformed RSA public key");
  const tag = b[off];
  let l = b[off + 1];
  let start = off + 2;
  if (l & 0x80) {
    const n = l & 0x7f;
    if (n === 0 || n > 3 || off + 2 + n > b.length) throw new DkimError("dkim: malformed RSA public key");
    l = 0;
    for (let i = 0; i < n; i++) l = (l << 8) | b[off + 2 + i];
    if (l < 128) throw new DkimError("dkim: malformed RSA public key");
    start = off + 2 + n;
  }
  if (l > b.length - start) throw new DkimError("dkim: malformed RSA public key");
  return { tag, start, end: start + l };
}

function bitLen(b: Uint8Array): number {
  let i = 0;
  while (i < b.length && b[i] === 0) i++;
  if (i === b.length) return 0;
  return (b.length - i - 1) * 8 + (32 - Math.clz32(b[i]));
}

/** Parses RSAPublicKey (PKCS#1) and returns modulus and exponent. */
function parsePKCS1(b: Uint8Array): { n: Uint8Array; e: Uint8Array } {
  const seq = derElem(b, 0);
  if (seq.tag !== 0x30 || seq.end !== b.length) throw new DkimError("dkim: malformed RSA public key");
  const ints: Uint8Array[] = [];
  let off = seq.start;
  for (let k = 0; k < 2; k++) {
    const el = derElem(b, off);
    if (el.tag !== 0x02 || el.end === el.start || b[el.start] & 0x80) throw new DkimError("dkim: malformed RSA public key");
    ints.push(b.slice(el.start, el.end));
    off = el.end;
  }
  if (off !== seq.end) throw new DkimError("dkim: malformed RSA public key");
  return { n: ints[0], e: ints[1] };
}

const RSA_OID = [0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x01, 0x01];

/** Returns { spki, n, e } for an SPKI or bare PKCS#1 key. */
function parseRSAKey(der: Uint8Array): { spki: Uint8Array; n: Uint8Array; e: Uint8Array } {
  try {
    const outer = derElem(der, 0);
    if (outer.tag !== 0x30 || outer.end !== der.length) throw 0;
    const alg = derElem(der, outer.start);
    if (alg.tag !== 0x30) throw 0;
    const oid = derElem(der, alg.start);
    const oidBytes = der.slice(oid.start, oid.end);
    if (oid.tag !== 0x06 || oidBytes.length !== RSA_OID.length || RSA_OID.some((x, i) => x !== oidBytes[i])) throw 0;
    if (oid.end !== alg.end) {
      const nul = derElem(der, oid.end);
      if (nul.tag !== 0x05 || nul.end !== nul.start || nul.end !== alg.end) throw 0;
    }
    const bits = derElem(der, alg.end);
    if (bits.tag !== 0x03 || bits.end !== outer.end || bits.end - bits.start < 1 || der[bits.start] !== 0) throw 0;
    const { n, e } = parsePKCS1(der.slice(bits.start + 1, bits.end));
    return { spki: der, n, e };
  } catch {
    const { n, e } = parsePKCS1(der);
    return { spki: wrapSPKI(der), n, e };
  }
}

function derLen(n: number): number[] {
  if (n < 128) return [n];
  if (n < 256) return [0x81, n];
  return [0x82, n >> 8, n & 0xff];
}

function wrapSPKI(pkcs1: Uint8Array): Uint8Array {
  const algId = [0x30, 0x0d, 0x06, 0x09, ...RSA_OID, 0x05, 0x00];
  const bitStr = [0x03, ...derLen(pkcs1.length + 1), 0x00, ...pkcs1];
  const body = [...algId, ...bitStr];
  return new Uint8Array([0x30, ...derLen(body.length), ...body]);
}

// ---------------------------------------------------------------- key records

export function parseKeyRecord(txt: string): PublicKey {
  const tags = parseTags(txt);
  if (tags.length === 0) throw new DkimError("dkim: malformed key record");
  const k: PublicKey = { keyType: "rsa", bits: 0, revoked: false, strict: false };
  let hasP = false;
  let raw: Uint8Array | null = null;
  tags.forEach((t, i) => {
    switch (t.name) {
      case "v":
        if (i !== 0 || t.value !== "DKIM1") throw new DkimError("dkim: malformed key record");
        break;
      case "k":
        if (t.value !== "rsa" && t.value !== "ed25519") throw new DkimError("dkim: unsupported key type");
        k.keyType = t.value;
        break;
      case "h":
        if (!listHas(t.value, "sha256")) throw new DkimError("dkim: key does not allow sha256");
        break;
      case "s":
        if (!listHas(t.value, "email") && !listHas(t.value, "*")) throw new DkimError("dkim: key not usable for email");
        break;
      case "t":
        if (listHas(t.value, "s")) k.strict = true;
        break;
      case "p":
        hasP = true;
        if (t.value === "") k.revoked = true;
        else raw = decodeBase64(t.value);
        break;
    }
  });
  if (!hasP) throw new DkimError("dkim: malformed key record");
  if (k.revoked) return k;
  if (k.keyType === "ed25519") {
    if (!raw || (raw as Uint8Array).length !== 32) throw new DkimError("dkim: malformed key record");
    k.ed25519 = raw;
    k.bits = 256;
    return k;
  }
  const { spki, n } = parseRSAKey(raw!);
  k.der = spki;
  k.bits = bitLen(n);
  return k;
}

// ---------------------------------------------------------------- signatures

function parseDigits(v: string): number {
  if (!/^[0-9]{1,12}$/.test(v)) throw new DkimError("dkim: malformed DKIM-Signature");
  return Number(v);
}

export function parseSignature(h: Header): Signature {
  const tags = parseTags(value(h));
  const s: Partial<Signature> = { headerCanon: "simple", bodyCanon: "simple", auid: "", timestamp: 0, expiration: 0 };
  for (const t of tags) {
    const v = t.value;
    switch (t.name) {
      case "v":
        s.version = v;
        break;
      case "a":
        s.algorithm = v.toLowerCase();
        break;
      case "c": {
        const [hc, bc] = v.includes("/") ? [v.slice(0, v.indexOf("/")), v.slice(v.indexOf("/") + 1)] : [v, "simple"];
        s.headerCanon = hc.toLowerCase();
        s.bodyCanon = bc.toLowerCase();
        break;
      }
      case "d":
        s.domain = v.toLowerCase();
        break;
      case "s":
        s.selector = v;
        break;
      case "h":
        s.signedHeaders = v
          .replace(/[ \t\r\n]/g, "")
          .split(":")
          .filter(Boolean)
          .map((x) => x.toLowerCase());
        break;
      case "bh":
        try {
          s.bodyHash = decodeBase64(v);
        } catch {
          throw new DkimError("dkim: malformed DKIM-Signature");
        }
        break;
      case "b":
        try {
          s.sig = decodeBase64(v);
        } catch {
          throw new DkimError("dkim: malformed DKIM-Signature");
        }
        s.bTag = t;
        break;
      case "i":
        s.auid = v;
        break;
      case "t":
        s.timestamp = parseDigits(v);
        break;
      case "x":
        s.expiration = parseDigits(v);
        break;
      case "l":
        parseDigits(v);
        break;
    }
  }
  if (!s.version || !s.algorithm || !s.sig?.length || !s.bodyHash?.length || !s.domain || !s.signedHeaders?.length || !s.selector) {
    throw new DkimError("dkim: malformed DKIM-Signature");
  }
  if (s.version !== "1") throw new DkimError("dkim: unsupported signature version");
  return s as Signature;
}

/** The DKIM-Signature header with its b= value removed (RFC 6376 §3.5). */
export function withoutB(h: Header, bt: Tag): string {
  const v = value(h);
  const nv = bt.vend === v.length ? v.slice(0, bt.vstart) + "\r\n" : v.slice(0, bt.vstart) + v.slice(bt.vend);
  return h.raw.slice(0, h.vpos) + nv;
}

export function domainWithin(d: string, parent: string): boolean {
  d = d.toLowerCase();
  parent = parent.toLowerCase();
  return d === parent || (d.length > parent.length + 1 && d.endsWith("." + parent));
}

export function parseAddress(v: string): string {
  let addr = v;
  const lt = v.lastIndexOf("<");
  if (lt >= 0) {
    const gt = v.indexOf(">", lt + 1);
    if (gt < 0 || trimFWS(v.slice(gt + 1)) !== "") throw new DkimError("dkim: cannot parse From address");
    addr = v.slice(lt + 1, gt);
  }
  addr = trimFWS(addr).toLowerCase();
  const at = addr.lastIndexOf("@");
  if (at <= 0 || at === addr.length - 1) throw new DkimError("dkim: cannot parse From address");
  if (/[ \t,;<>()\r\n]/.test(addr)) throw new DkimError("dkim: cannot parse From address");
  const dom = addr.slice(at + 1);
  if (dom.startsWith(".") || dom.endsWith(".") || !/^[a-z0-9.-]+$/.test(dom)) {
    throw new DkimError("dkim: cannot parse From address");
  }
  return addr;
}

const enc = new TextEncoder();

/** Builds the signed data for hs[sigIdx] (RFC 6376 §5.4.2) and the signed header values. */
export function signingInput(hs: Header[], sigIdx: number, sig: Signature): { input: string; signed: Record<string, string> } {
  const used = new Array(hs.length).fill(false);
  used[sigIdx] = true;
  const signed: Record<string, string> = {};
  let input = "";
  for (const name of sig.signedHeaders) {
    for (let j = hs.length - 1; j >= 0; j--) {
      if (used[j] || hs[j].lname !== name) continue;
      used[j] = true;
      const rv = relaxedValue(value(hs[j]));
      input += sig.headerCanon === "relaxed" ? name + ":" + rv + "\r\n" : hs[j].raw;
      if (!(name in signed)) signed[name] = rv;
      break;
    }
  }
  const raw = withoutB(hs[sigIdx], sig.bTag);
  let sigHdr = sig.headerCanon === "relaxed" ? hs[sigIdx].lname + ":" + relaxedValue(raw.slice(hs[sigIdx].vpos)) + "\r\n" : raw;
  if (sigHdr.endsWith("\r\n")) sigHdr = sigHdr.slice(0, -2);
  return { input: input + sigHdr, signed };
}

async function cryptoVerify(sig: Signature, key: PublicKey, input: string): Promise<boolean> {
  const data = enc.encode(input);
  const subtle = globalThis.crypto.subtle;
  if (sig.algorithm === "rsa-sha256") {
    if (!key.der || key.bits < MIN_RSA_BITS || key.bits > MAX_RSA_BITS) return false;
    if (sig.sig.length !== Math.ceil(key.bits / 8)) return false;
    try {
      const k = await subtle.importKey("spki", key.der as BufferSource, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
      return await subtle.verify("RSASSA-PKCS1-v1_5", k, sig.sig as BufferSource, data);
    } catch {
      return false;
    }
  }
  if (!key.ed25519 || sig.sig.length !== 64) return false;
  const digest = new Uint8Array(await subtle.digest("SHA-256", data));
  try {
    const k = await subtle.importKey("raw", key.ed25519 as BufferSource, { name: "Ed25519" }, false, ["verify"]);
    return await subtle.verify("Ed25519", k, sig.sig as BufferSource, digest);
  } catch {
    return false;
  }
}

async function verifyOne(hs: Header[], sigIdx: number, sig: Signature, key: PublicKey): Promise<Result> {
  if (sig.algorithm === "rsa-sha256") {
    if (key.keyType !== "rsa") throw new DkimError("dkim: key type does not match algorithm");
  } else if (sig.algorithm === "ed25519-sha256") {
    if (key.keyType !== "ed25519") throw new DkimError("dkim: key type does not match algorithm");
  } else {
    throw new DkimError("dkim: unsupported algorithm");
  }
  if (key.revoked) throw new DkimError("dkim: key revoked");
  for (const c of [sig.headerCanon, sig.bodyCanon]) {
    if (c !== "simple" && c !== "relaxed") throw new DkimError("dkim: unsupported canonicalization");
  }
  if (!sig.signedHeaders.includes("from")) throw new DkimError("dkim: From is not signed");
  if (sig.auid) {
    const at = sig.auid.lastIndexOf("@");
    if (at < 0) throw new DkimError("dkim: i= is not within d=");
    const ad = sig.auid.slice(at + 1).toLowerCase();
    if (key.strict ? ad !== sig.domain : !domainWithin(ad, sig.domain)) throw new DkimError("dkim: i= is not within d=");
  }
  if (sig.expiration && sig.timestamp && sig.expiration < sig.timestamp) throw new DkimError("dkim: x= is before t=");
  if (hs.filter((h) => h.lname === "from").length !== 1) throw new DkimError("dkim: message must have exactly one From");

  const { input, signed } = signingInput(hs, sigIdx, sig);
  if (!(await cryptoVerify(sig, key, input))) throw new DkimError("dkim: signature verification failed");

  if (!("from" in signed)) throw new DkimError("dkim: From is not signed");
  const from = parseAddress(signed.from);
  const fromDomain = from.slice(from.lastIndexOf("@") + 1);
  if (!domainWithin(fromDomain, sig.domain)) throw new DkimError("dkim: From domain not aligned with d=");
  return { sig, from, fromDomain, signed };
}

/** Verifies like gno/p/dkim.Verify: first passing signature with a known key, at most MAX_ATTEMPTS tried. */
export async function verify(msg: string, lookup: KeyLookup): Promise<Result> {
  const hs = parseHeaders(msg);
  let lastErr: Error | null = null;
  let sawSig = false;
  let attempts = 0;
  for (let i = 0; i < hs.length; i++) {
    if (hs[i].lname !== "dkim-signature") continue;
    sawSig = true;
    let sig: Signature;
    try {
      sig = parseSignature(hs[i]);
    } catch (e) {
      lastErr = e as Error;
      continue;
    }
    const key = await lookup(sig.domain, sig.selector);
    if (!key) {
      lastErr ??= new DkimError("dkim: no known key for any signature");
      continue;
    }
    attempts++;
    try {
      return await verifyOne(hs, i, sig, key);
    } catch (e) {
      lastErr = e as Error;
    }
    if (attempts >= MAX_ATTEMPTS) break;
  }
  if (!sawSig) throw new DkimError("dkim: no DKIM-Signature header");
  throw lastErr ?? new DkimError("dkim: no known key for any signature");
}
