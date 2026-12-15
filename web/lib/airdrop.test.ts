import { test } from "node:test";
import assert from "node:assert/strict";
import { chunks, parseRecipients, toCsv } from "./airdrop.ts";

test("parses the formats people paste", () => {
  const rows = parseRecipients(
    [
      "email,amount",
      "Alice@Example.com, 2",
      "bob@example.org\t0.5",
      "carol@example.net 1.25",
      "Dave Doe <dave@example.com>, 3 GNOT",
      "erin@example.com",
      "# a comment",
      "",
    ].join("\n"),
    1,
  );
  assert.deepEqual(
    rows.map((r) => [r.email, r.amount, r.error]),
    [
      ["alice@example.com", 2, undefined],
      ["bob@example.org", 0.5, undefined],
      ["carol@example.net", 1.25, undefined],
      ["dave@example.com", 3, undefined],
      ["erin@example.com", 1, undefined],
    ],
  );
  assert.equal(rows[0].line, 2);
});

test("flags bad rows without dropping them", () => {
  const rows = parseRecipients("a@example.com, 1\nnot-an-email, 1\nb@example.com, 0.001\nA@example.com, 2\nc@example.com, lots", 1);
  assert.deepEqual(
    rows.map((r) => r.error ?? "ok"),
    ["ok", "not an email address", "amount must be at least 0.01 GNOT", "duplicate of line 1", "amount must be at least 0.01 GNOT"],
  );
});

test("chunks and csv", () => {
  assert.deepEqual(chunks([1, 2, 3, 4, 5], 2), [[1, 2], [3, 4], [5]]);
  assert.equal(toCsv(["a", "b"], [["x,y", 'say "hi"']]), 'a,b\n"x,y","say ""hi"""\n');
});

test("decimal commas and thousands separators are refused, not misread", () => {
  const rows = parseRecipients("a@b.co, 1,5\nc@d.co, 1,000\ne@f.co\t2,5\ng@h.co, 2, Gina\ni@j.co; 0.5", 1);
  const two = "two numbers on this line: write amounts with a dot (1.5) and no thousands separator";
  assert.deepEqual(
    rows.map((r) => r.error ?? r.amount),
    [two, two, two, 2, 0.5],
  );
});
