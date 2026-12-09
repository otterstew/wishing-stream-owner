# Front desk — the owner page's design language

**What it is for.** The private page where the four gîtes are run: who arrives
this week, which messages are due, the calendar, then the money. Used on the
phone and on the Mac, by the owner only (no manager or cleaner access for now).

**The feeling.** A calm business dashboard: a quiet grey-green ground, white
panels, clear figures. Nothing decorative.

## The look in six rules

1. **Grey-green ground, white panels, no borders.** Panels sit on the ground;
   hairlines only between rows inside a panel.
2. **Two faces with two jobs.** Figtree for words. Martian Mono for anything
   you would check against a statement: dates in lists, money, references,
   day numbers.
3. **One green.** Forest (`--accent`), from the public site's palette, marks
   the one primary action, today, links and guest stays. Nothing else is green
   except "OK" signals.
4. **Amber means "look".** Turnovers, missing emails, things waiting on you.
   Red only for overdue or failing.
5. **Stays never merge.** Back-to-back stays alternate between two greens
   (`--stay`, `--stay-2`) with a 2px gap. Owner blocks are hatched, holds are
   dashed outlines, direct bookings carry an amber underline.
6. **Phone first, Mac in two columns.** Phone: one column, bottom tabs to the
   four home sections. Mac (≥900px): arrivals beside messages, calendar and
   money across the page, the rest in pairs. No tabs on the Mac.

## Tokens

Light (dark in brackets). Contrast is against `--surface` unless noted.

| Token | Light | Dark | Use | Contrast |
|---|---|---|---|---|
| `--bg` | #eceeea | #0f1210 | ground | |
| `--surface` | #ffffff | #181c19 | panels | |
| `--surface-2` | #e5e9e3 | #222823 | icon buttons, weekend columns, segments | |
| `--line` | #e1e5df | #272e29 | row hairlines (decoration) | |
| `--edge` | #7d857a | #6f7a71 | field edges, tick boxes | 3.6:1 (UI) |
| `--ink` | #161a15 | #e8ece8 | text | 17.6:1 |
| `--ink-2` | #465045 | #aab4ab | secondary text | 8.2:1 |
| `--ink-3` | #586257 | #8f9a90 | faint text, labels | 6.4:1; 5.5:1 on `--bg` |
| `--accent` | #2d5d3a | #7fc392 | primary button, today, stays | 7.7:1 |
| `--accent-text` | #2d5d3a | #8ccb9d | links, quiet buttons | 7.7:1 |
| `--accent-tint` | #e0ebe2 | #1d3022 | secondary buttons, tags | accent text 6.6:1 |
| `--ok` / tint | #1f6b3d / #dcefe2 | #6cc98e / #173323 | OK, classified | ≥4.5:1 on tint |
| `--warn` / tint | #7d5200 / #f3e6cc | #e2b162 / #3a2e17 | turnovers, missing, waiting | ≥4.5:1 on tint |
| `--fail` / tint | #a5332a / #f7e0dd | #f08a80 / #3a1f1d | overdue, failing | ≥4.5:1 on tint |
| `--stay` | #2d5d3a | #5fa875 | guest stay bar | label 7.7:1 |
| `--stay-2` | #4f7d5a | #3d7a50 | the next stay along | label ≥4.5:1 |
| `--block` | #b9c1b6 | #3a433c | owner block hatching | |

Type: `--font-words` Figtree 400–700, `--font-figures` Martian Mono 400–600
(both Google Fonts). Scale `--t-xs` 12, `--t-sm` 13.5, `--t-md` 15, `--t-lg` 17,
`--t-xl` 20, `--t-2xl` 26, `--t-hero` 34 (px). Space in 4px steps (`--s1` 4 …
`--s12` 48). Radii `--r-xs` 4, `--r-sm` 6, `--r-md` 10, `--r-lg` 14.

## Components

`design/frontdesk.css` holds the tokens and the `fd-` components; the page's
`styles.css` starts with that block, then styles the page's own ids and classes
from the same tokens.

| Need | Class | Notes |
|---|---|---|
| App bar + Notes mark | `.fd-appbar`, `.fd-home` | The mark links to Notes (family thread). |
| Panel | `.fd-panel` (page: `.card`) | White, `--r-md`, no border. |
| Row | `.fd-row` | Hairline between rows, none above the first. |
| Day heading | `.fd-day` | "Mon 10 Aug" in lists. |
| Big figure | `.fd-figure` | Martian Mono, for one number per panel. |
| Status tag | `.fd-tag` (`-ok/-warn/-fail/-accent`) | Squared corners, never pills. |
| Buttons | `.fd-btn-primary/-secondary/-quiet/-danger`, `.fd-btn-sm` | One primary per view. 44px tall (36px small, inside rows). Page: plain `button` = secondary, `.link` = quiet. |
| Icon button | `.fd-iconbtn` | 44×44, with an `aria-label`. |
| Fields | `.fd-field`, `.fd-select`, `.fd-textarea`, `.fd-fieldset`, `.fd-help`, `.fd-error` | 1.5px `--edge` border, green ring on focus, `aria-invalid` turns it red. |
| Tick box | `.fd-check` | 44px row. |
| Segmented choice | `.fd-seg` | `aria-pressed` on the chosen one. |
| Table | `.fd-table`, `.n` for figures | Right-aligned figures in Martian Mono. |
| Notice | `.fd-notice[data-tone]` | Tinted, no border. |
| Toast | `.fd-toast` | Above the phone tabs. |
| Empty | `.fd-empty` | One plain sentence. |
| Loading | `.fd-skel` | Shimmer, off with reduced motion. |
| Sheet | `.fd-scrim` + `.fd-sheet` | Bottom sheet on the phone, side panel on the Mac. |
| Phone tabs | `.fd-tabs`, `.fd-tab` | Arrivals, Messages, Calendar, Money; Phosphor regular icons inline; `aria-current` on the chosen one; hidden ≥900px. |

