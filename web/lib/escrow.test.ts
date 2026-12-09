import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { parseHeaders, parseSignature } from "./dkim.ts";
import { canonBody, prepareBody } from "./escrow.ts";

const fx: { name: string; headers: string; body: string }[] = JSON.parse(
  readFileSync(new URL("./fixtures/escrow.json", import.meta.url), "utf8"),
);

const sigOf = (headers: string) => parseSignature(parseHeaders(headers).find((h) => h.lname === "dkim-signature")!);
const sha = (s: string) => createHash("sha256").update(s, "utf8").digest();

test("canonical bodies hash to bh= exactly as the signer computed", () => {
  assert.ok(fx.length >= 8);
  for (const v of fx) {
    const sig = sigOf(v.headers);
    const ok = sha(canonBody(v.body, sig.bodyCanon)).equals(Buffer.from(sig.bodyHash));
    assert.equal(ok, v.name !== "tampered_body", v.name);
    // Saved with bare LF line endings: same result.
    assert.equal(sha(canonBody(v.body.replace(/\r\n/g, "\n"), sig.bodyCanon)).equals(Buffer.from(sig.bodyHash)), ok, v.name + " (LF)");
  }
});

test("the phrase offset counts UTF-8 bytes", () => {
  const { body, at } = prepareBody("— Merged #7 into main.\r\n", "relaxed", "Merged #7 into");
  assert.equal(at, 4); // the em dash is 3 bytes, then a space
  assert.equal(Buffer.from(body, "utf8").subarray(at, at + 14).toString(), "Merged #7 into");
  assert.equal(prepareBody("nothing here", "simple", "Merged").at, -1);
});

test("RFC 6376 edge cases", () => {
  assert.equal(canonBody("", "simple"), "\r\n");
  assert.equal(canonBody("", "relaxed"), "");
  assert.equal(canonBody("a \t b \t\r\n \r\n", "relaxed"), "a b\r\n");
  assert.equal(canonBody("a  b \r\n\r\n", "simple"), "a  b \r\n");
});
