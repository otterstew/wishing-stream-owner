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
  addDays, bars, dueLabel, feedHealth, gapVrboLine, holdState, monthRange, nights, pipelineSummary, responseHours, shiftMonth,
  recentEmails, taskSummary, upcoming, whatsappLink,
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
  $("sign-out").hidden = id === "step-email";
}
function say(text, kind = "") {
  $("status").textContent = text;
  $("status").className = `status ${kind}`;
}
function el(tag, props = {}, ...children) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === "class") e.className = v;
    else if (k === "style") Object.assign(e.style, v);
    else e.setAttribute(k, v);
  }
  for (const c of children) if (c != null) e.append(c);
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

$("sign-out").addEventListener("click", async () => {
  await sb.auth.signOut();
  clearData();
  say("Signed out.");
  show("step-email");
});

sb.auth.onAuthStateChange((event) => {
  // Deferred: calling back into auth from inside its own callback can wait on
  // itself.
  if (event === "SIGNED_IN" || event === "SIGNED_OUT" || event === "MFA_CHALLENGE_VERIFIED") {
    setTimeout(route, 0);
  }
});

// ---- data ----

let month = null;
let names = new Map();

async function api(path) {
  const { data: { session } } = await sb.auth.getSession();
  if (!session) throw new Error("Signed out.");
  const res = await fetch(`${OWNER_API}${path}`, {
    headers: { authorization: `Bearer ${session.access_token}` },
    cache: "no-store",
  });
  const body = await res.json().catch(() => ({}));
  if (res.status === 401) { await sb.auth.signOut(); throw new Error(body.error ?? "Signed out."); }
  if (!res.ok) throw new Error(body.error ?? `The server said ${res.status}.`);
  return body;
}

function clearData() {
  for (const id of ["upcoming", "new-bookings", "grid", "feeds", "expected", "quarters", "gites", "kinds", "kept", "review", "guest-list", "past-list",
    "enquiry-list", "direct-list", "gap-list", "task-list", "sent-list"]) $(id).replaceChildren();
  $("todo-prompt").textContent = "";
  $("todo").open = false;
  $("guests-prompt").textContent = "";
  $("pipeline-prompt").textContent = "";
  $("reply-time").textContent = "";
  $("pipeline").open = false;
  $("guests").open = false;
  guestData = null;
  pipelineData = null;
  $("sent-count").textContent = "";
  $("bankcheck").textContent = "";
  $("money").open = false;
  moneyYear = null;
  $("month-title").textContent = "";
  names = new Map();
}

async function load() {
  try {
    // The next two weeks first: one day either side of today catches a guest
    // leaving this morning, whose last night was yesterday.
    const soon = await api(`/bookings?from=${addDaysToday(-1)}&to=${addDaysToday(15)}`);
    names = new Map(soon.properties.map((p) => [p.slug, p.name]));
    month ??= soon.today.slice(0, 7);
    today = soon.today;
    renderUpcoming(upcoming(soon.stays, soon.today, 14));
    await loadNewBookings();
    await loadMonth();
    const { feeds } = await api("/feeds");
    renderFeeds(feeds);
    await loadTasks();
    await loadPipeline();
    await loadGuests();
  } catch (e) {
    say(e.message, "bad");
  }
}

let today = new Date().toISOString().slice(0, 10);
function addDaysToday(n) { return addDays(today, n); }

// Its own try: if this list cannot load (say the function has not been
// deployed with the route yet), the rest of the page still should.
async function loadNewBookings() {
  try {
    const { bookings } = await api("/new-bookings");
    renderNewBookings(bookings);
  } catch (e) {
    $("new-bookings").replaceChildren(el("li", { class: "empty" }, `Could not load new bookings: ${e.message}`));
  }
}

async function loadMonth() {
  const r = monthRange(month);
  const data = await api(`/bookings?from=${r.from}&to=${r.to}`);
  names = new Map(data.properties.map((p) => [p.slug, p.name]));
  renderMonth(r, data);
}

// ---- rendering ----

const dateFmt = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const monthFmt = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
const dateFmtYear = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
// The year only when it is not this year: next summer's bookings are already
// in, and "Mon 19 Jul" alone would read as this July.
const fmtDate = (d) => (d.slice(0, 4) === today.slice(0, 4) ? dateFmt : dateFmtYear).format(new Date(`${d}T00:00:00Z`));

function renderUpcoming(events) {
  const list = $("upcoming");
  list.replaceChildren();
  if (events.length === 0) {
    list.append(el("li", { class: "empty" }, "No guests arriving or leaving in the next two weeks."));
    return;
  }
  const label = { arrive: "Arrival", leave: "Departure", turnover: "Turnover — out and in the same day" };
  for (const e of events) {
    list.append(el("li", { class: `ev ev-${e.kind}` },
      el("span", { class: "ev-date" }, e.date === today ? "Today" : fmtDate(e.date)),
      el("span", { class: "ev-prop" }, names.get(e.property) ?? e.property),
      el("span", { class: "ev-kind" }, label[e.kind])));
  }
}

// The browser's own clock and zone: "booked" is a moment, not a stay's date.
const bookedFmt = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

function renderNewBookings(bookings) {
  const list = $("new-bookings");
  list.replaceChildren();
  if (bookings.length === 0) {
    list.append(el("li", { class: "empty" }, "No new bookings in the last two weeks."));
    return;
  }
  for (const b of bookings) {
    const how = b.channel === "direct" ? "Direct" : b.channel === "vrbo" ? "Vrbo" : b.channel;
    const detail = `${fmtDate(b.checkin)} → ${fmtDate(b.checkout)} · ${b.nights} night${b.nights === 1 ? "" : "s"} · ${how}` +
      (b.cancelled ? " · since cancelled" : "");
    list.append(el("li", { class: `ev${b.cancelled ? " ev-cancelled" : ""}` },
      el("span", { class: "ev-date" }, `Booked ${bookedFmt.format(new Date(b.booked))}`),
      el("span", { class: "ev-prop" }, names.get(b.property) ?? b.property),
      el("span", { class: "ev-kind" }, detail)));
  }
}

