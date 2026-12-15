import { test } from "node:test";
import assert from "node:assert/strict";
import { bech32, realmAddress } from "./bech32.ts";

test("bech32 matches the BIP 173 vector", () => {
  assert.equal(bech32("a", new Uint8Array()), "a12uel5l");
});

test("realm address is derived the way Gno derives it", async () => {
  // Checked against bank/balances on onyx-1: this address holds the edu faucet's coins.
  assert.equal(await realmAddress("gno.land/r/g14c68dk4thcz9kp832xxz88eyn37kwrgdq96k6m/edufaucet"), "g1dtcy8taqfhhn7wdc88h6fqrlcdjrkemenprzl8");
});
