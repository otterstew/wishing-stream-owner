// node tests/preview/shoot.mjs <outdir> [phone|small|mac] [light|dark] — every screen of the build-look preview, phone and Mac, light and dark, then the
// taps that save something. Prints page errors, sideways overflow, text under 4.5:1 (3:1 when large) and small tap targets.
// Needs playwright.
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join } from "node:path";
import { fileURLToPath } from "node:url";
const { chromium } = createRequire(import.meta.url)("playwright");
const out = process.argv[2] || "/tmp/ws-look", site = join(out, "site"), [, , , onlySize, onlyColour] = process.argv;
execFileSync(process.execPath, [fileURLToPath(new URL("build-look.mjs", import.meta.url)), site]);
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css" };
const srv = createServer(async (q, r) => {
  try { const b = await readFile(join(site, new URL(q.url, "http://x").pathname.replace(/\/$/, "/index.html"))); r.writeHead(200, { "content-type": types[extname(new URL(q.url, "http://x").pathname)] || "text/html" }); r.end(b); }
  catch { r.writeHead(404); r.end(); }
}).listen(0); // any free port, so several can run at once
const at = `http://localhost:${srv.address().port}/`;
const measure = () => {
  const cx = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  const rgba = (c) => { cx.clearRect(0, 0, 1, 1); cx.fillStyle = c; cx.fillRect(0, 0, 1, 1); const d = cx.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
  const over = (t, b) => [0, 1, 2].map((i) => t[i] * t[3] + b[i] * (1 - t[3])), lum = (c) => { const [r, g, b] = c.map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const bad = new Set(), walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n; (n = walk.nextNode());) {
    const e = n.parentElement; if (!n.data.trim() || !e.getClientRects().length || e.closest("script,style,[hidden],:disabled")) continue;
    const s = getComputedStyle(e), layers = []; for (let x = e; x; x = x.parentElement) layers.unshift(rgba(getComputedStyle(x).backgroundColor));
    const bg = layers.reduce((b, l) => over(l, b), [255, 255, 255]), [a, b] = [lum(over(rgba(s.color), bg)), lum(bg)].sort((p, q) => q - p), r = (a + 0.05) / (b + 0.05), px = parseFloat(s.fontSize);
    if (r < (px >= 24 || (px >= 18.66 && +s.fontWeight >= 700) ? 3 : 4.5) - 0.01) bad.add(`${r.toFixed(2)} "${n.data.trim().slice(0, 24)}" .${e.className}`);
  }
  for (const e of document.querySelectorAll("button, a.w-btn, summary, a.main, input")) { const b = e.getBoundingClientRect(); if (b.width && (b.height < 43.5 || b.width < 43.5) && !(e.matches("summary") && e.closest(".w-panel > summary, .w-fold"))) bad.add(`tap ${Math.round(b.width)}x${Math.round(b.height)} "${e.textContent.slice(0, 20)}" .${e.className}`); }
  const wide = document.documentElement.scrollWidth - innerWidth; if (wide > 0) bad.add(`sideways ${wide}`);
  for (const e of document.querySelectorAll(".w-main *")) if (!e.closest("svg,.w-lane") && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== "inline" && e.clientWidth) bad.add(`spills ${e.scrollWidth - e.clientWidth} .${e.className} "${e.textContent.slice(0, 24)}"`);
  return [...bad];
};
const b = await chromium.launch(); let bad = 0, seen = 0;
const check = (name, got, want) => { if (JSON.stringify(got) !== JSON.stringify(want)) { bad++; console.log("FAIL", name, "got", got, "want", want); } };
for (const [size, width, height] of [["phone", 390, 844], ["small", 340, 640], ["mac", 1280, 860]]) for (const colorScheme of ["light", "dark"]) {
  if ((onlySize && size !== onlySize) || (onlyColour && colorScheme !== onlyColour)) continue;
  const page = await (await b.newContext({ viewport: { width, height }, deviceScaleFactor: 1.5, colorScheme, ignoreHTTPSErrors: true, reducedMotion: "reduce" })).newPage(), errs = [];
  page.setDefaultTimeout(5000);
  page.on("pageerror", (e) => errs.push(e.message)); page.on("console", (m) => { if (m.type() === "error" && !/Failed to load/.test(m.text())) errs.push(m.text()); });
  const look = async (name) => {
    await page.waitForTimeout(150); await page.screenshot({ path: `${out}/${size}-${colorScheme}-${name}.png`, fullPage: true });
    const low = await page.evaluate(measure); seen++;
    if (low.length || errs.length) { bad++; console.log(size, colorScheme, name, low, errs.splice(0)); }
  };
  const go = async (hash, q = "") => { await page.goto("about:blank"); await page.goto(`${at}${q}#${hash}`); await page.waitForSelector(".w-head"); await page.waitForTimeout(100); };
  const openAll = () => page.evaluate(() => { for (const d of document.querySelectorAll(".w-main details")) d.open = true; });
  for (const v of ["today", "calendar", "guests", "money", "stay-le-petit-renard-2027-06-05", "stay-les-hiboux-2027-06-03", "stay-the-red-squirrel-2027-06-05", "stay-les-hiboux-2027-06-14", "stay-gone-2020-01-01"]) {
    await go(v); await look(v);
    if (v === "money") { await page.click("text=Show the money"); await look("money-shown"); }
    if (["today", "guests", "money"].includes(v)) { await openAll(); await look(`${v}-open`); }
  }
  if (size === "small") { await page.context().close(); continue; }
  for (const q of ["empty", "broken", "stale"]) for (const v of ["today", "calendar", "guests", "money"]) {
    await go(v, `?state=${q}`); if (v === "money") await page.click("text=Show the money"); await look(`${q}-${v}`);
  }
  // The taps. Each changes the made-up copy and must show.
  await go("today"); const ticks = () => page.locator(".w-tick").count(), n = await ticks();
  await page.locator(".w-tick").first().click(); await page.waitForSelector(".w-toast:not([hidden])"); check("tick", await ticks(), n - 1); await look("ticked");
  await page.click(".w-toast button"); await page.waitForTimeout(150); check("undo", await ticks(), n);
  await page.locator("a.main", { hasText: "Le Petit Renard: out and in" }).click(); await page.waitForTimeout(100);
  check("to a stay", await page.locator("h1").last().textContent(), "Oona Marchetti-Fairweather");
  await page.fill("#main input[type=email]", "nonsense@x"); await page.click("#main button[type=submit]"); await page.waitForTimeout(100);
  await page.fill("#main input[type=email]", "oona@example.com"); await page.click("#main button[type=submit]"); await page.waitForTimeout(150);
  check("email saved", await page.locator("a[href='mailto:oona@example.com']").count(), 1);
  await page.locator("button", { hasText: /^Draft$/ }).first().click(); await page.waitForSelector("textarea"); await look("draft");
  await page.click("[aria-label=Back]"); await page.waitForTimeout(100); check("back", await page.locator("h1").last().textContent(), "Today");
  await go("guests"); await page.locator("button", { hasText: /^Lost$/ }).first().click(); await page.keyboard.type("Too far"); await look("losing"); await page.click("text=Mark as lost"); await page.waitForTimeout(150);
  check("lost", await page.locator("text=2 closed in the last 90 days").count(), 1);
  await page.click("text=Short gaps to fill"); await page.click("text=Done on Vrbo"); await page.waitForTimeout(150); check("gap ticked, still open", await page.locator("button", { hasText: "Undo" }).count(), 1);
  await go("calendar"); await page.click("[aria-label='Next month']"); await page.waitForTimeout(150); check("next month", await page.locator("h1").last().textContent(), "July"); await look("july");
  await page.click("text=This month"); await page.waitForTimeout(150); await page.locator("a.w-stay.direct").first().click(); await page.waitForTimeout(100); check("from the calendar", /Priya|Dev/.test(await page.locator("h1").last().textContent()), true);
  await page.context().close();
}
console.log(`${seen} screens looked at, ${bad} with something to fix`);
await b.close(); srv.close();