function renderMonth(r, data) {
  $("month-title").textContent = monthFmt.format(new Date(`${r.from}T00:00:00Z`));
  const grid = $("grid");
  grid.replaceChildren();
  grid.style.setProperty("--days", r.days.length);

  // Header row: day numbers, weekends and today marked.
  const head = el("div", { class: "row head", role: "row" }, el("div", { class: "name", role: "columnheader" }));
  for (const d of r.days) {
    const cls = ["day", d.dow === 0 || d.dow === 6 ? "weekend" : "", d.date === data.today ? "today" : ""].join(" ");
    head.append(el("div", { class: cls, role: "columnheader", title: fmtDate(d.date) }, String(d.day)));
  }
  grid.append(head);

  const turnovers = new Set(data.turnovers.map((t) => `${t.property}|${t.date}`));

  for (const p of data.properties) {
    const row = el("div", { class: "row", role: "row" }, el("div", { class: "name", role: "rowheader" }, p.name));
    // Background cells, so weekends and today line up under the header.
    for (const d of r.days) {
      const cls = ["cell", d.dow === 0 || d.dow === 6 ? "weekend" : "", d.date === data.today ? "today" : ""].join(" ");
      row.append(el("div", { class: cls, style: { gridColumn: `${d.day + 1}` } }));
    }
    // Stays alternate between two greens, so back-to-back stays never read as one.
    let nth = 0;
    for (const b of bars(data.stays.filter((s) => s.property === p.slug), r.from, r.to)) {
      // A direct hold is dates promised, not a guest; a confirmed direct
      // booking is a guest the owner took, and must also be blocked on Vrbo.
      const kind = b.status === "blocked" ? "block"
        : b.channel === "direct" ? (b.status === "tentative" ? "hold" : "direct") : "guest";
      const turn = turnovers.has(`${p.slug}|${b.checkin}`) && !b.clippedStart;
      const alt = kind === "guest" || kind === "direct" ? nth++ % 2 === 1 : false;
      const cls = ["bar", `bar-${kind}`, b.clippedStart ? "clip-start" : "", b.clippedEnd ? "clip-end" : "",
        turn ? "turn" : "", alt ? "alt" : ""].join(" ");
      const n = Math.round((Date.parse(b.checkout) - Date.parse(b.checkin)) / 86_400_000);
      const what = { block: "Owner block", hold: "Hold (direct, not confirmed)", direct: "Direct booking", guest: "Guest stay" }[kind];
      const text = `${what}: ${fmtDate(b.checkin)} → ${fmtDate(b.checkout)}, ${n} night${n === 1 ? "" : "s"}` +
        (turn ? ". Same-day turnover on arrival." : "");
      row.append(el("div", {
        class: cls, role: "cell", title: text, "aria-label": text,
        style: { gridColumn: `${b.start + 1} / span ${b.span}` },
      }, b.span >= 3 ? el("span", {}, kind === "block" ? "Block" : kind === "hold" ? "Hold" : `${n}n`) : null));
    }
    grid.append(row);
  }

  // On a narrow screen the month does not fit, so start the scroll at the
  // week before today rather than at the 1st.
  const scroller = grid.parentElement;
  const todayCell = head.querySelector(".day.today");
  scroller.scrollLeft = todayCell
    ? Math.max(0, todayCell.offsetLeft - grid.querySelector(".name").offsetWidth - todayCell.offsetWidth * 7)
    : 0;
}

const ago = (iso) => {
  if (!iso) return "never";
  const mins = Math.round((Date.now() - Date.parse(iso)) / 60000);
  // A device clock a little ahead of the server's must not say "−3 min ago".
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 48) return `${hours} h ago`;
  return `${Math.round(hours / 24)} days ago`;
};

function renderFeeds(feeds) {
  const list = $("feeds");
  list.replaceChildren();
  const label = { ok: "OK", stale: "Stale", failing: "Failing", never: "Never synced", inactive: "Off" };
  for (const f of feeds) {
    const h = feedHealth(f, Date.now());
    list.append(el("li", { class: `feed feed-${h}` },
      el("span", { class: "feed-name" }, f.name ?? f.property),
      el("span", { class: "feed-state" }, label[h]),
      el("span", { class: "feed-when" }, `Last success ${ago(f.last_success_at)}`),
      f.last_error ? el("span", { class: "feed-error" }, f.last_error) : null));
  }
}

// ---- to do (O5) ----

async function loadTasks() {
  try {
    const t = await api("/tasks");
    renderTasks(t.tasks, t.today);
  } catch (e) {
    say(e.message, "bad");
  }
}

// Which contact a task needs: an email address for the emails, the phone for
// the WhatsApp the day after arrival, which the owner writes himself.
const NEEDS = { booking_welcome: "email", welcome_email: "email", welcome_message: "email", arrival_check: "phone",
  goodbye_message: "email", review_request: "email", notify_caretaker: null };

