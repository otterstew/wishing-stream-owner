// The owner page. Sign-in is Supabase Auth: an email link, then a required
// authenticator code. Data comes only from the bookings function's
// /owner routes, which check the signed-in user is the owner at the second
// factor before reading anything. See docs/owner-page.md in
// wishing-stream-bookings.
//
// Nothing here is secret. The publishable key is designed to be public and
// reaches nothing on its own: every table is service-role only. Data is held
// in memory and never written to storage; every value from the server goes
// into the page as text, never as HTML.

import {
  addDays, dueLabel, feedHealth, gapVrboLine, holdState, monthRange, nights, parseStayId, recentEmails,
  responseHours, shiftMonth, spans, stayDates, stayId, upcoming, whatsappLink,
} from "./calendar.js";

const SUPABASE_URL = "https://wqncpiokoaqwhpcwtawd.supabase.co";
const PUBLISHABLE_KEY = "sb_publishable_SWxWltcwoZF0SCcDfpTT0Q_ZNj2FSqR";
const OWNER_API = `${SUPABASE_URL}/functions/v1/bookings/owner`;

const sb = window.supabase.createClient(SUPABASE_URL, PUBLISHABLE_KEY, {
  auth: { flowType: "pkce", detectSessionInUrl: true, persistSession: true },
});

const $ = (id) => document.getElementById(id);
const steps = ["step-email", "step-enrol", "step-code", "app"];
function show(id) {
  for (const s of steps) $(s).hidden = s !== id;
  // Part-way through signing in there is no menu, so the way out sits under the form.
  $("step-out").hidden = id === "step-email" || id === "app";
}
function say(text, kind = "") {
  $("status").textContent = text;
  $("status").className = `w-status ${kind}`;
}
function el(tag, props = {}, ...children) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === "class") e.className = v;
    // Through the style object, never a style attribute: the CSP refuses those.
    else if (k === "vars") for (const [n, x] of Object.entries(v)) e.style.setProperty(n, x);
    else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v);
  }
  for (const c of children.flat()) if (c != null && c !== false) e.append(c);
  return e;
}

// ---- sign-in ----

let enrolFactorId = null;

// Works out which step the current session is at and shows it. Called on load
// and whenever Supabase reports the session changed, and those overlap: the
// page loading from a sign-in link fires both at once. Two routes running
// together both saw no factor and both tried to enrol one, and the second
// failed on the duplicate name. So one runs at a time, and a call that arrives
// while one is running makes it look again once it has finished.
let routing = null;
let routeAgain = false;
function route() {
  if (routing) { routeAgain = true; return routing; }
  routing = (async () => {
    do { routeAgain = false; await routeOnce(); } while (routeAgain);
  })().finally(() => { routing = null; });
  return routing;
}

async function routeOnce() {
  const { data: { session } } = await sb.auth.getSession();
  if (!session) { clearData(); show("step-email"); return; }

  const { data: aal, error } = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
  if (error) { say(error.message, "bad"); show("step-email"); return; }
  if (aal.currentLevel === "aal2") { show("app"); say(""); load(); return; }

  const { data: factors } = await sb.auth.mfa.listFactors();
  if (factors?.totp?.some((f) => f.status === "verified")) {
    show("step-code");
    $("code").focus();
  } else {
    await startEnrolment(factors);
  }
}

// First sign-in only. A half-finished earlier attempt leaves an unverified
// factor behind, and a new one cannot be enrolled beside it with the same
// name, so those are cleared first.
async function startEnrolment(factors) {
  // Already showing a QR code for a factor that still exists: keep it. A new
  // one would change the code under someone halfway through scanning it.
  const pending = (factors?.all ?? []).find((f) => f.id === enrolFactorId && f.status === "unverified");
  if (pending) { show("step-enrol"); return; }
  for (const f of factors?.all ?? []) {
    if (f.status === "unverified") await sb.auth.mfa.unenroll({ factorId: f.id });
  }
  const { data, error } = await sb.auth.mfa.enroll({ factorType: "totp", friendlyName: "Owner page" });
  if (error) { say(`Could not start authenticator setup: ${error.message}`, "bad"); return; }
  enrolFactorId = data.id;
  $("qr").src = data.totp.qr_code;
  $("secret").textContent = data.totp.secret;
  show("step-enrol");
}

$("email-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const email = $("email").value.trim();
  say("Sending…");
  const { error } = await sb.auth.signInWithOtp({
    email,
    // Never create an account from this form. Sign-ups are off in the project
    // too; this is the second lock on the same door.
    options: { shouldCreateUser: false, emailRedirectTo: location.origin + location.pathname },
  });
  // Say plainly when no link was sent. An earlier version gave the same
  // reassuring message either way, to avoid confirming which address is the
  // owner's; with one owner that protects nothing, and it hid the one failure
  // that matters: an invited account that has not accepted its invite is
  // treated as a new sign-up, and sign-ups are off.
  if (!error) {
    say("A sign-in link is on its way. Open it in this browser.");
  } else if (error.code === "signup_disabled" || /signups not allowed/i.test(error.message)) {
    say("No link was sent: this address cannot sign in yet. If you have been invited, " +
      "open the invite email and accept it first, then ask for a link again.", "bad");
  } else {
    say(`No link was sent: ${error.message}`, "bad");
  }
});

$("enrol-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const { error } = await sb.auth.mfa.challengeAndVerify({
    factorId: enrolFactorId, code: $("enrol-code").value.trim(),
  });
  if (error) { say("That code did not match. Try the current one.", "bad"); return; }
  $("secret").textContent = "";
  $("qr").removeAttribute("src");
  route();
});

$("code-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const { data: factors } = await sb.auth.mfa.listFactors();
  const factor = factors?.totp?.find((f) => f.status === "verified");
  if (!factor) { route(); return; }
  const { error } = await sb.auth.mfa.challengeAndVerify({ factorId: factor.id, code: $("code").value.trim() });
  $("code").value = "";
  if (error) { say("That code did not match. Try the current one.", "bad"); return; }
  route();
});

for (const b of document.querySelectorAll(".sign-out")) b.addEventListener("click", signOut);
async function signOut() {
  await sb.auth.signOut();
  clearData();
  say("Signed out.");
  show("step-email");
}

sb.auth.onAuthStateChange((event) => {
  // Deferred: calling back into auth from inside its own callback can wait on
  // itself.
  if (event === "SIGNED_IN" || event === "SIGNED_OUT" || event === "MFA_CHALLENGE_VERIFIED") {
    setTimeout(route, 0);
  }
});

// ---- data ----
//
// Everything the page knows, in memory only. Each part loads on its own, so
// one that fails says so in its own panel and the rest still shows.

const empty = () => ({
  today: new Date().toISOString().slice(0, 10), names: new Map(), errors: {},
  soon: null, fresh: null, month: null, stays: null, feeds: null, tasks: null, pipe: null, guests: null,
  money: null, expected: null, history: null, year: "", moneyShown: false,
});
let S = empty();

async function call(path, body) {
  const { data: { session } } = await sb.auth.getSession();
  if (!session) throw new Error("Signed out.");
  const res = await fetch(`${OWNER_API}${path}`, {
    headers: { authorization: `Bearer ${session.access_token}`, ...(body ? { "content-type": "application/json" } : {}) },
    cache: "no-store",
    ...(body ? { method: "POST", body: JSON.stringify(body) } : {}),
  });
  const r = await res.json().catch(() => ({}));
  if (res.status === 401) { await sb.auth.signOut(); throw new Error(r.error ?? "Signed out."); }
  if (!res.ok) throw new Error(r.error ?? `${body ? "Not saved: the" : "The"} server said ${res.status}.`);
  return r;
}

