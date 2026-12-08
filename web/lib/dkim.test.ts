import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseKeyRecord, verify, withoutB, parseTags, parseHeaders, relaxedValue, parseAddress, type PublicKey } from "./dkim.ts";

const fx = JSON.parse(readFileSync(new URL("./fixtures/vectors.json", import.meta.url), "utf8"));

const lookup = (d: string, s: string): PublicKey | null => {
  const txt = fx.keys[`${d}/${s}`];
  if (!txt) return null;
  try {
    return parseKeyRecord(txt);
  } catch {
    return null;
  }
};

test("all go-msgauth vectors match the Gno verdicts", async () => {
  assert.ok(fx.dkim.length >= 36);
  for (const v of fx.dkim) {
    let ok = true;
    let err = "";
    try {
      const r = await verify(v.headers, lookup);
      if (v.wantValid) {
        assert.equal(r.from, v.wantFrom, v.name);
        assert.equal(r.signed.subject, v.wantSubject, v.name);
      }
    } catch (e) {
      ok = false;
      err = (e as Error).message;
    }
    assert.equal(ok, v.wantValid, `${v.name}: ${err}`);
  }
});

test("withoutB leaves bh= alone", () => {
  const raw = "DKIM-Signature: v=1; b=xx yy; bh=AAAA;\r\n";
  const h = parseHeaders(raw)[0];
  const bt = parseTags(h.raw.slice(h.vpos)).find((t) => t.name === "b")!;
  assert.equal(withoutB(h, bt), "DKIM-Signature: v=1; b=; bh=AAAA;\r\n");
});

test("relaxedValue keeps NBSP like Gno", () => {
  assert.equal(relaxedValue("  a \r\n\t b  \r\n"), "a b");
  assert.equal(relaxedValue(" x "), " x ");
});

test("parseAddress", () => {
  assert.equal(parseAddress('"Bob <bob@evil.test>" <Bob@Example.com>'), "bob@example.com");
  assert.throws(() => parseAddress("<a@example.com> (<v@example.com>)"));
  assert.throws(() => parseAddress("a@b.com, c@d.com"));
});
