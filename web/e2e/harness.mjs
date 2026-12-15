// Shared e2e harness: browser pages whose window.adena signs with a local gnokey
// key, against local gnodev by default or the chain set by CHAIN_ID and RPC_HTTP.
// Never used outside the e2e scripts.

import puppeteer from "puppeteer-core";
import { execFile } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

export const APP = process.env.APP ?? "http://127.0.0.1:3123";
export const CHAIN_ID = process.env.CHAIN_ID ?? "dev";
const HTTP_RPC = process.env.RPC_HTTP ?? "http://127.0.0.1:26677";
export const RPC = HTTP_RPC.replace(/^http:/, "tcp:");
const GNOKEY = `${homedir()}/go/bin/gnokey`;

export const OWNER = {
  addr: "g14c68dk4thcz9kp832xxz88eyn37kwrgdq96k6m",
  key: "cachet-deployer",
  home: null,
  password: readFileSync(`${homedir()}/.cachet/deployer.password`, "utf8"),
};
export const TESTER = {
  addr: process.env.TESTER_ADDR ?? "g1q3xv8kdjl47arry0tgn9uwyqksxuhvs70xc7lc",
  key: process.env.TESTER_KEY ?? "vault-tester",
  home: process.env.TESTER_HOME,
  password: process.env.TESTER_PASSWORD_FILE ? readFileSync(process.env.TESTER_PASSWORD_FILE, "utf8") : (process.env.TESTER_PASSWORD ?? "testpass"),
};

export const gas = {}; // func -> max gas used per message

function gnokey(who, args) {
  if (who.home) args.push("-home", who.home);
  return new Promise((resolve) => {
    const p = execFile(GNOKEY, args, { maxBuffer: 1 << 24 }, (err, stdout, stderr) => resolve({ err, out: stdout + stderr }));
    p.stdin.end(who.password.endsWith("\n") ? who.password : who.password + "\n");
  });
}

async function account(addr) {
  const r = await fetch(HTTP_RPC, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "abci_query", params: { path: `auth/accounts/${addr}`, data: "" } }),
  }).then((r) => r.json());
  const acc = JSON.parse(Buffer.from(r.result.response.ResponseBase.Data, "base64").toString()).BaseAccount;
  return { number: acc.account_number, sequence: acc.sequence };
}

const callArgs = (v) => {
  const a = ["maketx", "call", "-pkgpath", v.pkg_path, "-func", v.func];
  for (const x of v.args) a.push("-args", x);
  if (v.send) a.push("-send", v.send);
  return a;
};

/** Runs an Adena DoContract request with gnokey; returns an Adena-shaped response. */
export async function doContract(who, req) {
  const msgs = req.messages.map((m) => m.value);
  const label = msgs.length === 1 ? msgs[0].func : `${msgs.length}x ${[...new Set(msgs.map((m) => m.func))].join("+")}`;
  let res;
  if (msgs.length === 1) {
    // Fee and gas are the ones the app computed, as Adena would use them.
    res = await gnokey(who, [...callArgs(msgs[0]), "-gas-fee", `${req.gasFee}ugnot`, "-gas-wanted", String(req.gasWanted), "-chainid", CHAIN_ID, "-remote", RPC, "-broadcast", "-insecure-password-stdin", who.key]);
  } else {
    // gnokey builds one message per command: build each unsigned, merge, sign, broadcast.
    // Fee and gas are the ones the app computed, as Adena would use them.
    const dir = mkdtempSync(join(tmpdir(), "cachet-e2e-"));
    let tx = null;
    for (const v of msgs) {
      const r = await gnokey(who, [...callArgs(v), "-gas-fee", `${req.gasFee}ugnot`, "-gas-wanted", String(req.gasWanted), "-broadcast=false", who.key]);
      const t = JSON.parse(r.out.slice(r.out.indexOf("{")));
      if (!tx) tx = t;
      else tx.msg.push(...t.msg);
    }
    const f = join(dir, "tx.json");
    writeFileSync(f, JSON.stringify(tx));
    const acc = await account(who.addr);
    const s = await gnokey(who, ["sign", "-tx-path", f, "-chainid", CHAIN_ID, "-account-number", String(acc.number), "-account-sequence", String(acc.sequence), "-insecure-password-stdin", who.key]);
    res = s.err ? s : await gnokey(who, ["broadcast", "-remote", RPC, f]);
  }
  const g = Number(res.out.match(/GAS USED:\s+(\d+)/)?.[1] ?? 0);
  if (g) for (const v of msgs) gas[v.func] = Math.max(gas[v.func] ?? 0, Math.round(g / msgs.length));
  console.log(`    tx ${label} by ${who.key}: ${res.err ? "FAILED" : "ok"}${g ? ` (${(g / 1e6).toFixed(1)}M gas)` : ""}`);
  if (res.err) console.log("      " + (res.out.match(/Data: (.*)/)?.[1] ?? res.out.split("\n").slice(-6).join(" | ")).slice(0, 300));
  return res.err
    ? { status: "failure", type: "TRANSACTION_FAILED", code: 4001, message: "failed", data: { log: res.out } }
    : { status: "success", code: 0, data: { hash: "local", height: "1" } };
}