function clearData() {
  S = empty();
  opened.clear();
  $("main").replaceChildren();
  toast(null);
}

// Reads one part and shows it. A sign-out while it was on its way must not
// put the old answer back, so the answer is kept only if S is still the same.
async function get(part, path, keep = (r) => { S[part] = r; }) {
  const mine = S;
  try {
    const r = await call(path);
    if (mine !== S) return;
    delete S.errors[part];
    keep(r);
  } catch (e) {
    if (mine !== S) return;
    S.errors[part] = e.message;
  }
  render();
}

function load() {
  // Supabase reports a session more than once, and again whenever the page comes
  // back into view: read afresh then, but not twice in the same minute.
  if (Date.now() - (S.loadedAt ?? 0) < 60_000) return;
  S.loadedAt = Date.now();
  render();
  // The next two weeks: one day before today catches a guest leaving this
  // morning, whose last night was yesterday.
  const t = empty().today;
  get("soon", `/bookings?from=${addDays(t, -1)}&to=${addDays(t, 15)}`, (r) => {
    S.soon = r;
    S.today = r.today;
    S.names = new Map(r.properties.map((p) => [p.slug, p.name]));
  }).then(loadMonth);
  get("fresh", "/new-bookings");
  get("feeds", "/feeds", (r) => { S.feeds = r.feeds; });
  loadTasks();
  loadPipe();
  loadGuests();
  if (S.moneyShown) showMoney();
}
document.addEventListener("visibilitychange", () => { if (!document.hidden && !$("app").hidden) load(); });
const loadTasks = () => get("tasks", "/tasks", (r) => { S.tasks = r.tasks; });
const loadPipe = () => get("pipe", "/pipeline");
const loadGuests = () => get("guests", "/guests", (r) => { S.guests = r.stays; });

function loadMonth() {
  S.month ??= S.today.slice(0, 7);
  const month = S.month, r = monthRange(month);
  // From the day before, so a guest leaving on the 1st is in it.
  return get("stays", `/bookings?from=${addDays(r.from, -1)}&to=${r.to}`, (d) => {
    if (month === S.month) S.stays = { ...d, month };
  });
}
function goMonth(m) { S.month = m; S.stays = null; render(); loadMonth(); }

function loadMoney() {
  const year = S.year;
  return get("money", `/money?year=${year}`, (r) => { if (year === S.year) { S.money = r; S.year = r.year; } });
}
function showMoney() {
  S.moneyShown = true;
  render();
  loadMoney();
  get("expected", "/expected");
  get("history", "/history");
}

// ---- words and figures ----

const intl = (o) => new Intl.DateTimeFormat("en-GB", { ...o, timeZone: "UTC" });
const DAY = { short: intl({ weekday: "short", day: "numeric", month: "short" }), shortYear: intl({ weekday: "short", day: "numeric", month: "short", year: "numeric" }),
  full: intl({ weekday: "long", day: "numeric", month: "long" }), wd: intl({ weekday: "short" }), dm: intl({ day: "numeric", month: "short" }),
  dmy: intl({ day: "numeric", month: "short", year: "numeric" }), month: intl({ month: "long" }), monthYear: intl({ month: "long", year: "numeric" }) };
const day = (d, how) => DAY[how].format(new Date(`${d}T00:00:00Z`));
const thisYear = (d) => d.slice(0, 4) === S.today.slice(0, 4);
const fmtDate = (d) => day(d, thisYear(d) ? "short" : "shortYear");
const dates = (s, weekdays) => stayDates(s.checkin, s.checkout, S.today, weekdays);
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const monthName = (ym) => day(`${ym}-01`, thisYear(ym) ? "month" : "monthYear");
// The browser's own clock and zone: these are moments, not a stay's dates.
const fmtMoment = (iso) => new Date(iso).toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const ago = (iso) => {
  if (!iso) return "never";
  const mins = Math.round((Date.now() - Date.parse(iso)) / 60000);
  // A device clock a little ahead of the server's must not say "−3 min ago".
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 48) return `${plural(hours, "hour")} ago`;
  return `${Math.round(hours / 24)} days ago`;
};
const cents = (n, cur = "€") => {
  const a = Math.abs(n);
  return `${n < 0 ? "−" : ""}${cur}${Math.floor(a / 100).toLocaleString("en-GB")}.${String(a % 100).padStart(2, "0")}`;
};
const whole = (n, cur = "€") => `${n < 0 ? "−" : ""}${cur}${Math.round(Math.abs(n) / 100).toLocaleString("en-GB")}`;

// ---- pieces ----

const ICONS = {
  back: "M15 5l-7 7 7 7", next: "M9 5l7 7-7 7", down: "M6 9l6 6 6-6", check: "M5 12.500l4.500 4.500L19 7.500", mail: "M3 6h18v13H3zM3 7l9 7 9-7",
  hold: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2", gap: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4M9 15h6", lock: "M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 0 1 7 0v3",
};
function icon(name) {
  const NS = "http://www.w3.org/2000/svg", svg = document.createElementNS(NS, "svg"), p = document.createElementNS(NS, "path");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  p.setAttribute("d", ICONS[name]);
  svg.append(p);
  return svg;
}
const head = (title, sub, before, ...after) =>
  el("header", { class: "w-head" }, before, el("div", {}, el("h1", {}, title), sub ? el("p", {}, sub) : null), ...after);
const wash = (w) => (w ? { "data-wash": w } : {});
const panel = (title, meta, w, ...kids) =>
  el("section", { class: "w-panel", ...wash(w) }, title ? el("div", { class: "w-ph" }, el("h2", {}, title), meta ? el("span", {}, meta) : null) : null, ...kids);

// What is folded open stays open when the page redraws after a save.
const opened = new Set();
function foldable(key, cls, attrs, summary, kids) {
  const d = el("details", { class: cls, ...attrs, ...(opened.has(key) ? { open: "" } : {}) }, summary, ...kids);
  d.addEventListener("toggle", () => { if (!d.isConnected) return; if (d.open) opened.add(key); else opened.delete(key); });
  return d;
}
const fold = (key, title, meta, w, ...kids) =>
  foldable(key, "w-panel w-fold", wash(w), el("summary", {}, el("h2", {}, title), el("span", {}, meta), icon("down")), kids);
const more = (key, label, ...kids) => foldable(key, "w-more", {}, el("summary", {}, label), kids);
const kind = (key, label, sub, figure, rows) => foldable(key, "w-kind", {},
  el("summary", {}, el("span", {}, label, sub ? el("small", {}, sub) : null), el("b", {}, figure), icon("down")),
  [el("ul", {}, ...rows.map(([a, b]) => el("li", {}, el("span", {}, a), b == null ? null : el("span", {}, b))))]);

const none = (text) => el("p", { class: "w-empty" }, text);
const failed = (part, what) => el("p", { class: "w-empty w-warn" }, `Could not load ${what}: ${S.errors[part]}`);
// A part's panel body: its error, "loading", or what `then` makes of it.
const when = (part, what, then) => (S.errors[part] ? failed(part, what) : S[part] ? then(S[part]) : none("Loading…"));

