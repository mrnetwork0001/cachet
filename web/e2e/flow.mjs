// End-to-end UI test against a local gnodev chain.
//
//   gnodev local -web-listener 127.0.0.1:8899 -node-rpc-listener 127.0.0.1:26677 ... (see README)
//   NEXT_PUBLIC_RPC=http://127.0.0.1:26677 NEXT_PUBLIC_CHAIN_ID=dev npx next dev -p 3123
//   node e2e/flow.mjs <path-to-signed.eml> <screenshot-dir>
//
// window.adena is replaced by a stand-in whose DoContract signs with the local
// `cachet-deployer` gnokey key, so the app's own transaction building is what
// gets exercised. Never used outside this script.

import puppeteer from "puppeteer-core";
import { execFile } from "node:child_process";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";

const [emlPath, shots = "/tmp"] = process.argv.slice(2);
const APP = process.env.APP ?? "http://127.0.0.1:3123";
const RPC = "tcp://127.0.0.1:26677";
const ADDR = "g14c68dk4thcz9kp832xxz88eyn37kwrgdq96k6m";
const password = readFileSync(`${homedir()}/.cachet/deployer.password`, "utf8");

function gnokeyCall(msg) {
  const v = msg.value;
  const args = ["maketx", "call", "-pkgpath", v.pkg_path, "-func", v.func];
  for (const a of v.args) args.push("-args", a);
  if (v.send) args.push("-send", v.send);
  args.push("-gas-fee", "1000000ugnot", "-gas-wanted", "200000000", "-chainid", "dev", "-remote", RPC, "-broadcast", "-insecure-password-stdin", "cachet-deployer");
  return new Promise((resolve) => {
    const p = execFile(`${homedir()}/go/bin/gnokey`, args, { maxBuffer: 1 << 22 }, (err, stdout, stderr) => {
      const out = stdout + stderr;
      const gas = out.match(/GAS USED:\s+(\d+)/)?.[1];
      console.log(`    tx ${v.func}: ${err ? "FAILED" : "ok"}${gas ? ` (${(gas / 1e6).toFixed(1)}M gas)` : ""}`);
      resolve(err ? { status: "failure", type: "TRANSACTION_FAILED", code: 4001, message: "failed", data: { log: out } } : { status: "success", code: 0, data: { hash: "local", height: "1" } });
    });
    p.stdin.end(password);
  });
}

const browser = await puppeteer.launch({
  executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
  defaultViewport: { width: 1280, height: 900 },
});
const page = await browser.newPage();
page.on("pageerror", (e) => console.log("  PAGE ERROR:", e.message));
await page.exposeFunction("__gnokey", (json) => gnokeyCall(JSON.parse(json)));
await page.evaluateOnNewDocument((addr) => {
  window.adena = {
    AddEstablish: async () => ({ status: "success", type: "CONNECTION_SUCCESS" }),
    GetAccount: async () => ({ status: "success", data: { address: addr, chainId: "dev", coins: "" } }),
    SwitchNetwork: async () => ({ status: "success" }),
    AddNetwork: async () => ({ status: "success" }),
    On: () => {},
    DoContract: async (req) => window.__gnokey(JSON.stringify(req.messages[0])),
  };
}, ADDR);

const text = () => page.evaluate(() => document.body.innerText);
async function waitText(s, timeout = 60000) {
  await page.waitForFunction((s) => document.body.innerText.includes(s), { timeout }, s);
}
async function clickText(s) {
  const ok = await page.evaluate((s) => {
    const b = [...document.querySelectorAll("button,a")].find((e) => e.textContent.trim().includes(s) && !e.disabled);
    if (b) b.click();
    return !!b;
  }, s);
  if (!ok) throw new Error(`no clickable "${s}"`);
}
async function typeInto(placeholder, value) {
  const el = await page.$(`input[placeholder="${placeholder}"]`);
  await el.click({ clickCount: 3 });
  await el.type(value);
}
// goto() to the same URL with a different hash is a same-document navigation; force a real load.
async function open(url) {
  await page.goto("about:blank");
  await page.goto(url);
}
async function upload() {
  const input = await page.waitForSelector('input[type="file"]');
  await input.uploadFile(emlPath);
}
const shot = (n) => new Promise((r) => setTimeout(r, 300)).then(() => page.screenshot({ path: `${shots}/${n}.png`, fullPage: true }));