function renderTasks(tasks, today) {
  const sum = taskSummary(tasks, today);
  $("todo-prompt").textContent = sum.text;
  $("todo-prompt").className = `hint-inline ${sum.urgent ? "prompt" : ""}`;
  const list = $("task-list");
  list.replaceChildren();
  if (!tasks.length) list.append(el("li", { class: "empty" }, "Nothing due in the next 30 days."));
  for (const t of tasks) {
    const g = t.guest;
    const need = NEEDS[t.kind];
    const actions = el("div", { class: "t-actions" });
    if (need === "email" && g?.email) actions.append(el("a", { href: `mailto:${g.email}` }, g.email));
    if (need === "phone" && g?.phone) {
      const wa = whatsappLink(g.phone);
      if (wa) actions.append(el("a", { href: wa, target: "_blank", rel: "noopener noreferrer" }, "WhatsApp"));
      actions.append(el("a", { href: `tel:${g.phone}` }, g.phone));
    }
    if (need && !g?.[need]) actions.append(el("span", { class: "t-missing" }, `No ${need} on file — add it under Guests`));
    const msg = el("span", { class: "g-msg", role: "status" });
    const draftBox = el("div", { class: "t-draft", hidden: "" });
    // A direct guest's thank-you: one tap, once the deposit is in the bank.
    if (t.kind === "booking_welcome" && g?.email) {
      const btn = el("button", { type: "button" }, "Deposit is in: send it");
      btn.addEventListener("click", () => sendTask(t, btn, msg));
      actions.append(btn);
    }
    if (need === "email") {
      const btn = el("button", { type: "button", class: "link" }, "Draft");
      btn.addEventListener("click", () => showDraft(t, g, draftBox, btn));
      actions.append(btn);
    }
    // An email that goes by itself needs no Done; Skip stops it going.
    for (const [status, label] of [["done", "Done"], ["skipped", "Skip"]]) {
      if (status === "done" && t.sends_itself) continue;
      const btn = el("button", { type: "button", class: status === "done" ? "" : "link" }, label);
      btn.addEventListener("click", () => setTask(t.id, status, btn, msg));
      actions.append(btn);
    }
    actions.append(msg);
    const due = t.due_on < today ? "overdue" : t.due_on === today ? "today" : "";
    list.append(el("li", {},
      el("div", { class: "g-head" },
        el("span", { class: "g-name" }, `${t.label} — ${g?.name ?? "guest not known yet"}`),
        el("span", { class: `t-due ${due}` }, dueLabel(t.due_on, today, fmtDate))),
      el("div", { class: "g-when" }, `${t.gite} · ${fmtDate(t.checkin)} → ${fmtDate(t.checkout)}` +
        (t.channel === "direct" ? " · direct" : "")),
      t.same_day_arrival && t.kind.startsWith("welcome")
        ? el("div", { class: "t-flag" }, "Same-day turnover on arrival: the gîte is cleaned in hours") : null,
      t.sends_itself ? el("div", { class: "g-meta" }, "Sends itself on the day. Skip stops it.") : null,
      t.kind === "goodbye_message" ? el("div", { class: "g-meta" }, `Turnover after: ${t.turnover_by}`) : null,
      actions, draftBox));
  }
}

// The message, drafted in the owner's wording, to read, edit and send from
// his own email. The email link carries the draft into his mail app; only
// sendTask sends from the page. Any gap is marked in [brackets] to fill.
async function showDraft(t, g, box, btn) {
  if (!box.hidden) { box.hidden = true; return; }
  btn.disabled = true;
  try {
    const d = await api(`/tasks/${t.id}/draft`);
    const text = el("textarea", { rows: String(Math.min(16, d.body.split("\n").length + 2)), "aria-label": "Draft message" });
    text.value = d.body;
    const copy = el("button", { type: "button" }, "Copy");
    copy.addEventListener("click", async () => {
      await navigator.clipboard.writeText(text.value);
      copy.textContent = "Copied";
    });
    const bits = [d.subject ? el("div", { class: "g-meta" }, `Subject: ${d.subject}`) : null, text, el("div", { class: "t-actions" }, copy)];
    if (d.channel === "email" && g?.email) {
      const href = `mailto:${g.email}?subject=${encodeURIComponent(d.subject ?? "")}&body=${encodeURIComponent(text.value)}`;
      const open = el("a", { href }, "Open in mail");
      text.addEventListener("input", () => {
        open.href = `mailto:${g.email}?subject=${encodeURIComponent(d.subject ?? "")}&body=${encodeURIComponent(text.value)}`;
      });
      bits[2].append(open);
    }
    if (text.value.includes("[")) bits.push(el("div", { class: "t-missing" }, "Fill in the [bracketed] gaps before sending."));
    box.replaceChildren(...bits.filter(Boolean));
  } catch (e) {
    box.replaceChildren(el("div", { class: "t-missing" }, e.message));
  }
  box.hidden = false;
  btn.disabled = false;
}

// Sends a direct guest's thank-you. The server sends it at most once, whatever
// is tapped; while guest emails are in dry run it comes to the owner instead.
async function sendTask(t, btn, msg) {
  btn.disabled = true;
  msg.textContent = "Sending…";
  try {
    const { data: { session } } = await sb.auth.getSession();
    const res = await fetch(`${OWNER_API}/tasks/${t.id}/send`, {
      method: "POST",
      headers: { authorization: `Bearer ${session.access_token}`, "content-type": "application/json" },
    });
    const r = await res.json().catch(() => ({}));
    if (!res.ok) { msg.textContent = r.error ?? `Not sent (${res.status}).`; btn.disabled = false; return; }
    if (r.to === "owner") { msg.textContent = "Test copy sent to you, not the guest."; return; }
    await loadTasks();
    await loadGuests();
    say(`Thank-you sent to ${t.guest.name}.`);
  } catch (e) {
    msg.textContent = e.message;
    btn.disabled = false;
  }
}

async function setTask(id, status, btn, msg) {
  btn.disabled = true;
  msg.textContent = "Saving…";
  try {
    const { data: { session } } = await sb.auth.getSession();
    const res = await fetch(`${OWNER_API}/tasks/${id}`, {
      method: "POST",
      headers: { authorization: `Bearer ${session.access_token}`, "content-type": "application/json" },
      body: JSON.stringify({ status }),
    });
    const r = await res.json().catch(() => ({}));
    if (!res.ok) { msg.textContent = r.error ?? `Not saved (${res.status}).`; btn.disabled = false; return; }
    await loadTasks();
  } catch (e) {
    msg.textContent = e.message;
    btn.disabled = false;
  }
}