const dateBlock = (d) => el("div", { class: "w-date" }, day(d, "wd"), el("b", {}, String(Number(d.slice(8)))));
const main = (href, title, sub, cls = "") => el(href ? "a" : "div", { class: "main", ...(href ? { href } : {}) },
  el("span", {}, title), sub ? el("small", { class: cls }, sub) : null);
const row = (...kids) => el("li", { class: "w-row" }, ...kids);
const end = (text, cls = "") => (text ? el("span", { class: `end ${cls}` }, text) : null);
const list = (rows) => el("ul", {}, ...rows);

// Shows the first few, and the rest behind one tap.
function firstFew(key, items, n, make) {
  const rest = items.slice(n);
  return [list(items.slice(0, n).map(make)), rest.length ? more(key, `${rest.length} more`, list(rest.map(make))) : null];
}

// A button that saves something: off while it works, and it says why if it could not.
function doer(label, cls, msg, run) {
  const btn = el("button", { type: "button", class: `w-btn ${cls}` }, label);
  btn.addEventListener("click", async () => {
    btn.disabled = true;
    msg.textContent = "Saving…";
    try {
      msg.textContent = (await run()) ?? "";
    } catch (e) {
      msg.textContent = e.message;
      btn.disabled = false;
    }
  });
  return btn;
}
const message = () => el("span", { class: "w-msg", role: "status" });

let toastTimer = 0;
function toast(text, undo) {
  clearTimeout(toastTimer);
  $("toast").hidden = !text;
  $("toast").replaceChildren(...(text ? [el("span", {}, text), undo ? el("button", { type: "button", onclick: undo }, "Undo") : ""] : []));
  if (text) toastTimer = setTimeout(() => toast(null), 8000);
}

// ---- finding things ----

const isGuest = (s) => s.status === "confirmed";
const giteOf = (slug) => S.names.get(slug) ?? slug;
const linkTo = (property, checkin) => `#${stayId(property, checkin)}`;
const slugOf = (gite) => [...S.names].find(([, n]) => n === gite)?.[0];
const linkFor = (s) => (slugOf(s.gite) ? linkTo(slugOf(s.gite), s.checkin) : null);

// ---- messages ----

// Which contact a message needs: an address for the emails, the phone for the
// WhatsApp the day after arrival, which the owner writes himself.
const NEEDS = { booking_welcome: "email", welcome_email: "email", welcome_message: "email", arrival_check: "phone",
  goodbye_message: "email", review_request: "email", notify_caretaker: null };
const missingFor = (t) => (NEEDS[t.kind] && !t.guest?.[NEEDS[t.kind]] ? NEEDS[t.kind] : null);
const dueClass = (t) => (t.due_on < S.today ? "w-late" : t.due_on === S.today ? "w-warn" : "");

async function setTask(t, status) {
  await call(`/tasks/${t.id}`, { status });
  await loadTasks();
  if (status === "open") { toast(null); return; }
  toast(status === "done" ? "Ticked off" : "Skipped", async () => {
    try { await setTask(t, "open"); } catch (e) { toast(e.message); }
  });
}

// One message on the Today list: tick it off, or open the stay to write it.
// No guest names here, so Today is safe to have on show.
function taskRow(t) {
  const missing = missingFor(t);
  const sub = missing ? `${t.gite}. No ${missing} on file yet`
    : t.same_day_arrival && t.kind.startsWith("welcome") ? `${t.gite}. Out and in the same day`
    : t.kind === "goodbye_message" && t.turnover_by ? `${t.gite}. Turnover after: ${t.turnover_by}` : t.gite;
  const tick = t.sends_itself ? el("span", { class: "w-ic" }, icon("mail"))
    : el("button", { type: "button", class: "w-tick", "aria-label": `Tick off: ${t.label}, ${t.gite}` }, el("i", {}, icon("check")));
  if (!t.sends_itself) tick.addEventListener("click", async () => {
    tick.classList.add("on");
    tick.disabled = true;
    try { await setTask(t, "done"); } catch (e) { tick.classList.remove("on"); tick.disabled = false; toast(e.message); }
  });
  return row(tick, main(linkTo(t.property, t.checkin), t.label, sub, missing ? "w-warn" : ""), end(dueLabel(t.due_on, S.today, fmtDate), dueClass(t)));
}

// The same message on the stay's own page, with everything it can do.
function taskItem(t) {
  const g = t.guest, need = NEEDS[t.kind], missing = missingFor(t), msg = message(), box = el("div", { class: "w-draft", hidden: "" });
  const acts = [];
  // A direct guest's thank-you: one tap, once the deposit is in the bank. The
  // server sends it at most once, whatever is tapped; while guest emails are
  // in dry run it comes to the owner instead.
  if (t.kind === "booking_welcome" && g?.email) {
    acts.push(doer("Deposit is in: send it", "primary", msg, async () => {
      const r = await call(`/tasks/${t.id}/send`, {});
      if (r.to === "owner") return "Test copy sent to you, not the guest.";
      toast(`Thank-you sent to ${g.name}`);
      loadGuests();
      await loadTasks();
    }));
  }
  if (need === "email") acts.push(draftButton("Draft", `/tasks/${t.id}/draft`, box, { email: g?.email }));
  // An email that goes by itself needs no Done; Skip stops it going.
  if (!t.sends_itself) acts.push(doer("Done", "", msg, () => setTask(t, "done")));
  acts.push(doer("Skip", "quiet", msg, () => setTask(t, "skipped")));
  return el("li", { class: "w-item" },
    el("div", { class: "w-item-top" }, el("span", {}, t.label), el("span", { class: dueClass(t) }, dueLabel(t.due_on, S.today, fmtDate))),
    t.sends_itself ? el("p", {}, "Sends itself on the day. Skip stops it.") : null,
    missing ? el("p", { class: "w-warn" }, `No ${missing} on file. Add it below.`) : null,
    t.same_day_arrival && t.kind.startsWith("welcome") ? el("p", { class: "w-warn" }, "Out and in the same day: the gîte is cleaned in hours.") : null,
    t.kind === "goodbye_message" && t.turnover_by ? el("p", {}, `Turnover after: ${t.turnover_by}`) : null,
    el("div", { class: "w-acts" }, ...acts, msg), box);
}

// A draft in the owner's wording, to read, edit, copy, or carry into his mail
// app. Opening one sends nothing. Any gap is marked in [brackets] to fill.
function draftButton(label, path, box, { email, then } = {}) {
  const btn = el("button", { type: "button", class: "w-btn" }, label);
  btn.addEventListener("click", async () => {
    if (!box.hidden) { box.hidden = true; return; }
    btn.disabled = true;
    try {
      const d = await call(path), to = d.email ?? email;
      const text = el("textarea", { rows: String(Math.min(18, d.body.split("\n").length + 2)), "aria-label": "Draft message" });
      text.value = d.body;
      const copy = el("button", { type: "button", class: "w-btn" }, "Copy");
      copy.addEventListener("click", async () => {
        try { await navigator.clipboard.writeText(text.value); copy.textContent = "Copied"; }
        catch { text.select(); copy.textContent = "Select and copy by hand"; }
      });
      const href = () => `mailto:${to}?subject=${encodeURIComponent(d.subject ?? "")}&body=${encodeURIComponent(text.value)}`;
      const open = to ? el("a", { class: "w-btn primary", href: href() }, "Open in mail") : null;
      if (open) text.addEventListener("input", () => { open.href = href(); });
      box.replaceChildren(...[
        d.subject ? el("p", { class: "w-small" }, `Subject: ${d.subject}`) : null, text,
        d.body.includes("[") ? el("p", { class: "w-small w-warn" }, "Fill in the [bracketed] gaps before sending.") : null,
        el("div", { class: "w-acts" }, open, copy),
        to ? null : el("p", { class: "w-small w-warn" }, "No email on file: copy it into WhatsApp, or add the email to the guest."),
        d.note ? el("p", { class: "w-small" }, d.note) : null].filter(Boolean));
      if (then) then(d);
    } catch (e) {
      box.replaceChildren(el("p", { class: "w-small w-warn" }, e.message));
    }
    box.hidden = false;
    btn.disabled = false;
  });
  return btn;
}

