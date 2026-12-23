# A-21 "Mein Arbeitsweg" up front (the commute, one tap from the map)

[← Requirements](./README.md) · [Process](../PROZESS.md)
· status: see [Overview](./README.md#overview)

**User story:** As someone opening the page for the first time, I want to see
without searching that it can check my own way to work, so that I get an
answer to "betrifft mich das?" and not only to "wo wird gebaut?".

**Refined on:** 2026-12-23
**Constrained by:** [A-1](./A-1-mein-arbeitsweg.md),
[A-14](./A-14-vollbild-karte.md),
[ADR-008](../adr/ADR-008-arbeitsweg-speicherung.md)
**Belongs with:** [A-22](./A-22-in-meiner-naehe.md), which adds the second
button to the row defined here

## Which kind of change this is

A critical review of the app (2026-12-23) found that the commute, the feature
that answers the tagline, sits in the ☰ menu between language and colour
scheme. Moving it revises a decision made one day earlier (A-1/E7).

A-1 is 🏁 done, so by [step 7a](../PROZESS.md#7a-amending-an-already-refined-requirement)
this gets **its own number**. It is not an "E7 revised" block either: that form
is for a decision that implementation *disproved*. E7 works as specified; the
review weighs it differently. A-1 is not rewritten, and
[Superseded decisions](#superseded-decisions) is the cross-reference.

It is **two requirements, not one**. This one moves an existing feature and
changes no data flow. A-22 adds the first location request, reverses a promise
in the privacy notice and needs an ADR. Either can be judged, built or dropped
without the other.

## Touchpoints in the code

| What | Where | Today |
|---|---|---|
| Setup form, saved route, routing credit | `index.html`, `<section class="route-section">` inside `<dialog id="menu">` | first section of the menu |
| Logic of that section | `src/ui/route.js` | `submit()` and `#route-show` call `el('menu').close()`; `syncRouteSection()` hangs on a click on `#menu-btn` |
| Opening, backdrop click, focus return | `src/ui/menu.js`, `wireMenu()` | written for the one dialog |
| Showing, hiding, deleting | `showRoute()`, `hideRoute()`, `wireRoute({…})` in `src/app.js` | complete, reused unchanged |
| Result line | `#route-row`, `renderRouteSummary()` | unchanged |
| What the chrome covers | `measure()`, `chromeInsets()` in `src/ui/panel.js` | knows search bar, sheet and credits |
| Below the search bar on a phone | `.leaflet-top` and `.update-banner` in `src/shell.css` | both sit at `--searchbar-bottom`, where the new row goes |
| Desktop, top left of the map | `.panel-open` | there only while the panel is collapsed |
| Tests | four places in `scripts/browser/tests.mjs` open the route through `#menu-btn` | have to follow |
| Texts | `datenschutz.html` says "im Menü" four times about the commute; `README.md` "Open the ☰ menu" | have to follow |

Missing: a visible entry point, and a dialog of its own.

## Tension with non-goals — and resolution

- **A fresh decision is revised.** A-1/E7 put setup into the menu, decided by
  the idea's originator on 2026-12-22. She decided again on 2026-12-23, with
  the three variants below as pictures. What E7 got right stays: the result
  belongs in the panel head.
- **Space on a phone.** The collapsed head is 122 px high, and 200 px with a
  route shown (414 px wide). An invitation there makes it 180 px for every
  visitor, on every visit. The row therefore floats on the map and the head
  does not grow (E1).
- **Space on desktop.** The filters already fill half the side panel, a review
  finding of its own that this must not make worse. The row stands beside the
  panel, not in it (E1).
- **Nothing new is stored.** An invitation that can be dismissed would have to
  remember that. The row is a control and not a notice, so there is nothing to
  dismiss (A-14/E10 holds).

## Solution space

Mock-ups at 414 and 1280 px over the live page, with the committed snapshot
(124 sites). Head heights are measured.

| Variant | Commute | Location (A-22) | Collapsed head, first visit | Verdict |
|---|---|---|---|---|
| **A — two labelled buttons on the map** | button | button | 122 px, unchanged | **chosen** |
| B — invitation in the panel head | line where the result later appears | icon under the zoom control | 180 px; on desktop the filters move down 58 px | costs everyone space, the location is an unlabelled icon |
| C — search bar and list | line above the filters | icon in the search bar | 122 px | on a phone the commute is invisible until the sheet is opened: the finding again, one level down |

## Decisions (with rationale)

**E1 — A row of labelled buttons on the map.** *Decided by the idea's
originator, 2026-12-23.* "In meiner Nähe" (A-22) and "Mein Arbeitsweg" stand
below the search bar on a phone and next to the panel on desktop. Both answer
the same question, so they stand together. A word is understood by someone who
has never seen the feature; an icon is not.
*Cost:* on a phone a strip of about 48 px at the top of the map.

**E2 — Setup gets a dialog of its own and leaves the ☰ menu.** *Decided by the
idea's originator, 2026-12-23.* Whoever taps "Mein Arbeitsweg" lands on
exactly that. The whole section moves, with the routing credit that the FOSSGIS
terms ask for. The menu keeps settings, background and links, which is what
A-14/E6 made it for. There is no second entry in the menu.
*Discarded:* the button opens the menu at the section. Less work, but the
visitor stands between language, colour scheme and links.

**E3 — What a tap does follows the state, and the button's name says it.**

| State | Look | A tap | Accessible name |
|---|---|---|---|
| no route saved | plain | opens the dialog with the form | "Mein Arbeitsweg einrichten" |
| saved, not shown | plain | shows the route at once, no dialog | "Mein Arbeitsweg anzeigen" |
| shown | filled | opens the dialog with the saved route | "Mein Arbeitsweg ändern oder ausblenden" |

The visible label is "Mein Arbeitsweg" in every state, and each name starts
with it (WCAG 2.5.3). The pattern is the sheet handle's, whose name says what
the next press does (A-14/E2). There is no `aria-pressed`: the button is not a
toggle, and a filled one opens a dialog.
*Discarded:* a pure on/off switch, because changing and deleting would lose
their way in; always opening the dialog, because coming back from a radius
search would then take two taps for the most common wish.

**E4 — The dialog says what the feature is for.** One line under the title:
"Zeigt bei jedem Öffnen sofort, ob auf deinem Weg gebaut wird. Gespeichert wird
der Weg nur auf deinem Gerät." It says *gespeichert* on purpose: the addresses
do go to Nominatim and FOSSGIS once. With a route shown, the dialog also offers
"Weg ausblenden", which does what the × in the head line does.

**E5 — A returning visitor sees the answer first, as today.** A saved route is
shown at start, with its head line, fit and preset filter (A-1/E7, E10, E12).
The button is filled. Nothing else changes for them.

**E6 — The row never covers a control and is never focusable while covered.**
- *Under 400 px* the German row (335 px) would lie on the zoom control, so
  that control moves below the row.
- *Under 360 px* the buttons use a compact size (299 px) and fit at 320 px.
- *Landscape phones* (at most 499 px high): the row stands beside the search
  bar, which gives up the width. Below 740 px of width it uses the compact
  size. The strip of map there is only about 150 px high and loses nothing.
- *The full sheet covers the row.* It is then `visibility: hidden`, so focus
  cannot land behind the sheet (WCAG 2.4.11).
- *Desktop with the panel collapsed:* "Liste anzeigen" and the row share one
  line, laid out by one flex container and not by fixed widths.
- *The update banner* sits below the row on every layout.

**E7 — Closing the dialog cancels a request that is still running.** Today a
route that arrives late is shown even if the visitor has moved on. With "In
meiner Nähe" next to it that becomes likely: the late route would replace the
radius just asked for. It is #51's reasoning applied to the route.

**E8 — One release with A-22, this one first.** Both change the shell and
`datenschutz.html`; one `CACHE_SHELL` bump means one update banner. If A-22 is
dropped or waits, the row holds one button and everything here stands.

### Superseded decisions

| Decision | Was | Now |
|---|---|---|
| A-1/E7, "Setup" | a section in the ☰ menu | its own dialog, opened from the row (E1, E2) |
| A-1/E7, "the menu brings it back" | ☰, then "Weg anzeigen" | one tap on the button (E3) |
| A-14/E6 (in part) | A-1 added the commute to the menu | settings, background and links only |

**Untouched:** A-1/E1–E6 (routing, fallback, one profile, buffers, storage, no
public transit); A-1/E7's *result* line with its × ; E8 and ADR-008 (key,
schema, written only by "Weg anzeigen", removed by "Weg löschen"); E9 (route,
search and district replace each other); E10 (one-time filter preset);
E11–E16. A-11 (a selection never moves the camera). A-14/E1–E5 and E7–E15.

## Scope / Non-scope

- **In:** the row and its layout rules, the "Mein Arbeitsweg" button, the
  dialog, the moved section, the cancel-on-close rule, DE/EN strings, the
  wording "im Menü" in `datenschutz.html` and `README.md`, tests.
- **Out:** the "In meiner Nähe" button (A-22); routing, corridor and storage;
  several saved routes; an onboarding tour or a dismissible hint; the height
  of the filters on desktop (a separate review finding).

## Specification

### Layout

```
Phone, collapsed                     Desktop
┌──────────────────────────────┐     ┌───────────┐ (◎ In meiner Nähe) (⤳ Mein Arbeitsweg)   [+]
│ ☰  Adresse in Karlsruhe …  🔍 │     │ Panel     │                                         [−]
│ (◎ In meiner Nähe)           │     │           │
│      (⤳ Mein Arbeitsweg) [+] │     │           │              K A R T E
│           K A R T E      [−] │     │           │
```

On a phone both buttons stand on one line; the sketch breaks it for width.

- One element, `role="group"` with `aria-label` "Betrifft mich das?" (EN "Does
  this affect me?"), a direct child of `.shell` before the panel. Tab order:
  skip link, row, menu, search. It must not live inside `.panel`, because the
  desktop collapse moves that with a `transform`.
- `z-index` between the credits (400) and the panel (1000).
- Buttons are 40 px high with a 44 px hit area. Plain: `--surface` / `--text`,
  icon in `--accent`. Filled: `--accent` / `--accent-contrast`. No new token.
- `measure()` writes the row's bottom edge to a custom property, observed like
  the search bar (#47). The zoom control under 400 px, the update banner and
  the insets read it.
- `chromeInsets()`: the top inset starts below the row, on both layouts. On
  desktop that moves a centred view down by 24 px. The zoom control is left
  out there because it covers a corner; this row covers about two thirds of the
  uncovered width at 900 px.
- With large text the row wraps instead of overflowing, and the measured edge
  follows.

### Dialog

- `<dialog>` with `showModal()`, `display` under `[open]` only. On a phone it
  is aligned to the top, so the on-screen keyboard does not cover the fields.
  At most 26 rem wide, scrolling inside.
- Focus on opening: "Start" while the form is shown, else the first button.
  Closing by any path returns focus to the button in the row.
- Opening always starts from the saved state (`syncRouteSection()`).
- `wireMenu()`'s backdrop, Escape and focus handling is shared, not copied.

### States and edge cases

| Case | Behaviour |
|---|---|
| First visit | plain button, no dialog opens by itself |
| Route set up | dialog closes, route shown, button filled |
| × in the head line, or "Weg ausblenden" | route hidden, button plain; the saved route stays |
| Search, district, location or a "Neu" jump hides the route | button plain; one tap brings the route back |
| "Weg löschen" | the dialog stays open and shows the empty form; button plain |
| Offline, route saved | works as today (A-1/E15) |
| Offline, none saved | dialog opens, fields disabled, hint as today |
| `localStorage` blocked | the route lives for the visit, with today's note |
| Dialog closed while the route is being looked up | request dropped, nothing appears later (E7) |
| Language switched | labels, names and dialog follow |
| No JavaScript | row hidden, it would do nothing |

### Privacy, docs

- `datenschutz.html`: the four mentions of "im Menü" become "im Fenster „Mein
  Arbeitsweg"". No data flow, key or recipient changes. New "Stand" date.
- `README.md` ("Mein Arbeitsweg"), `docs/notes/map-and-panel.md` (the row, its
  insets, the full-sheet rule), the interface paragraph in `CLAUDE.md`.
- `src/ui/` gets no new module unless the row's wiring asks for one; then
  `SHELL` follows. `CACHE_SHELL` is bumped either way.

### Test plan

Browser (`scripts/browser/tests.mjs`), each proven by breaking what it guards:
- first visit, phone and desktop: button visible and not covered with the sheet
  collapsed (`elementFromPoint` at its centre);
- the three states of E3: what a tap does, and the accessible name;
- no overlap of row, zoom control, search bar and viewport edge at 320, 360,
  414, 667 × 375 and 900 px, DE and EN;
- full sheet: the row cannot be focused;
- a popup opened near the top edge is not under the row, on both layouts;
- dialog: closed state `display: none`; Escape, ✕ and backdrop return focus;
- closing while routing is on hold: no route appears (E7);
- the existing route tests, entered through the button.

`uncoveredMap()` in `scripts/browser/harness.mjs` must learn the row, or the
centring tests measure against the wrong strip.

`npm test`: strings in both languages (`test-i18n`), `SHELL` (`test-pwa`), and
the ADR-008 checks stay as they are.

Screenshots: 414 and 1280 px, light and dark, plus a close-up and the dialog.

## Open before release

The contact address on both legal pages is still the placeholder
`kontakt@example.invalid`. A-1 (step 0) found that the FOSSGIS terms require a
reachable operator address on sites that use the routing service. This
requirement sends more visitors there, so the real address should land no later
than with it. It is the maintainer's to supply; no code depends on it.

## Definition of Done

- [x] A first-time visitor sees "Mein Arbeitsweg" without opening anything, on
  phone and desktop.
- [x] The collapsed head is as high as before (122 px at 414 px), and the
  filters on desktop have not moved.
- [x] E3's three states behave and are named as in the table.
- [x] The commute is gone from the ☰ menu; its dialog carries the routing
  credit.
- [x] No overlap at the widths in the test plan, DE and EN.
- [x] Contrast of both button looks computed in light and dark.
- [x] `datenschutz.html`, `README.md`, notes and `CLAUDE.md` updated,
  `CACHE_SHELL` bumped.
- [x] `npm test`, `npm run test:browser` and `npm run lint` green.

## Implementation steps

1. Share the dialog handling in `src/ui/menu.js`; move the section into its own
   `<dialog>`; adapt `src/ui/route.js` (closing, opening, cancel on close,
   "Weg ausblenden"). Move the existing tests along.
2. The row: markup, CSS for all layouts, measuring, insets, banner, zoom
   control; `uncoveredMap()` in the harness.
3. The button's three states, updated wherever `state.route` or
   `state.routeShown` changes.
4. Strings, privacy wording, docs, `CACHE_SHELL`, new tests, screenshots.

## Implementation notes (2026-12-23)

- Built as specified; no decision had to be revised.
- Contrast, light / dark: label on the plain button 17.4 / 14.0, its icon
  9.1 / 6.1, label on the filled one 9.1 / 7.2.
- A click on the backdrop had to be told apart from the click at 0/0 that Enter
  in a field causes: `docs/notes/map-and-panel.md`, "The buttons on the map".
- With one button in the row nothing collides under 400 px yet. The rule that
  moves the zoom control below the row is needed from A-22 on.