let failed = 0;
async function step(name, f) {
  try {
    await f();
    console.log(`✔ ${name}`);
  } catch (e) {
    failed++;
    console.log(`✘ ${name}: ${e.message}`);
    await shot(`fail-${name.replace(/\W+/g, "-")}`);
  }
}

await step("home renders live stats", async () => {
  await page.goto(APP + "/");
  await waitText("GNOT sent to emails");
  await page.waitForFunction(() => !document.body.innerText.includes("…\nGNOT sent"), { timeout: 15000 });
  await shot("home");
});

let link = "";
await step("send a drop", async () => {
  await page.goto(APP + "/send");
  await waitText("Connect Adena");
  await clickText("Connect Adena");
  await typeInto("friend@example.com", "Dev@Example.com");
  await typeInto("Happy birthday!", "e2e drop");
  await page.$eval('input[type="number"]', (el) => el.focus());
  await clickText("Seal");
  await waitText("Sealed. Drop #");
  link = await page.evaluate(() => document.querySelector("code.truncate").textContent);
  if (!/\/claim\/\d+#[0-9a-f]{32}$/.test(link)) throw new Error("bad link " + link);
  await shot("sent");
});

await step("claim it with the .eml", async () => {
  await open(link);
  await waitText("Claim 1 GNOT");
  await clickText("Connect Adena").catch(() => {});
  await upload();
  await waitText("DKIM signature valid");
  if (!(await text()).includes("dev@example.com")) throw new Error("From not shown");
  await shot("claim-preview");
  await clickText("Claim 1 GNOT");
  await waitText("in your wallet now");
  await waitText("claimed\n", 15000).catch(() => {}); // status refresh
  await shot("claimed");
});

await step("claiming again is refused", async () => {
  await open(link);
  await waitText("Already claimed via @example.com");
});

await step("wrong drop recipient is caught before any tx", async () => {
  await page.goto(APP + "/send");
  await clickText("Connect Adena").catch(() => {});
  await typeInto("friend@example.com", "someone-else@example.com");
  await clickText("Seal");
  await waitText("Sealed. Drop #");
  const other = await page.evaluate(() => document.querySelector("code.truncate").textContent);
  await open(other);
  await waitText("Claim");
  await clickText("Connect Adena").catch(() => {});
  await upload();
  await waitText("was sent to a different address");
});

await step("verify playground: valid, then tampered", async () => {
  await page.goto(APP + "/verify");
  await upload();
  await page.waitForFunction(() => (document.body.innerText.match(/^\s*valid\s*$/gm) || []).length === 2, { timeout: 30000 });
  await shot("verify-valid");
  await clickText("Flip one byte");
  await page.waitForFunction(() => (document.body.innerText.match(/^\s*rejected\s*$/gm) || []).length === 2, { timeout: 30000 });
  if (!(await text()).includes("verification failed")) throw new Error("no failure reason");
  await shot("verify-tampered");
});

await step("badge", async () => {
  await page.goto(APP + "/badge");
  await clickText("Connect Adena").catch(() => {});
  await page.waitForFunction(() => /Verified @|Send the proof email/.test(document.body.innerText) && !document.body.innerText.includes("Looking up your badge"), { timeout: 20000 });
  if ((await text()).includes("Verified @")) await clickText("Use another email");
  await upload();
  await waitText("DKIM signature valid");
  await clickText("Claim badge");
  await waitText("Verified @example.com");
  await shot("badge");
});

await step("keys page lists the registry", async () => {
  await page.goto(APP + "/keys");
  await waitText("gmail.com/20251104");
  await shot("keys");
});

await step("integrate page", async () => {
  await page.goto(APP + "/integrate");
  await waitText("HasDomainSuffix");
});

await browser.close();
console.log(failed ? `${failed} step(s) failed` : "all steps passed");
process.exit(failed ? 1 : 0);
