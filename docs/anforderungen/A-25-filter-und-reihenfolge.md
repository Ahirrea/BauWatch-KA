# A-25 Filters out of the way, a list with an order

[← Requirements](./README.md) · [Process](../PROZESS.md)
· status: see [Overview](./README.md#overview)

**User story:** As a Karlsruhe resident, I want the list to show me the
construction sites that matter most first, and the filters to stay out of the
way until I need them, so that one look at the panel answers "does it affect
me?".

**Refined on:** 2026-12-28, adapted to A-26 on 2026-12-30 (E1, E2 and E3
decided the same day); implemented on 2026-12-31
**Constrained by:** [A-11](./A-11-auswahl-ohne-zoom.md) (selection never moves
the camera) · [A-12](./A-12-filterzeile-restdauer-kennzahlen.md)/E3, E4 (facet
counts, "Alle") · [A-14](./A-14-vollbild-karte.md)/E2, E5 (sheet, filters) ·
[A-17](./A-17-stadtteile.md)/E4–E6 (district) ·
[A-18](./A-18-filter-zuruecksetzen.md) (reset) ·
[A-21](./A-21-arbeitsweg-nach-vorn.md), [A-22](./A-22-in-meiner-naehe.md) (the
two buttons on the map) ·
[A-26](./A-26-vollsperrung-und-verkehrsmittel.md) (built before this one: for
whom a full closure counts, and its label on the card)

## Where it comes from

The third recommendation of the review of 2026-12-23. The first two are live.

## What was measured (2026-12-28, snapshot of 2026-12-25, 114 sites)

**Space.** Half-open sheet on a phone, side panel on desktop, German:

| Screen | Filters take | List entries fully visible |
|---|---|---|
| 360 × 740 | 48 px high, 1488 px wide, 24 % of it on screen | 1 |
| 375 × 667 | 48 px, 25 % on screen | 0 |
| 414 × 896 | 48 px, 28 % on screen | 1 |
| 1280 × 800 | 268 px, 48 % of the panel body | 1 |
| 1366 × 768 | 268 px, 51 % of the panel body | 1 |

- In English the phone row is 1591 px wide.
- All 13 filter controls are 36 px high. The app's rule is 44 px (A-14).
- **On a phone the cards cost more than the filters.** A card is 140 px high on
  average at 414 px. 105 of 114 cards need a second meta line, mostly for the
  name of the builder.

**Do the filters narrow anything?** Every committed snapshot (369, from
2026-07-20 to 2026-12-25), share of the sites each choice keeps:

| Choice | Min | Median | Max |
|---|---|---|---|
| Voll | 4 % | 26 % | 31 % |
| Teil | 16 % | 67 % | 72 % |
| Gering | 4 % | 7 % | 80 % |
| Endet in 7 Tagen | 0 % | 15 % | 33 % |
| Endet in 30 Tagen | 0 % | 48 % | 56 % |
| zu Fuß, before A-26 | 5 % | 9 % | 17 % |
| Rad, before A-26 | 17 % | 22 % | 31 % |
| Auto, before A-26 | 61 % | 66 % | 74 % |
| ÖPNV, before A-26 | 3 % | 8 % | 16 % |
| **zu Fuß, as built** | 31 % | 51 % | 59 % |
| **Rad, as built** | 26 % | 47 % | 53 % |
| **Auto, as built** | 68 % | 73 % | 80 % |
| **ÖPNV, as built** | 3 % | 8 % | 15 % |

*The last four rows were counted on 2026-12-31 (step 0) over 370 snapshots with
A-26's built rule.* The snapshot of 2026-12-25 gives 62, 58, 77 and 5 of 114
sites. No choice keeps all or none of a day's sites, so the decisions stand.

No choice ever kept everything, so there is no second dead filter like A-12's
"Zeitraum". The lowest values for Voll, Teil and Endet in and the
highest for Gering come from the first two snapshots of 2026-07-20 (440 sites),
before the data was cleaned up. Today 25 of
27 districts have a site; Durlach has 22, most have 2 to 4.

**The order today is an accident.** The list follows the file, and the file
follows the text of each case's first geometry (`dedupeFeatures()`, #40):
grouped by kind of shape, then roughly west to east.

**Candidates**, on the last snapshot of each of 153 days, first five entries:

| Order | Full closures | Median age | Median days left | New among the five, per day |
|---|---|---|---|---|
| today | 18 % | 66 days | 59 | 0.7 |
| ends soonest | 35 % | 26 days | 0 | 3.4 |
| newest | 31 % | 2 days | 22 | 2.8 |
| full closures, then ends soonest | 100 % | 26 days | 2 | 1.8 |
| **full closures, then newest** | **100 %** | **4 days** | **18** | **1.7** |

What would be on top on 2026-12-28:

- **Full closures, then newest:** Pfalzstraße (Daxlanden, since 24 Dec),
  Lissenstraße (Durlach, since 8 Dec), Gartenstraße twice and the
  Brauerstraße junction (Südweststadt, since 23 Nov).
- **Full closures, then ends soonest:** five sites that "end" on 31 December,
  among them Zähringerstraße, closed since January 2023.
- **Newest:** Pfalzstraße, then a minor obstruction and six partial closures or
  minor obstructions.

An announced end is also the weaker date: for work planned for longer than a
month, it held in 55 of 136 cases (A-24).

## Touchpoints in the code

- **Markup:** `.filters` in `index.html`, four `.filter-group` elements.
- **`src/ui/filters.js`:** `wireFilters()` is generic and does not care where a
  group stands. `filteredBase()`, `applyAmpel()`, `resetFilters()` and
  `setFilter()` stay as they are. `syncFade()` loses its purpose.
- **`src/ui/districts.js`:** `renderDistrictOptions()` rebuilds the select in
  every `render()`. The callback in `src/app.js` owns outline and camera.
- **`src/app.js`, `render()`:** hands the same `list` to map, list and status.
- **`src/ui/list.js`:** `renderList()` prints what it gets, in that order.
- **`src/ui/map.js`:** `renderMarkers()` draws in the order of the snapshot,
  `renderAreas()` in the order of the list. A list sorted by Sperrgrad would
  draw the full closures' areas *below* the others.
- **`src/ui/feature-html.js`:** `listItemHtml()`, the card.
- **Missing:** the order itself, the button, the chips, the sentence.

## Tension with decisions — and resolution

1. **A-14/E5 discarded "filters behind a button"** because it hides A-12's
   counts behind a tap; A-13/E1 had the same reason. The reason holds, so the
   Sperrgrad group with its counts stays in sight. Only the three groups
   without counts of that kind move.
2. **A-18/E1 discarded chips** because they cost a line in every sheet state.
   They would have stood in the head. Here they stand in the list tab, and only
   while a hidden filter is on. The new reason for them is that the filter they
   name is out of sight.
3. **A-12/E4, "Alle" is each group's reset,** stays, and so does the one reset
   in the head (A-18/E2, E3).
4. **What the list shows and what the map shows must stay the same set.** Only
   the order of the rows changes, never which sites are in it.

## Solution space

**Layout** (drawn on the real page, 414 and 1280 px):

| Variant | For | Against | List starts at (414 / 1280 px) |
|---|---|---|---|
| today | nothing to learn | half the desktop panel; three quarters of the phone row off screen | 68 / 294 px |
| **A: Sperrgrad stays, the rest behind "Filter"** | the counts stay in sight; everything fits the width; 44 px | 53 px more than today on a phone | 121 / 143 px |
| B: everything behind "Filter" | most room | hides the counts, the reason of A-14/E5 | 67 / 67 px |
| C: four selects in a 2 × 2 grid | every state in sight, nothing to unfold | the counts and the traffic light only after a tap; tallest on a phone | 186 / 186 px |

**Where the hidden groups open:** in place, below the button. *Discarded:* a
dialog or a popover. Both cover the list that answers the tap, and both need
focus handling the plain disclosure does not.

**Order:** the fixed rule with a sentence that says it, or a "Sortieren"
select. "Endet in 7 Tagen" already answers "what is over soon", and the
distance order comes by itself with a place. A select would be one more control
in the place that is being cleared.

**Text search in the list:** see E8.

## Decisions (with rationale)

*E1 to E3 were decided on 2026-12-30. The originator's answer reached this
refinement through the coordinating session, word for word: "Empfehlungen für
A-25 übernehmen". The three were put there in words; the pictures of the variants
were sent in this session, and whether they were looked at is not known. The
answer covers the refinement only. Implementation needs a green light of its own
and comes after A-26.*

*That green light came on 2026-12-31, again through the coordinating session. It
asked "Soll die Session 'Filter neu verteilen, Liste sinnvoll sortieren' A-25
jetzt umsetzen?", and the originator answered, word for word: "JA".*

**E1 — Sperrgrad stays in sight, the other three groups move behind a "Filter"
button (variant A).** *Decided.* It keeps the question everyone has
("closed or not?") at one tap. The other three are the rarer questions since
A-21 and A-22 answer "where" for most visitors.

**E2 — One fixed order: full closures first, then partial closures, then minor
obstructions; within each the latest start first. One sentence says so.**
*Decided.* What is new and closed is what people do not know yet.
Title and case number break ties, so the same snapshot always gives the same
list. Around a place the order stays the distance, on the commute the travel
order.

**E3 — The card gets shorter: the builder moves out of it.** *Decided.* It stays in the popup and in the statistics. The card is 18 px shorter
on average at 414 px (140 → 122), which pays back a part of E1's cost. With E1
and E3 together the half-open sheet shows 1 entry instead of 0 at 375 × 667 and
2 instead of 1 at 414 × 896; the side panel shows 3 instead of 1 at both desktop
sizes. These figures are for "Alle". With "Rad" chosen, A-26's label comes on
top; simulated on the prototype (57 sites, 22 with the label, chip "Rad ×"
shown, German):

| Width | Average card | with a distance as well | Fully visible (without / with a distance) |
|---|---|---|---|
| 360 × 740 | 138 px | 142 px | 0 / 0 |
| 414 × 896 | 126 px | 130 px | 1 / 1 |
| 1280 × 800 | 127 px | 132 px | 2 / 2 |

At 414 px and on desktop the card thus stays below today's 140 and 142 px, also
in its fullest form. The gain of E3 is smaller in that state, not gone.

**E4 — A hidden filter that is on shows as a chip with an ×.** While the groups
are folded, each one that is off "Alle" has a chip next to the button ("Rad ×",
"Endet in 30 Tagen ×", "Durlach ×"), and the button carries their number. A tap
on the chip sets that group to "Alle", with all that follows: the district's
chip also takes its outline and returns the camera (A-17/E6). Sperrgrad gets no
chip; its state is in sight. While the groups are open there are no chips. The
commute's preset (A-1/E10) becomes visible this way: "Rad ×" stands there,
where today it is scrolled off the screen.

**E5 — Folded at every start, on every screen; nothing is stored.** Opening is a
tap, and the state lasts until the next tap or reload. A selection or a filter
does not fold it. *Discarded:* open by default on desktop; 1366 × 768 is the
screen the review complained about.

**E6 — Only the rows are sorted, not the map.** `filteredBase()` and
`applyAmpel()` stay as they are. The order is applied to what `renderList()`
gets, so the drawing order of areas and markers does not change.

**E7 — The kind of work no longer stands between two pills.** The badge row
starts with it as text, then come the modes of transport as pills (#83 stays),
and the distance stands at the right edge as text in `--accent`, one column to
read down. It has one decimal and the language's separator, which settles
[#85](../BACKLOG.md). A-26's label "Rad: keine Angabe" follows the pills. It may
wrap to a second line, the distance never breaks and stays at the right edge.
*Discarded:* the distance at the front of the meta line.
At 360 px every one of the 114 cards got a second meta line again, and E3's gain
was gone (133 → 147 px).

**E8 — No text search here.** A second field next to "Adresse in Karlsruhe
suchen" would be confused with it, and a street typed there already gives the
sites around it, nearest first. If it is wanted, the better direction is one
field that also suggests sites by name, which changes A-22's and the search's
flow and is a requirement of its own.

**E9 — No ADR.** No new data, storage, host or subsystem.

### Superseded decisions

| Decision | Was | Becomes |
|---|---|---|
| A-14/E5 (b) | the groups share one sideways row on a phone | Sperrgrad on the full width, the others behind the button |
| A-14/E5 (c) | the groups stacked on desktop | same arrangement as on the phone |
| A-14/E5, discarded "Filter" button | rejected for all filters | taken for three of four; the reason is kept (tension 1) |
| A-17/E4, place of the select | in the row, or a row of its own | in the unfolded groups; options and counts unchanged |
| A-18/E1, discarded chips | none | chips for hidden filters, in the list tab (tension 2); the reset in the head is unchanged |
| #83, order of the badge row | distance, kind of work, modes | kind of work, modes, distance at the right (E7) |

A-26 is untouched as well: this requirement only moves the filter it corrects.
A-12/E2–E5, A-17/E5 and E6, A-18/E2–E4 and E6, and A-1/E10 are untouched.

## Scope / Non-scope

- **In:** arrangement of the filters, chips, the order and its sentence, the
  card's meta line and badge row, 44 px targets, DE and EN.
- **Out:** a sort control (E2) · a text search (E8) · a change to what any
  filter matches · counts on more filters · the "Neu" tab · sharing by link · the
  1.5 km radius · storing filters.

## Specification

### Layout

```
[ Alle | ● 23 Voll | ● 76 Teil | ● 15 Gering ]     full width, 44 px
[≡ Filter]  Vollsperrungen zuerst, neueste oben
( list )

[≡ Filter ②] [Endet in 30 Tagen ×] [Rad ×]          folded, two filters on
Vollsperrungen zuerst, neueste oben                 wraps where it has to

[≡ Filter ②]  Vollsperrungen zuerst, neueste oben   unfolded
┌ Endet in · Verkehrsmittel · Stadtteil ┐           stacked, 44 px each
```

- The label "Sperrgrad" is visible on desktop. On a phone it is visually hidden
  and stays the group's name; it would cost a line.
- Under 400 px the segment buttons get less side padding, and under 380 px also a
  smaller gap and 13.6 px type *(revised 2026-12-31: with the padding alone the
  row broke at 320 px, in English also at 360)*.
- Sperrgrad is one row of buttons in every font *(revised a second time on
  2026-12-31)*. Where number and word do not fit side by side, the word moves below
  its number, inside the button, and the row gets 3 px higher. Measured with 57
  full, 139 partial and 17 minor, the highest number of each level since the data
  was cleaned up: side by side from 320 px up in German in all six fonts tried,
  in English in all but DejaVu Sans, which needs 290 of the 288 px at 320.
- The sideways scrolling, its fade and `syncFade()` go.

### States

| State | Filter button | Chips | Sentence |
|---|---|---|---|
| Loading, load error, no data | there | – | none |
| No filter | "Filter" | – | "Vollsperrungen zuerst, neueste oben" |
| A Sperrgrad chosen | "Filter" | – | "Neueste zuerst" |
| Hidden filters on, folded | "Filter" and their number | one each | as above |
| Hidden filters on, unfolded | "Filter" and their number | – | as above |
| Address search, "In meiner Nähe" | as above | as above | "Nächste zuerst" |
| Commute shown | as above | "Rad ×" from the preset | "In der Reihenfolge deines Wegs" |
| Result empty | as above | stay | none |

The number counts the three hidden groups only, because Sperrgrad is in sight.
The reset in the head covers all four, as today (A-18/E2).

### Texts

| Place | German | English |
|---|---|---|
| Button | Filter | Filters |
| Button, name for screen readers with filters on | Filter, {n} aktiv | Filters, {n} active |
| Group of chips, name | Aktive Filter | Active filters |
| Chip, remaining time | Endet in 7 Tagen / Endet in 30 Tagen | Ends within 7 days / Ends within 30 days |
| Chip, mode | the button's word ("Rad") | the button's word ("Bike") |
| Chip, district | the district's name | the district's name |
| Chip, name for screen readers | Filter „{name}“ entfernen | Remove filter “{name}” |
| Order, default | Vollsperrungen zuerst, neueste oben | Full closures first, newest on top |
| Order, a Sperrgrad chosen | Neueste zuerst | Newest first |
| Order, around a place | Nächste zuerst | Nearest first |
| Order, commute | In der Reihenfolge deines Wegs | In the order of your route |

Each new text is a key of its own, called as `str('…')` with a literal. Words
that exist as keys already (modes, "Filter" as the group's name) are reused.

### Order

- A pure function in a new `src/lib/order.js`. It returns a new array and leaves
  its input alone.
- Keys: Sperrgrad (voll, teil, gering, anything else) → `von`, latest first,
  missing last → title (German collation) → `id`.
- `render()` applies it to the rows only, and only while neither search nor
  route is shown.
- The Sperrgrad numbers keep counting `filteredBase()` (A-12/E3).

### Interaction with existing features

- **Reset in the head (A-18):** unchanged, visible in every sheet state and tab.
  It clears the chips with the filters.
- **District, search and route** replace each other as before. Choosing a place
  removes the district's chip.
- **"Neu" jump (A-19)** resets the filters and with them the chips.
- **Selection (A-11):** unfolding, folding and sorting never move the map. Only
  the district's chip does, as "Alle Stadtteile" does today.
- **`render()`** rebuilds the chips. Nothing goes into `#list-status`.
- **A refresh of the data (#50)** can insert a row above the one being read. That
  happens today as well; the scroll position is not corrected.

### Accessibility

- **Button:** a real button with `aria-expanded` and `aria-controls`; its name
  includes the number ("Filter, 2 aktiv").
- **Chips:** a group named "Aktive Filter"; each a button named "Filter „Rad“
  entfernen". After use, focus goes to the next chip, else to the Filter
  button, never to `<body>`.
- **Result:** `#list-status` stays the one live region and announces the count.
  The sentence is not live; `#liste` refers to it with `aria-describedby`.
- **Keyboard order:** Sperrgrad → Filter → chips or groups → list. Folded groups
  are out of the tab order.
- **Targets:** every filter control and chip is at least 44 px high.
- **Focus rings:** complete on both axes, checked against each clipping ancestor
  (#39).
- **Motion:** unfolding is not animated.
- **Contrast, computed (light / dark):** sentence on the panel 7.05 / 7.00, group
  labels on the unfolded box 6.57 / 5.90, chip text 9.13 / 6.10, number on the
  button 9.13 / 7.19. No new colour token.
- **Forced colours:** button and chips have a real border.

### Edge cases

- **Three chips on a phone** take up to two more lines. On the smallest screens
  (320 × 568, half open) the list then starts below the edge; the full sheet
  shows it.
- **Long district names** ("Weiherfeld-Dammerstock") wrap to a line of their own
  and are not cut.
- **An older cached snapshot** without `district`: no change to today.

### Test plan

- **`npm test`:** a new `scripts/test-order.mjs`: the three keys, ties, missing
  start, unknown Sperrgrad, input untouched, same result for a shuffled input.
  It joins `package.json`. DE/EN parity runs as before.
- **`npm run test:browser`**, phone and desktop:
  - rows in the specified order; by distance after a search; in travel order on
    the commute; the sentence matches each;
  - rows, markers and count stay the same set;
  - folded groups cannot be reached by Tab; the number and the chips match the
    state;
  - a chip's × clears its group only, moves focus on, and the district's also
    removes the outline and returns the camera;
  - the commute's preset shows as a chip;
  - every filter control is at least 44 px high, and nothing scrolls sideways at
    320, 360 and 414 px in DE and EN;
  - the card's distance in both languages (#85);
  - with "Rad" chosen, A-26's label and the distance on one card: no overflow
    from 320 px up, and the distance does not break.
- Existing tests that click a hidden filter open the groups first.
- Each new test is proven by breaking the code it guards.

### Docs/backlog impact

`docs/notes/map-and-panel.md` (filters, card), the module list in `CLAUDE.md`,
#85 to the archive, `SHELL` gets the new module and `CACHE_SHELL` a new version.
No change to data, storage, privacy notice or licence texts.

## Found on the way

The filter "Rad" hid 22 of 23 full closures. That became
[A-26](./A-26-vollsperrung-und-verkehrsmittel.md), which is built first.

**What follows here:** full closures lead the list (E2), so with "Rad" or
"zu Fuß" chosen it starts with cards that say "keine Angabe". That is intended:
these are the sites where a look at the map is worth it.

## Definition of Done

- [x] At 1366 × 768 at least two entries are fully visible without a filter, at
  414 × 896 in the half-open sheet two (today: one each).
- [x] No filter control below 44 px, no sideways scrolling from 320 px up.
- [x] The list follows E2's order, the sentence names it, and the map draws as
  before.
- [x] With "Rad" chosen (A-26's label on the cards) at 1366 × 768 two entries are
  fully visible, at 414 × 896 one.
- [x] A hidden active filter is visible as a chip and goes with one tap; the
  commute shows its preset this way.
- [x] The Sperrgrad numbers are in sight in every state of the list tab and keep
  counting as A-12/E3 says.
- [x] The builder is in the popup and not on the card; the distance reads "0,1 km"
  in German and "0.1 km" in English.
- [x] Keyboard, focus and screen-reader names as specified, DE and EN, light and
  dark.
- [x] `npm test`, `npm run test:browser` and `npm run lint` green; new tests
  proven by breaking the code.
- [x] `SHELL` complete, `CACHE_SHELL` bumped, docs updated, screenshots sent.

## Implementation notes (2026-12-31)

**The real page, snapshot of 2026-12-25, German, half-open sheet or side panel.**
Before is `7e6fe79` (with A-26), after is this change:

| Screen | List starts at | Average card | Fully visible | with "Rad" chosen |
|---|---|---|---|---|
| 360 × 740 | 68 → 121 px | 147 → 133 px | 1 → 1 | 1 → 0 |
| 375 × 667 | 68 → 121 px | 145 → 129 px | 0 → 1 | 0 → 0 |
| 414 × 896 | 68 → 121 px | 140 → 123 px | 1 → 2 | 1 → 1 |
| 1280 × 800 | 294 → 143 px | 142 → 124 px | 1 → 3 | 1 → 2 |
| 1366 × 768 | 294 → 143 px | 142 → 124 px | 1 → 3 | 1 → 2 |

- **What it costs:** in the half-open sheet of a narrow phone (360 and 375 px) a
  chosen mode leaves no entry fully visible, because the sentence moves to a line
  of its own and the first card carries A-26's label. After an address search the
  same happens at 375 px, where one entry was visible before. Letting the
  sentence break next to the chip was tried: three cramped lines, and still no
  whole entry.
- **The first version broke in CI, not here.** The page uses the device's own font,
  and the English row fit by one pixel in the one this was built with. DejaVu Sans
  reproduces the CI's failure exactly: English only, 320 px only. The browser test
  now checks every width with much wider letter-spacing too.
- **Contrast** of the distance on a hovered card (`--accent` on `--chip`): 8.51 in
  light, 5.15 in dark.
- **Older browser tests with a new expectation:** wherever the plain list is
  compared, its order is now E2's (start, filters, modes, search, near me, route,
  "Neu", offline). Tests that use a folded filter open the groups first. What each
  test finds did not change.
- **Not checked:** a real screen reader, and a real phone.

## Implementation steps

0. After A-26 has landed: count the filter shares again over all snapshots with
   the built rule, and measure the cards again on the real page. Correct the
   tables above; a choice that never narrows anything stops the work here.
1. `src/lib/order.js` with its test; `render()` sorts the rows; the sentence.
2. Markup and styles: Sperrgrad on the full width, button, unfolded groups.
3. Chips, number and focus; the district's chip through the existing callback.
4. The card (E3, E7), #85.
5. Browser tests, docs, `SHELL` and `CACHE_SHELL`, screenshots.
