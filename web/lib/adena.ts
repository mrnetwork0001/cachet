// Thin wrapper around the Adena browser wallet (window.adena).

import { config } from "./config.ts";
import { gasPrice } from "./gno.ts";

type AdenaResponse<T = unknown> = { code?: number; status: string; type?: string; message?: string; data?: T };

type Adena = {
  AddEstablish(name: string, chainIds?: string | string[]): Promise<AdenaResponse>;
  GetAccount(): Promise<AdenaResponse<{ address: string; chainId: string; coins?: string; status?: string }>>;
  DoContract(req: {
    messages: { type: string; value: Record<string, unknown> }[];
    gasFee?: number;
    gasWanted?: number;
    memo?: string;
    networkInfo?: { chainId: string; rpcUrl: string };
  }): Promise<AdenaResponse<{ hash?: string; height?: string; error?: unknown; log?: string }>>;
  SwitchNetwork?(chainId: string): Promise<AdenaResponse>;
  AddNetwork?(n: { chainId: string; chainName: string; rpcUrl: string }): Promise<AdenaResponse>;
  On?(event: "changedAccount" | "changedNetwork", cb: (v: unknown) => void): void;
};

declare global {
  interface Window {
    adena?: Adena;
  }
}

export class WalletError extends Error {}

export function adena(): Adena {
  if (typeof window === "undefined" || !window.adena) {
    throw new WalletError("Adena wallet not found. Install it from adena.app, then reload this page.");
  }
  return window.adena;
}

export const hasAdena = () => typeof window !== "undefined" && !!window.adena;

export async function connect(): Promise<string> {
  const a = adena();
  const est = await a.AddEstablish("Cachet", config.chainId);
  if (est.status !== "success" && est.type !== "ALREADY_CONNECTED") {
    throw new WalletError(est.message || "Connection refused in Adena");
  }
  return ensureNetwork();
}

/** Returns the connected address, switching Adena to the app's chain if needed. */
export async function ensureNetwork(): Promise<string> {
  const a = adena();
  let acc = await a.GetAccount();
  if (acc.status !== "success" || !acc.data) throw new WalletError(acc.message || "Unlock Adena and try again");
  if (acc.data.chainId !== config.chainId) {
    let sw = a.SwitchNetwork ? await a.SwitchNetwork(config.chainId) : undefined;
    if ((!sw || sw.status !== "success") && a.AddNetwork) {
      await a.AddNetwork({ chainId: config.chainId, chainName: config.chainName, rpcUrl: config.rpc });
      sw = a.SwitchNetwork ? await a.SwitchNetwork(config.chainId) : undefined;
    }
    acc = await a.GetAccount();
    if (acc.data?.chainId !== config.chainId) {
      throw new WalletError(`Switch Adena to the ${config.chainName} (${config.chainId}) and try again`);
    }
  }
  return acc.data!.address;
}

export async function currentAddress(): Promise<string | null> {
  if (!hasAdena()) return null;
  try {
    const acc = await adena().GetAccount();
    return acc.status === "success" && acc.data?.address ? acc.data.address : null;
  } catch {
    return null;
  }
}

/** Gas each call needs, with headroom over what we measured on a local chain. */
export const GAS = {
  // Measured on a local chain: ClaimDrop ~26M, ClaimBadge ~26M, CreateDrop ~13M
  // once the 20-entry activity feed is full. Limits keep ~1.7x headroom. On Onyx CreateDrop
  // measured 8.1M alone and 5M each in a two-drop airdrop.
  ClaimBadge: 45_000_000,
  ClaimDrop: 45_000_000,
  CreateDrop: 25_000_000,
  RefundDrop: 25_000_000,
  RevokeBadge: 20_000_000,
  ProposeKey: 35_000_000,
  DisputeKey: 25_000_000,
  ActivateKey: 25_000_000,
  Claim: 25_000_000,
  // r/vault, measured by web/e2e/vault.mjs on a local chain: CreateVault 7-10M (grows slowly with
  // the tree), StartRecovery ~31M, the rest 5-6M. On Onyx (web/e2e/onyx.mjs, 2026-12-15):
  // CreateVault 6.6M, Deposit 5.4M, Withdraw 5.2M, the same as locally. Limits stay at 2x or more.
  CreateVault: 25_000_000,
  Deposit: 15_000_000,
  Withdraw: 15_000_000,
  SetEmail: 15_000_000,
  CancelRecovery: 15_000_000,
  StartRecovery: 60_000_000,
  FinishRecovery: 15_000_000,
  // r/escrow, measured by web/e2e/escrow.mjs: CreateEscrow ~9M; Release ~34M with a 10 KB
  // GitHub-shaped body (the body is hashed natively, so size barely matters). Onyx: CreateEscrow 9.1M.
  CreateEscrow: 20_000_000,
  Release: 70_000_000,
  Refund: 15_000_000,
} as const;

export type CallMsg = {
  func: keyof typeof GAS | string;
  args: string[];
  send?: number; // ugnot
  pkg?: string;
  gasWanted?: number;
};

export function call(opts: CallMsg): Promise<{ hash: string; height?: string }> {
  return callMany([opts]);
}

/** Sends several realm calls as one transaction: one approval in Adena, all or nothing on chain. */
export async function callMany(msgs: CallMsg[]): Promise<{ hash: string; height?: string }> {
  const caller = await ensureNetwork();
  const gasWanted = msgs.reduce((n, m) => n + (m.gasWanted ?? GAS[m.func as keyof typeof GAS] ?? 20_000_000), 0);
  const price = await gasPrice();
  const gasFee = Math.ceil(gasWanted * price * 1.5) + 1;
  const res = await adena().DoContract({
    messages: msgs.map((m) => ({
      type: "/vm.m_call",
      value: {
        caller,
        send: m.send ? `${m.send}ugnot` : "",
        pkg_path: m.pkg ?? config.pkg,
        func: m.func,
        args: m.args,
      },
    })),
    // gasFee/gasWanted are not in Adena's current docs, which estimate gas;
    // older versions read them, so they are passed as a hint.
    gasFee,
    gasWanted,
    networkInfo: { chainId: config.chainId, rpcUrl: config.rpc },
  });
  if (res.status !== "success") {
    if (res.code === 4000 || res.type === "TRANSACTION_REJECTED") throw new WalletError("You rejected the transaction in Adena.");
    const detail = [res.data?.log, typeof res.data?.error === "string" ? res.data.error : JSON.stringify(res.data?.error ?? ""), res.message]
      .filter(Boolean)
      .join("\n");
    throw new WalletError(cleanError(detail || res.type || "Transaction failed"));
  }
  return { hash: res.data?.hash ?? "", height: res.data?.height };
}

/** Pulls the realm's panic message out of a VM error. */
export function cleanError(msg: string): string {
  const m = msg.match(/panic: ([^\n]+)/) || msg.match(/(dkim: [^"\n]+)/) || msg.match(/"([^"]*must[^"]*)"/);
  return (m ? m[1] : msg).replace(/^"|"$/g, "").replace(/\\"/g, '"').slice(0, 300);
}
