// End-to-end test of the Recovery Vault pages against a local gnodev chain.
//
//   gnodev local ... -add-account <tester>=10000000000ugnot -paths .../cachet,.../vault
//   (seed example.com/rsa2048 in r/cachet as admin)
//   NEXT_DIST_DIR=.next-e2e NEXT_PUBLIC_RPC=http://127.0.0.1:26677 NEXT_PUBLIC_CHAIN_ID=dev npx next dev -p 3123
//   go run ./tools/vectorgen -sign-for <tester> -full > recover.eml
//   TESTER_HOME=<gnokey home holding key "vault-tester"> node e2e/vault.mjs recover.eml <screenshot-dir>
//
// Two browser pages, each with a stand-in window.adena that signs with its own
// local gnokey key: the deployer key owns the vault, a throwaway key recovers it.

import { APP, OWNER, TESTER, launch, report, stepper, walletPage } from "./harness.mjs";

const [emlPath, shots = "/tmp"] = process.argv.slice(2);
if (!TESTER.home) throw new Error("set TESTER_HOME");

const browser = await launch();
const owner = await walletPage(browser, OWNER, shots);
const tester = await walletPage(browser, TESTER, shots);
const run = stepper(owner);
const step = run.step;

const kitOf = (h) => h.page.evaluate(() => [...document.querySelectorAll("code")].map((c) => c.textContent).find((t) => t.startsWith("cachet-vault:")));
const vaultId = (kit) => kit.split(":")[1];