// ---- emails the app has sent ----

const fmtSent = (iso) => new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

// The emails that went to one guest, for their stay or enquiry. Undefined from
// an older server, null when it could not read the log.
function emailLines(emails) {
  if (emails === undefined) return null;
  if (emails === null) return el("div", { class: "t-missing" }, "Could not read which emails were sent.");
  if (!emails.length) return null;
  return el("ul", { class: "sent" }, ...emails.map((m) => el("li", {}, sentText(m))));
}
function sentText(m) {
  return m.status === "sent" ? `${m.label} sent ${fmtSent(m.at)}`
    : el("span", { class: "t-missing" }, `${m.label} not sent (tried ${fmtSent(m.at)})`);
}

// What a direct guest has paid and still owes. Undefined from an older server.
function paidLine(m) {
  if (m === undefined) return null;
  if (m === null) return el("div", { class: "t-missing" }, "Could not read the payments.");
  if (m.paid <= 0) return el("div", { class: "t-missing" }, "No payment recorded yet");
  const last = m.last_paid_on ? ` (last on ${fmtDate(m.last_paid_on)})` : "";
  const rest = m.balance === null ? "" : m.balance > 0 ? ` · ${eur(m.balance)} due by ${fmtDate(m.balance_due)}` : " · paid in full";
  return el("div", { class: "g-when" }, `Paid ${eur(m.paid)}${last}${rest}`);
}

// Everything sent in the last 30 days in one list, from what the enquiries and
// guests already loaded.
let pipelineData = null;
function renderSent() {
  const list = $("sent-list");
  const mails = recentEmails(pipelineData?.enquiries, guestData?.stays, Date.now(), 30);
  $("sent-count").textContent = mails.length ? `${mails.length} in the last 30 days` : "none in the last 30 days";
  list.replaceChildren(...mails.map((m) => el("li", {},
    el("div", { class: "g-name" }, m.who),
    el("div", { class: "g-when" }, sentText(m), m.gite ? ` · ${m.gite}` : null))));
}

// ---- enquiries, holds and gaps (O4) ----

const SOURCE = { site: "the website", email: "email", phone: "phone", whatsapp: "WhatsApp", vrbo: "Vrbo message",
  in_person: "in person", other: "—" };
const ENQ_STATE = { new: "To answer", responded: "Waiting on guest", converted: "Booked", lost: "Lost", spam: "Spam" };
const HOLD_STATE = { open: "Hold, no end date", lapsed: "Hold lapsed", soon: "Hold ends soon", ok: "Hold" };

async function loadPipeline() {
  try {
    pipelineData = await api("/pipeline");
    renderPipeline(pipelineData);
    renderSent();
  } catch (e) {
    say(e.message, "bad");
  }
}

function party(adults, children) {
  if (!adults) return null;
  return `${adults} adult${adults === 1 ? "" : "s"}${children ? `, ${children} child${children === 1 ? "" : "ren"}` : ""}`;
}