// Emails that went to one guest. Undefined from an older server, null when it
// could not read the log.
const sentText = (m) => (m.status === "sent" ? `${m.label} sent ${fmtMoment(m.at)}` : `${m.label} not sent (tried ${fmtMoment(m.at)})`);
function emailLines(emails) {
  if (emails === undefined) return [];
  if (emails === null) return [el("p", { class: "w-warn" }, "Could not read which emails were sent.")];
  return emails.map((m) => el("p", { class: m.status === "sent" ? "" : "w-warn" }, sentText(m)));
}

// What a direct guest has paid and still owes.
function paidLine(m) {
  if (m === undefined) return null;
  if (m === null) return el("p", { class: "w-warn" }, "Could not read the payments.");
  if (m.paid <= 0) return el("p", { class: "w-warn" }, "No payment recorded yet");
  const last = m.last_paid_on ? ` (last on ${fmtDate(m.last_paid_on)})` : "";
  const rest = m.balance === null ? "" : m.balance > 0 ? `, ${cents(m.balance)} due by ${fmtDate(m.balance_due)}` : ", in full";
  return el("p", {}, `Paid ${cents(m.paid)}${last}${rest}`);
}

// ---- today ----

function todayView() {
  return [
    head("Today", day(S.today, "full")),
    el("div", { class: "w-cols" },
      el("div", { class: "w-stack" }, feedWarning(), todoPanel()),
      el("div", { class: "w-stack" }, comingPanel(), freshPanel())),
    el("div", { class: "w-foot" },
      el("a", { class: "w-btn quiet w-home", href: "https://openbrain.thewishingstream.com/" }, "Open Sea Glass"),
      el("button", { type: "button", class: "w-btn quiet", onclick: signOut }, "Sign out")),
  ];
}

// Vrbo's calendars, only when one is not coming through.
function feedWarning() {
  if (S.errors.feeds) return el("section", { class: "w-panel", "data-tone": "warn" }, failed("feeds", "the Vrbo calendar check"));
  const bad = (S.feeds ?? []).filter((f) => !["ok", "inactive"].includes(feedHealth(f, Date.now())));
  if (!bad.length) return null;
  return el("section", { class: "w-panel", "data-tone": "warn" },
    el("div", { class: "w-ph" }, el("h2", {}, "Vrbo’s calendar isn’t coming through")),
    list(bad.map((f) => row(main(null, f.name ?? f.property, `Last read ${ago(f.last_success_at)}${f.last_error ? `. ${f.last_error}` : ""}`)))),
    el("p", { class: "w-note" }, "New Vrbo bookings may be missing here until it does."));
}

function todoPanel() {
  const rows = [], later = [], auto = [];
  const t = S.today;
  const mine = (S.tasks ?? []).filter((x) => { if (!x.sends_itself || missingFor(x)) return true; auto.push(x); return false; });
  for (const x of mine) (nights(t, x.due_on) <= 1 ? rows : later).push(taskRow(x));
  for (const e of (S.pipe?.enquiries ?? []).filter((e) => e.status === "new")) {
    rows.push(row(el("span", { class: "w-ic" }, icon("mail")), main("#guests", "Reply to an enquiry", `Came in ${ago(e.received_at)}`)));
  }
  for (const d of (S.pipe?.direct ?? []).filter((d) => d.status === "tentative")) {
    const st = holdState(d.hold_expires_on, t);
    if (st !== "lapsed" && st !== "soon") continue;
    const left = nights(t, d.hold_expires_on);
    rows.push(row(el("span", { class: "w-ic" }, icon("hold")),
      main("#guests", st === "lapsed" ? "Hold has run out" : left === 0 ? "Hold ends today" : `Hold ends on ${intl({ weekday: "long" }).format(new Date(`${d.hold_expires_on}T00:00:00Z`))}`,
        `${d.gite}, ${dates(d)}`)));
  }
  const gaps = (S.pipe?.gaps ?? []).filter((g) => g.vrbo?.kind === "lower" && !g.vrbo_done_at).length;
  if (gaps) rows.push(row(el("span", { class: "w-ic" }, icon("gap")), el("a", { class: "main", href: "#guests", onclick: () => opened.add("gaps") },
    el("span", {}, `Open ${plural(gaps, "short gap")} on Vrbo`), el("small", {}, `The website already sells ${gaps === 1 ? "it" : "them"}`))));

  const busy = !S.errors.tasks && !S.tasks || !S.errors.pipe && !S.pipe;
  return panel("To do", rows.length ? String(rows.length) : "", "teal",
    S.errors.tasks ? failed("tasks", "the messages") : null, S.errors.pipe ? failed("pipe", "the enquiries") : null,
    rows.length ? list(rows) : busy ? none("Loading…") : S.errors.tasks || S.errors.pipe ? null : none("Nothing needs you today."),
    later.length ? more("later", `${later.length} more in the next 30 days`, list(later)) : null,
    auto.length ? more("auto", `${plural(auto.length, "email sends itself", "emails send themselves")}`, list(auto.map(taskRow))) : null);
}

function comingPanel() {
  const say = { arrive: "arriving", leave: "leaving", turnover: "out and in" };
  return panel("Next two weeks", "", "", when("soon", "the stays", (r) => {
    const events = upcoming(r.stays, S.today, 14);
    if (!events.length) return none("Nobody arrives or leaves in the next two weeks.");
    return list(events.map((e) => {
      const s = r.stays.find((s) => isGuest(s) && s.property === e.property && (e.kind === "leave" ? s.checkout : s.checkin) === e.date);
      return row(dateBlock(e.date), main(s ? linkTo(s.property, s.checkin) : null, `${giteOf(e.property)}: ${say[e.kind]}`), end(e.date === S.today ? "Today" : "", "w-warn"));
    }));
  }));
}

// "Booked" is when the sync first saw the stay: Vrbo's calendar gives no
// booking date, and the sync runs every half hour.
function freshPanel() {
  return panel("New bookings", "last two weeks", "blue", when("fresh", "new bookings", ({ bookings }) =>
    (bookings.length ? firstFew("fresh", bookings, 4, (b) => {
      const how = b.channel === "direct" ? "direct" : b.channel === "vrbo" ? "Vrbo" : b.channel;
      const li = row(main(b.cancelled ? null : linkTo(b.property, b.checkin), `${giteOf(b.property)}, ${dates(b)}`,
        `${plural(b.nights, "night")}, ${how}${b.cancelled ? ", since cancelled" : ""}. Booked ${fmtMoment(b.booked)}`));
      if (b.cancelled) li.classList.add("off");
      return li;
    }) : none("No new bookings in the last two weeks."))));
}

// ---- calendar ----

