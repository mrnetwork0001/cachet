// The sender's own record of drops: the salt and recipient never touch the
// chain, so the browser keeps them to rebuild claim links later.

// commitment ties a record to its drop before the drop id is known: records are
// saved before the transaction is signed (id 0), so a failed read-back or a
// closed tab never loses a claim link.
export type LocalDrop = { id: number; email: string; salt: string; amount: number; createdAt: number; commitment?: string };

const KEY = "cachet.drops.v1";

export function loadLocalDrops(): LocalDrop[] {
  if (typeof localStorage === "undefined") return [];
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "[]");
  } catch {
    return [];
  }
}

const same = (a: LocalDrop, b: LocalDrop) => (a.commitment && a.commitment === b.commitment) || (a.id > 0 && a.id === b.id);

export function saveLocalDrop(d: LocalDrop) {
  saveLocalDrops([d]);
}

export function saveLocalDrops(ds: LocalDrop[]) {
  if (typeof localStorage === "undefined" || ds.length === 0) return;
  const all = loadLocalDrops().filter((x) => !ds.some((d) => same(x, d)));
  all.unshift(...ds);
  localStorage.setItem(KEY, JSON.stringify(all.slice(0, 500)));
}

/** The local record for an on-chain drop: by id, or by commitment if it was saved before signing. */
export function findLocal(local: LocalDrop[], d: { id: number; commitment: string }) {
  return local.find((x) => x.id === d.id) ?? local.find((x) => x.commitment === d.commitment);
}

export function claimLink(origin: string, id: number, salt: string) {
  return `${origin}/claim/${id}#${salt}`;
}