function renderPipeline(p) {
  const sum = pipelineSummary(p, p.today);
  $("pipeline-prompt").textContent = sum.text;
  $("pipeline-prompt").className = `hint-inline ${sum.urgent ? "prompt" : ""}`;

  // Average time to a first answer, over the enquiries that have one.
  const answered = p.enquiries.filter((e) => e.responded_at);
  $("reply-time").textContent = answered.length
    ? `Average time to answer: ${Math.round(answered.reduce((s, e) => s + responseHours(e.received_at, e.responded_at, 0), 0) / answered.length)} h, over ${answered.length}.`
    : "";

  const now = Date.now();
  const enq = $("enquiry-list");
  enq.replaceChildren();
  if (!p.enquiries.length) enq.append(el("li", { class: "empty" }, "No open enquiries, and none closed in the last 90 days."));
  for (const e of p.enquiries) {
    const when = e.checkin ? `${fmtDate(e.checkin)} → ${fmtDate(e.checkout)}` : "dates not given";
    const wait = e.status === "new" ? `waiting ${responseHours(e.received_at, null, now)} h` :
      e.responded_at ? `answered in ${responseHours(e.received_at, e.responded_at, 0)} h` : null;
    // Open enquiries get their reply drafted here and are moved on with one
    // tap. A Vrbo message is answered on Vrbo, so it gets no draft.
    const open = e.status === "new" || e.status === "responded";
    const actions = el("div", { class: "t-actions" });
    const msg = el("span", { class: "g-msg", role: "status" });
    const box = el("div", { class: "t-draft", hidden: "" });
    let quoted = null;
    if (open && e.source !== "vrbo") {
      const btn = el("button", { type: "button", class: "link" }, "Draft reply");
      btn.addEventListener("click", () => showDraftAt(`/enquiries/${e.id}/draft`, box, btn, (d) => { quoted = d.quotedPrice; }));
      actions.append(btn);
    }
    if (e.status === "new") {
      const btn = el("button", { type: "button" }, "Answered");
      btn.addEventListener("click", () => moveEnquiry(e.id, { status: "responded", quoted_price: quoted ?? undefined }, btn, msg));
      actions.append(btn);
    }
    if (open) {
      const btn = el("button", { type: "button", class: "link" }, "Lost");
      btn.addEventListener("click", () => {
        const why = prompt("Why was it lost? (optional)") ?? "";
        moveEnquiry(e.id, { status: "lost", lost_reason: why }, btn, msg);
      });
      actions.append(btn);
    }
    if (actions.childElementCount) actions.append(msg);
    enq.append(el("li", {},
      el("div", { class: "g-head" },
        el("span", { class: "g-name" }, e.guest ?? "Guest not recorded"),
        el("span", { class: `state ${e.status}` }, ENQ_STATE[e.status] ?? e.status)),
      el("div", { class: "g-when" }, `${when} · ${e.gite ?? "any gîte"}`),
      el("div", { class: "g-meta" },
        // Each in its own span: side by side, bare text runs together.
        ...[party(e.adults, e.children),
        `via ${SOURCE[e.source] ?? e.source}`,
        wait,
        e.quoted_price ? `quoted €${Number(e.quoted_price).toLocaleString("en-GB", { minimumFractionDigits: 2 })}` : null,
        e.lost_reason ? e.lost_reason : null].filter(Boolean).map((x) => el("span", {}, x))),
      emailLines(e.emails),
      actions.childElementCount ? actions : null, box));
  }

  const dl = $("direct-list");
  dl.replaceChildren();
  if (!p.direct.length) dl.append(el("li", { class: "empty" }, "No direct bookings or holds."));
  for (const d of p.direct) {
    const hs = d.status === "tentative" ? holdState(d.hold_expires_on, p.today) : "confirmed";
    const label = d.status === "tentative"
      ? HOLD_STATE[hs] + (d.hold_expires_on ? ` until ${fmtDate(d.hold_expires_on)}` : "")
      : "Confirmed";
    // A confirmed booking gets its thank-you and rental contract drafted here.
    let actions = null, box = null;
    if (d.status === "confirmed") {
      box = el("div", { class: "t-draft", hidden: "" });
      // Still there once sent: the balance gets a fresh one.
      const sent = d.emails?.some((m) => m.key === "booking_confirmation" && m.status === "sent");
      const btn = el("button", { type: "button", class: "link" }, sent ? "Draft confirmation again" : "Draft confirmation and contract");
      btn.addEventListener("click", () => showDraftAt(`/direct/${d.id}/draft`, box, btn));
      actions = el("div", { class: "t-actions" }, btn);
    }
    dl.append(el("li", {},
      el("div", { class: "g-head" },
        el("span", { class: "g-name" }, d.guest ?? "Guest not recorded"),
        el("span", { class: `state ${hs}` }, label)),
      el("div", { class: "g-when" }, `${fmtDate(d.checkin)} → ${fmtDate(d.checkout)} · ${d.gite} · ${nights(d.checkin, d.checkout)} nights`),
      el("div", { class: "g-meta" }, party(d.adults, d.children), el("span", { class: "g-ref" }, d.reservation)),
      paidLine(d.money),
      emailLines(d.emails),
      actions, box));
  }

  const gl = $("gap-list");
  gl.replaceChildren();
  if (!p.gaps.length) gl.append(el("li", { class: "empty" }, "No short gaps."));
  for (const g of p.gaps) {
    // What the gap needs on Vrbo, and the one tick that goes with it.
    const line = gapVrboLine(g, fmtDate);
    let actions = null;
    if (line.action) {
      const msg = el("span", { class: "g-meta" });
      const btn = el("button", { type: "button", class: line.action === "done" ? "" : "link" },
        line.action === "done" ? "Done on Vrbo" : "Undo");
      btn.addEventListener("click", () => tickGapVrbo(g, line.action === "done", btn, msg));
      actions = el("div", { class: "t-actions" }, btn, msg);
    }
    gl.append(el("li", {},
      el("div", { class: "g-head" },
        el("span", { class: "g-name" }, g.gite),
        el("span", { class: "g-when" }, `${g.nights} night${g.nights === 1 ? "" : "s"}`)),
      el("div", { class: "g-when" }, `${fmtDate(g.from)} → ${fmtDate(g.to)}`),
      el("div", { class: line.action === "done" ? "g-meta t-missing" : "g-meta" }, line.text),
      actions));
  }
}

// A draft from the server (an enquiry reply, a booking confirmation), shown
// to read, edit, copy, or carry into the mail app with "Open in mail".
// Nothing is sent from the page.
async function showDraftAt(path, box, btn, then) {
  if (!box.hidden) { box.hidden = true; return; }
  btn.disabled = true;
  try {
    const d = await api(path);
    const text = el("textarea", { rows: String(Math.min(18, d.body.split("\n").length + 2)), "aria-label": "Draft message" });
    text.value = d.body;
    const copy = el("button", { type: "button" }, "Copy");
    copy.addEventListener("click", async () => {
      await navigator.clipboard.writeText(text.value);
      copy.textContent = "Copied";
    });
    const row = el("div", { class: "t-actions" }, copy);
    if (d.email) {
      const href = () => `mailto:${d.email}?subject=${encodeURIComponent(d.subject ?? "")}&body=${encodeURIComponent(text.value)}`;
      const open = el("a", { href: href() }, "Open in mail");
      text.addEventListener("input", () => { open.href = href(); });
      row.append(open);
    } else {
      row.append(el("span", { class: "t-missing" }, "No email on file: copy it into WhatsApp or add the email under Guests."));
    }
    box.replaceChildren(...[d.subject ? el("div", { class: "g-meta" }, `Subject: ${d.subject}`) : null, text, row,
      d.note ? el("div", { class: "g-meta" }, d.note) : null].filter(Boolean));
    if (then) then(d);
  } catch (e) {
    box.replaceChildren(el("div", { class: "t-missing" }, e.message));
  }
  box.hidden = false;
  btn.disabled = false;
}

