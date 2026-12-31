// The preview's stand-in for the sign-in and the server: four gîtes in an invented June 2027. Every guest, booking and
// figure here is made up. Saves change this copy only and are forgotten on reload.
{
  const Real = Date, start = Real.now(), base = Real.parse("2027-06-04T09:20:00Z"), now = () => base + Real.now() - start;
  globalThis.Date = class extends Real { constructor(...a) { a.length ? super(...a) : super(now()); } static now() { return now(); } };
  const q = new URLSearchParams(location.search).get("state"); // ?state=empty | broken, for the checks
  const today = "2027-06-04", names = { "le-petit-renard": "Le Petit Renard", "les-hiboux": "Les Hiboux", "the-farmhouse": "The Farmhouse", "the-red-squirrel": "The Red Squirrel" };
  const properties = Object.entries(names).map(([slug, name]) => ({ slug, name }));
  const [R, H, F, Q] = Object.keys(names), add = (d, n) => new Real(Real.parse(d + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);
  const stay = (property, checkin, checkout, name, o = {}) => ({ property, checkin, checkout, status: "confirmed", channel: "vrbo", name, party: 4, phone: "+44 7700 900" + String(100 + (name?.length ?? 0) * 7), email: null, ...o });
  const all = q === "empty" ? [] : [
    stay(R, "2027-05-22", "2027-05-29", "Harriet Lowe", { party: 2 }), stay(R, "2027-05-29", "2027-06-05", "Tomasz Zielinski", { email: "tomasz@example.com" }),
    stay(R, "2027-06-05", "2027-06-12", "Oona Marchetti-Fairweather", { party: 5, phone: "+447700900123", stays: 2 }), stay(R, "2027-06-19", "2027-06-26", "Priya Nair", { channel: "direct", adults: 2, children: 2, email: "priya@example.com" }),
    stay(H, "2027-06-03", "2027-06-10", "Lars Eklund", { party: 2, phone: "+46701234567", email: "lars@example.com" }), stay(H, "2027-06-14", "2027-06-17", "Beth Coyle", { status: "tentative", channel: "direct", adults: 2, children: 0, hold: "2027-06-06" }), stay(H, "2027-06-26", "2027-07-03", "Anouk de Vries"),
    stay(F, "2027-05-28", "2027-06-06", null, { status: "blocked" }), stay(F, "2027-06-12", "2027-06-19", "Marcus Bell", { party: 8 }), stay(F, "2027-06-19", "2027-06-26", "Ines Carvalho", { party: 6, email: "ines@example.com" }),
    stay(Q, "2027-06-05", "2027-06-12", "Dev Okafor", { channel: "direct", adults: 2, children: 1, email: "dev@example.com", phone: "+447700900456" }), stay(Q, "2027-06-20", "2027-06-27", "Greta Lindqvist"),
    ...["2027-07-03", "2027-07-10", "2027-07-24", "2027-07-31", "2027-08-07"].flatMap((d, i) => [stay(R, d, add(d, 7), ["Sam Whitlock", "Chloe Baptiste", "Noah Brandt", "Freya Lund", "Ali Rahman"][i]), stay(F, d, add(d, 7), ["Ruth Adeyemi", "Pieter Smit", "Maeve Quinn", "Jonas Weber", "Clara Rossi"][i])]),
    stay(H, "2026-08-08", "2026-08-15", "Ewan Fraser"), stay(Q, "2026-09-05", "2026-09-12", "Sofia Mendes", { email: "sofia@example.com" }),
  ].map((s, i) => ({ ...s, id: `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`, ref: s.channel === "direct" ? `WS-27${10 + i}` : `HA-${1000 + i * 37}` }));
  const at = (d, h = "10:00") => `${d}T${h}:00Z`, live = (s) => s.status === "confirmed";
  const sent = (s) => (s.checkin < "2026-12-01" || !s.email ? [] : [["booking_welcome", "Thank-you for booking", "2027-03-02"], s.checkin < "2027-06-15" && ["welcome_email", "Welcome email", "2027-05-29"]].filter(Boolean).map(([key, label, d]) => ({ key, label, at: at(d), status: "sent" })));
  const task = (id, kind, label, due_on, i, auto = false) => all[i] && ({ id: `t${id}`, kind, label, due_on, s: all[i], sends_itself: auto, status: "open" });
  const tasks = [task(1, "arrival_check", "WhatsApp to check everything is okay", "2027-06-04", 4), task(2, "welcome_message", "Day-before email", "2027-06-04", 2), task(3, "notify_caretaker", "Confirm the turnover with the caretaker", "2027-06-05", 2),
    task(4, "welcome_message", "Day-before email", "2027-06-04", 10, true), task(5, "arrival_check", "WhatsApp to check everything is okay", "2027-06-06", 10), task(6, "goodbye_message", "Checkout reminder email", "2027-06-11", 10, true),
    task(7, "booking_welcome", "Thank-you email, once the deposit is in the bank", "2027-06-03", 3), task(8, "review_request", "Ask for a review", "2027-06-14", 2), task(9, "arrival_check", "WhatsApp to check everything is okay", "2027-06-13", 8)].filter(Boolean);
  const enquiries = q === "empty" ? [] : [
    { id: "e1", source: "site", status: "new", checkin: "2027-07-10", checkout: "2027-07-17", adults: 2, children: 2, received_at: at("2027-06-04", "06:10"), gite: null, guest: "Imogen Hartley", emails: [] },
    { id: "e2", source: "email", status: "responded", checkin: "2027-09-04", checkout: "2027-09-11", adults: 4, children: 0, quoted_price: "1140.00", received_at: at("2027-06-01"), responded_at: at("2027-06-01", "14:00"), gite: "The Farmhouse", guest: "Hugo Laurent", emails: [{ key: "enquiry_reply", label: "Reply with the price", at: at("2027-06-01", "14:00"), status: "sent" }] },
    { id: "e3", source: "whatsapp", status: "lost", checkin: "2027-08-14", checkout: "2027-08-21", adults: 2, children: 1, lost_reason: "Found somewhere nearer the coast", received_at: at("2027-05-10"), responded_at: at("2027-05-10", "19:00"), gite: "Les Hiboux", guest: "Kit Marlow", emails: [] }];
  const gaps = q === "empty" ? [] : [{ property: R, gite: names[R], from: "2027-06-12", to: "2027-06-15", nights: 3, vrbo: { kind: "lower", arrival: "2027-06-12", from_min: 7, to_min: 3 }, vrbo_done_at: null }, { property: F, gite: names[F], from: "2027-07-17", to: "2027-07-19", nights: 2, vrbo: { kind: "too_short" }, vrbo_done_at: null }, { property: H, gite: names[H], from: "2027-06-17", to: "2027-06-22", nights: 5, vrbo: { kind: "fine" }, vrbo_done_at: null }];
  const month = (m, net, stays) => ({ month: m, net, gross: Math.round(net / 0.92), stays });
  const shares = { [R]: 560000, [H]: 490000, [F]: 410000, [Q]: 380000 };
  const money = (year) => {
    const k = q === "empty" ? 0 : year === 2027 ? 1 : 2.6, c = (n) => Math.round(n * k);
    return { year, today, kept: k ? { income: c(1590000), costs: c(512340), taxPaid: c(96400), kept: c(981260), drawn: c(600000), held: c(381260), owedUnpaid: c(41200), jerseyGbp: c(58800) } : null,
      costs: k ? { totals: [{ kind: "income", label: "Vrbo", count: 21, cents: c(1490000) }, { kind: "income", label: "Direct guests", count: 3, cents: c(100000) }, { kind: "cost", label: "Cleaning", count: 18, cents: -c(214000) }, { kind: "cost", label: "Electricity", count: 5, cents: -c(188340) }, { kind: "cost", label: "Repairs", count: 4, cents: -c(110000) }, { kind: "tax", label: "Social charges", count: 1, cents: -c(96400) }, { kind: "drawings", label: "To the UK account", count: 2, cents: -c(600000) }],
        review: year === 2027 ? [{ date: "2027-05-18", amount: -8640, description: "CARTE BRICOLAGE EXEMPLE 17/05", reason: "Bought during a family stay" }, { date: "2027-05-27", amount: -25000, description: "VIR M EXEMPLE", reason: "Payee not seen before" }] : [] } : null,
      quarters: [1, 2, 3, 4].map((n) => { const g = year === 2027 ? [420000, 1360000, 0, 0][n - 1] : [300000, 1250000, 2700000, 534000][n - 1]; const on = q !== "empty" && g; return { quarter: n, from: `${year}-${String(n * 3 - 2).padStart(2, "0")}-01`, lmtc: on ? g + 37 : 0, unclassified: on && n === 2 ? 60000 : 0, net: on ? Math.round(g * 0.92) : 0, lines: on ? 7 : 0, declare: on ? g / 100 : 0 }; }),
      properties: properties.map((p) => ({ ...p, gross: c(shares[p.slug]), net: c(shares[p.slug] * 0.92), classification: p.slug === Q ? null : { stars: 3, expires_on: "2030-04-11" } })),
      bank: k ? { lines: 24, matched: year === 2027 ? 23 : 24, unmatched_net: 64400 } : { lines: 0, matched: 0, unmatched_net: 0 } };
  };
  const draft = (s, what) => ({ subject: what, body: `Hi ${s.name.split(" ")[0]},\n\nThis is a made-up draft for the preview: ${what.toLowerCase()} for ${names[s.property] ?? "your stay"}.\n\nThe door code is [door code].\n\nBest wishes,\nStewart`, channel: "email" });
  const card = (s) => ({ id: s.id, name: s.name, email: s.email, phone: s.phone.replace(/ /g, "") });
  const api = (path, body) => {
    const u = new URL(path, "https://x"), p = u.pathname, g = (k) => u.searchParams.get(k), id = p.split("/")[2];
    if (q === "broken" && !/^\/bookings/.test(p)) return { error: "The server said 500." };
    if (body) {
      if (p.startsWith("/tasks/")) { const t = tasks.find((t) => t.id === id); if (p.endsWith("/send")) { t.status = "done"; return { ok: true, to: "guest" }; } t.status = body.status; return { ok: true }; }
      if (p.startsWith("/guests/")) { const s = all.find((s) => s.id === id); if (body.email && !/@.+\./.test(body.email)) return { error: "That is not an email address." }; Object.assign(s, body); return { ok: true, email: body.email ?? null, phone: body.phone ?? null }; }
      if (p.startsWith("/enquiries/")) { const e = enquiries.find((e) => e.id === id); Object.assign(e, body); if (body.status === "responded") e.responded_at = new Date().toISOString(); return { ok: true }; }
      if (p === "/gaps/vrbo") { gaps.find((x) => x.property === body.property && x.from === body.from).vrbo_done_at = body.done ? new Date().toISOString() : null; return { ok: true }; }
    }
    if (p.endsWith("/draft")) { const t = tasks.find((t) => t.id === id), e = enquiries.find((e) => e.id === id); return t ? draft(t.s, t.label) : e ? { ...draft({ name: e.guest }, "Your stay with us"), email: null, quotedPrice: 1140 } : { ...draft(all.find((s) => s.id === id), "Your booking is confirmed"), email: "priya@example.com", note: "The contract is under the message." }; }
    if (p === "/bookings") {
      const stays = all.filter((s) => s.checkin < (g("from") > "2027-07-01" || g("to") > "2027-06-04" ? g("to") : "2027-06-19") && s.checkout > (g("from") < "2027-01-01" && g("to") < "2027-01-20" ? "2027-06-03" : g("from")));
      const list = stays.length || !g("from").startsWith("2026-12") && !g("from").startsWith("2027-01") ? stays : [];
      return { today, properties, stays: list.map(({ property, checkin, checkout, status, channel }) => ({ property, checkin, checkout, status, channel })), turnovers: list.filter((s) => live(s) && all.some((o) => live(o) && o.property === s.property && o.checkout === s.checkin)).map((s) => ({ property: s.property, date: s.checkin })) };
    }
    if (p === "/new-bookings") return { days: 14, bookings: [all[6], all[8], all[11]].filter(Boolean).map((s, i) => ({ property: s.property, checkin: s.checkin, checkout: s.checkout, nights: 7, channel: s.channel, cancelled: i === 2, booked: at(add("2027-06-03", -3 * i), "14:20") })) };
    if (p === "/feeds") return { feeds: properties.map((x) => ({ property: x.slug, name: x.name, channel: "vrbo", active: true, last_success_at: at(q === "stale" && x.slug === F ? "2027-06-01" : today, "09:00"), last_status: q === "stale" && x.slug === F ? "http_503" : "ok", last_error: q === "stale" && x.slug === F ? "Vrbo answered 503." : null })) };
    if (p === "/tasks") return { today, tasks: tasks.filter((t) => t.status === "open").sort((a, b) => a.due_on.localeCompare(b.due_on)).map(({ s, status, ...t }) => ({ ...t, gite: names[s.property], property: s.property, checkin: s.checkin, checkout: s.checkout, channel: s.channel, guest: card(s), same_day_arrival: s === all[2], turnover_by: "you" })) };
    if (p === "/guests") return { today, stays: all.filter(live).sort((a, b) => a.checkin.localeCompare(b.checkin)).map((s) => ({ checkin: s.checkin, checkout: s.checkout, party: s.party, reservation: s.ref, gite: names[s.property], channel: s.channel, guest: { ...card(s), stays: s.stays ?? 1 }, emails: sent(s) })) };
    if (p === "/pipeline") return { today, enquiries, gaps, direct: all.filter((s) => s.channel === "direct").map((s) => ({ id: s.id, checkin: s.checkin, checkout: s.checkout, status: s.status, reservation: s.ref, hold_expires_on: s.hold ?? null, adults: s.adults, children: s.children, gite: names[s.property], guest: s.name, money: s.hold ? undefined : { paid: 48000, last_paid_on: "2027-03-01", total: 96000, balance: s === all[3] ? 48000 : 0, balance_due: "2027-06-05" }, emails: sent(s) })) };
    if (p === "/money") return money(Number(g("year")) || 2027);
    if (p === "/expected") return { today, deductionPercent: 8, months: q === "empty" ? [] : [month("2027-06", 412000, 6), month("2027-07", 538000, 6), month("2027-08", 241000, 4)], stays: all.filter((s) => live(s) && s.checkin >= today).map((s) => ({ name: names[s.property], checkin: s.checkin, checkout: s.checkout, basis: s.party === 8 ? "rate" : "booking", dues: [{ on: add(s.checkin, 1), net: 68700, gross: 74700, what: s.channel === "direct" ? "balance" : "payout" }] })) };
    if (p === "/history") return { today, properties, unconverted: [], years: q === "empty" ? [] : [[2027, 1840000], [2026, 4784000], [2025, 4310000], [2019, 2204000]].map(([year, gross]) => ({ year, gross, net: Math.round(gross * 0.92), deductions: Math.round(gross * 0.08), properties: Object.fromEntries(Object.entries(shares).map(([k, v]) => [k, { gross: Math.round(v * gross / 1840000) }])), converted: year === 2019 ? [{ currency: "GBP", gross: 310000, rate: "1.10" }] : [] })) };
    return { error: `The preview has no ${p}.` };
  };
  const session = { access_token: "preview" };
  window.supabase = { createClient: () => ({ auth: { getSession: async () => ({ data: { session } }), signOut: async () => ({}), onAuthStateChange() {}, mfa: { getAuthenticatorAssuranceLevel: async () => ({ data: { currentLevel: "aal2" } }), listFactors: async () => ({ data: { totp: [] } }) } } }) };
  window.fetch = async (url, o = {}) => {
    const r = api(String(url).split("/bookings/owner")[1], o.body ? JSON.parse(o.body) : null);
    return { ok: !r.error, status: r.error ? 500 : 200, json: async () => structuredClone(r) };
  };
}