function calendarView() {
  const now = S.today.slice(0, 7), m = S.month ?? now;
  const nav = (to, label, ic) => el("button", { type: "button", class: "w-icbtn", "aria-label": label, onclick: () => goMonth(to) }, icon(ic));
  return [
    head(monthName(m), null, null,
      m === now ? null : el("button", { type: "button", class: "w-btn quiet", onclick: () => goMonth(now) }, "This month"),
      nav(shiftMonth(m, -1), "Previous month", "back"), nav(shiftMonth(m, 1), "Next month", "next")),
    S.errors.stays ? failed("stays", "the calendar") : S.stays ? monthGrid(S.stays, m) : el("div", { class: "w-skel" }),
  ];
}

const KIND = { block: "Blocked", hold: "Hold", direct: "Direct booking", guest: "Vrbo guest" };
// A direct hold is dates promised, not a guest; a confirmed direct booking is a
// guest the owner took, and must also be blocked on Vrbo.
const kindOf = (s) => (s.status === "blocked" ? "block" : s.status === "tentative" ? "hold" : s.channel === "direct" ? "direct" : "guest");

function monthGrid(data, month) {
  const r = monthRange(month);
  const grid = el("div", { class: "w-cal", vars: { "--n": r.days.length } }, el("span", {}),
    el("div", { class: "w-days", "aria-hidden": "true" }, ...r.days.map((d) =>
      el("span", { class: d.date === data.today ? "now" : d.dow === 0 || d.dow === 6 ? "weekend" : "" }, String(d.day)))));
  const turns = new Set(data.turnovers.map((t) => `${t.property}|${t.date}`));
  for (const p of data.properties) {
    const lane = el("div", { class: "w-lane", role: "group", "aria-label": p.name });
    for (const s of spans(data.stays.filter((s) => s.property === p.slug), r.from, r.to)) {
      const k = kindOf(s), n = nights(s.checkin, s.checkout), at = { "--a": s.a, "--b": s.b };
      const turn = turns.has(`${p.slug}|${s.checkin}`) && !s.clippedStart;
      const text = `${KIND[k]}, ${dates(s, true)}, ${plural(n, "night")}${turn ? ". Out and in the same day on arrival" : ""}`;
      const cls = `w-stay ${k}${s.clippedStart ? " cut-a" : ""}${s.clippedEnd ? " cut-b" : ""}${s.b - s.a < 9.5 ? " short" : ""}`;
      lane.append(el(k === "block" ? "div" : "a", { class: cls, vars: at, title: text, "aria-label": text,
        ...(k === "block" ? { role: "img" } : { href: linkTo(p.slug, s.checkin) }) },
        el("span", {}, k === "block" ? "Blocked" : k === "hold" ? "Hold" : plural(n, "night"))));
      if (turn) lane.append(el("span", { class: "w-turn", vars: at }));
    }
    grid.append(el("div", { class: "name" }, p.name), lane);
  }
  const key = (cls, label) => el("li", {}, el("i", { class: cls }), label);
  return [grid, el("ul", { class: "w-key" }, key("w-stay", "Vrbo guest"), key("w-stay direct", "Direct"), key("w-stay hold", "Hold"),
    key("w-stay block", "Blocked"), key("w-turn", "Out and in, same day"))];
}

// ---- one stay ----

// Everything known about one stay, gathered from the parts: the calendar has
// its dates, Guests who it is, the tasks what is left to send, and the direct
// bookings what has been paid.
function findStay({ property, checkin }) {
  const gite = giteOf(property);
  const same = (s) => s.checkin === checkin && (s.property ?? slugOf(s.gite)) === property;
  const g = (S.guests ?? []).find(same), d = (S.pipe?.direct ?? []).find(same), tasks = (S.tasks ?? []).filter(same);
  const c = [...(S.soon?.stays ?? []), ...(S.stays?.stays ?? [])].find((s) => same(s) && s.status !== "blocked");
  const s = g ?? d ?? c ?? tasks[0];
  return s ? { gite, checkin, checkout: s.checkout, channel: g?.channel ?? (d ? "direct" : s.channel), hold: d?.status === "tentative", g, d, tasks } : null;
}

function stayView(id) {
  const back = el("button", { type: "button", class: "w-icbtn", "aria-label": "Back", onclick: goBack }, icon("back"));
  const s = findStay(id);
  if (!s) {
    const waiting = ["guests", "pipe", "tasks"].some((p) => !S[p] && !S.errors[p]) || !S.soon && !S.errors.soon;
    return [head("Stay", null, back), waiting ? el("div", { class: "w-skel" }) : none("This stay isn’t on the calendar any more.")];
  }
  const guest = s.g?.guest, name = guest?.name ?? s.d?.guest ?? s.tasks[0]?.guest?.name;
  const via = s.hold ? "hold" : s.channel === "direct" ? "direct" : "Vrbo";
  const figs = [["Nights", nights(s.checkin, s.checkout)]];
  if (s.d?.adults) figs.push(["Adults", s.d.adults], ["Children", s.d.children ?? 0]);
  else if (s.g?.party) figs.push(["Guests", s.g.party]);
  if (guest?.stays > 1 && figs.length < 3) figs.push(["Stays here", guest.stays]);
  const wa = s.tasks.find((t) => t.kind === "arrival_check" && t.due_on <= addDays(S.today, 1));
  const link = wa && whatsappLink(guest?.phone ?? wa.guest?.phone);
  return [
    head(name ?? "Guest not known yet", `${s.gite}, ${dates(s, true)}, ${via}`, back),
    el("div", { class: "w-cols" },
      el("div", { class: "w-stack" },
        panel(null, null, "teal", el("dl", { class: "w-figs" }, ...figs.map(([k, v]) => el("div", {}, el("dt", {}, k), el("dd", {}, String(v)))))),
        s.hold ? panel("Hold", null, "violet", directItem(s.d, false)) : messagesPanel(s)),
      el("div", { class: "w-stack" },
        guest ? contactPanel(guest) : s.hold ? null : panel("Contact", null, "", S.guests ? none("Vrbo hasn’t sent this guest’s details yet.") : when("guests", "the guest", () => null)),
        s.d && !s.hold ? panel("Payment and contract", null, "sand", directItem(s.d, false)) : null,
        s.g?.reservation && !s.d ? el("p", { class: "w-small" }, `Reservation ${s.g.reservation}`) : null)),
    link ? el("a", { class: "w-btn primary wide w-go", href: link, target: "_blank", rel: "noopener noreferrer" }, "Write the WhatsApp") : null,
  ];
}

function messagesPanel(s) {
  const emails = s.g?.emails, sent = (emails ?? []).filter((m) => m.status === "sent");
  const lost = (emails ?? []).filter((m) => m.status !== "sent");
  return panel("Messages", sent.length ? `${sent.length} sent` : "", "",
    S.errors.tasks ? failed("tasks", "what is left to send") : null,
    emails === null ? el("p", { class: "w-empty w-warn" }, "Could not read which emails were sent.") : null,
    sent.length ? list(sent.map((m) => row(el("span", { class: "w-ic" }, icon("check")), main(null, m.label), end(fmtMoment(m.at))))) : null,
    lost.map((m) => el("p", { class: "w-empty w-warn" }, sentText(m))),
    s.tasks.length ? list(s.tasks.map(taskItem)) : null,
    !s.tasks.length && !S.errors.tasks ? none(!S.tasks ? "Loading…" : s.checkout < S.today ? "Nothing left to send."
      : sent.length ? "Nothing to send in the next 30 days." : "Messages show here from 30 days before they’re due.") : null);
}