// "Done on Vrbo" (or Undo) for one short gap. Only the tick is stored; the
// change itself is made on Vrbo by hand.
async function tickGapVrbo(g, done, btn, msg) {
  btn.disabled = true;
  msg.textContent = "Saving…";
  try {
    const { data: { session } } = await sb.auth.getSession();
    const res = await fetch(`${OWNER_API}/gaps/vrbo`, {
      method: "POST",
      headers: { authorization: `Bearer ${session.access_token}`, "content-type": "application/json" },
      body: JSON.stringify({ property: g.property, from: g.from, to: g.to, min_nights: g.vrbo?.to_min, done }),
    });
    const r = await res.json().catch(() => ({}));
    if (!res.ok) { msg.textContent = r.error ?? `Not saved (${res.status}).`; btn.disabled = false; return; }
    await loadPipeline();
  } catch (e) {
    msg.textContent = e.message;
    btn.disabled = false;
  }
}

async function moveEnquiry(id, body, btn, msg) {
  btn.disabled = true;
  msg.textContent = "Saving…";
  try {
    const { data: { session } } = await sb.auth.getSession();
    const res = await fetch(`${OWNER_API}/enquiries/${id}`, {
      method: "POST",
      headers: { authorization: `Bearer ${session.access_token}`, "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const r = await res.json().catch(() => ({}));
    if (!res.ok) { msg.textContent = r.error ?? `Not saved (${res.status}).`; btn.disabled = false; return; }
    await loadPipeline();
  } catch (e) {
    msg.textContent = e.message;
    btn.disabled = false;
  }
}

// ---- guests (O2) ----

let guestData = null;

async function loadGuests() {
  try {
    guestData = await api("/guests");
    renderGuests();
    renderSent();
  } catch (e) {
    say(e.message, "bad");
  }
}

function renderGuests() {
  if (!guestData) return;
  const { today, stays } = guestData;
  const upcoming = stays.filter((s) => s.checkout >= today);
  const missing = upcoming.filter((s) => s.guest && !s.guest.email).length;
  const unknown = upcoming.filter((s) => !s.guest).length;
  const bits = [];
  if (missing) bits.push(`${missing} upcoming guest${missing === 1 ? "" : "s"} need${missing === 1 ? "s" : ""} an email`);
  if (unknown) bits.push(`${unknown} stay${unknown === 1 ? "" : "s"} with no guest details yet`);
  $("guests-prompt").textContent = bits.join(" · ") || "all upcoming guests have an email";
  $("guests-prompt").className = `hint-inline ${missing ? "prompt" : ""}`;

  const list = $("guest-list");
  list.replaceChildren();
  // Upcoming and current stays first, soonest at the top, with the prompt.
  if (upcoming.length === 0) list.append(el("li", { class: "empty" }, "No upcoming stays."));
  for (const s of upcoming) list.append(guestItem(s));

  // Past guests: everyone who has stayed, most recent first, no prompt — Vrbo
  // removes the email after a stay — but an email can still be added.
  const past = stays.filter((s) => s.checkout < today && s.guest).reverse();
  $("past-count").textContent = past.length ? `${past.length}` : "none yet";
  const pl = $("past-list");
  pl.replaceChildren();
  for (const s of past) pl.append(guestItem(s));
}

function guestItem(s) {
    const g = s.guest;
    const li = el("li", {},
      el("div", { class: "g-head" },
        el("span", { class: "g-name" }, g?.name ?? "Guest not known yet"),
        el("span", { class: "g-when" }, `${fmtDate(s.checkin)} → ${fmtDate(s.checkout)} · ${s.gite}`)),
      el("div", { class: "g-meta" },
        s.party ? `${s.party} guests` : null,
        s.reservation ? el("span", { class: "g-ref" }, s.reservation) : null),
      emailLines(s.emails));
    if (g?.phone) {
      li.append(el("a", { class: "g-phone", href: `tel:${g.phone}` }, g.phone));
    }
    if (g) li.append(contactForm(g));
    return li;
}

// An email field when the guest has none (and a phone field when Vrbo gave
// none); otherwise the email, as text. Saved through the owner route.
function contactForm(g) {
  if (g.email && g.phone) return el("div", { class: "g-email" }, g.email);
  const form = el("form", { class: "g-form" });
  const fields = [];
  if (g.email) form.append(el("div", { class: "g-email" }, g.email));
  else {
    const i = el("input", { type: "email", placeholder: "Guest's email", autocomplete: "off", "aria-label": `Email for ${g.name ?? "guest"}` });
    fields.push(["email", i]);
    form.append(i);
  }
  if (!g.phone) {
    const i = el("input", { type: "tel", placeholder: "Phone, with country code", autocomplete: "off", "aria-label": `Phone for ${g.name ?? "guest"}` });
    fields.push(["phone", i]);
    form.append(i);
  }
  const btn = el("button", { type: "submit" }, "Save");
  const msg = el("span", { class: "g-msg", role: "status" });
  form.append(btn, msg);
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const body = {};
    for (const [k, i] of fields) if (i.value.trim()) body[k] = i.value.trim();
    if (!Object.keys(body).length) { msg.textContent = "Nothing to save."; return; }
    btn.disabled = true;
    msg.textContent = "Saving…";
    try {
      const { data: { session } } = await sb.auth.getSession();
      const res = await fetch(`${OWNER_API}/guests/${g.id}/contact`, {
        method: "POST",
        headers: { authorization: `Bearer ${session.access_token}`, "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      const r = await res.json().catch(() => ({}));
      if (!res.ok) { msg.textContent = r.error ?? `Not saved (${res.status}).`; btn.disabled = false; return; }
      if (r.email) g.email = r.email;
      if (r.phone) g.phone = r.phone;
      renderGuests();
    } catch (err) {
      msg.textContent = err.message;
      btn.disabled = false;
    }
  });
  return form;
}

// ---- money (O3) ----

let moneyYear = null;
const eur = (cents) => {
  const sign = cents < 0 ? "−" : "";
  const a = Math.abs(cents);
  return `${sign}€${Math.floor(a / 100).toLocaleString("en-GB")}.${String(a % 100).padStart(2, "0")}`;
};
const eurWhole = (n) => `€${n.toLocaleString("en-GB")}`;
const dayFmt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

async function loadMoney() {
  try {
    const m = await api(`/money?year=${moneyYear ?? ""}`);
    moneyYear = m.year;
    renderMoney(m);
  } catch (e) {
    say(e.message, "bad");
  }
}

function renderMoney(m) {
  $("money-year").textContent = String(m.year);
  const tbody = $("quarters");
  tbody.replaceChildren();
  const current = m.today.startsWith(String(m.year)) ? Math.floor((Number(m.today.slice(5, 7)) - 1) / 3) + 1 : 0;
  for (const q of m.quarters) {
    const empty = q.lines === 0;
    const label = `Q${q.quarter}` + (q.quarter === current ? " (so far)" : "");
    tbody.append(el("tr", { class: empty ? "empty-row" : "" },
      el("th", { scope: "row" }, label),
      el("td", {}, empty ? "—" : eur(q.lmtc)),
      el("td", { class: "declare" }, empty ? "—" : eurWhole(q.declare)),
      el("td", {}, empty ? "—" : (q.unclassified ? eur(q.unclassified) : "none")),
      el("td", { class: "net-col" }, empty ? "—" : eur(q.net))));
  }
  const list = $("gites");
  list.replaceChildren();
  for (const p of m.properties) {
    const c = p.classification;
    list.append(el("li", {},
      el("span", { class: "gite-name" }, p.name),
      el("span", { class: `badge ${c ? "classified" : "unclassified"}` },
        c ? `${c.stars}★ until ${dayFmt.format(new Date(`${c.expires_on}T00:00:00Z`))}` : "Unclassified"),
      el("span", { class: "gite-sum" }, `${eur(p.gross)} gross · ${eur(p.net)} net`)));
  }
  renderCosts(m.costs);
  renderKept(m.kept);
  const b = m.bank;
  $("bankcheck").textContent = b.lines === 0 ? "" : b.matched === b.lines
    ? `✓ All ${b.lines} Vrbo payments this year have been seen arriving in the bank.`
    : `${b.lines - b.matched} of ${b.lines} Vrbo payments (${eur(b.unmatched_net)}) not yet seen in the bank. ` +
      "Import a newer statement to check them.";
  $("bankcheck").className = `bankcheck ${b.matched === b.lines ? "ok" : "pending"}`;
}

// Earned, spent, taxed, kept; then drawn to the UK and still held in France.
// Tax owed but not yet paid is shown beside kept, not taken off it: the money
// is still in the account until the debit. Jersey tax stays in pounds.
function renderKept(k) {
  const list = $("kept");
  list.replaceChildren();
  if (!k || (k.income === 0 && k.costs === 0)) {
    list.append(el("li", { class: "empty" }, "Nothing to show until the year's bank statements are in."));
    return;
  }
  const row = (label, cents, cls = "") =>
    el("li", { class: cls }, el("span", {}, label), el("span", { class: "amt" }, eur(cents)));
  list.append(
    row("Money in", k.income),
    row("Gîte costs", -k.costs),
    row("French tax paid", -k.taxPaid),
    row("Kept", k.kept, "kept-total"),
    row("of which drawn to the UK", -k.drawn),
    row("still held in France", k.held));
  if (k.owedUnpaid) list.append(row("French tax owed, not yet paid", -k.owedUnpaid, "owed"));
  if (k.jerseyGbp) {
    list.append(el("li", {}, el("span", {}, "Jersey income tax, the gîtes' share"),
      el("span", { class: "amt" }, `−£${Math.floor(k.jerseyGbp / 100).toLocaleString("en-GB")}.${String(k.jerseyGbp % 100).padStart(2, "0")}`)));
  }
}

const KIND_LABEL = { income: "Money in", cost: "Gîte costs", tax: "Tax", personal: "Personal (family holiday)", transfer: "Between the two accounts", drawings: "Drawn to the UK" };

function renderCosts(c) {
  const list = $("kinds");
  list.replaceChildren();
  $("review").replaceChildren();
  $("review-wrap").hidden = true;
  if (!c || c.totals.length === 0) {
    list.append(el("li", { class: "empty" }, "No bank statements imported for this year."));
    return;
  }
  for (const kind of ["income", "cost", "tax", "personal", "transfer", "drawings"]) {
    const rows = c.totals.filter((t) => t.kind === kind);
    if (!rows.length) continue;
    const sum = rows.reduce((s, r) => s + r.cents, 0);
    const details = el("details", { class: "kind" },
      el("summary", {}, el("span", {}, KIND_LABEL[kind]), el("span", { class: "amt" }, eur(sum))));
    const inner = el("ul", {});
    for (const r of rows) {
      inner.append(el("li", {}, el("span", {}, `${r.label} (${r.count})`), el("span", { class: "amt" }, eur(r.cents))));
    }
    details.append(inner);
    list.append(el("li", {}, details));
  }
  if (c.review.length) {
    $("review-wrap").hidden = false;
    for (const r of c.review) {
      $("review").append(el("li", {},
        el("span", { class: "rv-date" }, fmtDate(r.date)),
        el("span", { class: "amt" }, eur(r.amount)),
        el("span", { class: "rv-desc" }, r.description),
        el("span", { class: "rv-why" }, r.reason)));
    }
  }
}

// Still to come: the confirmed stays' money by the month it should arrive,
// worked out by the bookings function (expected.ts). Net is what should reach
// the bank. A stay priced from the calendar rate, not Vrbo's booking email,
// says so; a stay with no rate for some nights says that too.
const shortDay = (d) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`));
const BASIS = {
  booking: "",
  rate: " · priced from the rate",
  partial_rate: " · priced from the rate, some nights have none",
  no_rate: " · no rate for these nights",
};

async function loadExpected() {
  try {
    renderExpected(await api("/expected"));
  } catch (e) {
    // Shown in place, not as a warning: the rest of Money still loads.
    $("expected").replaceChildren(el("li", { class: "empty" }, `Could not work this out: ${e.message}`));
  }
}

function renderExpected(x) {
  const list = $("expected");
  list.replaceChildren();
  $("expected-note").textContent = "";
  if (!x.months.length) {
    list.append(el("li", { class: "empty" }, "Nothing booked that is still to pay."));
    return;
  }
  for (const m of x.months) {
    const label = monthFmt.format(new Date(`${m.month}-01T00:00:00Z`));
    const details = el("details", { class: "kind" },
      el("summary", {}, el("span", {}, `${label} · ${m.stays} stay${m.stays === 1 ? "" : "s"}`),
        el("span", { class: "amt" }, `${eur(m.net)} net`)));
    const inner = el("ul", {});
    for (const s of x.stays) {
      for (const d of s.dues.filter((d) => d.on.slice(0, 7) === m.month)) {
        const what = d.what === "payout" ? "Vrbo pays" : d.what === "deposit" ? "deposit due" : "balance due";
        const when = d.on === x.today ? "today" : shortDay(d.on);
        inner.append(el("li", {},
          el("span", {}, `${s.name}, ${shortDay(s.checkin)}–${shortDay(s.checkout)} · ${what} ${when}${BASIS[s.basis] ?? ""}`),
          el("span", { class: "amt" }, eur(d.net))));
      }
    }
    details.append(inner);
    list.append(el("li", {}, details));
  }
  const net = x.months.reduce((t, m) => t + m.net, 0);
  const gross = x.months.reduce((t, m) => t + m.gross, 0);
  $("expected-note").textContent = `In all, ${eur(net)} net (${eur(gross)} before Vrbo's fees, at the ${x.deductionPercent}% its payouts have kept so far). ` +
    "Not counted for URSSAF until it is paid.";
}

// Every year, newest first: gross, Vrbo's fees and net, opening to each gîte.
// In euros. Vrbo paid in pounds until 2019; those years are converted at the
// owner's flat rate, and the year says how many pounds that was.
const CUR = { EUR: "€", GBP: "£" };
const amount = (cents, cur = "EUR") => {
  const sign = cents < 0 ? "−" : "";
  const a = Math.abs(cents);
  return `${sign}${CUR[cur] ?? `${cur} `}${Math.floor(a / 100).toLocaleString("en-GB")}`;
};

async function loadYears() {
  try {
    renderYears(await api("/history"));
  } catch (e) {
    say(e.message, "bad");
  }
}

function renderYears(h) {
  const list = $("years");
  list.replaceChildren();
  if (!h.years.length) {
    list.append(el("li", { class: "empty" }, "No payouts imported yet."));
    return;
  }
  const thisYear = Number(h.today.slice(0, 4));
  for (const y of h.years) {
    const label = `${y.year}${y.year === thisYear ? " (so far)" : ""}${y.converted.length ? " *" : ""}`;
    const details = el("details", { class: "kind" },
      el("summary", {}, el("span", {}, label),
        el("span", { class: "amt" }, `${amount(y.gross)} gross · ${amount(y.net)} net`)));
    const inner = el("ul", {});
    for (const p of h.properties) {
      const a = y.properties[p.slug];
      if (!a) continue;
      inner.append(el("li", {}, el("span", {}, p.name), el("span", { class: "amt" }, amount(a.gross))));
    }
    inner.append(el("li", {}, el("span", {}, "Vrbo's fees"), el("span", { class: "amt" }, amount(-y.deductions))));
    for (const c of y.converted) {
      inner.append(el("li", {}, el("span", {}, `* includes ${amount(c.gross, c.currency)} gross paid in pounds, at ${c.currency} 1 = €${c.rate}`)));
    }
    details.append(inner);
    list.append(el("li", {}, details));
  }
  // A currency with no agreed rate is shown as it was paid, never guessed.
  for (const y of h.unconverted ?? []) {
    list.append(el("li", {}, el("span", {}, `${y.year}, paid in ${y.currency}: `),
      el("span", { class: "amt" }, `${amount(y.gross, y.currency)} gross · ${amount(y.net, y.currency)} net`)));
  }
}

// Phone tabs: a tap opens a folded section (Messages, Money) as well as
// scrolling to it, and marks the tab. Money still loads only when opened.
for (const tab of document.querySelectorAll(".fd-tabs a")) {
  tab.addEventListener("click", () => {
    const target = document.querySelector(tab.getAttribute("href"));
    if (target instanceof HTMLDetailsElement) target.open = true;
    for (const t of document.querySelectorAll(".fd-tabs a")) t.removeAttribute("aria-current");
    tab.setAttribute("aria-current", "true");
  });
}

$("money").addEventListener("toggle", () => { if ($("money").open) { loadExpected(); loadYears(); loadMoney(); } });
$("money-prev").addEventListener("click", () => { moneyYear -= 1; loadMoney(); });
$("money-next").addEventListener("click", () => { moneyYear += 1; loadMoney(); });

$("prev").addEventListener("click", () => { month = shiftMonth(month, -1); loadMonth().catch((e) => say(e.message, "bad")); });
$("next").addEventListener("click", () => { month = shiftMonth(month, 1); loadMonth().catch((e) => say(e.message, "bad")); });
$("this-month").addEventListener("click", () => { month = today.slice(0, 7); loadMonth().catch((e) => say(e.message, "bad")); });

route();
