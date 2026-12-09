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

import puppeteer from "puppeteer-core";
import { execFile } from "node:child_process";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";

const [emlPath, shots = "/tmp"] = process.argv.slice(2);
const APP = process.env.APP ?? "http://127.0.0.1:3123";
const RPC = "tcp://127.0.0.1:26677";
const OWNER = {
  addr: "g14c68dk4thcz9kp832xxz88eyn37kwrgdq96k6m",
  key: "cachet-deployer",
  home: null,
  password: readFileSync(`${homedir()}/.cachet/deployer.password`, "utf8"),
};
const TESTER = {
  addr: "g1q3xv8kdjl47arry0tgn9uwyqksxuhvs70xc7lc",
  key: "vault-tester",
  home: process.env.TESTER_HOME,
  password: process.env.TESTER_PASSWORD ?? "testpass",
};
if (!TESTER.home) throw new Error("set TESTER_HOME");

const gas = {};
function gnokeyCall(who, msg) {
  const v = msg.value;
  const args = ["maketx", "call", "-pkgpath", v.pkg_path, "-func", v.func];
  for (const a of v.args) args.push("-args", a);
  if (v.send) args.push("-send", v.send);
  if (who.home) args.push("-home", who.home);
  args.push("-gas-fee", "1000000ugnot", "-gas-wanted", "200000000", "-chainid", "dev", "-remote", RPC, "-broadcast", "-insecure-password-stdin", who.key);
  return new Promise((resolve) => {
    const p = execFile(`${homedir()}/go/bin/gnokey`, args, { maxBuffer: 1 << 22 }, (err, stdout, stderr) => {
      const out = stdout + stderr;
      const g = Number(out.match(/GAS USED:\s+(\d+)/)?.[1] ?? 0);
      if (g) gas[v.func] = Math.max(gas[v.func] ?? 0, g);
      console.log(`    tx ${v.func} by ${who.key}: ${err ? "FAILED" : "ok"}${g ? ` (${(g / 1e6).toFixed(1)}M gas)` : ""}`);
      if (err) console.log("      " + (out.match(/Data: (.*)/)?.[1] ?? out.split("\n").slice(-6).join(" | ")).slice(0, 300));
      resolve(err ? { status: "failure", type: "TRANSACTION_FAILED", code: 4001, message: "failed", data: { log: out } } : { status: "success", code: 0, data: { hash: "local", height: "1" } });
    });
    p.stdin.end(who.password.endsWith("\n") ? who.password : who.password + "\n");
  });
}

const browser = await puppeteer.launch({
  executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
  defaultViewport: { width: 1280, height: 900 },
});

async function walletPage(who) {
  const ctx = await browser.createBrowserContext(); // separate localStorage per wallet
  const page = await ctx.newPage();
  page.on("pageerror", (e) => console.log(`  PAGE ERROR (${who.key}):`, e.message));
  await page.exposeFunction("__gnokey", (json) => gnokeyCall(who, JSON.parse(json)));
  await page.evaluateOnNewDocument((addr) => {
    window.adena = {
      AddEstablish: async () => ({ status: "success", type: "CONNECTION_SUCCESS" }),
      GetAccount: async () => ({ status: "success", data: { address: addr, chainId: "dev", coins: "" } }),
      SwitchNetwork: async () => ({ status: "success" }),
      AddNetwork: async () => ({ status: "success" }),
      On: () => {},
      DoContract: async (req) => window.__gnokey(JSON.stringify(req.messages[0])),
    };
  }, who.addr);
  const h = {
    page,
    text: () => page.evaluate(() => document.body.innerText),
    waitText: (s, timeout = 60000) => page.waitForFunction((s) => document.body.innerText.includes(s), { timeout }, s),
    waitGone: (s, timeout = 60000) => page.waitForFunction((s) => !document.body.innerText.includes(s), { timeout }, s),
    async clickText(s, timeout = 10000) {
      // Wait for an enabled match: buttons re-enable a render after the input that validates them.
      const ok = await page
        .waitForFunction(
          (s) => {
            const b = [...document.querySelectorAll("button,a")].find((e) => e.textContent.trim().includes(s) && !e.disabled);
            if (b) b.click();
            return !!b;
          },
          { timeout },
          s,
        )
        .then(() => true, () => false);
      if (!ok) throw new Error(`no clickable "${s}"`);
    },
    async clickIn(scope, s) {
      const ok = await page
        .waitForFunction(
          (scope, s) => {
            const b = [...document.querySelectorAll(`${scope} button`)].find((e) => e.textContent.trim() === s && !e.disabled);
            if (b) b.click();
            return !!b;
          },
          { timeout: 10000 },
          scope,
          s,
        )
        .then(() => true, () => false);
      if (!ok) throw new Error(`no clickable "${s}" in ${scope}`);
    },
    async type(selector, value) {
      const el = await page.waitForSelector(selector);
      await el.focus();
      const n = await el.evaluate((e) => e.value.length); // select-all doesn't work in number inputs
      await page.keyboard.press("End");
      for (let i = 0; i < n; i++) await page.keyboard.press("Backspace");
      await el.type(value);
    },
    async open(url) {
      await page.goto("about:blank");
      await page.goto(url);
    },
    shot: (n) => new Promise((r) => setTimeout(r, 300)).then(() => page.screenshot({ path: `${shots}/${n}.png`, fullPage: true })),
  };
  return h;
}

const owner = await walletPage(OWNER);
const tester = await walletPage(TESTER);

let failed = 0;
async function step(name, f, on = owner) {
  try {
    await f();
    console.log(`✔ ${name}`);
  } catch (e) {
    failed++;
    console.log(`✘ ${name}: ${e.message}`);
    await on.shot(`fail-${name.replace(/\W+/g, "-")}`);
  }
}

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
console.log("max gas:", Object.fromEntries(Object.entries(gas).map(([k, v]) => [k, `${(v / 1e6).toFixed(2)}M`])));
console.log(failed ? `${failed} step(s) failed` : "all steps passed");
process.exit(failed ? 1 : 0);
