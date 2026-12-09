// A public, read-only view of what an address has proven with Cachet.
// Everything here is already public on chain; this only gathers it.

import { getBadge, getDomains, getDropsBySender, type Badge, type Drop } from "./gno.ts";
import { getVaultsByOwner, type Vault } from "./vault.ts";

export type Profile = {
  addr: string;
  badge: Badge | null;
  domainCount: number; // addresses holding a badge for the same domain
  drops: Drop[]; // newest 50 sent
  vaults: Vault[];
};

/** A Gno bech32 address: g1 + 38 data characters. */
export function isAddress(s: string): boolean {
  return /^g1[02-9ac-hj-np-z]{38}$/.test(s);
}

export async function getProfile(addr: string): Promise<Profile> {
  const [badge, drops, vaults, domains] = await Promise.all([
    getBadge(addr),
    getDropsBySender(addr).catch(() => [] as Drop[]),
    getVaultsByOwner(addr).catch(() => [] as Vault[]), // r/vault may not be deployed yet
    getDomains().catch(() => [] as { domain: string; count: number }[]),
  ]);
  return {
    addr,
    badge,
    drops,
    vaults,
    domainCount: badge ? (domains.find((d) => d.domain === badge.domain)?.count ?? 1) : 0,
  };
}

export const TIER_TEXT: Record<string, string> = {
  dnssec: "key proven with DNSSEC",
  witnessed: "key witnessed by the community",
  seeded: "key seeded from DNS by the registry admin",
};
