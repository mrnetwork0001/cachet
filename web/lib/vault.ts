// Client side of r/vault: commitments identical to VaultCommitment in the
// realm, recovery-kit encoding, and read queries.

import { normEmail, sha256Hex } from "./commitment.ts";
import { config } from "./config.ts";
import { gnoString, qjson } from "./gno.ts";

export const VAULT_PREFIX = "cachet-vault:v1:";
export const MAX_PROOF_AGE = 7 * 86400;

export type Vault = {
  id: number;
  owner: string;
  commitment: string;
  balance: number;
  delay: number; // seconds
  createdAt: number;
  recovered: number;
  recovery: { newOwner: string; domain: string; startedAt: number; readyAt: number } | null;
};

export type VaultStats = { vaults: number; held: number; recoveries: number; completed: number; cancelled: number };

/** hex(sha256("cachet-vault:v1:" + lower(trim(email)) + ":" + salt)) */
export function vaultCommitment(email: string, salt: string): Promise<string> {
  return sha256Hex(VAULT_PREFIX + normEmail(email) + ":" + salt);
}

/** The recovery kit: everything needed besides the inbox. Useless on its own. */
export function encodeKit(id: number, salt: string): string {
  return `cachet-vault:${id}:${salt}`;
}

export function decodeKit(kit: string): { id: number; salt: string } | null {
  const m = kit.trim().match(/^cachet-vault:(\d+):([0-9a-f]{32})$/);
  return m ? { id: Number(m[1]), salt: m[2] } : null;
}

const q = <T>(expr: string) => qjson<T>(expr, config.vaultPkg);
export const getVault = (id: number) => q<Vault | null>(`VaultJSON(${id})`);
export const getVaultsByOwner = (addr: string) => q<Vault[]>(`VaultsByOwnerJSON(address(${gnoString(addr)}))`);
export const getVaultStats = () => q<VaultStats>("StatsJSON()");

// Kits this browser created, so the owner can copy them again later.
const KEY = "cachet.vaultkits.v1";
// commitment ties a kit to the vault's current email; a kit saved before the
// vault was read back has id 0 until the list finds its commitment.
export type LocalKit = { id: number; salt: string; email: string; commitment?: string };

/** The kit for v: matched by id, or by commitment for one saved before signing. */
export function kitFor(kits: LocalKit[], v: { id: number; commitment: string }): LocalKit | undefined {
  const k = kits.find((k) => k.commitment === v.commitment) ?? kits.find((k) => k.id === v.id && !k.commitment);
  return k && { ...k, id: v.id };
}

export function loadKits(): LocalKit[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "[]");
  } catch {
    return [];
  }
}

export function saveKit(k: LocalKit) {
  const all = loadKits().filter((x) => !(k.commitment && x.commitment === k.commitment) && !(k.id && x.id === k.id));
  localStorage.setItem(KEY, JSON.stringify([k, ...all]));
}
