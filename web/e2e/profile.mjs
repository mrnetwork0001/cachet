// End-to-end test of the verification pages (/id) against a local gnodev chain (setup as in vault.mjs).
//
//   TESTER_HOME=<gnokey home holding "vault-tester"> node e2e/profile.mjs <signed.eml for the tester> <screenshot-dir>
//
// The tester claims a badge with its email, then its public page, seal and
// share image are checked; the owner's page (no badge) shows its drops and vaults.

import { APP, OWNER, TESTER, launch, report, stepper, walletPage } from "./harness.mjs";

const [emlPath, shots = "/tmp"] = process.argv.slice(2);
if (!TESTER.home) throw new Error("set TESTER_HOME");

const browser = await launch();
const owner = await walletPage(browser, OWNER, shots);
const tester = await walletPage(browser, TESTER, shots);
const run = stepper(tester);
const step = run.step;

await step("the tester claims a badge", async () => {
  await tester.page.goto(APP + "/badge");
  await tester.waitText(TESTER.addr.slice(0, 8)); // connected: the header shows the address
  await tester.page.waitForFunction(() => /Verified @|Send the proof email/.test(document.body.innerText) && !document.body.innerText.includes("Looking up your badge"), { timeout: 30000 });
  if (!(await tester.text()).includes("Verified @")) {
    const input = await tester.page.waitForSelector('input[type="file"]');
    await input.uploadFile(emlPath);
    await tester.waitText("DKIM signature valid");
    await tester.clickText("Claim badge");
  }
  await tester.waitText("Verified @example.com");
  await tester.clickText("Public page and embed");
  await tester.page.waitForFunction((a) => location.pathname === `/id/${a}`, { timeout: 30000 }, TESTER.addr);
});

await step("the public page shows the badge", async () => {
  await tester.waitText("Verified @example.com");
  await tester.waitText("key seeded from DNS by the registry admin");
  await tester.waitText("Show it anywhere");
  const t = await tester.text();
  if (!t.includes(TESTER.addr)) throw new Error("address missing");
  if (!t.includes(`cachet.HasDomain(addr, "example.com")`)) throw new Error("realm check missing");
  const snippet = await tester.page.evaluate(() => [...document.querySelectorAll("code")].map((c) => c.textContent).find((x) => x.startsWith("[![")));
  if (!snippet?.includes(`/id/${TESTER.addr}/seal.svg`)) throw new Error("markdown snippet " + snippet);
  // The first request compiles the route on a dev server, so give the image time to arrive.
  const loaded = await tester.page
    .waitForFunction(() => document.querySelector('img[src$="seal.svg"]')?.naturalWidth > 0, { timeout: 30000 })
    .then(() => true, () => false);
  if (!loaded) throw new Error("seal image did not load");
  const og = await tester.page.$eval('meta[property="og:title"]', (m) => m.content);
  if (!og.includes("verified @example.com")) throw new Error("og:title " + og);
  await tester.shot("profile-tester");
});

await step("the seal and share image are served", async () => {
  const svg = await fetch(`${APP}/id/${TESTER.addr}/seal.svg`).then((r) => r.text());
  if (!svg.includes("@example.com") || !svg.includes("SEEDED")) throw new Error("seal svg");
  const r = await fetch(`${APP}/id/${TESTER.addr}/opengraph-image`);
  if (r.headers.get("content-type") !== "image/png" || (await r.arrayBuffer()).byteLength < 10000) throw new Error("og image");
  const none = await fetch(`${APP}/id/${OWNER.addr}/seal.svg?size=64`).then((r) => r.text());
  if (!none.includes("NO BADGE") || !none.includes('width="64"')) throw new Error("no-badge seal");
});

await step(
  "an address without a badge shows its drops and vaults",
  async () => {
    await owner.page.goto(`${APP}/id/${OWNER.addr}`);
    await owner.waitText("No domain badge");
    await owner.waitText("Recent drops");
    await owner.page.waitForFunction(() => /\d+ vaults?, recoverable by email/.test(document.body.innerText), { timeout: 30000 });
    await owner.shot("profile-owner");
  },
  owner,
);

await step("lookup navigates to a profile", async () => {
  await tester.page.goto(APP + "/id");
  await tester.page.type("input", "g1notanaddress");
  await tester.waitText("isn't a Gno.land address");
  await tester.type("input", OWNER.addr);
  await tester.clickText("Look up");
  await tester.page.waitForFunction((a) => location.pathname === `/id/${a}`, { timeout: 30000 }, OWNER.addr);
  await tester.waitText("No domain badge");
});

await browser.close();
report(run);