let kit = "";
await step("open a vault for dev@example.com", async () => {
  await owner.page.goto(APP + "/vault");
  await owner.waitText("Open a vault");
  await owner.waitText("Your vaults");
  await owner.type('input[type="email"]', "Dev@Example.com");
  await owner.type('input[min="0.01"]', "2");
  await owner.type('input[max="30"]', "1");
  await owner.clickText("Open vault");
  await owner.page.waitForFunction(() => /Vault #\d+ is open/.test(document.body.innerText), { timeout: 60000 });
  kit = await kitOf(owner);
  if (!/^cachet-vault:\d+:[0-9a-f]{32}$/.test(kit)) throw new Error("bad kit " + kit);
  if (!(await owner.text()).includes("Recovery email: dev@example.com")) throw new Error("kit card missing email");
  await owner.shot("vault-created");
});
const id = kit ? vaultId(kit) : "1";

await step("the vault is listed with its balance", async () => {
  await owner.clickText("Done");
  await owner.waitText(`Vault #${id}`);
  await owner.waitText("2 GNOT");
  await owner.waitText("1-day recovery delay");
});

let otherKit = "";
await step("open a second vault for someone else's inbox", async () => {
  await owner.type('input[type="email"]', "other@example.com");
  await owner.type('input[min="0.01"]', "0.5");
  await owner.clickText("Open vault");
  await owner.page.waitForFunction((id) => new RegExp(`Vault #(?!${id}\\b)\\d+ is open`).test(document.body.innerText), { timeout: 60000 }, id);
  otherKit = await kitOf(owner);
  await owner.clickText("Done");
});

await step(
  "an email from the wrong mailbox is caught before any tx",
  async () => {
    await tester.open(`${APP}/vault/recover#${otherKit}`);
    await tester.waitText(`Vault #${vaultId(otherKit)}`);
    const input = await tester.page.waitForSelector('input[type="file"]');
    await input.uploadFile(emlPath);
    await tester.waitText("isn't the recovery email");
    await tester.shot("recover-wrong-mailbox");
  },
  tester,
);

await step(
  "the recovery page loads the vault from the kit link",
  async () => {
    await tester.open(`${APP}/vault/recover#${kit}`);
    await tester.waitText(`Vault #${id}`);
    await tester.waitText("Balance");
    await tester.waitText("held");
    await tester.waitText("1 day\n");
    await tester.waitText(`cachet:${TESTER.addr}`, 10000); // the subject names the connected (new) wallet
  },
  tester,
);

await step(
  "the new wallet starts recovery with its email",
  async () => {
    const input = await tester.page.waitForSelector('input[type="file"]');
    await input.uploadFile(emlPath);
    await tester.waitText("DKIM signature valid");
    await tester.waitText("Signed Subject names your address");
    await tester.shot("recover-preview");
    await tester.clickText(`Start recovery of vault #${id}`);
    await tester.waitText("Recovery in progress");
    await tester.waitText("left. Come back then to finish.");
    await tester.waitText("recovery pending");
    await tester.shot("recover-pending");
  },
  tester,
);

await step("the owner sees the pending recovery and cancels it", async () => {
  await owner.open(APP + "/vault");
  await owner.waitText("A recovery is in progress");
  if (!(await owner.text()).includes(TESTER.addr)) throw new Error("new owner not shown");
  await owner.shot("owner-alert");
  await owner.clickText("Cancel recovery");
  await owner.waitGone("A recovery is in progress");
});

await step(
  "the recovery page reflects the cancel",
  async () => {
    await tester.open(`${APP}/vault/recover#${kit}`);
    await tester.waitText("held");
    await tester.waitText("Drop the email here");
    if ((await tester.text()).includes("Recovery in progress")) throw new Error("still shows the cancelled recovery");
  },
  tester,
);

await step("deposit, withdraw, withdraw all", async () => {
  await owner.open(APP + "/vault");
  await owner.waitText(`Vault #${id}`);
  const amountSel = `[data-vault="${id}"] input[step="0.01"][min="0"]`;
  await owner.type(amountSel, "0.5");
  const bal = () => owner.page.$eval(`[data-vault="${id}"] p.font-serif`, (e) => e.textContent);
  const waitBal = (b) => owner.page.waitForFunction((sel, b) => document.querySelector(sel)?.textContent === b, { timeout: 60000 }, `[data-vault="${id}"] p.font-serif`, b);
  await owner.clickIn(`[data-vault="${id}"]`, "Deposit");
  await waitBal("2.5 GNOT");
  await owner.type(amountSel, "1");
  await owner.clickIn(`[data-vault="${id}"]`, "Withdraw");
  await waitBal("1.5 GNOT");
  if ((await bal()) !== "1.5 GNOT") throw new Error("balance " + (await bal()));
  const other = vaultId(otherKit);
  await owner.clickIn(`[data-vault="${other}"]`, "Withdraw all");
  await owner.page.waitForFunction((sel) => document.querySelector(sel)?.textContent === "0 GNOT", { timeout: 60000 }, `[data-vault="${other}"] p.font-serif`);
  await owner.shot("owner-after-withdraw");
});

await step("change the recovery email issues a new kit", async () => {
  await owner.page.evaluate((id) => document.querySelector(`[data-vault="${id}"] details summary`).click(), id);
  await owner.type(`[data-vault="${id}"] details input[type="email"]`, "new@example.com");
  await owner.clickIn(`[data-vault="${id}"] details`, "Save");
  await owner.waitText("Recovery email: new@example.com");
  const kits = await owner.page.evaluate((id) => [...document.querySelectorAll(`[data-vault="${id}"] code`)].map((c) => c.textContent).filter((t) => t.startsWith("cachet-vault:")), id);
  if (kits.length !== 1 || kits.includes(kit)) throw new Error("old kit still shown");
});

await step(
  "the old kit no longer matches after the email change",
  async () => {
    await tester.open(`${APP}/vault/recover#${kit}`);
    await tester.waitText(`Vault #${id}`);
    const input = await tester.page.waitForSelector('input[type="file"]');
    await input.uploadFile(emlPath);
    await tester.waitText("isn't the recovery email");
  },
  tester,
);

await step("gnoweb renders the vault page", async () => {
  const r = await fetch(`http://127.0.0.1:8899/r/${OWNER.addr}/vault:${id}`);
  const t = await r.text();
  if (!t.includes(`Vault #${id}`)) throw new Error("gnoweb page missing vault");
});

await browser.close();
report(run);
