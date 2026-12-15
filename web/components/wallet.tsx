"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { connect as adenaConnect, currentAddress, hasAdena } from "@/lib/adena";
import { balanceOf } from "@/lib/gno";

type Wallet = {
  address: string | null;
  balance: number | null;
  installed: boolean;
  connecting: boolean;
  error: string | null;
  connect: () => Promise<string | null>;
  refresh: () => void;
};

const Ctx = createContext<Wallet | null>(null);

export function WalletProvider({ children }: { children: React.ReactNode }) {
  const [address, setAddress] = useState<string | null>(null);
  const [balance, setBalance] = useState<number | null>(null);
  const [installed, setInstalled] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    // Adena injects window.adena shortly after load.
    const t = setTimeout(async () => {
      setInstalled(hasAdena());
      const a = await currentAddress();
      if (a) setAddress(a);
      window.adena?.On?.("changedAccount", (v) => setAddress(typeof v === "string" ? v : null));
      window.adena?.On?.("changedNetwork", () => setTick((x) => x + 1));
    }, 300);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (!address) return;
    balanceOf(address)
      .then(setBalance)
      .catch(() => setBalance(null));
  }, [address, tick]);

  const connect = useCallback(async () => {
    setError(null);
    setConnecting(true);
    try {
      const a = await adenaConnect();
      setAddress(a);
      setInstalled(true);
      return a;
    } catch (e) {
      setError((e as Error).message);
      return null;
    } finally {
      setConnecting(false);
    }
  }, []);

  return (
    <Ctx.Provider value={{ address, balance, installed, connecting, error, connect, refresh: () => setTick((x) => x + 1) }}>
      {children}
    </Ctx.Provider>
  );
}

export function useWallet(): Wallet {
  const w = useContext(Ctx);
  if (!w) throw new Error("useWallet outside WalletProvider");
  return w;
}

export const short = (a: string) => (a.length > 16 ? `${a.slice(0, 8)}…${a.slice(-4)}` : a);

export function ConnectButton() {
  const { address, balance, connect, connecting, error } = useWallet();
  if (address) {
    return (
      <span className="rounded-full border border-line bg-paper-2/70 px-3 py-1.5 text-sm" title={address}>
        {short(address)}
        {balance !== null && <span className="ml-2 text-ink-soft">{(balance / 1e6).toFixed(2)} GNOT</span>}
      </span>
    );
  }
  return (
    <span className="relative">
      <button
        onClick={connect}
        disabled={connecting}
        className="rounded-full bg-ink px-4 py-1.5 text-sm font-medium text-paper hover:bg-white disabled:opacity-60"
      >
        {connecting ? "Connecting…" : "Connect Adena"}
      </button>
      {error && (
        <span
          role="alert"
          className="absolute top-full right-0 z-50 mt-2 w-64 rounded-lg border border-amber-400/40 bg-paper-2 px-3 py-2 text-xs leading-relaxed text-amber-100 shadow-lg"
        >
          {error}
          {/not found|install/i.test(error) && (
            <>
              {" "}
              <a href="https://adena.app" target="_blank" rel="noreferrer" className="underline">
                Get Adena
              </a>
            </>
          )}
        </span>
      )}
    </span>
  );
}
