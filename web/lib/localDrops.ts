// The sender's own record of drops: the salt and recipient never touch the
// chain, so the browser keeps them to rebuild claim links later.

export type LocalDrop = { id: number; email: string; salt: string; amount: number; createdAt: number };

const KEY = "cachet.drops.v1";

export function loadLocalDrops(): LocalDrop[] {
  if (typeof localStorage === "undefined") return [];
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "[]");
  } catch {
    return [];
  }
}

export function saveLocalDrop(d: LocalDrop) {
  const all = loadLocalDrops().filter((x) => x.id !== d.id);
  all.unshift(d);
  localStorage.setItem(KEY, JSON.stringify(all.slice(0, 500)));
}

export function claimLink(origin: string, id: number, salt: string) {
  return `${origin}/claim/${id}#${salt}`;
}