Not used, so not built: radio buttons, toggles, chips. There is no add button:
bookings come from Vrbo and quotes from Claude.

Accessibility: every control is reachable by keyboard and shows a 2px green
focus ring; tap targets are 44px; folded sections are `<details>` with the
heading in the summary; the calendar bars carry a full `aria-label`.

## Layout

Phone first, 16px gutter, no sideways scroll except inside the calendar, which
starts a week before today. Home order (owner's brief, 9 Dec 2026): this week's
arrivals, messages to send, the calendar, money; then new bookings, enquiries
and holds, guests, Vrbo feeds. Money and the panels that name guests stay
folded until opened, so a glance over the shoulder shows neither.

## Words

British English, sentence case, plain verbs. Dates: "Mon 10 Aug" in lists,
"7 Dec 2026" in full; the year only when it is not this year. Money in euros
with cents in tables, whole euros where URSSAF wants them.

## Never

- Otter's greige, typewriter type or serif headings (retired here 9 Dec 2026).
- The generic Claude look: cream and terracotta, Inter/Fraunces/Plex, uppercase
  mono eyebrows, borders round every card, rows of pills.
- Guest names, contacts or money in this repo, its screenshots or the specimen:
  the repo is public. Specimen content is invented.

## Before calling it done

- [ ] Light and dark, at 390px and 1280px.
- [ ] Contrast ≥4.5:1 for text, ≥3:1 for edges and icons.
- [ ] Figtree and Martian Mono load (the CSP allows only Google Fonts).
- [ ] One primary action per view.
- [ ] Every value in app CSS is a token.
- [ ] No sideways scroll outside the calendar.

## The family thread (shared by every app, agreed 9 Dec 2026)

Each of Stewart's apps has its own colours, faces and one big idea; these rules are the same in all of them, so moving between apps feels familiar:

1. One face for words and tabular figures for numbers; one accent for the one primary action, the current place and focus; ok, warn and fail as the only other colours.
2. Flat panels on a tinted ground: no borders round cards, no shadows on panels, hairlines only between rows. Light and dark both designed, every text pair 4.5:1.
3. Phone first: 16px gutter, 44px taps, no sideways scroll; bottom tabs (four or five), the add button bottom-right above them, one primary action per view.
4. Token names are the same everywhere, values are each app's own: `--bg`, `--surface`, `--surface-2`, `--ink`, `--ink-2`, `--ink-3`, `--accent`, `--on-accent`, `--ok`, `--warn`, `--fail`, `--font-words`, `--font-figures`, `--font-display`. Apps written before this keep their names until they are next restyled.
5. Phosphor icon shapes in every app, at the app's own weight (inline SVG where the app must work offline).
6. Dates: `7 Dec` in lists, `7 Dec 2026` in full, day first; stored `YYYY-MM-DD`.
7. A small "Notes" mark top-left in every app other than Open Brain, going back to openbrain.thewishingstream.com.
8. Home-screen icons on one grid: a rounded square in the app's ground colour with one glyph in its accent.
9. Words: British English, sentence case, plain verbs, no exclamation marks; empty states say what will appear and how.
10. Never: cream with terracotta, the generic Claude faces, pills, spaced capitals, coloured stripes down a card, or another app's accent.

Hues in use, so no two apps share one: Notes teal (with gold tags), AI Desk cyan, Money bottle green, Health rose, Trips marine blue. Planned: Drive mode amber, the study apps violet, the Wishing Stream owner page from the public site's palette.

Here: Phosphor regular, inline SVG (the CSP allows no icon font). Lists show "Mon 10 Aug" (weekday added, as stays are planned by day). The home-screen icon is not redone yet.

## Decisions

- 9 Dec 2026: brief — phone and Mac, owner only, "a calm business dashboard",
  home order arrivals → messages → calendars → money.
- 9 Dec 2026: three directions shown (A Guest book: the public site's look;
  B Front desk; C Evening: dark forest and gold). Owner chose **B**. A was too
  close to the public site for a working page; C turned down with it.
- Back-to-back stays alternate two greens (found in the review: one green
  merged adjacent stays into one bar).

## Changelog

- v1.0 — 9 Dec 2026 — created; page restyled from Otter (blossom).
