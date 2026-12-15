// Bech32 encoding (BIP 173), just enough to name a realm's own address: Gno
// derives it as the first 20 bytes of sha256("pkgPath:" + path), prefix "g".

const CHARSET = "qpzry9x8gf2tvdw0s3jn54khce6mua7l";

function polymod(values: number[]): number {
  const GEN = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3];
  let chk = 1;
  for (const v of values) {
    const top = chk >>> 25;
    chk = ((chk & 0x1ffffff) << 5) ^ v;
    for (let i = 0; i < 5; i++) if ((top >>> i) & 1) chk ^= GEN[i];
  }
  return chk >>> 0;
}

function toWords(bytes: Uint8Array): number[] {
  const out: number[] = [];
  let acc = 0;
  let bits = 0;
  for (const b of bytes) {
    acc = (acc << 8) | b;
    bits += 8;
    while (bits >= 5) {
      bits -= 5;
      out.push((acc >>> bits) & 31);
    }
  }
  if (bits > 0) out.push((acc << (5 - bits)) & 31);
  return out;
}

export function bech32(prefix: string, bytes: Uint8Array): string {
  const words = toWords(bytes);
  const expand = [...prefix].map((c) => c.charCodeAt(0) >> 5).concat(0, [...prefix].map((c) => c.charCodeAt(0) & 31));
  const mod = polymod([...expand, ...words, 0, 0, 0, 0, 0, 0]) ^ 1;
  const check = Array.from({ length: 6 }, (_, i) => (mod >>> (5 * (5 - i))) & 31);
  return prefix + "1" + [...words, ...check].map((w) => CHARSET[w]).join("");
}

/** The address a realm holds its coins at. */
export async function realmAddress(pkgPath: string): Promise<string> {
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("pkgPath:" + pkgPath));
  return bech32("g", new Uint8Array(h).slice(0, 20));
}
