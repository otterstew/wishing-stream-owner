# The owner app's design language: the family look (v2.0; "Front desk" until v1.0)

**What it is for.** The private app where the four gîtes are run: what needs doing, who is coming, the calendar, the guests and the money. Used on the phone and the Mac, by the owner only, usually opened from Sea Glass.
**Feeling:** calm and cool, softly coloured, easy to read at a glance. The sibling of Sea Glass, Health and Money: same colours, type, panels and buttons.

## The look in six moves

1. **Four tabs, not one long page.** Today, Calendar, Guests, Money; a side menu from 900px. Each stay has a page of its own.
2. **One panel a subject**: 28px corners, no borders or shadows, on a cool grey ground.
3. **A light wash of one hue** (teal, blue, sand, violet) tells one panel from the next. It never means good or bad.
4. **One face for words and figures**, Instrument Sans with tabular figures.
5. **Teal is the one accent**: the primary action, the current tab, links. Amber means "look", red only overdue.
6. **The calendar is where colour carries meaning**: teal a Vrbo guest, blue a direct booking, an orange outline a hold, hatching a block, an orange dot out and in on the same day.

## Tokens

At the top of `styles.css`, light and dark on one line each with `light-dark()`. The values are Health's (`otterstew/health`, `design/sunrise.css` v2.0); change them together. The calendar adds `--stay`, `--direct`, `--hold` and `--lane`. `colours.js` sets light or dark from Sea Glass's Colours choice.

## Components (prefix `w-`)

| Need | Class |
|---|---|
| Screen title | `.w-head` |
| Panel, its heading | `.w-panel` (`data-wash`, `data-tone="warn"`), `.w-ph` |
| Folded panel; "3 more"; a figure that opens | `.w-fold`; `.w-more`; `.w-kind` |
| Row, date block, tick box | `.w-row` (`.main`, `.end`), `.w-date`, `.w-tick` |
| Item with actions | `.w-item`, `.w-item-top`, `.w-acts`, `.w-draft` |
| Buttons | `.w-btn` (`primary`, `quiet`, `wide`), `.w-icbtn` |
| Figures | `.w-hero`, `.w-figs`, `.w-bar`, `.w-sum` |
| Calendar | `.w-cal`, `.w-lane`, `.w-stay` (`direct`, `hold`, `block`), `.w-turn` |
| Next message on a stay | `.w-go`, pinned above the tabs on the phone |
| Toast with Undo | `.w-toast` |

## Rules

- **Names stay off Today and the Calendar.** They show gîtes and dates only, so either is safe on show. Names are on Guests and on a stay's page. A stay's address holds the gîte and date, never the guest.
- **Money is covered** until "Show the money" is tapped, then stays shown until the page is closed or signed out.
- A stay is drawn from the middle of its first day to the middle of its last, so two stays never merge and a turnover meets at its dot.
- The Vrbo calendar check shows only when a feed is failing.
- No browser `prompt`, `alert` or `confirm`: they are refused inside Sea Glass.
- No inline styles or scripts: the page's CSP refuses them.
- British English, sentence case, plain verbs. "5 to 12 June"; the year only when it is not this one.
- No guest names, contacts or figures in this repository: it is public. The preview's are invented.

## Before calling it done

- [ ] `node tests/preview/shoot.mjs /tmp/ws-look` finds nothing to fix: it looks at every screen on the phone and the Mac, light and dark (contrast 4.5:1, 44px taps, no sideways scroll), and tries the taps that save something.
- [ ] `deno run --no-config tests/calendar_test.js` passes.

Inside Sea Glass (31 Dec 2026): its bar says this app's name and has the Close, so in the frame (`in-frame`) the app leaves out its own name and links home, and its tabs are the only menu. Opened on its own it looks as it always has.

## Decisions

- 9 Dec 2026: "Front desk" chosen (forest green, Figtree, Martian Mono), one page in the order arrivals, messages, calendar, money.
- 30 Dec 2026: all the apps become one family; softer, lightly tinted panels; these four tabs and the calendar approved from a mock-up. This replaces Front desk.

## Changelog

- v2.0 — 31 Dec 2026 — the family look: four tabs, a page per stay, the calendar with days running down on the phone and across on the Mac.
- v1.0 — 9 Dec 2026 — Front desk.
