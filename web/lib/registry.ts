// The on-chain key registry, fetched once and parsed for local verification.

import { parseKeyRecord, type PublicKey } from "./dkim.ts";
import { getKeys, type KeyInfo } from "./gno.ts";

export type Registry = {
  keys: KeyInfo[];
  active: Map<string, PublicKey>;
  isKnown: (id: string) => boolean;
  lookup: (d: string, s: string) => PublicKey | null;
};

let cache: Promise<Registry> | null = null;

export function loadRegistry(force = false): Promise<Registry> {
  if (!cache || force) {
    cache = getKeys().then((keys) => {
      const active = new Map<string, PublicKey>();
      for (const k of keys) {
        if (k.status !== "active") continue;
        try {
          active.set(`${k.domain}/${k.selector}`, parseKeyRecord(k.txt));
        } catch {
          /* the realm parsed it; ignore if we cannot */
        }
      }
      return {
        keys,
        active,
        isKnown: (id) => active.has(id.toLowerCase()),
        lookup: (d, s) => active.get(`${d.toLowerCase()}/${s.toLowerCase()}`) ?? null,
      };
    });
    cache.catch(() => (cache = null));
  }
  return cache;
}
