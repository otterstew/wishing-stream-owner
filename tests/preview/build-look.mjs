// node tests/preview/build-look.mjs <outdir> — the real page with a made-up server (fake.js), to look at a change before it
// is live. It signs in to nothing, reaches no server and holds no real guest or figure.
import { cp, mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("../../", import.meta.url)), out = process.argv[2];
await mkdir(out, { recursive: true });
for (const f of ["app.js", "calendar.js", "styles.css"]) await cp(join(root, f), join(out, f));
await cp(join(root, "tests/preview/fake.js"), join(out, "fake.js"));
let html = await readFile(join(root, "index.html"), "utf8");
const cut = (re, to = "") => { if (!re.test(html)) throw new Error(`build-look: not found: ${re}`); html = html.replace(re, to); };
cut(/  <!--\n    Only this page's own files[\s\S]*?-->\n/);
cut(/  <meta http-equiv="Content-Security-Policy"[^>]*>\n/);
// Only the second part of colours.js: how the page behaves inside Sea Glass. The first reads the live colours cookie.
const framed = (await readFile(join(root, "colours.js"), "utf8")).split("/* Opened inside Sea Glass")[1];
if (!framed) throw new Error("build-look: the Sea Glass part of colours.js was not found");
cut(/  <script src="colours\.js"><\/script>\n/, () => `  <script>/* Opened inside Sea Glass${framed}</script>\n`);
cut(/  <script src="https:\/\/cdn\.jsdelivr[\s\S]*?<\/script>\n/, `  <script src="fake.js"></script>\n`);
html = html.replace(/  <link rel="(manifest|icon|apple-touch-icon)"[^>]*>\n/g, "").replace(/  <meta name="(robots|referrer|apple-mobile-web-app-title)"[^>]*>\n/g, "");
cut(/<title>.*<\/title>/, `<title>Wishing Stream in the new look</title>
  <meta name="claude:search" content="A working preview of a holiday-let owner app in a cool-coloured look with softly tinted, rounded panels. Four tabs: what needs doing today, a month calendar for four properties, guests and enquiries, and money. Light and dark, with made-up guests and figures.">`);
cut(/<body>/, `<body>
  <div class="p-strip"><span><b>Preview,</b> all made up</span><div role="group" aria-label="Colours"><button type="button" data-look="" aria-pressed="true">Device</button><button type="button" data-look="light" aria-pressed="false">Light</button><button type="button" data-look="dark" aria-pressed="false">Dark</button></div></div>
  <script>for (const b of document.querySelectorAll("[data-look]")) b.addEventListener("click", () => { const v = b.dataset.look; if (v) document.documentElement.dataset.theme = v; else delete document.documentElement.dataset.theme; for (const o of document.querySelectorAll("[data-look]")) o.setAttribute("aria-pressed", o === b); });</script>`);
cut(/<\/head>/, `<style>.p-strip{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:4px 16px;font-size:14px;background:var(--side)}.p-strip button{min-height:44px;padding:0 10px;border:0;border-radius:12px;background:none;font-size:14px;color:var(--ink-2)}.p-strip button[aria-pressed=true]{background:var(--panel);color:var(--ink)}.w-home{display:none}</style>\n</head>`);
await writeFile(join(out, "index.html"), html);
