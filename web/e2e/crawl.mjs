// Read-only crawl of every page, on desktop and on a 375px phone: page errors,
// console errors, failed requests, broken internal links and horizontal overflow.
// No wallet, no transactions.
//
//   APP=http://127.0.0.1:3001 node e2e/crawl.mjs [addr-with-activity] [screenshot-dir]

import puppeteer from "puppeteer-core";

const APP = process.env.APP ?? "http://127.0.0.1:3001";
const [addr = "g14c68dk4thcz9kp832xxz88eyn37kwrgdq96k6m", shots] = process.argv.slice(2);

const pages = [
  "/",
  "/send",
  "/send/airdrop",
  "/badge",
  "/vault",
  "/vault/recover",
  "/escrow",
  "/escrow/1",
  "/escrow/999999",
  "/claim/1",
  "/claim/999999",
  "/id",
  `/id/${addr}`,
  "/id/not-an-address",
  "/verify",
  "/keys",
  "/faucet",
  "/integrate",
  "/no-such-page",
];

const browser = await puppeteer.launch({
  executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
});
let problems = 0;
const links = new Set();
const say = (path, view, msg) => {
  problems++;
  console.log(`✘ ${path} [${view}] ${msg}`);
};

for (const [view, viewport] of [
  ["desktop", { width: 1280, height: 900 }],
  ["phone", { width: 375, height: 800, isMobile: true, hasTouch: true }],
]) {
  for (const path of pages) {
    const page = await browser.newPage();
    await page.setViewport(viewport);
    const errs = [];
    page.on("pageerror", (e) => errs.push("page error: " + e.message));
    page.on("console", (m) => m.type() === "error" && !/404 \(Not Found\)/.test(m.text()) && errs.push("console: " + m.text().slice(0, 200)));
    page.on("requestfailed", (r) => !r.url().includes("_next/webpack-hmr") && errs.push(`request failed: ${r.url()} ${r.failure()?.errorText}`));
    page.on("response", (r) => r.status() >= 500 && errs.push(`HTTP ${r.status()} ${r.url()}`));
    try {
      await page.goto(APP + path, { waitUntil: "networkidle0", timeout: 60000 });
      await new Promise((r) => setTimeout(r, 1500));
      const info = await page.evaluate(() => ({
        overflow: document.documentElement.scrollWidth - window.innerWidth,
        wide: [...document.querySelectorAll("body *")]
          .filter((e) => e.getBoundingClientRect().right > window.innerWidth + 1 && getComputedStyle(e).position !== "fixed")
          .slice(0, 3)
          .map((e) => `${e.tagName.toLowerCase()}.${[...e.classList].slice(0, 3).join(".")}`),
        stuck: /checking…|Loading…/.test(document.body.innerText),
        links: [...document.querySelectorAll("a[href^='/']")].map((a) => a.getAttribute("href")),
        text: document.body.innerText.length,
      }));
      if (info.overflow > 1) say(path, view, `page is ${info.overflow}px wider than the screen: ${info.wide.join(", ")}`);
      if (info.stuck) say(path, view, "still shows a loading state after the network went idle");
      if (info.text < 100) say(path, view, "almost no text rendered");
      info.links.forEach((l) => links.add(l.split("#")[0]));
      if (shots) await page.screenshot({ path: `${shots}/${view}-${path.replace(/\W+/g, "_") || "home"}.png`, fullPage: true });
    } catch (e) {
      errs.push("load: " + e.message);
    }
    errs.forEach((e) => say(path, view, e));
    await page.close();
  }
}

for (const l of links) {
  const r = await fetch(APP + l, { redirect: "manual" });
  if (r.status >= 400 && !l.startsWith("/claim/") && !l.startsWith("/escrow/")) say(l, "link", `HTTP ${r.status}`);
}
console.log(`${pages.length * 2} page loads, ${links.size} internal links checked, ${problems} problem(s)`);
await browser.close();
process.exit(problems ? 1 : 0);
