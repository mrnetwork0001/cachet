// End-to-end test of the email-oracle escrow (/escrow) against a local gnodev chain (setup as in vault.mjs,
// with gno.land/r/<deployer>/escrow added). The notifications must be signed shortly before the run:
//
//   for k in merged-html comment; do (cd tools/vectorgen && go run . -notification $k) > $DIR/$k.eml; done
//   TESTER_HOME=<gnokey home holding "vault-tester"> node e2e/escrow.mjs $DIR <screenshot-dir>
//
// The owner locks a bounty for the tester, payable when "PR #7 of acme/widgets"
// is merged (example.com stands in for github.com). A comment imitating the
// merge is refused; the real notification, with a GitHub-sized HTML part,
// releases it.

import { APP, OWNER, TESTER, launch, report, stepper, walletPage } from "./harness.mjs";

const [dir, shots = "/tmp"] = process.argv.slice(2);
if (!TESTER.home) throw new Error("set TESTER_HOME");

const browser = await launch();
const owner = await walletPage(browser, OWNER, shots);
const tester = await walletPage(browser, TESTER, shots);
const run = stepper(owner);
const step = run.step;

const field = (label) => `xpath///label[.//span[normalize-space()="${label}"]]//*[self::input or self::textarea]`;

await step("the GitHub template spells out its conditions", async () => {
  await owner.page.goto(APP + "/escrow");
  await owner.waitText("Pay when the email arrives");
  await owner.page.type(field("Repository"), "gnolang/gno");
  await owner.page.type(field("Pull request number"), "42");
  await owner.waitText("“<gnolang/gno/pull/42/issue_event/” in the Message-ID");
  await owner.waitText("“Merged #42 into” in the body");
  await owner.waitText("DKIM-signed by github.com, from notifications@github.com");
  const title = await owner.page.$eval(field("Title (public)"), (e) => e.value);
  if (title !== "Bounty: gnolang/gno#42 merged") throw new Error("title " + title);
});

let url = "";
await step("lock a bounty with a custom condition", async () => {
  await owner.clickText("Custom email");
  await owner.page.type(field("Signing domain"), "example.com");
  await owner.page.type(field("From address (optional)"), "notifications@example.com");
  await owner.page.type(field("Subject contains"), "[acme/widgets]\n(PR #7)");
  await owner.page.type(field("Message-ID contains (optional)"), "<acme/widgets/pull/7/issue_event/");
  await owner.page.type(field("Body contains (optional)"), "Merged #7 into");
  await owner.page.type(field("Pay to"), TESTER.addr);
  await owner.type(field("Amount (GNOT)"), "3");
  await owner.page.type(field("Title (public)"), "Widgets PR #7");
  await owner.shot("escrow-create");
  await owner.clickText("Lock 3 GNOT");
  await owner.page.waitForFunction(() => /^\/escrow\/\d+$/.test(location.pathname), { timeout: 60000 });
  url = owner.page.url();
  await owner.waitText("Widgets PR #7");
  await owner.waitText("3 GNOT locked");
  await owner.waitText("You funded this escrow");
  const refund = await owner.page.evaluate(() => [...document.querySelectorAll("button")].find((b) => b.textContent.includes("Refund")).disabled);
  if (!refund) throw new Error("refund enabled before the deadline");
});

await step(
  "a comment imitating the merge is refused before any tx",
  async () => {
    await tester.open(url);
    await tester.waitText("Release it");
    const input = await tester.page.waitForSelector('input[type="file"]');
    await input.uploadFile(`${dir}/comment.eml`);
    await tester.waitText("the Message-ID does not contain");
    const disabled = await tester.page.evaluate(() => [...document.querySelectorAll("button")].find((b) => b.textContent.includes("Release 3 GNOT")).disabled);
    if (!disabled) throw new Error("release enabled for a non-matching email");
    await tester.shot("escrow-refused");
  },
  tester,
);

await step(
  "the merge notification releases it to the payee",
  async () => {
    const input = await tester.page.waitForSelector('input[type="file"]');
    await input.uploadFile(`${dir}/merged-html.eml`);
    await tester.waitText("This email meets every condition");
    await tester.shot("escrow-ready");
    const before = await tester.page.evaluate(() => document.querySelector("header").innerText);
    await tester.clickText("Release 3 GNOT to the payee");
    await tester.waitText("Paid out");
    await tester.waitText("notifications@example.com");
    await tester.page.waitForFunction((b) => document.querySelector("header").innerText !== b, { timeout: 15000 }, before);
    await tester.shot("escrow-released");
  },
  tester,
);

await step("the funder's view and the lists show it released", async () => {
  await owner.open(url);
  await owner.waitText("Paid out");
  if ((await owner.text()).includes("Refund to me")) throw new Error("refund still offered");
  await owner.page.goto(APP + "/escrow");
  await owner.waitText("Yours");
  await owner.waitText("released");
});

await step("gnoweb renders the release", async () => {
  const id = url.split("/").pop();
  const t = await fetch(`http://127.0.0.1:8899/r/${OWNER.addr}/escrow:${id}`).then((r) => r.text());
  // "Released by an email that" is always there; the status row and the proof section only after release.
  if (!t.includes("<strong>released</strong>") || !t.includes("notifications@example.com")) throw new Error("gnoweb page missing release");
});

await browser.close();
report(run);
