import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { stripEml, addressOf } from "./eml.ts";
import { verify, parseKeyRecord } from "./dkim.ts";
import { dropCommitment } from "./commitment.ts";

const fx = JSON.parse(readFileSync(new URL("./fixtures/vectors.json", import.meta.url), "utf8"));

test("stripper reproduces the Go reference byte for byte", () => {
  assert.ok(fx.strip.length >= 8);
  for (const v of fx.strip) {
    const s = stripEml(v.full);
    assert.equal(s.headers, v.stripped, v.name);
    assert.ok(!s.headers.includes("X-Mailer"), v.name);
    assert.ok(!s.headers.includes("Hello from the Cachet"), v.name); // body gone
  }
});

test("stripped output still verifies", async () => {
  const v = fx.strip.find((x: { name: string }) => x.name === "alice");
  const s = stripEml(v.full);
  const r = await verify(s.headers, (d, sel) => (fx.keys[`${d}/${sel}`] ? parseKeyRecord(fx.keys[`${d}/${sel}`]) : null));
  assert.equal(r.from, "alice@example.com");
  assert.equal(addressOf(s.from), "alice@example.com");
  assert.match(s.subject, /^cachet:g1/);
});

test("bare LF input is accepted", () => {
  const v = fx.strip[0];
  const s = stripEml(v.full.replace(/\r\n/g, "\n"));
  assert.equal(s.headers, v.stripped);
});

test("a large body (attachments, HTML) does not trip the header size limit", async () => {
  const v = fx.strip.find((x: { name: string }) => x.name === "alice");
  const big = v.full + ("x".repeat(76) + "\r\n").repeat(1300); // ~100 KB of body
  const s = stripEml(big);
  assert.equal(s.headers, v.stripped);
  const r = await verify(s.headers, (d, sel) => (fx.keys[`${d}/${sel}`] ? parseKeyRecord(fx.keys[`${d}/${sel}`]) : null));
  assert.equal(r.from, "alice@example.com");
  assert.throws(() => stripEml("X-Big: " + "y".repeat(70000) + "\r\n\r\nbody"), /header block too large/);
});

test("commitment matches the realm's DropCommitment", async () => {
  // Same inputs as TestDropFlow: realm normalizes with ToLower(TrimSpace()).
  const a = await dropCommitment("  Alice@Example.com ", "00112233445566778899aabbccddeeff");
  const b = await dropCommitment("alice@example.com", "00112233445566778899aabbccddeeff");
  assert.equal(a, b);
  assert.match(a, /^[0-9a-f]{64}$/);
  // sha256("cachet-drop:v1:alice@example.com:00112233445566778899aabbccddeeff")
  const { createHash } = await import("node:crypto");
  assert.equal(a, createHash("sha256").update("cachet-drop:v1:alice@example.com:00112233445566778899aabbccddeeff").digest("hex"));
});
