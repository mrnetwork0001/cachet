// End-to-end test of /send/airdrop against a local gnodev chain (setup as in vault.mjs).
//
//   TESTER_HOME=<gnokey home holding "vault-tester"> node e2e/airdrop.mjs <signed.eml for the tester> <screenshot-dir>
//
// The owner airdrops to 23 inboxes (two transactions of up to 20 CreateDrop
// messages); the tester then claims the dev@example.com drop with its email.

import { APP, OWNER, TESTER, launch, report, stepper, walletPage } from "./harness.mjs";

const [emlPath, shots = "/tmp"] = process.argv.slice(2);
if (!TESTER.home) throw new Error("set TESTER_HOME");

const browser = await launch();
const owner = await walletPage(browser, OWNER, shots);
const tester = await walletPage(browser, TESTER, shots);
const run = stepper(owner);
const step = run.step;

const N = 23;
const list = ["email, amount", "Dev Person <Dev@Example.com>, 0.25", ...Array.from({ length: N - 1 }, (_, i) => `user${i}@example.org, 0.1`)];

await step("a bad line blocks sending", async () => {
  await owner.page.goto(APP + "/send/airdrop");
  await owner.waitText("Pay a whole list of inboxes");
  await owner.page.type("textarea", "ok@example.com, 1\nnope, 1\nok@example.com, 2");
  await owner.waitText("Fix 2 lines first");
  await owner.waitText("line 2: not an email address");
  await owner.waitText("line 3: duplicate of line 1");
  const disabled = await owner.page.evaluate(() => [...document.querySelectorAll("button")].find((b) => /seal/i.test(b.textContent)).disabled);
  if (!disabled) throw new Error("seal button enabled with bad lines");
});

await step("preview sums the list", async () => {
  await owner.page.$eval("textarea", (el) => {
    const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set;
    set.call(el, "");
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await owner.page.type("textarea", list.join("\n"));
  await owner.waitText(`Seal ${N} drops in 2 transactions`);
  const t = await owner.text();
  if (!t.includes("2.45 GNOT")) throw new Error("total should be 0.25 + 22 x 0.1 = 2.45 GNOT");
  await owner.shot("airdrop-preview");
});

let devLink = "";
await step(`seal ${N} drops in two transactions`, async () => {
  await owner.clickText(`Seal ${N} drops`);
  await owner.waitText(`Sealed ${N} drops`, 180000);
  const rows = await owner.page.$$eval('[data-testid="airdrop-results"] tbody tr', (trs) => trs.map((tr) => tr.innerText));
  if (rows.length !== N) throw new Error(`${rows.length} rows`);
  if (rows.some((r) => r.includes("pending"))) throw new Error("some drops still pending");
  const href = await owner.page.$eval('a[download="cachet-airdrop.csv"]', (a) => decodeURIComponent(a.href.split(",").slice(1).join(",")));
  const lines = href.trim().split("\n");
  if (lines.length !== N + 1) throw new Error(`csv has ${lines.length} lines`);
  const dev = lines.find((l) => l.startsWith("dev@example.com,"));
  devLink = dev.split(",")[3].replace("http://127.0.0.1:3123", APP);
  if (!/\/claim\/\d+#[0-9a-f]{32}$/.test(devLink)) throw new Error("bad link " + devLink);
  await owner.shot("airdrop-sent");
});

await step("the drops show up under Your drops on /send", async () => {
  await owner.page.goto(APP + "/send");
  await owner.waitText("Your drops");
  await owner.waitText("dev@example.com");
  await owner.waitText("user21@example.org");
});

await step(
  "a recipient claims their airdrop with one email",
  async () => {
    await tester.open(devLink);
    await tester.waitText("Claim 0.25 GNOT");
    const input = await tester.page.waitForSelector('input[type="file"]');
    await input.uploadFile(emlPath);
    await tester.waitText("DKIM signature valid");
    await tester.clickText("Claim 0.25 GNOT");
    await tester.waitText("in your wallet now");
    await tester.shot("airdrop-claimed");
  },
  tester,
);

await browser.close();
report(run);
