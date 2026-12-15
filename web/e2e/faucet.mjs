// End-to-end test of the edu faucet page (/faucet) against a local gnodev chain (setup as in vault.mjs).
//
//   TESTER_HOME=<gnokey home holding the tester key> node e2e/faucet.mjs <screenshot-dir>
//
// Run after profile.mjs, which gives the tester an @example.com badge: the page
// must explain that example.com isn't a university domain and keep Claim off.
// The tester then donates 1 GNOT and the faucet's balance and Donated go up by it.

import { APP, TESTER, launch, report, stepper, walletPage } from "./harness.mjs";

const [shots = "/tmp"] = process.argv.slice(2);
if (!TESTER.home) throw new Error("set TESTER_HOME");

const browser = await launch();
const tester = await walletPage(browser, TESTER, shots);
const run = stepper(tester);
const step = run.step;

// The faucet card's numbers, read from the page.
const numbers = () =>
  tester.page.evaluate(() => {
    const out = {};
    for (const dt of document.querySelectorAll("dt")) out[dt.textContent.trim()] = parseFloat(dt.nextElementSibling?.textContent ?? "");
    return out;
  });

let before;
await step("the page reads the faucet from the chain", async () => {
  await tester.page.goto(APP + "/faucet");
  await tester.waitText("1 GNOT a week for students");
  await tester.page.waitForFunction(() => /Balance\s*\n?\s*[\d.]+ GNOT/.test(document.body.innerText), { timeout: 30000 });
  before = await numbers();
  if (!Number.isFinite(before.Balance) || !Number.isFinite(before.Donated)) throw new Error("numbers missing: " + JSON.stringify(before));
});

await step("a non-university badge is refused, Claim stays off", async () => {
  // The mocked wallet may already be connected from an earlier page.
  if (!(await tester.text()).includes(TESTER.addr.slice(0, 8))) await tester.clickText("Connect Adena");
  await tester.waitText("Your badge is for @example.com");
  await tester.waitText("The faucet only accepts .edu");
  const disabled = await tester.page.evaluate(() => [...document.querySelectorAll("button")].find((b) => b.textContent.includes("Claim 1 GNOT"))?.disabled);
  if (disabled !== true) throw new Error("Claim should be disabled");
});

await step("a donation reaches the faucet", async () => {
  await tester.clickText("Donate");
  await tester.waitText("added to the faucet");
  await tester.page.waitForFunction((b) => {
    const dd = [...document.querySelectorAll("dt")].find((d) => d.textContent.trim() === "Donated")?.nextElementSibling;
    return dd && parseFloat(dd.textContent) >= b + 1;
  }, { timeout: 30000 }, before.Donated);
  const after = await numbers();
  if (after.Balance < before.Balance + 1 - 1e-9) throw new Error(`balance ${before.Balance} -> ${after.Balance}`);
  await tester.shot("faucet-donated");
});

await browser.close();
report(run);
