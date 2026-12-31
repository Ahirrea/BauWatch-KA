# A-26 A full closure counts for everyone it may stop

[← Requirements](./README.md) · [Process](../PROZESS.md)
· status: see [Overview](./README.md#overview)

**User story:** As someone who cycles, walks or drives in Karlsruhe, I want to
see the full closures that may stop me, also when the city does not mention my
mode of transport, so that "nothing on your way" can be trusted.

**Refined on:** 2026-12-30 (E1, E2 and E3 decided the same day)
**Constrained by:** [A-1](./A-1-mein-arbeitsweg.md)/E3, E4, E10, E14 ·
[A-12](./A-12-filterzeile-restdauer-kennzahlen.md)/E3 ·
[A-15](./A-15-statistik.md)/E2 · [#28](../BACKLOG-ARCHIVE.md) (feed shows less
than the change log) · A-25 (in refinement on its own branch)

A-1 is finished, so this has its own number
([step 7a](../PROZESS.md#7a-amending-an-already-refined-requirement)).

## Where it comes from

Found while refining A-25: the filter "Rad" drops 22 of 23 full closures. The
commute presets that filter (A-1/E10).

## What was measured (2026-12-30)

Sources: the snapshot of 2026-12-25 (114 sites), 367 committed snapshots from
2026-07-20 to 2026-12-25 (838 cases, 272 of them full closures at some time),
and one live query of the city's WFS.

**It is not a matter of one day.** Median share of the full closures that each
filter keeps, over all days: Auto 76 %, ÖPNV 17 %, Rad 7 %, zu Fuß 5 %. "Rad"
never kept more than 12 %.

**What the city writes about the 272 full closures:**

| The text says | Cases |
|---|---|
| nothing about walking or cycling | 252 |
| closed "für alle Verkehrsteilnehmer" | 5 |
| the foot or cycle path itself is closed or diverted | 9 |
| walking and cycling explicitly possible | 4 |
| only walking possible ("nur Fußweg frei") | 1 |
| walking led through the closed site for a short time | 1 |

135 of the 272 have no additional text at all.

**What "Vollsperrung" means is not documented, and it is not "for everyone".**
The field `sperrung` has four values: "mit Vollsperrung", "mit
Verkehrsbehinderung", "mit Sperrung in eine Fahrtrichtung", "keine
Verkehrsbehinderung". The WFS describes none of them (its abstracts are empty).
The city uses "mit Vollsperrung" for sites with the text "Fuß- und Radverkehr
frei" (Zirkel) and "Rad- und Fußweg = offen" (Sonntagstraße, twice), and for
sites with "Gleisüberfahrt für alle Verkehrsteilnehmer gesperrt". So the value
alone does not say whether a bicycle gets through. The exceptions are always for
walking and cycling, never for cars in general. The city's open-data portal
could not be reached from this environment.

**The text can be read reliably, because it is formulaic.** All 838 cases
together hold about 100 different phrases on walking and cycling. Reading them
all showed that today's classification gets some of them wrong:

- **"Geh- und Radweg" is not recognised as a footpath.** The standard phrase
  "Arbeitsstelle im Geh-, und Radwegbereich" counts as "Rad" only. "zu Fuß"
  finds 60 of the 838 cases instead of about 180, and 16 instead of 42 today.
- **"frei" and "offen" are read as "affected".** "nur Fußweg frei" makes a site
  one for "zu Fuß", the only mode it does not stop.
- **"Rad- und Fußweg", "Radverkehr" are missed** (4 cases).
- **Track work hides full closures from "Auto".** Gartenstraße is closed for
  "Gleisbau", so it counts as "ÖPNV" only. 6 of today's 23 full closures are
  missing under "Auto".

**What a commute shows.** Every pair of district centres at a plausible
distance, as a straight-line corridor with A-1/E4's widths (the routing service
cannot be reached from here; real routes will differ). Averages per way:

| By bicycle, 242 ways | Today | E1 | Everything in the corridor |
|---|---|---|---|
| Ways that show a full closure, 2026-12-25 | 2 % | 38 % | 38 % |
| … on 23 days, one per week since July | 8 % | 57 % | 57 % |
| Sites per way, 2026-12-25 | 0.9 | 1.6 | 3.6 |
| … on 23 days | 1.0 | 2.3 | 5.2 |

| 23 days | Ways with a full closure: today → E1 | Sites per way: today → E1 → everything |
|---|---|---|
| zu Fuß, 56 ways | 5 % → 33 % | 0.3 → 1.0 → 2.2 |
| Auto, 292 ways | 69 % → 74 % | 7.0 → 7.5 → 9.9 |

**Example, Mühlburg to Südstadt by bicycle:** today "1 Baustelle, keine
Vollsperrung". Four full closures lie in the corridor: Goethestraße, twice
Gartenstraße, and the junction Brauerstraße / Kriegsstraße.

## Touchpoints in the code

- **`src/lib/classify.js`, `classifyVerkehrsmittel()`:** keywords over title,
  kind of work and text; "Auto" if nothing matches. Used by the build only and
  therefore not in `SHELL`.
- **`src/ui/filters.js`, `matchesVerkehrsmittel()`:** the one predicate behind
  list, map, Sperrgrad numbers, district numbers and the commute's head line.
- **`src/app.js`, `showRoute()`:** the preset of A-1/E10.
- **`src/ui/feature-html.js`:** pills on the card, "Verkehr:" in the popup.
- **`src/ui/stats.js`:** "Betroffen", counts the property by itself.
- **The snapshot does not hold the raw `sperrung`**, but title, kind of work and
  text are enough: recomputing today's four values from them gives 0 differences
  in 114 sites.

## Tension with decisions, and resolution

1. **`sperrung` is authoritative, free text must not override it.** It stays
   so: the traffic light does not change. The text only decides *for whom* a
   full closure counts, which `sperrung` does not say.
2. **Too many hits are a harm as well.** That is why E1 adds full closures only,
   and not the 42 partial closures without a word on bicycles.
3. **The app must not claim what the city does not say.** Resolved by E2.

## Solution space

| | For | Against |
|---|---|---|
| **1. Full closures count for all modes, unless the text names one as free** | the missing closures appear, in list and commute; 0.7 more sites per way | some are passable by bicycle and nobody can tell which; needs E2 |
| 2. The commute no longer sets the filter | nothing is missed; smallest change | 3.6 instead of 1.6 sites per way, mostly partial closures on the carriageway; the list filter stays wrong |
| 3. The commute shows everything and marks what names the own mode | nothing is missed | the same crowd; the mark sits on the partial closures, while the full closures look less relevant |
| 4. A third state "keine Angabe" | honest | by itself it only names the gap; as an extra filter button it is one more thing to understand |
| 5. Explain only | no risk | "keine Vollsperrung" on the way stays wrong |

**Recommended: 1 with the honest label of 4.**

In the archive, 4 of 272 full closures name cycling as free and are excluded by
the text. Another 9 are ramps and tunnels of the Südtangente, B 10 and B 36,
where nobody cycles; they would be false hits. None of them is open today. How
many of the rest are passable is unknown.

## Decisions (with rationale)

*E1 to E3 were decided on 2026-12-30. The originator's answer reached this
refinement through the coordinating session, word for word: "Ja, Empfehlungen
für A-26 übernehmen und fertig verfeinern". The three were put there in words;
the drafted pictures of E2 were sent in this session. The answer covers the
refinement only. Implementation needs a green light of its own.*

*That green light, and the order A-26 before A-25, came the same day: "Drei mal
ja", again through the coordinating session, to its three questions (bring the
requirement to `main`, implement it, build it before A-25).*

**E1: A full closure counts for zu Fuß, Rad and Auto, unless the city's text
names walking or cycling as free.** *Decided.* It holds for the filter
in the list and for the commute alike, because both use one predicate. A missed
closure means a detour on the way to work; a needless one costs a glance.

**E2: Where the city says nothing, the app says so.** *Decided.* The
card carries "Rad: keine Angabe" with a dashed outline while "Rad" is chosen and
the site is there only through E1. The popup always has the sentence "Ob zu Fuß
oder mit dem Rad ein Durchkommen ist, gibt die Stadt nicht an."

**E3: "Geh- und Radweg" counts for walking too, and "frei" is read as free.**
*Decided.* Corrects the reading errors listed above. "zu Fuß" then
finds 62 sites instead of 16: 42 through the text, 20 through E1.

**E4: ÖPNV stays with the text.** The data does not say whether a line runs
through a closed street, and E1 would put every residential street under "ÖPNV".
The commute has no ÖPNV profile (A-1/E6).

**E5: Partial closures stay as they are.** 42 of 76 do not mention bicycles.
Most narrow the carriageway and can be passed. One tap on "Alle" shows them.

**E6: The build reads the text, the browser reads the result.** As with the
district (A-17). `verkehrsmittel` keeps its four values with E3's corrections,
"Auto" is set for every full closure, and a new optional property names the modes
the text calls free. The rule of E1 is one pure function in `src/lib/`, used by
filter and statistics. *Discarded:* reading the text in the browser. It would
need no new property, but the same phrases would be read in two places.

**E7: "Betroffen" in the statistics counts by the same rule.** Otherwise the
tab says 37 for "Rad" and the filter shows 58. The note gains one sentence that
full closures count for zu Fuß, Rad and Auto.

**E8: The commute keeps its preset.** A-1/E10 stands; the filter it sets now
finds the right sites.

**E9: No ADR.** No new data source, storage or host.

### What it changes in earlier decisions

| Decision | Effect |
|---|---|
| A-1/E3, E4, E9, E10, E14 | untouched |
| A-12/E3 | untouched; the numbers follow the predicate |
| A-15/E2, item 5 | counts by E1's rule, longer note |
| #45 ("Bus" in street names) | stays, its tests too |
| A-25 | no conflict, see below |

### What A-25 has to heed

A-26 is built before A-25 (decided on 2026-12-30). So A-25 has to heed:

- **Badge row (A-25/E7):** kind of work, pills, then "Rad: keine Angabe", and the
  distance stays at the right edge. The label may wrap, the distance may not.
- **Card height (A-25/E3):** its figures were measured without the label.
  Measure them again with "Rad" chosen.
- **Order (A-25/E2):** full closures come first, so with "Rad" or "zu Fuß" chosen
  the list starts with cards that carry the label. That is intended.
- **Chip and preset (A-25/E4):** the chip "Rad ×" stays right; E8 keeps the preset.
- **Its section "Found on the way":** answered here, a pointer is enough.
- **Its measured shares** of "zu Fuß", "Rad" and "Auto" are out of date.

## Scope / Non-scope

- **In:** the rule, the corrected reading, card and popup label, statistics, the
  committed snapshot, DE and EN.
- **Out:** the traffic light · partial closures (E5) · ÖPNV (E4) · testing areas
  instead of points (A-1/E14) · detours · using the city's cycle network.

## Specification

### Reading the text (build)

- `classifyVerkehrsmittel()` reads title, kind of work and additional text, and
  gets the Sperrgrad. The raw `sperrung` is no longer part of that text: its four
  values name no mode, and the snapshot does not hold it.
- The new property is `modesFree`, an array of `fuss` and `rad` in that order. It
  is left out when empty.
- Clauses are split at comma, semicolon and full stop, after joining "Geh-, und".
- Walking: today's words plus "Geh- und Rad…", "Fuß- u. Rad…". Cycling: today's
  words plus "Radverkehr", "Rad- und Fuß…", "Rad und Geh…".
- A clause with "frei", "offen" or "auf Provisorium" makes its modes free, not
  affected. "nur X frei" also makes the other one of the two affected.
- A mode named as affected in any clause is not free.
- "für alle Verkehrsteilnehmer" makes zu Fuß, Rad and Auto affected.
- "Auto" is set for every full closure, and as today where nothing else matches.
- ÖPNV is read as today (#45).

### The rule (browser)

`src/lib/modes.js`, pure, with two functions:

- `affectsMode(props, mode)`: the mode is named; or the site is a full closure,
  the mode is not `oepnv`, and it is not in `modesFree`.
- `modeUnstated(props, mode)`: `affectsMode()` holds only through the second part.

`matchesVerkehrsmittel()`, "Betroffen", card and popup use these two and nothing
else.

### States of one mode at a site

| Site | Filter shows it | Card, mode chosen | Popup |
|---|---|---|---|
| mode named as affected | yes | pill | "Verkehr: …" |
| full closure, mode not named | yes | "Rad: keine Angabe" | plus the sentence |
| full closure, mode free | no | – | the city's text says it |
| partial or minor, mode not named | no | – | as today |

"Auto" never gets "keine Angabe".

### Texts

| Place | German | English |
|---|---|---|
| Card, "Rad" chosen | Rad: keine Angabe | Bike: not stated |
| Card, "zu Fuß" chosen | zu Fuß: keine Angabe | On foot: not stated |
| Popup, both unstated | Ob zu Fuß oder mit dem Rad ein Durchkommen ist, gibt die Stadt nicht an. | The city does not say whether you can get through on foot or by bike. |
| Popup, only cycling | Ob mit dem Rad ein Durchkommen ist, gibt die Stadt nicht an. | The city does not say whether you can get through by bike. |
| Popup, only walking | Ob zu Fuß ein Durchkommen ist, gibt die Stadt nicht an. | The city does not say whether you can get through on foot. |
| Statistics, added to the note | Vollsperrungen zählen für zu Fuß, Rad und Auto, außer die Stadt nennt zu Fuß oder Rad als frei. | Full closures count for walking, cycling and driving, unless the city says walking or cycling is possible. |

Each is a key of its own, called as `str('…')` with a literal. The popup
sentence stands below "Verkehr:", in upright text, not in italics as drafted.

### The label on the card

- A pill like the others, with a dashed instead of a solid outline, after the
  pills of the modes. It appears for "Rad" and "zu Fuß" only.
- **It never stands on a card without that filter.** Twenty red cards with two
  labels each would say nothing.
- **Space, measured with the draft on 21 cards (E3's "nur Fußweg frei"
  leaves 20):** no overflow from
  320 px up in both languages. One more line on 17 cards at 320 px, on 15 at
  360 px (German) and 16 (English), on 7 at 414 px and 8 at 1280 px in German,
  none there in English.

### Data and release

- **The first run must not log 34 changed cases.** The committed snapshot is
  recomputed in the same commit by a script run by hand
  (`scripts/annotate-modes.mjs`), as `annotate-districts.mjs` does. `stand` stays,
  because the city's data did not change. A test fails while a site differs from
  what the build would compute, so the script runs again right before landing.
- **After that the run behaves as always:** it logs only what the city changed.
- **No new file**, so the `git add` list in `update-data.yml` stays.
- **"Neu" and the feed stay quiet in any case:** the mode is not a watched
  field, and a trial diff of old against new gives 34 changed cases and an empty
  feed entry (#28). Without the recomputed snapshot, the 34 would only stand in
  `data/CHANGELOG.md` as "sonstige Angaben aktualisiert".
- `history.json` and `cases.json` hold no modes and do not change.
- **An older cached snapshot** without the new property: full closures then show
  for every mode, including the few that are free. That errs on the safe side.
- The new module goes into `SHELL`; `CACHE_SHELL` is bumped.

### Privacy and licence

Untouched. No new host, request or storage key, so `datenschutz.html` and
`impressum.html` stay as they are. The attribution stays word for word. The
sentence in the popup speaks about the city's data and is not put in quotation
marks as if the city had written it.

### Accessibility

- The label is text, not outline alone, and part of the card button's name.
- **Contrast is a requirement: at least 4.5:1 for the text and 3:1 for the dashed
  outline, in both schemes.** Both take `--text-muted`, not `--chip-border`, on the
  card. Calculated: 7.05:1 light and 7.00:1 dark, on a hovered card 6.57:1 and
  5.90:1. No new colour token.
- Forced colours: the outline is a real border.

### Edge cases

- **A closed foot or cycle path** ("Geh- und Radweg = gesperrt", 7 cases in the
  archive) also shows under "Auto". Accepted: excluding them would need a second
  text rule that also loses real road closures.
- **Closures for a few hours** count like all others; the text names the hours.

### Test plan

- **`npm test`:**
  - `test-classify.mjs`: every phrase from the archive that names walking or
    cycling, with its expected reading; the #45 street names; "Auto" on a full
    closure for track work.
  - a new `test-modes.mjs`: each row of the states table for each mode, and a site
    without `modesFree`; it also compares the committed snapshot with what the
    build would compute.
  - a diff that touches modes only gives an empty feed entry.
  - DE/EN parity and `SHELL` run as before.
- **`npm run test:browser`**, phone and desktop:
  - "Rad" shows a full closure without a word on bicycles, with the label, and
    not one that the text calls free; the same for "zu Fuß";
  - the commute by bicycle lists it and the head line counts it as a full closure;
  - no label with "Alle", "Auto" and "ÖPNV";
  - the popup has the right one of the three sentences, or none;
  - "Betroffen" and the filter give the same number for each mode;
  - DE and EN, nothing scrolls sideways at 320 px.
- **Once by hand before landing:** the rule over all committed snapshots; for
  every day "Rad" and "zu Fuß" keep every full closure except those the text
  calls free, and no filter keeps all sites.
- Each new test is proven by breaking the code it guards.

### Docs/backlog impact

`README.md` ("Limit of the method"), `docs/notes/data-pipeline.md`,
`docs/notes/map-and-panel.md`, one line in `CLAUDE.md` for the script.

## Implemented (2026-12-30)

As specified; no decision had to be revised. Worth knowing:

- **Files:** `siteModes()` in `src/lib/classify.js` (build), `src/lib/modes.js`
  (browser), `scripts/annotate-modes.mjs`, `scripts/test-modes.mjs`. The phrases
  of the archive and the 114 sites of 2026-12-25 are fixed in `scripts/fixtures/`,
  so the numbers in the Definition of Done stay testable when the data moves on.
- **The recomputed snapshot differs in 34 of 114 sites**, only in the two mode
  properties. A dry run of the new build against the city's WFS then said "Keine
  Änderung" and left `data/` and `feeds/` byte-identical.
- **All 367 snapshots:** every full closure that "Rad" or "zu Fuß" leaves out is
  one the text calls free, and no filter keeps all sites. "Rad" keeps 43 to 53 %
  of a day's sites, "zu Fuß" 45 to 59 %.
- **One older browser test changed its expectation:** the A-18 test filters for
  "Rad" and "Voll" and now also finds F-005, a full closure without a word on
  bicycles.
- **Not checked:** real routes. The routing service cannot be reached from the
  session this was built in, so the example way is a straight line.
  Still open on 2026-12-31: a look at a real commute on a phone.

## Open question to the city

Does "mit Vollsperrung" mean closed to motor traffic only, or to everyone, when
the text says nothing? And could the dataset carry this as a field of its own?
An answer would replace E2's "keine Angabe". Until then the app does not guess.

## Definition of Done

- [x] On the example way, with the snapshot of 2026-12-25 and the straight-line
  corridor, the head line says 5 sites, 4 of them full closures (today: 1, none).
- [x] With that snapshot the filter gives zu Fuß 62, Rad 58, Auto 77, ÖPNV 5
  (today 16, 35, 71, 5). One site less for "zu Fuß" or "Rad" needs a reason.
- [x] Filter, commute, Sperrgrad numbers and "Betroffen" agree for every mode.
- [x] The four full closures of the archive with walking and cycling free appear
  under neither "zu Fuß" nor "Rad"; Zähringerstraße ("nur Fußweg frei") appears
  under "Rad" and not under "zu Fuß".
- [x] Nothing in the app claims that a closure is closed to bicycles, or
  passable, unless the city's text does.
- [x] The traffic light of every site is unchanged.
- [x] The first data run after the merge logs no case as changed because of this;
  "Neu" and the feed show nothing of it. *(Run 620 of `update-data.yml`,
  2026-12-31 06:15 UTC, on 7e6fe79: "Keine Änderung (114 Baustellen
  unverändert)", no commit.)*
- [x] Contrast of the label as specified, calculated in both schemes.
- [x] `npm test`, `npm run test:browser`, `npm run lint` green; new tests proven
  by breaking the code; `SHELL` complete, `CACHE_SHELL` bumped; docs updated;
  screenshots sent.

## Implementation steps

1. Corrected reading with its tests; `src/lib/modes.js` with its test.
2. `scripts/annotate-modes.mjs` and the recomputed snapshot; its test.
3. Filter, statistics, card, popup; strings in DE and EN.
4. Browser tests, docs, `SHELL`, `CACHE_SHELL`, screenshots.
5. Right before landing: `git fetch origin main`, run the script again.