// Phone and email, or a field to add one: Vrbo gives a phone but never an email.
function contactPanel(g) {
  const wa = whatsappLink(g.phone);
  const line = (label, value, ...links) => el("li", { class: "w-row" }, main(null, label, value), ...links);
  const link = (href, text, extra = {}) => el("a", { class: "w-btn quiet", href, ...extra }, text);
  return panel("Contact", null, "",
    g.phone || g.email ? list([
      g.phone ? line("Phone", g.phone, link(`tel:${g.phone}`, "Call"), wa ? link(wa, "WhatsApp", { target: "_blank", rel: "noopener noreferrer" }) : null) : null,
      g.email ? line("Email", g.email, link(`mailto:${g.email}`, "Write")) : null].filter(Boolean)) : null,
    g.phone && g.email ? null : contactForm(g));
}

function contactForm(g) {
  const fields = [];
  if (!g.email) fields.push(["email", el("input", { type: "email", placeholder: "Guest’s email", autocomplete: "off", "aria-label": "Guest’s email" })]);
  if (!g.phone) fields.push(["phone", el("input", { type: "tel", placeholder: "Phone, with country code", autocomplete: "off", "aria-label": "Guest’s phone, with country code" })]);
  const btn = el("button", { type: "submit", class: "w-btn" }, "Save"), msg = message();
  return el("form", { class: "w-form", onsubmit: async (e) => {
    e.preventDefault();
    const body = {};
    for (const [k, i] of fields) if (i.value.trim()) body[k] = i.value.trim();
    if (!Object.keys(body).length) { msg.textContent = "Nothing to save."; return; }
    btn.disabled = true;
    msg.textContent = "Saving…";
    try {
      const r = await call(`/guests/${g.id}/contact`, body);
      if (r.email) g.email = r.email;
      if (r.phone) g.phone = r.phone;
      toast("Saved");
      document.activeElement?.blur();
      render();
      loadTasks(); // a message may have been waiting for it
    } catch (err) {
      msg.textContent = err.message;
      btn.disabled = false;
    }
  } }, ...fields.map(([, i]) => i), btn, msg);
}

// ---- guests ----

function guestsView() {
  const coming = (S.guests ?? []).filter((s) => s.checkout >= S.today);
  const missing = coming.filter((s) => s.guest && !s.guest.email).length;
  const sub = !S.guests ? "" : missing ? `${plural(missing, "email address", "email addresses")} missing` : "Everyone coming has an email";
  return [
    head("Guests", sub),
    el("div", { class: "w-cols" },
      el("div", { class: "w-stack" }, enquiriesPanel(), directPanel()),
      el("div", { class: "w-stack" }, panel("Coming up", coming.length ? plural(coming.length, "stay") : "", "",
        when("guests", "the guests", () => (coming.length ? firstFew("coming", coming, 8, guestRow) : none("No stays booked.")))),
        gapsPanel(), pastPanel(), sentPanel())),
  ];
}

const guestRow = (s) => row(main(linkFor(s), s.guest?.name ?? "Guest not known yet", `${s.gite}, ${dates(s)}`),
  s.checkout >= S.today && s.guest && !s.guest.email ? end("No email", "w-warn") : null);

function pastPanel() {
  const past = (S.guests ?? []).filter((s) => s.checkout < S.today && s.guest).reverse();
  return past.length ? fold("past", "Past guests", String(past.length), "", ...firstFew("past-more", past, 20, guestRow)) : null;
}

// Everything sent in the last 30 days, from what the enquiries and guests hold.
function sentPanel() {
  const mails = recentEmails(S.pipe?.enquiries, S.guests, Date.now(), 30);
  return mails.length ? fold("sent", "Emails sent", `${mails.length} in 30 days`, "", list(mails.map((m) =>
    row(main(null, m.who, `${sentText(m)}${m.gite ? `, ${m.gite}` : ""}`, m.status === "sent" ? "" : "w-warn"))))) : null;
}

const party = (adults, children) => (adults ? plural(adults, "adult") + (children ? `, ${plural(children, "child", "children")}` : "") : null);
const SOURCE = { site: "from the website", email: "by email", phone: "by phone", whatsapp: "on WhatsApp", vrbo: "Vrbo message", in_person: "in person" };
const ENQ_STATE = { new: ["To answer", "w-late"], responded: ["Waiting on them", "w-warn"], converted: ["Booked", "w-ok"], lost: ["Lost", ""], spam: ["Spam", ""] };

function enquiriesPanel() {
  const all = S.pipe?.enquiries ?? [];
  const live = all.filter((e) => e.status === "new" || e.status === "responded"), closed = all.filter((e) => !live.includes(e));
  const waiting = live.filter((e) => e.status === "new").length;
  // Average time to a first answer: the cheapest lever direct booking has.
  const answered = all.filter((e) => e.responded_at);
  const hours = answered.length ? Math.round(answered.reduce((t, e) => t + responseHours(e.received_at, e.responded_at, 0), 0) / answered.length) : 0;
  return panel("Enquiries", waiting ? `${waiting} to answer` : "", "sand", when("pipe", "the enquiries", () => [
    live.length ? list(live.map(enquiryItem)) : none("No open enquiries."),
    closed.length ? more("closed", `${closed.length} closed in the last 90 days`, list(closed.map(enquiryItem))) : null,
    answered.length ? el("p", { class: "w-note" }, `You answer in ${plural(hours, "hour")} on average, over ${answered.length}.`) : null]));
}

function enquiryItem(e) {
  const open = e.status === "new" || e.status === "responded", msg = message(), box = el("div", { class: "w-draft", hidden: "" });
  const [state, cls] = ENQ_STATE[e.status] ?? [e.status, ""];
  let quoted = null;
  const move = async (body, said) => { await call(`/enquiries/${e.id}`, body); toast(said); await loadPipe(); };
  const acts = [];
  // A Vrbo message is answered on Vrbo, so it gets no draft.
  if (open && e.source !== "vrbo") acts.push(draftButton("Draft reply", `/enquiries/${e.id}/draft`, box, { then: (d) => { quoted = d.quotedPrice; } }));
  if (e.status === "new") acts.push(doer("Answered", "", msg, () => move({ status: "responded", quoted_price: quoted ?? undefined }, "Marked as answered")));
  // Why it was lost is asked in the page: a browser prompt is refused inside
  // Sea Glass, and closing it there would have marked the enquiry lost.
  const why = el("input", { type: "text", placeholder: "Why was it lost? (optional)", "aria-label": "Why was it lost?", maxlength: "300" });
  const lose = el("div", { class: "w-form", hidden: "" }, why, doer("Mark as lost", "", msg, () => move({ status: "lost", lost_reason: why.value.trim() }, "Marked as lost")));
  if (open) acts.push(el("button", { type: "button", class: "w-btn quiet", onclick: () => { lose.hidden = !lose.hidden; if (!lose.hidden) why.focus(); } }, "Lost"));
  const wait = e.status === "new" ? `waiting ${plural(responseHours(e.received_at, null, Date.now()), "hour")}`
    : e.responded_at ? `answered in ${plural(responseHours(e.received_at, e.responded_at, 0), "hour")}` : null;
  return el("li", { class: "w-item" },
    el("div", { class: "w-item-top" }, el("span", {}, e.guest ?? "Guest not recorded"), el("span", { class: cls }, state)),
    el("p", {}, `${e.gite ?? "Any gîte"}, ${e.checkin ? dates(e) : "dates not given"}`),
    el("p", {}, [party(e.adults, e.children), SOURCE[e.source], wait].filter(Boolean).join(", ")),
    e.quoted_price ? el("p", {}, `Quoted ${cents(Math.round(Number(e.quoted_price) * 100))}`) : null,
    e.lost_reason ? el("p", {}, e.lost_reason) : null,
    ...emailLines(e.emails), acts.length ? el("div", { class: "w-acts" }, ...acts, msg) : null, lose, box);
}

