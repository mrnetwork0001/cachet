// Records the live Cachet app (https://cachet-dkim.vercel.app, Onyx testnet) for the film.
//   ONLY=send,claim node scripts/capture.mjs
// Output: .cache/frames/<clip>/ (screencast JPEGs + frames.json), .cache/marks.json, .cache/meta.json.
// scripts/encode.mjs turns them into public/footage/<clip>.mp4 and src/footage.json.
//
// The wallet is the e2e tester key behind the same window.adena shim the e2e suite uses
// (web/e2e/harness.mjs): real transactions on Onyx, signed by gnokey. Writes on chain only in
// `send` (one 0.1 GNOT drop to the proof inbox) and `claim` (claiming it with the real proof).
//
// Privacy: the proof inbox's address and display name are blurred in the page itself, before
// paint, wherever they appear (inputs and text). They are read from the .eml and never printed.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";

const H = homedir();
process.env.APP ??= "https://cachet-dkim.vercel.app";
process.env.CHAIN_ID ??= "onyx-1";
process.env.RPC_HTTP ??= "https://rpc.onyx.testnets.gno.land";
process.env.TESTER_HOME ??= `${H}/.cachet/tester-home`;
process.env.TESTER_KEY ??= "cachet-tester";
process.env.TESTER_ADDR ??= "g1f73085e8535rjvdd80p7ua7ujxvul5tq9mt27v";
process.env.TESTER_PASSWORD_FILE ??= `${H}/.cachet/tester.password`;
const { APP, TESTER, walletPage } = await import("../../web/e2e/harness.mjs");
const { createRequire } = await import("node:module");
const puppeteer = createRequire(new URL("../../web/package.json", import.meta.url))("puppeteer-core");

const ROOT = resolve(new URL("..", import.meta.url).pathname);
const FRAMES = join(ROOT, ".cache/frames");
const VIEW = { w: 1600, h: 900 };
const SCALE = 2;
const EML = process.env.EML ?? `${H}/Downloads/cachet_g1f73085e8535rjvdd80p7ua7ujxvul5tq9mt27v (1).eml`;
const GNOWEB = "https://onyx.testnets.gno.land";
const ALL = ["forge", "send", "claim", "badge", "keys", "vault", "escrow", "airdrop", "faucet", "pdkim"];
const ONLY = process.env.ONLY?.split(",") ?? ALL;
mkdirSync(FRAMES, { recursive: true });

