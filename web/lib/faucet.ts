// Reads r/edufaucet: its balance, its counters and whether an address may claim.

import { realmAddress } from "@/lib/bech32";
import { config } from "@/lib/config";
import { balanceOf, gnoString, qeval } from "@/lib/gno";

export const FAUCET_AMOUNT = 1_000_000; // ugnot per claim, r/edufaucet's Amount
export const FAUCET_SUFFIXES = [".edu", ".ac.uk", ".edu.au", ".ac.jp"]; // r/edufaucet's Suffixes

export type FaucetState = { address: string; balance: number; claims: number; paid: number; donated: number };

export async function getFaucet(): Promise<FaucetState> {
  const pkg = config.faucetPkg;
  const address = await realmAddress(pkg);
  const num = (expr: string) => qeval(expr, pkg).then(([v]) => Number(v));
  const [balance, claims, paid, donated] = await Promise.all([balanceOf(address), num("claims"), num("paid"), num("donated")]);
  return { address, balance, claims, paid, donated };
}

export async function isEligible(addr: string): Promise<boolean> {
  const [v] = await qeval(`Eligible(address(${gnoString(addr)}))`, config.faucetPkg);
  return v === "true";
}