export async function launch() {
  return puppeteer.launch({
    executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    headless: true,
    defaultViewport: { width: 1280, height: 900 },
  });
}

export async function walletPage(browser, who, shots) {
  const ctx = await browser.createBrowserContext(); // separate localStorage per wallet
  const page = await ctx.newPage();
  page.on("pageerror", (e) => console.log(`  PAGE ERROR (${who.key}):`, e.message));
  await page.exposeFunction("__gnokey", (json) => doContract(who, JSON.parse(json)));
  await page.evaluateOnNewDocument((addr, chainId) => {
    window.adena = {
      AddEstablish: async () => ({ status: "success", type: "CONNECTION_SUCCESS" }),
      GetAccount: async () => ({ status: "success", data: { address: addr, chainId, coins: "" } }),
      SwitchNetwork: async () => ({ status: "success" }),
      AddNetwork: async () => ({ status: "success" }),
      On: () => {},
      DoContract: async (req) => window.__gnokey(JSON.stringify(req)),
    };
  }, who.addr, CHAIN_ID);
  const clickWhere = (scope, s, exact, timeout = 10000) =>
    page
      .waitForFunction(
        (scope, s, exact) => {
          const b = [...document.querySelectorAll(scope)].find((e) => (exact ? e.textContent.trim() === s : e.textContent.trim().includes(s)) && !e.disabled);
          if (b) b.click();
          return !!b;
        },
        { timeout },
        scope,
        s,
        exact,
      )
      .then(
        () => true,
        () => false,
      );
  return {
    page,
    text: () => page.evaluate(() => document.body.innerText),
    waitText: (s, timeout = 60000) => page.waitForFunction((s) => document.body.innerText.includes(s), { timeout }, s),
    waitGone: (s, timeout = 60000) => page.waitForFunction((s) => !document.body.innerText.includes(s), { timeout }, s),
    // Waits for an enabled match: buttons re-enable a render after the input that validates them.
    async clickText(s) {
      if (!(await clickWhere("button,a", s, false))) throw new Error(`no clickable "${s}"`);
    },
    async clickIn(scope, s) {
      if (!(await clickWhere(`${scope} button`, s, true))) throw new Error(`no clickable "${s}" in ${scope}`);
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
}

export function stepper(fallback) {
  const state = { failed: 0 };
  state.step = async (name, f, on = fallback) => {
    try {
      await f();
      console.log(`✔ ${name}`);
    } catch (e) {
      state.failed++;
      console.log(`✘ ${name}: ${e.message}`);
      await on.shot(`fail-${name.replace(/\W+/g, "-")}`).catch(() => {});
    }
  };
  return state;
}

export function report(state) {
  console.log("max gas per message:", Object.fromEntries(Object.entries(gas).map(([k, v]) => [k, `${(v / 1e6).toFixed(2)}M`])));
  console.log(state.failed ? `${state.failed} step(s) failed` : "all steps passed");
  process.exit(state.failed ? 1 : 0);
}