// The proof inbox, from the signed email's From header. Never logged.
const fromLine = readFileSync(EML, "utf8").split(/\r?\n(?![ \t])/).find((l) => /^from:/i.test(l)) ?? "";
const ADDR = (fromLine.match(/<([^>]+)>/)?.[1] ?? fromLine.replace(/^from:\s*/i, "")).trim();
const NAME = fromLine.replace(/^from:\s*/i, "").replace(/<[^>]*>/, "").replace(/"/g, "").trim();
if (!/@gmail\.com$/i.test(ADDR)) throw new Error("could not read the proof address from the .eml");
const SECRETS = [ADDR.toLowerCase(), ADDR.split("@")[0].toLowerCase(), ...(NAME && NAME.length > 2 ? [NAME.toLowerCase()] : [])];

const t0 = Date.now();
const log = (...a) => console.log(`+${((Date.now() - t0) / 1000).toFixed(0)}s`, ...a);
const readJson = (p) => (existsSync(p) ? JSON.parse(readFileSync(p, "utf8")) : {});
const marks = readJson(join(ROOT, ".cache/marks.json"));
const meta = readJson(join(ROOT, ".cache/meta.json"));
const mark = (k) => { marks[k] = Date.now() / 1000; log("mark", k); };
const save = () => {
  writeFileSync(join(ROOT, ".cache/marks.json"), JSON.stringify(marks, null, 1));
  writeFileSync(join(ROOT, ".cache/meta.json"), JSON.stringify(meta, null, 1));
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Before any paint: blur private text and the recipient field; a visible pointer and click ring.
function preload(secrets) {
  const css = `html{scroll-behavior:auto!important}
    .__priv{filter:blur(9px)!important}
    input[type=email],input[placeholder="friend@example.com"]{filter:blur(9px)!important}
    #__cur{position:fixed;left:-40px;top:-40px;width:20px;height:20px;margin:-10px 0 0 -10px;border-radius:50%;background:rgba(255,255,255,.96);box-shadow:0 0 0 2px rgba(92,242,165,.95),0 4px 16px rgba(0,0,0,.5);z-index:2147483647;pointer-events:none;opacity:0;transition:opacity .3s ease,transform .12s ease-out,left .8s cubic-bezier(.22,1,.36,1),top .8s cubic-bezier(.22,1,.36,1)}
    #__cur.down{transform:scale(.7)}
    .__ring{position:fixed;width:48px;height:48px;margin:-24px 0 0 -24px;border-radius:50%;border:2px solid rgba(92,242,165,.95);z-index:2147483646;pointer-events:none;animation:__r .6s ease-out forwards}
    @keyframes __r{from{transform:scale(.3);opacity:1}to{transform:scale(1.6);opacity:0}}`;
  const hide = (root) => {
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      const t = n.nodeValue.toLowerCase();
      if (secrets.some((s) => t.includes(s)) && n.parentElement) n.parentElement.classList.add("__priv");
    }
    for (const el of root.querySelectorAll ? root.querySelectorAll("input,textarea") : []) {
      const v = (el.value || "").toLowerCase();
      el.classList.toggle("__priv", secrets.some((s) => v.includes(s)) || el.classList.contains("__priv"));
    }
  };
  window.__ease = (el, prop, to, ms) => new Promise((done) => {
    const from = el[prop]; const start = performance.now();
    const f = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
    const step = (now) => { const p = Math.min(1, (now - start) / ms); el[prop] = from + (to - from) * f(p); if (p < 1) requestAnimationFrame(step); else done(el[prop]); };
    requestAnimationFrame(step);
  });
  let styled = false;
  const tick = () => {
    const root = document.documentElement;
    if (!root) return;
    if (!styled && (document.head || root)) {
      const s = document.createElement("style");
      s.textContent = css;
      (document.head || root).appendChild(s);
      styled = true;
    }
    if (document.body) {
      hide(document.body);
      if (!document.getElementById("__cur")) { const c = document.createElement("div"); c.id = "__cur"; document.body.appendChild(c); }
    }
  };
  // Runs before the page's first paint and on every DOM change after it.
  new MutationObserver(tick).observe(document, { subtree: true, childList: true, characterData: true });
  document.addEventListener("input", tick, true);
  tick();
}

let w, page, cdp;
const js = (fn, ...a) => page.evaluate(fn, ...a);
async function glide(x, y, settle = 900) {
  await js((x, y) => { const k = document.getElementById("__cur"); if (k) { k.style.opacity = "1"; k.style.left = x + "px"; k.style.top = y + "px"; } }, x, y);
  await sleep(820);
  await page.mouse.move(x, y);
  await sleep(Math.max(0, settle - 820));
}
async function cursorHide() { await js(() => { const k = document.getElementById("__cur"); if (k) k.style.opacity = "0"; }); }
async function clickAt(x, y) {
  await js((x, y) => { const k = document.getElementById("__cur"); k?.classList.add("down"); const r = document.createElement("div"); r.className = "__ring"; r.style.left = x + "px"; r.style.top = y + "px"; document.body.appendChild(r); setTimeout(() => { k?.classList.remove("down"); r.remove(); }, 650); }, x, y);
  await page.mouse.click(x, y, { delay: 90 });
}
/** Element handle by a finder function body (string), evaluated in the page. */
const center = (finder) => page.evaluate(`(() => { const e = ${finder}; if (!e) return null; e.scrollIntoViewIfNeeded?.(); const r = e.getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; })()`);
const rect = (finder) => page.evaluate(`(() => { const e = ${finder}; if (!e) return null; const r = e.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }; })()`);
const docY = (finder) => page.evaluate(`(() => { const e = ${finder}; return e ? Math.round(e.getBoundingClientRect().top + scrollY) : null; })()`);
const scrollTo = (y, ms) => page.evaluate(`window.__ease(document.scrollingElement, 'scrollTop', ${y}, ${ms})`);
const byText = (sel, text) => `[...document.querySelectorAll(${JSON.stringify(sel)})].find((e) => e.textContent.trim().replace(/\\s+/g, ' ').startsWith(${JSON.stringify(text)}))`;
const has = (text) => `document.body.innerText.includes(${JSON.stringify(text)})`;
const q = (sel) => `document.querySelector(${JSON.stringify(sel)})`;
async function press(finder, settle = 700) {
  const p = await center(finder);
  if (!p) throw new Error("press: not found " + finder.slice(0, 90));
  await glide(p.x, p.y, 1000);
  await clickAt(p.x, p.y);
  await sleep(settle);
  return p;
}
async function waitFor(cond, ms = 30000) {
  await page.waitForFunction(cond, { timeout: ms, polling: 300 });
}
async function typeInto(finder, text, delay = 70) {
  await press(finder, 200);
  await page.evaluate(`(() => { const e = ${finder}; const proto = e.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype; Object.getOwnPropertyDescriptor(proto, 'value').set.call(e, ''); e.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  await page.keyboard.type(text, { delay });
}

let stopRec = null;
async function rec(name) {
  const dir = join(FRAMES, name);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const frames = [];
  let active = true;
  const onFrame = (p) => {
    if (!active) return;
    const file = join(dir, `f${String(frames.length).padStart(5, "0")}.jpg`);
    writeFileSync(file, Buffer.from(p.data, "base64"));
    frames.push({ file, t: p.metadata.timestamp });
    cdp.send("Page.screencastFrameAck", { sessionId: p.sessionId }).catch(() => {});
  };
  cdp.on("Page.screencastFrame", onFrame);
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 90, maxWidth: VIEW.w * SCALE, maxHeight: VIEW.h * SCALE, everyNthFrame: 1 });
  meta[name] = { deviceScale: SCALE, viewport: VIEW, rects: {} };
  mark(`${name}:start`);
  stopRec = async () => {
    active = false;
    await cdp.send("Page.stopScreencast");
    cdp.off("Page.screencastFrame", onFrame);
    if (frames.length) frames.push({ file: frames[frames.length - 1].file, t: Date.now() / 1000 });
    writeFileSync(join(dir, "frames.json"), JSON.stringify(frames));
    return frames;
  };
}
async function endRec(name) {
  if (!stopRec) return;
  mark(`${name}:end`);
  const frames = await stopRec();
  stopRec = null;
  const span = frames.length > 1 ? frames[frames.length - 1].t - frames[0].t : 0;
  log(`${name}: ${frames.length} frames over ${span.toFixed(1)}s`);
}
const R = async (clip, key, finder) => { const r = await rect(finder); meta[clip].rects[key] = r; return r; };
async function open(route, settle = 5000) {
  await page.goto(route.startsWith("http") ? route : APP + route, { waitUntil: "networkidle2", timeout: 60000 }).catch(() => {});
  await sleep(settle);
  await page.mouse.move(VIEW.w - 4, VIEW.h - 4);
  const bad = await js(() => /Application error|Something went wrong|could not be found/.test(document.body.innerText.slice(0, 600)));
  if (bad) log("WARN: page shows an error?", route);
}
const state = readJson(join(ROOT, ".cache/capture-state.json"));
const saveState = () => writeFileSync(join(ROOT, ".cache/capture-state.json"), JSON.stringify(state, null, 1));

// ---------------------------------------------------------------- clips
const CLIPS = {};

/** The landing page's forge: one character changed in From, VALID flips to REJECTED. */
CLIPS.forge = async () => {
  await open("/", 6000);
  const input = `[...document.querySelectorAll('input')].find((i) => i.value.includes('alice@'))`;
  const y = await docY(input);
  await scrollTo(Math.max(0, y - 330), 10);
  await sleep(1500);
  await rec("forge");
  await R("forge", "panel", `${input}.closest('.overflow-hidden')`);
  await R("forge", "verdict", `[...document.querySelectorAll('p')].find((p) => /^(VALID|REJECTED)$/.test(p.textContent.trim()))`);
  await sleep(1800);
  const p = await center(input);
  await glide(p.x, p.y, 900);
  await clickAt(p.x, p.y);
  await js((sel) => { const i = eval(sel); const k = i.value.indexOf("alice@") + 5; i.setSelectionRange(k, k); }, input);
  await sleep(500);
  mark("forge_type");
  await page.keyboard.type("x", { delay: 60 });
  await waitFor(has("REJECTED"), 15000);
  mark("forge_rejected");
  await cursorHide();
  await sleep(3500);
  await endRec("forge");
};

/** A real 0.1 GNOT drop to the proof inbox (address blurred). */
CLIPS.send = async () => {
  await open("/send", 6000);
  await w.clickText("Connect Adena").catch(() => {});
  await sleep(1500);
  await rec("send");
  await R("send", "form", `${q('input[placeholder="friend@example.com"]')}.closest('form') ?? ${q("main")}`);
  await sleep(1200);
  mark("send_type");
  await typeInto(q('input[placeholder="friend@example.com"]'), ADDR, 55);
  await sleep(300);
  await typeInto(q('input[type="number"][step="0.01"]'), "0.1", 120);
  await typeInto(q('input[type="number"][max="365"]'), "7", 120);
  await typeInto(q('input[placeholder="Happy birthday!"]'), "Welcome to Gno.land", 45);
  await sleep(600);
  mark("send_seal");
  await press(byText("button", "Seal"), 300);
  await cursorHide();
  await waitFor(has("Sealed. Drop #"), 120000);
  mark("send_sealed");
  const link = await js(() => document.querySelector("code.truncate")?.textContent ?? "");
  state.link = link;
  state.dropId = Number(link.match(/\/claim\/(\d+)/)?.[1] ?? 0);
  saveState();
  log("drop", state.dropId);
  await R("send", "sealed", `${byText("*", "Sealed. Drop #")}?.closest('section,div[class*="rounded"]')`);
  await sleep(1500);
  const y = await docY(byText("*", "Sealed. Drop #"));
  if (y != null) await scrollTo(Math.max(0, y - 200), 1400);
  await sleep(3000);
  await endRec("send");
};

/** Claiming that drop with the real Gmail proof: drop the .eml, valid signature, claim, paid. */
CLIPS.claim = async () => {
  if (!state.link) throw new Error("no drop link: run send first");
  await page.goto("about:blank");
  await open(state.link.replace(/^https?:\/\/[^/]+/, APP), 6000);
  await waitFor(has("Claim 0.1 GNOT"), 60000);
  await sleep(800);
  await rec("claim");
  await sleep(1500);
  const zone = `${q('input[type="file"]')}?.closest('label,div')`;
  const p = await center(zone);
  if (p) await glide(p.x, p.y, 1000);
  mark("claim_drop");
  await (await page.$('input[type="file"]')).uploadFile(EML);
  await waitFor(has("DKIM signature valid"), 60000);
  mark("claim_valid");
  await sleep(1800);
  mark("claim_click");
  await press(byText("button", "Claim 0.1 GNOT"), 300);
  await cursorHide();
  await waitFor(has("in your wallet now"), 180000);
  mark("claim_paid");
  await sleep(4000);
  await endRec("claim");
};

/** The Gmail badge on /badge (claimed earlier with the same proof). */
CLIPS.badge = async () => {
  await open("/badge", 8000);
  await waitFor(`/Verified @/.test(document.body.innerText) && !document.body.innerText.includes('Looking up')`, 60000).catch(() => log("badge: no Verified text"));
  await rec("badge");
  await R("badge", "badge", `${byText("*", "Verified @")}?.closest('section,div[class*="rounded"]')`);
  await sleep(5000);
  const y = await docY(byText("*", "HasDomainSuffix"));
  if (y != null) { mark("badge_code"); await scrollTo(Math.max(0, y - 300), 1600); }
  await sleep(3500);
  await endRec("badge");
};

/** Simple page tours: open, hold, an eased scroll. */
const tour = (name, route, { settle = 7000, scroll = 0, hold = 3500, after = 3000, wait } = {}) => async () => {
  await open(route, settle);
  if (wait) await waitFor(wait, 60000).catch(() => log(name, "wait failed"));
  await rec(name);
  await sleep(hold);
  if (scroll) { mark(`${name}_scroll`); await scrollTo(scroll, 2200); }
  await sleep(after);
  await endRec(name);
};
CLIPS.keys = tour("keys", "/keys", { scroll: 0, wait: has("gmail.com") });
CLIPS.vault = tour("vault", "/vault", { scroll: 300 });
CLIPS.escrow = tour("escrow", "/escrow", { scroll: 300 });
CLIPS.airdrop = tour("airdrop", "/send/airdrop", { scroll: 200 });
CLIPS.faucet = tour("faucet", "/faucet", { scroll: 250 });
CLIPS.pdkim = tour("pdkim", `${GNOWEB}/p/g14c68dk4thcz9kp832xxz88eyn37kwrgdq96k6m/dkim$source&file=dkim.gno`, { scroll: 900, hold: 2500, after: 3500 });

// ---------------------------------------------------------------- run
// Real device pixels: emulation alone screencasts at CSS size.
const browser = await puppeteer.launch({
  executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
  defaultViewport: null,
  args: [`--force-device-scale-factor=${SCALE}`, `--window-size=${VIEW.w},${VIEW.h}`, "--hide-scrollbars"],
});
try {
  w = await walletPage(browser, TESTER, join(ROOT, ".cache"));
  page = w.page;
  await page.setViewport({ width: VIEW.w, height: VIEW.h, deviceScaleFactor: SCALE });
  await page.evaluateOnNewDocument(preload, SECRETS);
  await page.evaluateOnNewDocument(() => { try { localStorage.setItem("theme", "dark"); } catch {} });
  cdp = await page.createCDPSession();
  for (const name of ALL.filter((c) => ONLY.includes(c))) {
    log("clip", name);
    try { await CLIPS[name](); } catch (e) { log(`CLIP ${name} FAILED`, e.message.slice(0, 200)); if (stopRec) await endRec(name); }
    save();
  }
} finally {
  save();
  await browser.close();
}
