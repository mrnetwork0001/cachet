// End-to-end test against a live chain (Onyx by default), with a second funded wallet.
// Everything here works without a real inbox: claims and recoveries need a real
// DKIM-signed email and are tested by hand.
//
//   APP=http://127.0.0.1:3001 CHAIN_ID=onyx-1 RPC_HTTP=https://rpc.onyx.testnets.gno.land \
//   TESTER_HOME=~/.cachet/tester-home TESTER_KEY=cachet-tester TESTER_ADDR=g1… \
//   TESTER_PASSWORD_FILE=~/.cachet/tester.password node e2e/onyx.mjs <screenshot-dir>
//
// Spends little: a 0.1 GNOT drop and a 2 x 0.05 GNOT airdrop (refundable after a day),
// a 0.2 GNOT escrow paying the deployer (refundable after a day), a vault that is emptied
// again, and fees.

import { APP, OWNER, TESTER, launch, report, stepper, walletPage } from "./harness.mjs";

const [shots = "/tmp"] = process.argv.slice(2);
if (!TESTER.home) throw new Error("set TESTER_HOME");

const browser = await launch();
const w = await walletPage(browser, TESTER, shots);
const run = stepper(w);
const ONLY = process.env.ONLY; // run only the steps whose name contains this
const step = (name, ...rest) => (!ONLY || name.includes(ONLY) ? run.step(name, ...rest) : undefined);
const stamp = Date.now().toString(36);

const fill = async (sel, v) => {
  await w.page.$eval(sel, (el) => {
    const proto = el.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, "value").set.call(el, "");
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await w.page.type(sel, v);
};

await step("home page loads live stats", async () => {
  await w.page.goto(APP + "/");
  await w.waitText("GNOT sent to emails");
});

await step("keys page lists the seeded providers", async () => {
  await w.page.goto(APP + "/keys");
  await w.waitText("gmail.com");
  await w.waitText("github.com");
});

await step("send one drop to an email", async () => {
  await w.page.goto(APP + "/send");
  await w.clickText("Connect Adena").catch(() => {});
  await fill('input[placeholder="friend@example.com"]', `e2e-${stamp}@example.com`);
  await fill('input[type="number"][step="0.01"]', "0.1");
  await fill('input[type="number"][max="365"]', "1");
  await fill('input[placeholder="Happy birthday!"]', "Cachet e2e on Onyx");
  await w.clickText("Seal");
  await w.waitText("Sealed. Drop #", 90000);
  const link = await w.page.evaluate(() => document.querySelector("code.truncate").textContent);
  if (!/\/claim\/\d+#[0-9a-f]{32}$/.test(link)) throw new Error("bad link " + link);
  await w.shot("onyx-drop-sent");
  await w.open(link.replace(/^https?:\/\/[^/]+/, APP));
  await w.waitText("Claim 0.1 GNOT");
});

await step("airdrop to two inboxes in one transaction", async () => {
  await w.page.goto(APP + "/send/airdrop");
  await w.waitText("Pay a whole list of inboxes");
  await fill("textarea", `a-${stamp}@example.com, 0.05\nb-${stamp}@example.org, 0.05`);
  await fill('input[type="number"][max="365"]', "1");
  await w.waitText("Seal 2 drops");
  await w.clickText("Seal 2 drops");
  await w.waitText("Sealed 2 drops", 120000);
  await w.shot("onyx-airdrop");
});

await step("the drops are listed under Your drops", async () => {
  await w.page.goto(APP + "/send");
  await w.waitText("Your drops");
  await w.waitText(`e2e-${stamp}@example.com`);
});

let vault = "";
await step("open a vault, deposit, withdraw, empty it", async () => {
  await w.page.goto(APP + "/vault");
  await w.waitText("Open a vault");
  await w.type('input[type="email"]', `vault-${stamp}@example.com`);
  await w.type('input[min="0.01"]', "0.3");
  await w.type('input[max="30"]', "1");
  await w.clickText("Open vault");
  await w.page.waitForFunction(() => /Vault #\d+ is open/.test(document.body.innerText), { timeout: 90000 });
  vault = (await w.text()).match(/Vault #(\d+) is open/)[1];
  await w.shot("onyx-vault-open");
  await w.clickText("Done");
  const sel = `[data-vault="${vault}"]`;
  const bal = `${sel} p.font-serif`;
  const waitBal = (b) => w.page.waitForFunction((s, b) => document.querySelector(s)?.textContent === b, { timeout: 90000 }, bal, b);
  await waitBal("0.3 GNOT");
  await w.type(`${sel} input[step="0.01"][min="0"]`, "0.2");
  await w.clickIn(sel, "Deposit");
  await waitBal("0.5 GNOT");
  await w.type(`${sel} input[step="0.01"][min="0"]`, "0.1");
  await w.clickIn(sel, "Withdraw");
  await waitBal("0.4 GNOT");
  await w.clickIn(sel, "Withdraw all");
  await waitBal("0 GNOT");
  await w.shot("onyx-vault-empty");
});

const field = (label) => `xpath///label[.//span[normalize-space()="${label}"]]//*[self::input or self::textarea]`;
await step("lock a small GitHub-merge escrow", async () => {
  await w.page.goto(APP + "/escrow");
  await w.waitText("Pay when the email arrives");
  await w.page.type(field("Repository"), "mrnetwork0001/cachet");
  await w.page.type(field("Pull request number"), "1");
  await w.page.type(field("Pay to"), OWNER.addr);
  await w.type(field("Amount (GNOT)"), "0.2");
  await w.type(field("Refundable after (days)"), "1");
  await w.clickText("Lock 0.2 GNOT");
  await w.page.waitForFunction(() => /^\/escrow\/\d+$/.test(location.pathname), { timeout: 90000 });
  await w.waitText("0.2 GNOT locked");
  await w.waitText("You funded this escrow");
  await w.shot("onyx-escrow");
});

await step("public profile shows the activity", async () => {
  await w.page.goto(`${APP}/id/${TESTER.addr}`);
  await w.waitText(TESTER.addr.slice(0, 10));
  await w.shot("onyx-profile");
});

await step("verify page checks the sample email", async () => {
  await w.page.goto(APP + "/verify");
  await w.page.waitForFunction(() => document.body.innerText.length > 200);
  await w.shot("onyx-verify");
});

await browser.close();
report(run);
