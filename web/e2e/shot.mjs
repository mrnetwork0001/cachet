// Screenshot one page: node e2e/shot.mjs <url> <out.png>
import puppeteer from "puppeteer-core";
const [url, out] = process.argv.slice(2);
const b = await puppeteer.launch({ executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: true, defaultViewport: { width: 1280, height: 900 } });
const p = await b.newPage();
p.on("pageerror", (e) => console.log("PAGE ERROR", e.message));
p.on("console", (m) => m.type() === "error" && console.log("console:", m.text().slice(0, 200)));
await p.goto(url, { waitUntil: "networkidle0" });
await new Promise((r) => setTimeout(r, 2500));
await p.screenshot({ path: out, fullPage: true });
await b.close();
