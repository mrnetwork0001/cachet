// Drop commitments, identical to DropCommitment in r/cachet:
// hex(sha256("cachet-drop:v1:" + lower(trim(email)) + ":" + salt)).

export function normEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function newSalt(): string {
  const b = new Uint8Array(16);
  globalThis.crypto.getRandomValues(b);
  return toHex(b);
}

export function toHex(b: Uint8Array): string {
  return Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
}

export async function sha256Hex(s: string): Promise<string> {
  const d = await globalThis.crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return toHex(new Uint8Array(d));
}

export async function dropCommitment(email: string, salt: string): Promise<string> {
  return sha256Hex("cachet-drop:v1:" + normEmail(email) + ":" + salt);
}

export function isEmail(s: string): boolean {
  return /^[^\s@<>(),;]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(s.trim());
}