function directPanel() {
  const all = S.pipe?.direct ?? [], holds = all.filter((d) => d.status === "tentative").length;
  return panel("Holds and direct bookings", holds ? plural(holds, "hold") : "", "violet", when("pipe", "the direct bookings", () => [
    all.length ? list(all.map((d) => directItem(d, true))) : none("No direct bookings or holds."),
    all.length ? el("p", { class: "w-note" }, "Each must also be blocked on Vrbo. A hold isn’t released on its own: ask Claude to confirm or cancel it.") : null]));
}

const HOLD = { open: ["Hold, no end date", "w-warn"], lapsed: ["Hold has run out", "w-late"], soon: ["Hold", "w-warn"], ok: ["Hold", ""] };
// In the list it leads to the stay; on the stay's own page it is the detail.
function directItem(d, inList) {
  const hs = d.status === "tentative" ? holdState(d.hold_expires_on, S.today) : null;
  const [state, cls] = hs ? HOLD[hs] : ["Confirmed", "w-ok"];
  const until = hs && hs !== "lapsed" && d.hold_expires_on ? ` until ${fmtDate(d.hold_expires_on)}` : "";
  const box = el("div", { class: "w-draft", hidden: "" }), href = linkFor(d), name = d.guest ?? "Guest not recorded";
  // Still there once sent: the balance gets a fresh one.
  const sent = d.emails?.some((m) => m.key === "booking_confirmation" && m.status === "sent");
  return el(inList ? "li" : "div", { class: "w-item" },
    el("div", { class: "w-item-top" }, inList && href ? el("a", { href }, name) : el("span", {}, inList ? name : hs ? "" : "Booking"), el("span", { class: cls }, state + until)),
    inList ? el("p", {}, `${d.gite}, ${dates(d)}`) : null,
    inList && d.adults ? el("p", {}, party(d.adults, d.children)) : null,
    el("p", {}, `Reference ${d.reservation}`),
    paidLine(d.money),
    ...(inList ? [] : emailLines((d.emails ?? undefined)?.filter((m) => m.key === "booking_confirmation"))),
    hs || inList ? null : el("div", { class: "w-acts" }, draftButton(sent ? "Draft confirmation again" : "Draft confirmation and contract", `/direct/${d.id}/draft`, box)), box);
}

// Up to six free nights between stays or before a block, for the next year.
// The website already sells each one whole; Vrbo only does once its minimum
// stay for that arrival day is lowered by hand.
function gapsPanel() {
  const gaps = S.pipe?.gaps ?? [];
  if (!gaps.length) return null;
  const toOpen = gaps.filter((g) => g.vrbo?.kind === "lower" && !g.vrbo_done_at).length;
  return fold("gaps", "Short gaps to fill", toOpen ? `${toOpen} to open on Vrbo` : `${gaps.length} in the next year`, "", list(gaps.map((g) => {
    const line = gapVrboLine(g, fmtDate), msg = message();
    const tick = async (done) => {
      await call("/gaps/vrbo", { property: g.property, from: g.from, to: g.to, min_nights: g.vrbo?.to_min, done });
      await loadPipe();
    };
    return el("li", { class: "w-item" },
      el("div", { class: "w-item-top" }, el("span", {}, g.gite), el("span", {}, plural(g.nights, "night"))),
      el("p", {}, stayDates(g.from, g.to, S.today, true)),
      el("p", { class: line.action === "done" ? "w-warn" : "" }, line.text),
      line.action ? el("div", { class: "w-acts" }, line.action === "done" ? doer("Done on Vrbo", "", msg, () => tick(true)) : doer("Undo", "quiet", msg, () => tick(false)), msg) : null);
  })));
}

// ---- money ----

// Covered until it is asked for, and then until the page is closed: this page
// gets opened near other people.
function moneyView() {
  if (!S.moneyShown) {
    return [head("Money"), el("section", { class: "w-panel w-cover", "data-wash": "teal" }, icon("lock"),
      el("p", {}, "Covered, in case someone’s looking over your shoulder."),
      el("button", { type: "button", class: "w-btn primary", onclick: showMoney }, "Show the money"))];
  }
  const m = S.money, now = Number(S.today.slice(0, 4)), y = Number(S.year || now);
  const nav = (to, label, ic) => el("button", { type: "button", class: "w-icbtn", "aria-label": label,
    onclick: () => { S.year = to; S.money = null; render(); loadMoney(); } }, icon(ic));
  const top = head("Money", y === now ? `${y} so far` : String(y), null, nav(y - 1, "Previous year", "back"), y < now ? nav(y + 1, "Next year", "next") : null);
  const year = S.errors.money ? [panel(null, null, "", failed("money", "this year’s figures"))] : m ? null : [el("div", { class: "w-skel" })];
  return [top, el("div", { class: "w-cols" },
    el("div", { class: "w-stack" }, ...(year ?? [paidPanel(m), reviewPanel(m.costs), gitesPanel(m), declarePanel(m)])),
    el("div", { class: "w-stack" }, expectedPanel(), ...(year ? [] : [keptPanel(m.kept), bankPanel(m.costs)]), yearsPanel()))];
}

function paidPanel(m) {
  const gross = m.properties.reduce((t, p) => t + p.gross, 0), net = m.properties.reduce((t, p) => t + p.net, 0), b = m.bank;
  const all = b.matched === b.lines;
  return panel(null, null, "teal", el("p", {}, "Paid by guests"), el("p", { class: "w-hero" }, whole(gross)),
    el("p", {}, `${whole(net)} after Vrbo’s fees`),
    b.lines ? el("p", { class: `w-note ${all ? "" : "w-warn"}` }, all ? `All ${b.lines} Vrbo payments have reached the bank.`
      : `${b.lines - b.matched} of ${b.lines} Vrbo payments (${cents(b.unmatched_net)}) not seen in the bank yet. Import a newer statement to check them.`) : null);
}

function gitesPanel(m) {
  const most = Math.max(1, ...m.properties.map((p) => p.gross));
  return panel("Each gîte", "", "", m.properties.map((p) => el("div", { class: "w-bar" },
    el("div", {}, el("span", {}, p.name), el("b", {}, whole(p.gross))), el("i", { vars: { "--w": `${Math.max(0, (p.gross / most) * 100)}%` } }),
    el("div", { class: "w-small" }, el("span", { class: p.classification ? "" : "w-warn" },
      p.classification ? `${p.classification.stars} stars until ${day(p.classification.expires_on, "dmy")}` : "Unclassified"), el("span", {}, `${whole(p.net)} after fees`)))));
}

const QUARTERS = ["January to March", "April to June", "July to September", "October to December"];
function declarePanel(m) {
  const current = m.today.startsWith(String(m.year)) ? Math.floor((Number(m.today.slice(5, 7)) - 1) / 3) + 1 : 0;
  return panel("To declare", "URSSAF", "sand", m.quarters.map((q) => {
    const state = q.quarter === current ? "So far" : m.today < q.from ? "Not started" : "Closed";
    if (!q.lines) return el("div", { class: "w-row" }, main(null, QUARTERS[q.quarter - 1], state === "Closed" ? "Nothing paid" : state), el("b", {}, "—"));
    return kind(`q${m.year}${q.quarter}`, QUARTERS[q.quarter - 1], state + (q.unclassified ? `, and ${whole(q.unclassified)} unclassified` : ""), `€${q.declare.toLocaleString("en-GB")}`,
      [["Classified (LMTC), to the cent", cents(q.lmtc)], ["Unclassified", q.unclassified ? cents(q.unclassified) : "none"], ["Net received", cents(q.net)]]);
  }), el("p", { class: "w-note" }, "Guests’ payments before Vrbo’s fees, by the date Vrbo paid, and direct payments without the tourist tax."));
}

