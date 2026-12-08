"use client";

import { useSyncExternalStore } from "react";

const tick = (cb: () => void) => {
  const t = setInterval(cb, 15_000);
  return () => clearInterval(t);
};

/** Current unix time in seconds, refreshed every 15 s (0 while prerendering). */
export function useNow(): number {
  return useSyncExternalStore(
    tick,
    () => Math.floor(Date.now() / 15_000) * 15,
    () => 0,
  );
}

const onHash = (cb: () => void) => {
  window.addEventListener("hashchange", cb);
  return () => window.removeEventListener("hashchange", cb);
};

/** The URL fragment without '#', lowercased and trimmed. */
export function useHash(): string {
  return useSyncExternalStore(
    onHash,
    () => window.location.hash.replace(/^#/, "").trim().toLowerCase(),
    () => "",
  );
}