// The confirmed stays' money by the month it should arrive, worked out by the
// bookings function (expected.ts). A stay priced from the calendar rate rather
// than Vrbo's booking email says so, and so does one with no rate.
const BASIS = { booking: "", rate: ", priced from the rate", partial_rate: ", priced from the rate, some nights have none", no_rate: ", no rate for these nights" };
const DUE = { payout: "Vrbo pays", deposit: "deposit due", balance: "balance due" };
function expectedPanel() {
  return panel("Still to come", "an estimate", "blue", when("expected", "what is still to come", (x) => {
    if (!x.months.length) return none("Nothing booked that is still to pay.");
    const net = x.months.reduce((t, m) => t + m.net, 0), gross = x.months.reduce((t, m) => t + m.gross, 0);
    return [
      ...x.months.map((m) => kind(`x${m.month}`, monthName(m.month), plural(m.stays, "stay"), whole(m.net),
        x.stays.flatMap((s) => s.dues.filter((d) => d.on.slice(0, 7) === m.month).map((d) =>
          [`${s.name}, ${dates(s)}: ${DUE[d.what]} ${d.on === x.today ? "today" : day(d.on, "dm")}${BASIS[s.basis] ?? ""}`, cents(d.net)])))),
      el("p", { class: "w-note" }, `${whole(net)} in all after Vrbo’s fees, ${whole(gross)} before them (${x.deductionPercent}%, as its payouts have kept so far). Vrbo pays the day after check-in.`)];
  }));
}

// Earned, spent, taxed, kept; then drawn to the UK and still held in France.
// Tax owed but not yet paid is shown beside kept, not taken off it: the money
// is still in the account until the debit. Jersey tax stays in pounds.
function keptPanel(k) {
  if (!k || (k.income === 0 && k.costs === 0)) return panel("Kept", "", "violet", none("Shows once the year’s bank statements are in."));
  const sum = (label, n, cls = "", cur) => el("div", { class: `w-sum ${cls}` }, el("span", {}, label), el("b", {}, cents(n, cur)));
  return panel("Kept", "", "violet", sum("Money in", k.income), sum("Gîte costs", -k.costs), sum("French tax paid", -k.taxPaid), sum("Kept", k.kept, "total"),
    sum("Drawn to the UK", -k.drawn), sum("Still held in France", k.held),
    k.owedUnpaid ? sum("French tax owed, not yet paid", -k.owedUnpaid, "w-warn") : null,
    k.jerseyGbp ? sum("Jersey income tax, the gîtes’ share", -k.jerseyGbp, "", "£") : null);
}

const KIND_LABEL = { income: "Money in", cost: "Gîte costs", tax: "Tax", personal: "Personal (family holiday)", transfer: "Between the two accounts", drawings: "Drawn to the UK" };
function bankPanel(c) {
  if (!c || !c.totals.length) return panel("French bank accounts", "", "", none("No bank statements imported for this year."));
  return panel("French bank accounts", "", "", Object.keys(KIND_LABEL).map((k) => {
    const rows = c.totals.filter((t) => t.kind === k);
    return rows.length ? kind(`k${k}`, KIND_LABEL[k], null, whole(rows.reduce((t, r) => t + r.cents, 0)), rows.map((r) => [`${r.label} (${r.count})`, cents(r.cents)])) : null;
  }));
}

function reviewPanel(c) {
  if (!c?.review.length) return null;
  return fold("review", "Waiting for you", `${plural(c.review.length, "payment")} to explain`, "",
    list(c.review.map((r) => el("li", { class: "w-item" },
      el("div", { class: "w-item-top" }, el("span", {}, r.description), el("span", {}, cents(r.amount))),
      el("p", {}, `${fmtDate(r.date)}. ${r.reason}`)))),
    el("p", { class: "w-note" }, "Tell Claude what each one is. Your answer is final."));
}

// Every year, newest first, in euros. Vrbo paid in pounds until 2019; those
// years are converted at the owner's flat rate, and the year says so. A
// currency with no agreed rate is shown as it was paid, never guessed.
const CUR = { EUR: "€", GBP: "£" };
function yearsPanel() {
  return panel("Every year", "paid by guests", "", when("history", "the years", (h) => (h.years.length ? [
    ...h.years.map((y) => kind(`y${y.year}`, String(y.year), y.year === Number(h.today.slice(0, 4)) ? "So far" : null, whole(y.gross), [
      ...h.properties.filter((p) => y.properties[p.slug]).map((p) => [p.name, whole(y.properties[p.slug].gross)]),
      ["Vrbo’s fees", whole(-y.deductions)], ["After fees", whole(y.net)],
      ...y.converted.map((c) => [`Includes ${whole(c.gross, CUR[c.currency] ?? `${c.currency} `)} paid in pounds, at ${c.currency} 1 = €${c.rate}`])])),
    ...(h.unconverted ?? []).map((y) => el("div", { class: "w-sum" }, el("span", {}, `${y.year}, paid in ${y.currency}`), el("b", {}, whole(y.gross, CUR[y.currency] ?? `${y.currency} `)))),
  ] : none("No payouts imported yet."))));
}

// ---- moving about ----

const VIEWS = { today: todayView, calendar: calendarView, guests: guestsView, money: moneyView };
// Links to the old page's sections still land somewhere sensible.
const OLD = { arrivals: "today", todo: "today", "sec-calendar": "calendar", pipeline: "guests" };
let at = null, from = "today";
const scrolls = {}; // where each tab was left, for coming back from a stay

function place() {
  const h = location.hash.slice(1), id = OLD[h] ?? h;
  return parseStayId(id) || VIEWS[id] ? id : "today";
}
function goBack() { location.hash = from; }

function render() {
  if ($("app").hidden) return;
  const id = place(), stay = parseStayId(id);
  // A field being typed in must not be wiped by something else arriving: wait
  // until it is left. Moving to another screen always redraws.
  if (id === at && $("main").contains(document.activeElement) && /^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName) && document.activeElement.value) {
    document.activeElement.addEventListener("blur", () => setTimeout(render, 200), { once: true });
    return;
  }
  const moved = id !== at;
  if (moved && at) scrolls[at] = scrollY;
  if (!stay) from = id;
  const was = at;
  at = id;
  $("main").replaceChildren(...(stay ? stayView(stay) : VIEWS[id]()).flat().filter(Boolean));
  for (const t of document.querySelectorAll(".w-tab")) {
    if (t.getAttribute("href") === `#${from}`) t.setAttribute("aria-current", stay ? "true" : "page");
    else t.removeAttribute("aria-current");
  }
  if (moved && was) {
    scrollTo(0, parseStayId(was) && !stay ? scrolls[id] ?? 0 : 0);
    $("main").focus({ preventScroll: true });
  }
}
if ("scrollRestoration" in history) history.scrollRestoration = "manual";
addEventListener("hashchange", () => { say(""); render(); });

route();
