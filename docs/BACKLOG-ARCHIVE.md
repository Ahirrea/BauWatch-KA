# Backlog archive: done tasks

The finished entries of [`BACKLOG.md`](./BACKLOG.md), word for word: what was
wrong, what was done, how it was checked. A number (`#40`) mentioned anywhere
in this repository is in one of the two files. An entry moves here when it is
done; add it before "Implementing elaborated requirements".

---

## Milestone 1 — Scaffolding & Data Pipeline

Goal: the repo is in place, the Action produces clean GeoJSON, the site is
online (empty).

### ✅ #1 Set up repo scaffolding
Folder structure per ADR-001, `index.html`, `src/`, `scripts/`, `data/`,
license file (MIT), `.gitignore`, README with short description + link to
the PRD.
**DoD:** structure exists, repo can be cloned and opened. — **done.**

### ✅ #2 Shared library modules (`src/lib/`)
`transform.js` (UTM32→WGS84, with a reference test against proj4 ground
truth), `classify.js` (art→plain text, closure-severity traffic light, mode
of transport), `format.js` (remaining duration, HTML cleanup). ES modules,
no DOM dependency.
**DoD:** pure functions; `scripts/test-transform.mjs` checks against known
reference coordinates. — **done** (plus `scripts/test-diff.mjs`).

### ✅ #3 Build script `scripts/build-data.mjs`
Fetches WFS GeoJSON, filters `gemeinde="Karlsruhe"`, deduplicates
point/polygon, transforms coordinates, cleans up fields, writes lean
`data/baustellen.geojson`.
**DoD:** valid, slimmed-down output; error case aborts cleanly without
destroying the existing file. — **done & validated against the real WFS
schema**: dedup via `vorgangsnummer` (point+polygon per case → 440 down to
186 cases), real field names (`vorgangszeitraum_von/_bis`, `lage`), traffic
light from the official field `sperrung`. Additionally hardened: WFS-variant
fallback (1.0.0/typeName …), CRS auto-detection, writes only on a real
change.

### ✅ #4 GitHub Action `update-data.yml`
Cron (every 4 h) + `workflow_dispatch`. Runs the build script, commits only
on a change.
**DoD:** Action runs green, commits on changed data, skips the commit on
identical data. — **done & verified** (a run fetched 440 construction sites).

### ✅ #5 Enable GitHub Pages
Deployment from `main` (root). Document domain/path.
**DoD:** `index.html` is publicly reachable. — **done**, Pages is enabled
and the site is live (deploy from `main`/root, `.nojekyll` present).

---

## Milestone 2 — Core UI (the core loop)

### ✅ #6 Map + markers from static GeoJSON
Leaflet map, color-coded markers (traffic light), popup with plain text,
loads `data/baustellen.geojson`. **DoD met.**

### ✅ #7 Synchronized list
List next to/below the map, clicking centers the map and opens the popup;
remaining duration, originator, mode of transport visible. **DoD met**
(interaction works both ways).

### ✅ #8 Filters: time period, closure severity, mode of transport
Segment buttons, combinable; stats bar updates live.
**DoD met** (checked end-to-end in the browser).

### ✅ #9 Address/radius search
Nominatim geocoding (referer identification, search only on submit), 1.5 km
radius, distance sorting, radius circle, reset button.
**DoD met**; the error case shows a helpful message.

### ✅ #10 Empty states & loading states
Meaningful text for loading / no results / data error. **DoD met.**

---

## Milestone 3 — Quality & Polish

### ✅ #11 Responsive & mobile
Layout stacks map + list down to smartphone. **DoD met** (layout down to
360px).

### ✅ #12 Accessibility
Visible keyboard focus, contrast (WCAG AA targets), ARIA for segment
buttons (`aria-pressed`, `role=group`), skip link, `prefers-reduced-motion`.
**DoD essentially met** — a formal audit with a tool (axe/Lighthouse) is
still outstanding as a cross-check.

### ✅ #13 Attribution, legal-notice pointer, data timestamp
CC-BY reference, "data last changed", liability notice (on-site signage is
binding), link to the change history. **DoD met.**

### ✅ #14 README for contributors
Setup, local build, how the Action works, how to add plain-text mappings,
a "tracking changes" section. **DoD met.**

---

## Milestone 4 — Optional / later (deliberately post-v1)

### ✅ #15 Complete the `art`-code mapping
Translate all codes that actually occur, including a fallback for unknown
ones.
**Insight from the real data:** the `art` field contains **no cryptic
codes, it's already plain text** — 15 categories (electricity/telecom
supply, special construction use, district-heating supply, gas/water
supply, road construction, sewer construction, rail construction, bridge
construction, tunnel construction, stop conversion with street
redesign, retaining wall, demolition, changed traffic routing due to
construction work, ground investigation, crane use).
**Done:** `classifyArt` already passes readable categories through directly
(`known=true`), cryptic codes keep the fallback "Baustelle (…)"; `ART_MAP`
remains an override point, `scripts/test-classify.mjs` covers both. The 15
categories are documented in the module.

### ✅ #16 Evaluate the push/subscription idea
Check whether a subscribable feed per district (pre-generated by the
Action) is feasible without a backend.
**Result of the evaluation** — keeping "push" and "subscription" apart:
- **Real push (Web Push) is not feasible without a backend** and collides
  with several non-goals: it needs an application server (VAPID delivery to
  FCM/Mozilla/Apple) and the **persistent storage of the push endpoint per
  subscriber** — de facto its own, personally identifiable data store ("no
  data storage of our own", "no user account"). The Action as the sender
  doesn't fix that (it would still have to store the endpoints). → discarded.
- **Subscription via a static Atom feed is feasible and architecturally
  consistent:** the Action generates the feed the same way it pre-generates
  the GeoJSON; feed readers poll it themselves (no server, no endpoint
  storage, anonymous). The feed items are exactly the diff that
  `diff-data.mjs` already computes (added/removed/changed) — the feed is
  the machine-readable twin of `data/CHANGELOG.md`.
- **"Per district" would only be possible via a derived district** (the
  dataset has **no** district field, only street + coordinates) — e.g. via
  point-in-polygon against the official district boundaries. **Decision
  (2026-07-24): not pursued** — no additional data source. The geographic
  "near me" need is instead covered **client-side** via the existing radius
  search + a "since last visit" marker.
The remaining scope — a **global Atom feed** (a pure stream of changes, no
faceted feeds) built from the diff that's computed anyway — is elaborated as
feature entry [**A-2**](./anforderungen/A-2-baustellen-abo-feed.md) and set
to **implementation-ready** with all forks decided. — **evaluated;
implementation only after a green light (refinement process step 8).**
(Label: `enhancement`, `data`)

### ✅ #18 Data-quality report
Log anomalies (empty fields, unknown codes) for structured feedback to the
city.
**Done:** `scripts/quality-report.mjs` generates `data/QUALITY.md` — empty
required fields (with examples), unknown art categories, date anomalies
(end before start, expired), coordinates outside Karlsruhe, cases without a
process number, and the mapping of `sperrung` values to the traffic light.
Written into the Action job summary on every run, committed only on a data
change. The report promptly surfaced three traffic-light misclassifications
(among others "no traffic obstruction"), which were then fixed — the
official `sperrung` field is now authoritative.

---

## Desktop UI review findings (2026-07-24)

Polish from a desktop review (map + list, dark mode). All post-v1,
non-blocking. The review finding "marker clustering downtown" is
deliberately **not** included (a bigger undertaking, possibly a separate
feature entry).

### ✅ #20 Remove `role="application"` from the map
`index.html:83` set `role="application"` on `#map`. That trapped screen
readers in application mode, even though the map has a full-fledged list
fallback — interactive operation runs through the list and filters anyway.
**DoD:** `role` removed or changed to `role="region"`, `aria-label` stays;
a brief screen-reader/keyboard cross-check. — **done**: `role="region"` set
(a named landmark instead of an application trap), `aria-label` unchanged.
(Label: `a11y`)

### ✅ #21 Stat tiles: clickable or clearly marked as display-only
The "full closures"/"obstructions" tiles (`index.html:74–78`) mirror the
closure-severity filter but aren't interactive — users expect click =
filter. Either make them clickable (sets the closure-severity filter) or
visually mark them clearly as pure display. Side finding: the
construction-site count appears twice (tile + list header "N construction
sites").
**DoD:** decision made and implemented; if clickable, `aria-pressed` +
keyboard operation analogous to the segment buttons, otherwise visual
decoupling; the double count resolved or deliberately kept. (Label:
`frontend`, `enhancement`)
**Decision: display-only (not clickable).** Instead of meeting the "click =
filter" expectation, the tiles are visually marked clearly as display-only,
so the impression of a control never arises in the first place.
Implementation: the tiles are non-interactive `<div>`s again (no
`<button>`, no `aria-pressed`, no keyboard operation); `.stat` deliberately
gets **no card/button look** (no border, no shadow, no hover, no pointer
cursor) and is thus visually decoupled from the clickable filter segments.
The closure severity is controlled exclusively via the segment buttons; the
earlier catch-all filter value `behinderung` in `matchesAmpel` is removed
again.
**Double count resolved:** the total construction-site count already
appears in the list header ("N construction sites"); the tile for it was
removed. The stats bar now only shows the closure-severity breakdown "full
closures"/"obstructions", which the list doesn't show. (Label: `frontend`,
`enhancement`)
**Superseded on 2026-08-14 by [A-12](./anforderungen/A-12-filterzeile-restdauer-kennzahlen.md)/E2.**
The "display-only" decision above solved the click-equals-filter mismatch by
removing the affordance; A-12 solves it by removing the *duplication* instead —
the numbers moved **into** the closure-severity buttons, which were already the
control, so there is one element per job rather than two. This entry stays `✅`
(it was done, and superseding is a different thing from undoing), and its
double-count resolution still holds: the total appears only in the list header,
the "Alle" button carries no number.

### ✅ #22 Badge contrast in dark mode
`styles.css:341`: `.badge { background: var(--bg) }`. In dark mode, `--bg`
(#16181c) is darker than the map surface `--surface` (#1f2329) — the badge
(e.g. "car") looks punched-out instead of like a resting chip.
**DoD:** badge surface in dark mode not darker than the map (a tinted
surface or accent border); light mode unchanged; WCAG AA contrast held.
(Label: `frontend`)
— **done**: a tinted surface via two dedicated tokens `--chip`/`--chip-border`
instead of reusing `--bg`. Badges sit on `--surface`, not on the page
background; in light mode, `--bg` only happened to fit by coincidence.
Light-mode values are word-for-word the old ones (`#f7f7f5` / `#d9dce1`), in
dark mode `#2a3038` (lighter than the map) with a lighter border `#434a54`
— with `--border` (#333941) the edge would be smeared into the chip's tone.
Calculated, not estimated (Playwright, one context each with
`colorScheme: 'light'`/`'dark'`, values from `getComputedStyle`): badge text
6.57:1 light / 5.90:1 dark, distance badge (`--accent`) 8.51:1 / 5.15:1 —
all above WCAG AA; in dark mode L(chip) 0.0289 > L(map) 0.0165,
surface↔map 1.19:1. `CACHE_SHELL` bumped to `v4` (shell file changed).

### ✅ #23 Vertical space above the map (desktop)
Header + search + three filter groups + stats stack vertically; at laptop
height (~1080p) the map only starts at ~40% of the viewport. Check a more
compact arrangement (filters/stats tighter or in one row side by side).
**DoD:** map visibly taller on 1080p (define a target value); mobile
layout and focus order unchanged. (Label: `frontend`)
**Decision: remove the stats bar entirely** rather than compact it. The
closure-severity breakdown ("full closures"/"obstructions") was requested to
be dropped outright to reclaim the space, on mobile in particular — not
reflowed into a tighter row. `docs/PRD.md`'s feature scope no longer lists a
stats bar. Implementation: `#stats` section removed from `index.html`,
`renderStats()` removed from `src/app.js`, `.stats`/`.stat` rules removed
from `src/styles.css`, the now-unused `statsAriaLabel`/`statVoll`/
`statBehinderung` keys removed from `src/lib/i18n.js`. `CACHE_SHELL` bumped
to `v7` (shell files changed).
**Moot since A-14 (2026-10-17).** The page whose vertical budget this fixed is
gone. The map is now the full-screen base layer, and the panel floats over it
([A-14](./anforderungen/A-14-vollbild-karte.md)/E1). The entry stays ✅ as the
record. The closure-severity breakdown it removed is back in two places, and
neither costs map height: the facet counts in the Sperrgrad buttons (A-12) and
the statistics tab ([A-15](./anforderungen/A-15-statistik.md)).

---

## Follow-up desktop UI fix (2026-07-28)

### ✅ #27 Unstyled Leaflet chrome in dark mode
A dark-mode desktop screenshot showed the zoom control, the map attribution
box, and marker popups as stark white boxes on the dark map —
`vendor/leaflet/leaflet.css` hardcodes white/black for all three and was
never themed, unlike every other control in the app. Same root cause as #22
(a vendored/default style not adapted for dark mode), just a different
element.
**DoD:** zoom control, attribution box, and popups themed with the app's
existing tokens in dark mode; light mode unchanged (it already matched
Leaflet's white defaults by coincidence, same as `--bg` did for badges
before #22). — **done:** `src/styles.css` overrides `.leaflet-bar a`,
`.leaflet-control-attribution`, `.leaflet-popup-content-wrapper`,
`.leaflet-popup-tip`, and `.leaflet-container a.leaflet-popup-close-button`
with `--surface`/`--text`/`--text-muted`/`--border`/`--accent`/`--chip`/
`--shadow` — no new dark-mode media query needed, since those tokens already
flip per scheme. Verified with Playwright screenshots (light + dark, map
view and an opened popup) and `npm test` (all green). `CACHE_SHELL` bumped
to `v8` (shell file changed). (Label: `frontend`)

---

## Follow-up on the "What's new?" feed (2026-07-28)

### ✅ #28 Keep generic-only changes out of the "What's new?" feed
A screenshot of the feed showed three of five items reading
"<Straße> — sonstige Angaben aktualisiert". That's the fallback note for a case
that changed only outside the observed fields (coordinates, `art`, mode of
transport): it says *something* is different but not what, so it can't answer
the app's actual question ("does this affect me?"). Whole runs consisted of
nothing else, and the noise pushed the items that do carry information out of
view. `data/CHANGELOG.md` is the opposite case — there the note belongs, it's
the record of what the data did.
**DoD:** no item with the generic note appears in the feed any more, runs left
empty by that show no bare timestamp heading, and `data/CHANGELOG.md` still
records the change. — **done:** the literal and the filter live in the new
shared, pure module `src/lib/changelog.js` (`GENERIC_CHANGE_NOTE`,
`meaningfulChanges`, `cleanChangelogEntry`, `hasFeedContent`,
`filterChangelogEntries`), imported by **both** sides so the string exists once:
`changelogEntry()` in `scripts/diff-data.mjs` no longer emits such a change,
`build-data.mjs` skips an entry that comes out empty, and `src/app.js` filters
on read as well — which is what cleans the entries already committed inside the
30-day window and any copy an installed service worker still holds. The
parity between `data/CHANGELOG.md` and `data/changelog.json` is **directional**
from now on (feed ⊆ Markdown); `scripts/test-changelog-feed.mjs` was extended
accordingly (writer side, reader side, mixed case, idempotency, malformed
entries, plus static checks that both sides are wired up and that `app.js`
carries no second copy of the literal). `data/changelog.json` cleaned in the
same pass. `CACHE_SHELL` bumped to `v10` (new shell file `src/lib/changelog.js`,
`src/app.js` changed). Follow-up on requirement
[A-6](./anforderungen/A-6-was-ist-neu-feed.md), which stays `🏁 done`.
(Label: `frontend`, `data`)

### ✅ #29 Popup room on area selection: measure, don't guess
Follow-up on [A-7](./anforderungen/A-7-baustellenflaechen.md). Selecting a case
with an area fits the map to it and opens the marker popup. Leaflet's popup
`autoPan` pans the map so the popup sits at the **map** edge — computed from
popup and marker alone, so it lands in the same place no matter what the fit
just did, and pushed 25–50 m of the just-fitted shape back out of view. The
first fix disabled `autoPan` for these markers and reserved a **fixed 170 px**
strip at the top of the fit. That worked but was a guessed number: a short
popup paid the same 170 px as a long one, and on a phone the strip squeezed the
shape into the lower third.
**DoD:** the reserved strip matches the popup that is actually shown, the
popup is never clipped, and the point-only path keeps today's exact `setView`
behaviour. — **done:** the popup is opened **before** `fitBounds` (safe now
that `autoPan` is off for these markers, so opening moves nothing), then
`popupPlatz()` reads its real `offsetHeight` and reserves exactly that, capped
at `AREA_FIT_POPUP_MAX_SHARE` (40 %) of the map height so a long info text
can't crush the shape on a small display. Measured against the live snapshot:
116–153 px reserved instead of a flat 170 (map 491 px tall on mobile, 628 px on
desktop; cap 196/251 px), so nothing came near the cap and no popup is clipped
— the common short popup gives 54 px of map back. Deliberately *not* "reserve
nothing when the popup exceeds the cap", which was the first idea: with
`autoPan` off that clips the popup at the map edge, and unreadable is worse
than shifted. Verified by 32 Playwright checks against real city geometry
(each multi-part case's fit spans all parts, popup stays inside the map,
point-only selection byte-identical to the pre-A-7 checkout).
**Note (2026-08-15):** the mechanism this built — `autoPan` off plus the
measured reserved strip — was removed by
[A-11](./anforderungen/A-11-auswahl-ohne-zoom.md): selection no longer fits
the map at all, and the popup's readability is back on Leaflet's default
`autoPan`. This entry stays as the record of why the strip was measured
rather than guessed while the fit existed. (Label: `frontend`, `a11y`)

### ✅ #30 Very large areas fit at a zoom where they read as a hairline
Also from [A-7](./anforderungen/A-7-baustellenflaechen.md). A case like
`2025V6065` (Waldstadt) is a ~1.9 km corridor whose polygon ring has 180
vertices; `fitBounds` correctly zooms out to ~13 to show all of it, where the
shape is about two pixels wide. E5 anticipated this ("`fitBounds()` naturally
zooms out to fit; the `maxZoom` cap only bounds the *tight* end"), so it is not
a defect — but it is the one case where the area adds little over the marker.
**Deliberately open, not planned.** Every option costs more than it returns
today: a `minZoom` floor would hide the extent, which is the whole point of the
feature; zoom-adaptive stroke weight is real complexity for a handful of cases;
and the line-geometry corridors already get the heavier 6 px stroke, so this
only touches polygons whose ring happens to be long and thin. Note also that
this was judged from screenshots with the OSM tiles intercepted — against real
street context a hairline corridor reads considerably better than against grey.
Revisit only if it comes up in practice.
**Closed as moot (2026-08-15) by
[A-11](./anforderungen/A-11-auswahl-ohne-zoom.md):** selection no longer
auto-fits anything, so no `fitBounds` remains that could zoom a 1.9 km corridor
out to hairline width. Nothing was implemented and nothing is left to revisit —
whoever zooms out far enough to see the whole corridor chose that view
themselves. (Label: `frontend`, `enhancement`)

---

## Mobile finding (2026-07-31)

### ✅ #31 Installed PWA ignores the device rotation lock
`manifest.webmanifest` declared `"orientation": "any"`. On Android, Chrome
maps that value to the WebAPK's `screenOrientation="fullSensor"`, which
rotates by sensor **regardless of the user's system rotation lock** —
`"any"` means "actively request all four orientations", not "defer to the
system". In a browser tab the manifest field is ignored, so the bug only
showed on the installed app, where it read as the app overriding a device
setting. The frontend itself never calls `screen.orientation.lock()`, so
the manifest was the sole cause.
**DoD:** the installed app follows the device rotation lock again; nothing
else about installation or display changes. — **done:** the `orientation`
member removed entirely (omitting it yields Android's default `user` mode:
rotates with the device but respects the lock — there is no manifest value
that expresses this, which is why the fix is a removal, not a different
value). `CACHE_SHELL` bumped to `v13` (the manifest is a shell file).
Already-installed users pick this up only when Chrome's periodic WebAPK
update check runs (typically within a few days of an app start), not on the
next launch. (Label: `frontend`)

### ✅ #32 The amber traffic-light dot reaches only ~2.5:1 in light mode
Found while measuring A-10, and it predates it: `--amber` (`#f08a00`) as a
**dot** against the surface it sits on gives **2.52:1** in a list item and in
a Sperrgrad filter button, **2.35:1** in an A-10 metrics chip — light mode
each time. Dark mode is fine throughout (7.3–8.6:1), which is exactly why
this never surfaced: it is the same "only visible if you test in light mode"
trap `CLAUDE.md` already records for `--amber` **as text**, one component
over. Red and green are unproblematic (5.5:1 / 5.0:1 in light).

Not currently a WCAG failure: every dot is `aria-hidden`, sits next to the
category in words, and has its own 1 px rim, so no information depends on it
(SC 1.4.11 covers graphical objects *required* to understand the content).
It is still the weakest link in the traffic-light palette, and the moment a
dot ever appears without its label, it becomes a real one.

**Deliberately not fixed inside A-10** ([see *E2 revised*](./anforderungen/A-10-kennzahlen-ergebnisliste.md#decisions-with-rationale)):
a chip-only amber would put a second amber on the page and break A-7/E4;
changing `--amber` globally also moves the marker and area colours of A-7/A-9
and needs its own pass over all three components.
**DoD:** either `--amber` darkened far enough for ≥ 3:1 in light mode against
`--surface`/`--chip` **with** markers and areas re-checked in both schemes, or
a documented decision that the dot stays decorative and the ratio is accepted.
Measured, not estimated, in all three theme states. — **done (2026-08-15),
the darkening path, but only for the page — not for the map:**

- **Light `--amber` is now `#cc7700`** (same 35° hue, darker). Measured
  rendered, not from the tokens, in all theme states (system-light,
  system-dark, explicit light under a dark OS, explicit dark under a light
  OS): the dot reaches **3.38:1** on `--surface` (list item, popup, Sperrgrad
  button) and **3.15:1** against `--chip`; the `.amp-teil` border stripe gets
  the same 3.38:1. Dark mode is untouched (`#ffb02e`, 8.64:1 / 7.29:1 —
  identical before and after). Red and green were already clear (5.52/5.03
  light) and stay unchanged.
- **`AMPEL_COLOR.teil` in `app.js` deliberately keeps `#f08a00`.** Markers
  and areas sit on the always-light OSM tiles, not on `--surface`, and there
  Teil must stay clearly lighter than Voll or the two are hard to tell apart
  on the map (the documented reason the value was chosen). The dot and the
  marker have diverged in dark mode since the dark palette existed
  (`#ffb02e` vs `#f08a00`); light mode now does the same. Verified in the
  same run: every teil stroke/fill in `.leaflet-overlay-pane` still renders
  `#f08a00` in all four states. This is *not* the "second amber" A-10/E2
  rejected — that was about two ambers among the page dots; all page dots
  stay one colour per scheme.
- **Regression proof:** `scripts/test-theme.mjs` section 8 now computes the
  WCAG ratio for all six dot/surface pairs (`--red`/`--amber`/`--green` ×
  `--surface`/`--chip`) in both palettes, statically — red at 2.52/2.35
  before the fix, green after. Writing it surfaced a latent parser gap: the
  test's `tokens()` didn't strip CSS comments, so a comment naming `--bg:`
  swallowed the light block's `--chip`; comments are stripped now. The
  A-10/E2-revised measurement table above stays as the historical record.
- `CACHE_SHELL` bumped to `v23` (`src/styles.css`, `src/app.js` are shell
  files). Comment sites quoting the old ~2.3:1/~9.7:1 numbers updated
  (`styles.css`, `app.js`, `CLAUDE.md`); "amber is not a text colour" still
  holds — ~3.4:1 is a dot's 3:1, not text's 4.5:1. (Label: `a11y`,
  `frontend`)

---

## Small-phone layout finding (2026-08-08)

### ✅ #33 On an iPhone SE the map starts below the fold, and a wrapped filter group looks broken
A screenshot at 375 × 667 showed two things. **The vertical budget:** header +
search + three filter groups measured **558 px of the 667 px viewport**, so the
map got 109 px — the whole first screen was chrome. Same complaint as #23, one
device class down; #23 removed the stats bar for laptop height and never looked
at the phone. **The ragged segmented control:** the "Zeitraum" group has four
buttons, needs ~450 px, and wrapped — but `.segments` separated its buttons with
`border-right`, which only draws between *columns*. The second row sat flush
against the first with no line between them, and the space beside the lone
"Alle" stayed bare container background, so the group read as a half-drawn box.
**DoD:** the map visible on the first screen at 375 px without scrolling, a
wrapped group looking deliberate, no horizontal overflow from 320 px up in both
languages, desktop untouched. — **done**, all measured with Playwright (Edge
channel, OSM tiles intercepted where relevant):

- **Separators come from a 1 px flex `gap` over the container's own background**
  instead of `border-right` per button — a gap draws in both axes, so a wrapped
  row gets its horizontal line. Buttons additionally got `flex: 1 1 auto`, which
  can only take effect once a group wraps (`.segments` is `inline-flex` and
  shrink-to-fit, so a single row has no free space) and fills the second row
  rather than leaving the bare strip.
- **A `@media (max-width: 480px)` block** tightens the header padding, `h1`
  (1.5→1.3 rem), the tagline, the search padding, and the filter row gap, and
  drops the segment font to 0.85 rem — at 0.92 rem the "Zeitraum" group needs
  ~450 px, at 0.85 rem **all three groups fit one row from 360 px up**, in DE and
  EN. Below that it wraps, which is now the tidy state, not a defect.
  **Clarified 2026-08-14** (the sentence reads as its own opposite and cost a
  round during A-13's refinement): "one row" means **per group** — each group's
  buttons on one line, the four-button "Zeitraum" group being the one that used
  to wrap. The three groups have never shared a line at phone width and cannot:
  they measure 186 / 304 / 253 px against 343 px at 375 px, so the filter block
  is 190 px tall in three rows, before A-12 as well as after it.
- `.search-status:empty` collapses to `min-height: 0` — deliberately *not*
  `display: none`: it is an `aria-live` region, and one removed from the
  accessibility tree may not announce text added the moment it returns.
- **Deliberately not done: pulling the "Umkreis suchen" button up next to the
  input.** That is the obvious remaining 49 px, and it was measured and
  rejected — the placeholder "Adresse in Karlsruhe (z. B. Kaiserstraße 1)" needs
  304 px of text width and has exactly 317 px at 375 px, so sharing the row cuts
  the example off mid-word on the very device this is for. Below 360 px it is
  clipped either way; that is no reason to clip it at 375 px too.

**Measured result** (`#map`'s top edge, dark and light identical): 375 px:
**558 → 447 px**, so the visible map grows 109 → 220 px. 320 px: 498 px ("Zeitraum"
still wraps, now cleanly). 360/390 px: 468 px. No horizontal overflow at 320,
360, 375, 390, or 430 px, in either language. **Desktop is untouched**: at
1280 px the filter block stays 64 px tall and `#map` starts at 278 px exactly as
before, and a pixel diff of the filter strip against a `git archive HEAD`
checkout shows 48 of 307 200 pixels differing by ≤ 10/255 in light mode and 0 in
dark — antialiasing along the separators, no layout change. `CACHE_SHELL` bumped
to `v16` (`src/styles.css` is a shell file). (Label: `frontend`)
**Moot since A-14 (2026-10-17).** The map can no longer start below the fold,
because it fills the viewport ([A-14](./anforderungen/A-14-vollbild-karte.md)/E1).
On a phone the three filter groups no longer wrap at all: they share one
horizontally scrolling row in the sheet (A-14/E5). Two of the fixes live on.
The gap-based separators are in `src/shell.css`, where a group that wraps still
draws its lines. The `≤ 480 px` header rules in `src/styles.css` now serve only
the legal pages. The measurements above describe a page that no longer exists.
The entry stays ✅ as the record.

### ✅ #34 The "Was ist neu?" dialog has two scrollbars, and the outer one leads into an empty box
A `<dialog>` gets `overflow: auto` from the UA stylesheet, so `max-height: 80vh`
turned the dialog itself into a scroll container **next to** `.whats-new-body`,
which had its own `max-height: calc(80vh - 6rem)` plus `overflow-y: auto`. Two
bars side by side, and the outer one had a range of **9001 px** at 1280 × 900:
dragging it (or a wheel over the heading, or scroll chaining past the bottom of
the body) pushed heading, note and all 42 entries out of the 713 px frame and
left an empty white box. What produces the outer bar in the first place is a
Chromium detail worth knowing: it adds the body's overflowing children to the
dialog's scrollable overflow region even though the body already clips them —
`contain: paint` on the body takes that region from 9001 px back to 0, and an
isolated `div`-in-`div` repro does *not* show the effect, so the ancestor being
a top-layer `<dialog>` is part of it.
**DoD:** exactly one scrollbar, no user-reachable outer scroll (bar, wheel,
chaining, focus), heading and note pinned, the last entry still reachable, the
short-content states unchanged. — **done**:

- `.whats-new-dialog` is now a `display: flex; flex-direction: column` frame
  with `overflow: clip` (cancels the UA `overflow: auto`; it also covers
  browsers without `contain`), `.whats-new-body` is `flex: 1 1 auto;
  min-height: 0; overflow-y: auto; contain: paint`.
- **The body's `max-height: calc(80vh - 6rem)` is gone**, and not only because
  of the second bar: the reserved constant is in `rem` while the cap it is
  subtracted from is in `vh`, so it fit at exactly one root font size. Measured,
  heading + note come to 87 px against the reserved 96 px at a 16 px root and to
  108.6 px against 120 px at 20 px — the body was always a few px short and the
  dialog never reached its own 80vh cap. The flex layout derives the height
  instead, so the frame now measures exactly the cap: 720 px at 900 px viewport
  height, 717 at 896, 534 at 667.
- **Measured before → after** (Playwright, four configurations): outer
  scrollable range 9001 → **0** px at 1280 × 900, 11670 → 0 at 414 × 896,
  13027 → 0 at 375 × 667, 11442 → 0 at 1280 × 900 with a 20 px root. A wheel
  over the heading moved the frame 1500 → 0 px, scroll chaining out of the body
  9001–13027 → 0, a focus jump to an element at the end of the list 0 → 0. The
  body itself still scrolls its full 9044 px, the heading does not shift while
  it does (0 px), and the last entry stays reachable. Short content still
  shrinks the frame instead of stretching it: 168 px for the empty state,
  300 px for a single run.
- `CACHE_SHELL` bumped to `v17` (`src/styles.css` is a shell file).

**Follow-up, same day — the first version of this fix shipped a regression.**
`display: flex` sat on the plain `.whats-new-dialog` rule, and **author styles
beat the UA origin whatever the specificity**, so it overrode
`dialog:not([open]) { display: none }`: on GitHub Pages the *closed* dialog was
part of the page, an unopened box between header and search field, no backdrop,
left two thirds covered by the map that follows it in the DOM. `display` now
sits on `.whats-new-dialog[open]` next to the fade, with the reason written
above the rule. What let it through is worth more than the fix: every probe and
every screenshot of the original round clicked the button first, and an *opened*
dialog looks correct in both versions. The closed state is now part of the
check — `display: none`, a 0 × 0 client rect, `#search-form`/`#map`/document
height unchanged (126/278/1126 px desktop, 114/410/1774 px mobile), and the
initial page screenshot **byte-identical** to the pre-#34 checkout at 1280 × 900
and 414 × 896. `CACHE_SHELL` → `v18`. (Label: `frontend`)

---

## Desktop layout finding (2026-08-14)

### ✅ #35 On desktop the list hangs below the map instead of ending with it
Reported from a 1280 px screenshot: the map is not flush with the list, and the
list therefore sticks out at the bottom. The cause is that both columns sized
themselves independently — `#map { height: 70vh }` and `.liste { max-height:
70vh }` — while only the list column also carries `.list-status` ("177
Baustellen") above its list. So the list column's stack came to 70vh + 39 px,
`align-items: stretch` grew *both* wrappers to that height, and the 39 px showed
up twice: as list overhang below the map's bottom edge, and as empty background
under the map inside its own stretched wrapper. Measured identically at
1280 × 800, 1440 × 900 and 900 × 800, and in both schemes — it is not a
viewport-specific rounding effect but the layout as written.
**DoD:** map and list end on the same line at every desktop width, the list
still scrolls rather than pushing the column open, the status line stays
readable, mobile untouched. — **done**:

- **One height for both columns:** `--column-height: max(70vh, 320px)` on
  `.content` in the `min-width: 900px` block, set as `height` on `.map-wrap`
  **and** `.list-wrap`. `#map` becomes `height: 100%` of it (its base
  `min-height: 320px` is switched off there, because the floor now lives on the
  column), and `.liste` takes what is left below the status line via
  `flex: 1 1 auto; min-height: 0; max-height: none` — the `min-height: 0` is
  what lets a flex item scroll instead of growing its column, the `max-height:
  none` drops the mobile 60vh cap that would otherwise still win.
- **`.list-status { flex: none }`**, which is the part that is easy to miss: the
  column is now shorter than its content, so flexbox distributes the shortfall
  over *every* item, and `.list-status` carries an explicit `min-height: 1.2em`
  that replaces the automatic content-based minimum. With `box-sizing:
  border-box` that let the line be squeezed to 19 px including its 2 × 8 px
  padding, clipping "177 Baustellen". Caught by measuring `scrollHeight -
  clientHeight` on the status element, not by looking at the screenshot.
- **Measured before → after** (Playwright, Chrome channel, OSM tiles
  intercepted): distance from the list's bottom edge to the map's bottom edge
  **39 → 0 px** at 1280 × 800, 1440 × 900 and 900 × 800, in light and dark.
  `#map` keeps its exact top and height (278–838 px at 1280 × 800), the document
  shrinks 1025 → 986 px, the list keeps a scroll range of ~20 400 px, and the
  status line's overflow is 0 px with its full text. **Mobile is untouched**:
  the 414 × 896 screenshots are byte-identical to a `git archive HEAD` checkout
  in both schemes.
- The map's top edge stays level with the *status line*, so the first card still
  begins 39 px lower — that offset is the list's own label and is deliberate;
  reserving the same 39 px above the map would just give back the space #23
  removed. `CACHE_SHELL` bumped to `v20` (`src/styles.css` is a shell file).
  (Label: `frontend`)

**Moot since A-14 (2026-10-17).** Map and list no longer sit in two columns
that could end at different lines. The map is the full-screen base layer, and
the list scrolls inside the side panel
([A-14](./anforderungen/A-14-vollbild-karte.md)/E1, E2). `--column-height` went
with the old layout. The entry stays ✅ as the record. Its lesson still holds
in the panel. A flex item that must scroll needs `min-height: 0`. An item with
an explicit `min-height` loses its content-based minimum and can be squeezed
until it clips.

---

## Finding from the A-14 refinement (2026-10-17)

### ✅ #36 Run `npm test` in CI, not only locally
While refining the interface rebuild
([A-14](./anforderungen/A-14-vollbild-karte.md),
[ADR-005](./adr/ADR-005-neuaufbau-oberflaeche.md)), an inventory of the UI
guards found that **no workflow runs the test suite**. The only workflow,
`.github/workflows/update-data.yml`, runs `scripts/build-data.mjs`, so
`npm test` runs only when a session remembers to. That has been enough for
small, single-session changes. A rebuild spread over several commits and
possibly several sessions is exactly where a forgotten run lets a red guard
reach `main`, and Pages deploys `main` immediately.
**DoD:**
- A workflow runs `npm test` on push and on pull requests, on Node 18 or
  newer, without `npm install`. The suite is plain Node scripts and needs no
  `node_modules`.
- Pure data commits are skipped (`paths-ignore: ['data/**']`), so the 4-hourly
  Action does not trigger a test run each time.
- The README's Action section mentions it.
- A failing run is proven once: a deliberately broken guard on a throwaway
  branch must turn the check red.

Recommended as step 0 of A-14. (Label: `setup`)
**Done (2026-10-17):**
- `.github/workflows/test.yml` runs `npm test` on push and pull requests,
  with `paths-ignore: data/**`, `actions/checkout@v5`, `actions/setup-node@v5`
  and Node 22.
- The red run is proven. A temporary commit on the A-14 branch changed one
  character of the attribution, and the run failed exactly at
  `test-attribution.mjs` ("Footer-Nennung ist wortgleich …"). The commit was
  then dropped, and the next run was green.
- The first attempt used the v4 actions. Their runtime triggered GitHub's
  Node 20 deprecation warning, hence v5. `update-data.yml` still uses v4 and
  draws the same warning. It is left alone here because it is the production
  data workflow and outside this task.

---

## Findings from the A-14 implementation (2026-10-17)

### ✅ #37 Light-mode Teil markers reach only 1.8:1 against the light map tiles
Status: done (2026-12-22): decided and implemented as [A-20](./anforderungen/A-20-teil-marker-kontrast.md)

Found while computing A-14's map contrast. In light mode the map colours are
exactly A-7's former `AMPEL_COLOR` values: A-14/E8 kept them by its
Definition of Done. Measured against the median luminance of the untinted OSM
tiles (0.700, a 200 × 200 px area without features, decoded from a screenshot
with real tiles):

| Light-mode colour | against the tiles | against the marker's white ring |
|---|---|---|
| `--map-voll` `#c02626` | 4.24:1 | 5.92:1 |
| `--map-gering` `#197a3d` | 3.86:1 | 5.39:1 |
| `--map-teil` `#f08a00` | **1.80:1** | **2.52:1** |
| `--map-search` `#1b4b73` | 6.53:1 | — |

The white ring itself reaches only 1.40:1 against the light tiles, for every
marker. A Teil marker therefore has no edge that reaches the 3:1 a graphical
object needs (WCAG 1.4.11). Only its hue sets it apart from the tiles. This is
the 2.52:1 #32 found for the dot. #32 fixed the dot; the map deliberately kept
`#f08a00`, so that Teil stays clearly lighter than Voll on the always-light
tiles (CLAUDE.md). Not new, then: this has been the marker colour since A-7.
Dark mode is fine, with Teil at 7.44:1 against the darkened tiles. The list
states every closure severity as text, so the map is not the only means. That
makes this a finding, not a blocker.

Options, none decided:
- **A dark ring for markers in light mode.** The fill stays, and the ring gives
  every marker a ≥ 3:1 edge. It amends A-9/E6 ("markers unchanged").
- **A darker `--map-teil` in light mode.** This runs into the reason Teil is
  lighter than Voll. The two must stay apart on the tiles by more than hue.
- **Accept it** and record why.

**DoD:** a decision is recorded. If something changes, a light-mode Teil marker
reaches ≥ 3:1 at one of its edges (tile/ring or ring/fill), computed against
real tiles as in A-14, and Voll and Teil still read apart. (Label: `a11y`,
`frontend`)

**Decision and result (2026-12-22):** Option 2, chosen by the idea's
originator. In light mode, `--map-teil` is `#cc7700`, the dot's `--amber`
value. Both changed options alter the UI visibly and revise an earlier
decision. Under PROZESS.md that makes this a requirement, so the figures and
the decision live in [A-20](./anforderungen/A-20-teil-marker-kontrast.md),
and A-14/E8 carries a revised block.

Measured against real tiles, the median luminance of the full start view is
0.665. Ring/fill reaches **3.13:1** (2.42 before), fill/tile 2.13, and
tile/ring stays 1.47. Voll ↔ Teil: ΔE 16.6 normal and 18.2 protan, with Teil
still twice as light as Voll. The dark ring (Option 1, 8.6:1) was turned
down: it loses the white separation between overlapping markers. `#b86b00`
fails the distinguishability floors. Dark mode is pixel-identical to before,
and `CACHE_SHELL` is v39. **DoD met.**

## Finding after the A-16, A-2 and A-17 release (2026-10-18)

### ✅ #39 Focus rings in the filter row are cut off
Status: done (2026-10-18)

Reported from a phone with a screenshot: the district select's blue frame had
no top edge. Chrome on Android leaves the focus ring on a select after a
choice, so everyone who picks a district sees it, not only keyboard users.

Measured against every clipping ancestor of each control:
- **The select, phone only.** Its ring sits 4 px outside the box (2 px offset,
  2 px wide). On a phone the filter row scrolls sideways, and a scroller clips
  on both axes, because `overflow-x: auto` turns `overflow-y` to `auto` too.
  With no top padding, the row cut 3 of those 4 px off the top. On desktop
  nothing was cut.
- **The segment buttons, at every width.** The page-wide ring (3 px, offset
  2 px) lies outside the button, and `.segments` clips with
  `overflow: hidden` to round its corners (#33). That took the ring's top and
  bottom off entirely, 10–15 px per button, on desktop too. Only a keyboard
  shows this ring, which is why nobody had noticed.

Fix, in `src/shell.css` only:
- The phone's `.filters` row gets 0.3rem of top padding and a negative top
  margin of the same size. The row and everything below it stay where they
  were: geometry measured unrounded before and after is identical to
  0.01 px at 320, 414 and 1280 px.
- `.segments button:focus-visible` draws its ring inside the button
  (`outline-offset: -3px`), as the tabs do. On the filled active button the
  ring takes `--accent-contrast`, because in light mode `--focus` has
  `--accent`'s own value. Inside that button the plain ring would reach 1.00:1
  in light mode and 1.34:1 in dark mode.

Verified with the same probe before and after. No ring is cut any more at
320, 414 or 1280 px in either scheme; before, the select lost 3 px and the
buttons 10–19 px. The inset ring reaches 9.13:1 in light mode (inactive and
active) and 8.17:1 / 7.19:1 in dark mode (inactive / active).

Not covered: at 320 px a button that lies partly beyond the row's right edge
stays partly hidden when it gets focus. Chrome does not scroll a partly
visible element on focus; `Teil` keeps 10.72 px hidden, before and after
alike. It is never entirely hidden, and that is what WCAG 2.4.11 asks.

**DoD:** every focus ring in the filter row is complete at 320, 414 and
1280 px in both schemes, and the row does not move. (Label: `a11y`,
`frontend`)

## Findings from the ponytail review (2026-10-18)

A review of the whole repository with the `ponytail-review` skill: four parallel
area reviews (pipeline, client, service worker and security, tests). Each
finding was checked again at the lines it names. It produced 37 findings. The
idea's originator chose the nine below to fix. Each was proven before and
after the fix, by a replay, a test or a browser check. No cross-site scripting
path was found: hostile text in every data field rendered as text.

### ✅ #40 Multi-part cases change with the WFS order
Status: done (2026-10-18)

`dedupeFeatures()` took a case's first Point as the marker and joined its
shapes in arrival order, and the WFS order changes between runs. Replaying the
snapshot history from 2026-07-28: 38 of 201 data commits with a changed site
were only reorderings, and 491 of 989 "geändert" lines were noise. The marker
of Elisabeth-Großwendt-Straße flipped 61 m back and forth. The features are
now sorted by geometry before merging; A-7 records "E8 revised again". An
offline replay showed one re-pick of 39 cases with the generic note, so
nothing reached the feed, and then no change in any order. In production the
first run on the new code (2026-10-18, 20:33, commit `3798629`) re-picked 15
cases; the replay's 39 came from the extra points its fixture had to invent.
The same commit carries #45's two sites, all 17 lines with the generic note.
One re-pick moved a site at a crossing on a district boundary
(Sophienstraße/Reinhold-Frank-Straße) from Innenstadt-West to Weststadt. The
next run found no change, and the four data commits up to 2026-10-20 carry a
single generic note, for a polygon the city redrew.
**DoD:** the same parts give the same feature in any order
(`test-build-data.mjs`). (Label: `data`)

### ✅ #41 A new shell version could be precached with old files
Status: done (2026-10-18)

The install ran `cache.addAll(SHELL)` with the default cache mode, so the
browser's HTTP cache could answer, and Pages keeps files fresh there for 10
minutes. A version found within that time was filled with the previous
version's files. It kept them until the next `CACHE_SHELL` bump; "Neu laden"
ran old code. The shell is now fetched with `cache: 'reload'`. Checked against
a Pages-like server (max-age=600): the new precache now holds the new files.
**DoD:** test-pwa checks the install's `cache: 'reload'`. (Label: `frontend`)

### ✅ #42 Activating deleted other sites' caches on the shared origin
Status: done (2026-10-18)

`activate` deleted every cache but its own two. All sites on
ahirrea.github.io share the origin's cache storage; the Lieferkarte keeps
`lieferkarte-shell/-data/-tiles-v6` there. It now deletes only `bauwatch-*`
caches. Checked: a `lieferkarte-tiles-v6` cache now survives a BauWatch
activation.
**DoD:** test-pwa checks the prefix filter and the cache names. (Label:
`frontend`)

### ✅ #43 With a full sheet, district and search views landed wrong
Status: done (2026-10-18)

With the sheet at full, `chromeInsets()` left −24 px of map. A district fit hit
zoom 15 at the wrong spot, and a search centred under the search bar. Views
now aim at the half sheet. Measured at 414 px:
- Durlach: zoom 15 → 12, visible after lowering 26 % → 100 %.
- The search target: y=56 → y=232 in the free map.
**DoD:** checked in the browser at 414 × 896. (Label: `frontend`)

### ✅ #44 After a marker tap the list row was cut off
Status: done (2026-10-18)

On the collapsed sheet, a marker tap bottom-aligned the row with a 32-px
sliver. Opening the sheet showed 24 of 118 px. A row taller than the visible
box now aligns its top; now all 118 px are visible.
**DoD:** checked in the browser at 414 × 896. (Label: `frontend`)

### ✅ #45 "bus" in street names marked sites as ÖPNV-only
Status: done (2026-10-18)

The pattern matched "Busenbacher Str." and "Buschwiesenweg", so both sites
were missing from the "Auto" filter. "bus" now counts only as a word end or
before a bus word. Across all 248 snapshots only those street names change.
**DoD:** both real titles and five bus words in `test-classify.mjs`. (Label:
`data`)

### ✅ #46 "Zurück zur Karte" mixed old and new files after a release
Status: done (2026-10-18)

The legal pages linked to `index.html`, which is not a shell path (only `./`
is). After a release the page came from the network and its scripts from the
old precache. The four links now point to `./`. Checked: the page stays
consistent until the update.
**DoD:** test-pwa compares page references with SHELL as written, and
test-rechtstexte expects `./`. (Label: `frontend`)

### ✅ #47 A growing search bar covered the zoom "+" and the sheet handle
Status: done (2026-10-18)

`--searchbar-bottom` was re-measured only when the head resized. On a phone,
though, the search bar is `position: fixed`, outside the head. After "nicht
gefunden" the bar reached 106 px while the variable stayed at 60 px. The
observer now watches the bar too; the zoom control and a full sheet start
below it.
**DoD:** checked in the browser at 414 × 896. (Label: `frontend`)

### ✅ #48 CHANGELOG.md repeated its intro before every entry
Status: done (2026-10-18)

The header cut ended at the first blank line, so the intro sentence stayed and
came back with every run: 246 copies. `prependChangelogText()` now keeps
everything from the first entry heading. The committed file lost exactly 245
intro lines and their blank lines; all 246 entries stay.
**DoD:** three prepends and the committed file in `test-build-data.mjs`.
(Label: `data`)

## Further findings from the ponytail review (2026-10-18)

These are the review's other 28 findings. Their numbers follow the review: the
backlog number is the review number plus 39, as for #40–#48. Each case below
was checked at the lines it names, and each fix is the smallest the review
found. The review counts #49–#67 as "should fix" (rarer bugs, risks and
missing tests) and #68–#76 as "nice to have". #58 and #60 are
still in [`BACKLOG.md`](./BACKLOG.md).

### ✅ #49 After a load error the status line gives the wrong advice
Status: done (review finding 10)

`renderStatus()` (`src/ui/list.js:73-95`) knows only "list empty". After a
failed load, the next filter click replaces "konnten nicht geladen werden"
with "Filter lockern oder „Alle" wählen". Switching the language turns "nicht
verfügbar" into "wird geladen …" for good. **Fix:** `renderStatus()` checks
`state.loadError` and `state.geladen` first; `loadData()` stops writing the
status itself.
**DoD:** after a failed load the error survives filter clicks and the language
switch, in DE and EN. (Label: `frontend`)

**Done 2026-12-21.** `renderStatus()` (`src/ui/list.js`) now decides the line
from the load outcome first: load error, still loading, no data at all, and
only then the filter counts and advice. It also sets `is-error`. `loadData()`
no longer writes the line itself; it calls `renderStatus()`. The language
switch puts `#stand` back to "nicht verfügbar" after `applyI18n()` has reset
it to its `data-i18n` text. The same fix covers a third case the review did
not name: with an empty snapshot, the first filter click replaced "Zurzeit
sind keine Baustellendaten vorhanden" with "Filter lockern …". Browser check
with the data request aborted: the error and "nicht verfügbar" survive three
filter clicks and the switch to EN and back. The old checkout fails 6 of
these 8 checks, and a normal load still shows the count in DE and EN.

### ✅ #50 A page left open never loads newer data
Status: done (review finding 11). **Decided by the user on 2026-12-21:** a
technical task, not a requirement, with a threshold of one hour.

`loadData()` runs only at boot (`src/app.js`). An installed app resumed after
hours shows the old snapshot. After midnight a site still says "noch 1 Tag"
instead of "endet heute". **Proposal:** on `visibilitychange`, reload when the
last fetch is older than an hour.
**DoD:** a decided threshold, and a resumed page shows the current snapshot and
today's day counts. (Label: `frontend`)

**Done 2026-12-21.** `src/app.js` listens for `visibilitychange` (and a
`pageshow` from the back/forward cache). A page becoming visible fetches the
snapshot again when `needsReload()` (the new pure `src/lib/refresh.js`,
tested by `scripts/test-refresh.mjs`) says so: no fresh answer yet, the last
one at least an hour old (`RELOAD_AFTER_MS`), or the local calendar day
changed since. The day rule is an addition to the decided threshold: without
it, a 20-minute break across midnight would keep "noch 1 Tag". Only network
answers count as fresh; an offline answer from the service worker's cache
does not hold off the next try. One load at a time: a resume during a load
joins it. A refresh keeps the list on screen (no "wird geladen …"), and
`render()` keeps filters, district, search and selection; the selected
site's popup is reopened, since `render()` rebuilds the markers; the sheet is
not touched. A failed refresh keeps the snapshot on screen without an error
line. After a failed first load (#49), the next resume retries and a success
clears `state.loadError`. If the "Neu" tab is shown, its feed is fetched
again too. `CACHE_SHELL` v37. Browser check against a `before/` checkout
(fixed clock, scripted visibility, data via `page.route`): 19/19 green after,
8 of the 19 fail before (no fetch, old stand, "noch 1 Tag", no retry).

### ✅ #51 A slow search answer overrides a district chosen after it
Status: done (review finding 12)

`wireSearch()` does not check, after `await geocode(q)`
(`src/ui/search.js:51`), whether something else was chosen in the meantime.
Search "Kaiserstraße", pick Durlach before the answer arrives, and Durlach is
replaced by the search. **Fix:** a sequence number per search drops a stale
answer, and choosing a district always clears the search (`src/app.js:244`).
**DoD:** checked in the browser with a delayed Nominatim stand-in. (Label:
`frontend`)

**Done 2026-12-21.** `wireSearch()` (`src/ui/search.js`) numbers every
search; `clearSearch()` moves the number on, frees the busy flag and the
search button, and an answer (or error) whose number is stale is dropped.
Choosing a district now calls `clearSearch()` and `clearSearchCircle()`
always, not only with a result on screen (`src/app.js`). Browser check at
1280 px: Nominatim stood in by `page.route` with a 2 s delay and a made-up
hit, search "Kaiserstraße", Durlach chosen 200 ms later. Durlach stays, no
search result, no reset button, the button is free; an ordinary search
afterwards still works and replaces the district. In the old checkout the
late answer replaced Durlach.

### ✅ #52 Landscape phone: the popup opens behind the sheet
Status: done (review finding 13)

Below 500 px of height there is no half sheet, so `setSheet('half')` from a
list selection is turned into "full" (`src/ui/panel.js:92`), and the popup lies
entirely behind the sheet. **Fix:** on short screens fall back to collapsed,
not full.
**DoD:** at 844 × 390 a row tap shows its popup. (Label: `frontend`)

**Done 2026-12-21.** `setSheet()` (`src/ui/panel.js`) turns a "half" that
short screens lack into "collapsed"; any other unknown state still opens the
sheet. That alone was not enough: at 390 px the collapsed head leaves about
150 px of map, and a long description pushed the popup's tip and marker under
the sheet. Popups therefore get Leaflet's `maxHeight`, set with the autoPan
padding from the uncovered map (`popupPadding()` in `src/ui/map.js`), so a
tall one scrolls inside. Browser check at 844 × 390: full sheet, row tap, the
sheet drops to collapsed and popup and tip lie between search bar and sheet;
the handle still opens to full. Portrait (414 × 860) still steps full → half
with the popup above the sheet. In the old checkout the sheet stayed full and
the popup lay behind it.

### ✅ #53 "Neu laden" does nothing in a second window
Status: done (review finding 14)

With the app open twice, the first click activates the new worker. In the
second window the captured worker is already active, so `SKIP_WAITING`
changes nothing and no `controllerchange` follows (`src/ui/pwa.js:26`). The
button greys out and the banner stays. **Fix:** if `worker.state ===
'activated'`, reload directly.
**DoD:** checked with two contexts sharing one service worker. (Label:
`frontend`)

**Done 2026-12-21.** The banner button (`src/ui/pwa.js`) reloads directly
when its worker is already `activated`. Otherwise it sends `SKIP_WAITING` as
before. Browser check: two pages of one context, both controlled, then a
bumped `CACHE_SHELL` in the served copy. Both pages show the banner; after A's
click, B's click reloads B. In the old checkout B's banner stays. A static
guard in `test-pwa.mjs` keeps the direct reload in `zeigeUpdateBanner()`.

### ✅ #54 Offline, the feed link opens a dead page
Status: done (review finding 15)

The offline fallback returns the start page's body under the requested path
(`sw.js`, `navigationAntwort()`). Under `feeds/alle.xml` every relative path
points into `feeds/`, so the page is unstyled and stays at "wird geladen …".
**Fix:** `return Response.redirect(INDEX_URL, 302)` instead of the body.
**DoD:** offline, `feeds/alle.xml` lands on the working start page. (Label:
`frontend`)

**Done 2026-12-21.** `navigationAntwort()` (`sw.js`) answers an offline
navigation it has no page for with `Response.redirect(INDEX_URL, 302)`, as
long as the start page is cached. Browser check served under the
`/BauWatch-KA/` sub-path, with same-origin cut off by `context.route`:
`feeds/alle.xml` ends at `…/BauWatch-KA/`, styled, with the list from the
cached snapshot. The old checkout stays at `…/feeds/alle.xml` with no list.
A static guard in `test-pwa.mjs` checks the redirect. The `sw.js` comment
names "the Atom feed", not its path: `test-feed.mjs` fails on any `feeds/`
in `sw.js`, comments included. `CACHE_SHELL` `v32` → `v33` for the package.

### ✅ #55 An HTTP error or a stalled response shows no data despite a cached copy
Status: done (review finding 16). **Decided by the user on 2026-12-22:** a
technical task, with a stall timeout of 4 seconds.

`datenAntwort()` (`sw.js`) falls back to the cache only on a network error.
A 503 from Pages or a 403 from a proxy reaches the page as "konnten nicht
geladen werden", although a copy is cached. A stalled response leaves the list
loading for good. **Fix:** treat a response without `ok` as a failure. For a
stall, answer from the cache after a few seconds and let the network response
update the cache later.
**DoD:** 503 and a stalled response both show the cached snapshot, marked
offline. (Label: `frontend`)

**Done 2026-12-22.** `datenAntwort()` (`sw.js`) answers from the cache, marked
`X-Bauwatch-Cache: hit`, on a network error, on an answer without `ok`, and
when no answer arrived within `DATA_TIMEOUT_MS` (4000). After a timeout the
request keeps running (`event.waitUntil`), and a late answer still updates
the cache; the page picks it up on its next load, which #50 triggers because
a cached answer does not count as fresh. With nothing cached (a first visit)
the network's own outcome passes through, and a slow first answer is waited
for rather than failed. The rule covers all three data paths. `test-pwa.mjs`
now runs `sw.js` in a vm with stubbed caches and fetch (good answer, 503, 403,
network error, stall with a late answer, and the three first-visit cases); 4
of those checks fail against the old `sw.js`. Its `navigator.onLine` guard
now reads `ladeSnapshot()`, where the fetch lives since #50. Browser check with
a real service worker (414 and 1280 px): 8/8 green after; before, a 503 showed
the load error and a stall stayed at "wird geladen …" (6 of 8 fail).
`CACHE_SHELL` v38.

### ✅ #56 One malformed character in the city's text stops every data run
Status: done (review finding 17)

`stripHtml()` (`src/lib/format.js:28`) passes `&#12345678;` to
`String.fromCodePoint`, which throws a RangeError, so `main()` exits 1 on every
run until the city fixes the text. **Fix:** decode only code points up to
`0x10FFFF` and keep the entity otherwise, plus a test case.
**DoD:** `stripHtml('a &#12345678; b')` does not throw (`test-format.mjs`).
(Label: `data`)

**Done 2026-12-21.** `stripHtml()` decodes decimal and hex entities
(`&#…;`, `&#x…;`) only for valid Unicode scalar values (1 to `0x10FFFF`,
no surrogates) and leaves every other entity as written. Hex entities were
not decoded at all before. `test-format.mjs` has nine new cases (out of range
decimal and hex, a surrogate, NUL, valid decimal, hex and astral); five of them
fail against the old code, one with the RangeError. `CACHE_SHELL` `v30` →
`v31`, since `src/lib/format.js` is shell.

### ✅ #57 Control characters make the Atom feed invalid
Status: done (review finding 18)

`xml()` (`scripts/feed.mjs:32-37`) escapes `& < > "` but passes characters XML
forbids, such as U+000B from Word. One such title makes `feeds/alle.xml`
invalid for 30 days. None of the 248 snapshots has one so far. **Fix:** strip
`[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]` in `xml()`.
**DoD:** a title with U+000B still gives well-formed XML (`test-feed.mjs`).
(Label: `data`)

**Done 2026-12-21.** `xml()` in `scripts/feed.mjs` strips `XML_FORBIDDEN`
before escaping: C0 controls except tab, LF and CR, U+FFFE/U+FFFF, and lone
surrogates (the regex has the `u` flag, so a valid surrogate pair is one code
point and survives). Without that, Node would have written a lone surrogate as
U+FFFD, valid but silently changed. `test-feed.mjs`'s `wellFormed()` now also
rejects any character outside XML 1.0's `Char` production, and a new case
renders titles, a change note and a district with U+000B, NUL, U+001F,
U+000C, U+FFFF and a lone surrogate. Against the old `xml()` three checks fail
("character U+000B is not allowed in XML 1.0"); with the fix all pass. The
committed `feeds/alle.xml` regenerates byte-identical (no snapshot had such a
character). `feed.mjs` is not shell, so no `CACHE_SHELL` bump.

### ✅ #59 A push to main during a data run discards its commit
Status: done (review finding 20)

The workflow pushes without fetching first (`update-data.yml`). A push to
`main` between checkout and push, such as a release, makes the data push fail.
Its changes then appear 4 h later, and a site that came and went in between
never reaches the history. **Fix:** `git pull --rebase` before `git push`.
**DoD:** a replay with two clones lands both commits. (Label: `data`)

**Done 2026-12-21.** The commit step now runs `git pull --rebase --autostash
origin <branch>` before `git push origin HEAD:<branch>`, up to three times if
another push wins the race; a rebase conflict aborts and fails the job with an
error. The branch is `GITHUB_REF_NAME`, so a dispatch with `ref=<branch>` still
pushes to that branch. The explicit `git add` list is unchanged (ADR-006).
Replayed locally: a bare repo, a shallow clone A (like `actions/checkout`)
with a new snapshot and a clone B that pushed a release in between. The step's
script, cut verbatim from the YAML and run with `bash -e`, put both commits on
the remote (release, then the data commit on top). The same replay with
`main`'s old step was rejected and lost the data commit.

### ✅ #61 CI tests on Node 22, the data build runs on Node 20
Status: done (review finding 22)

Code using a newer API (`Map.groupBy`, say) passes CI and crashes every data
run. Node 20 has been out of support since 2026-04-30. **Fix:**
`node-version: "22"` in `update-data.yml`.
**DoD:** both workflows name the same version. (Label: `setup`)

**Done 2026-12-21.** `update-data.yml` now sets `node-version: "22"`, the
same as `test.yml`. The action versions still differ (`actions/checkout` and
`actions/setup-node` `@v4` in the data workflow, `@v5` in the Tests workflow);
left as they are, a possible follow-up. That follow-up is now
[#77](#-77-the-data-workflow-uses-older-action-versions-than-ci), done the
same day.

### ✅ #62 The time-zone regression tests cannot fail in CI
Status: done (review finding 23)

`test-format` and `test-build-data` guard two old date bugs that show only
outside UTC, and the CI job runs in UTC; `test-format.mjs`'s header says so
itself. **Fix:** `env: TZ: Europe/Berlin` on the test job.
**DoD:** reverting either date fix turns CI red. (Label: `setup`)

**Done 2026-12-21.** The test job in `.github/workflows/test.yml` sets
`env: TZ: Europe/Berlin` at job level; nothing else in the workflow changed.
Proved locally by reverting each fix in turn. Removing the date-only ISO branch
from `parseDate()` (`src/lib/format.js`) passes `test-format.mjs` with
`TZ=UTC` and fails it with `TZ=Europe/Berlin` (2 failures: ISO and dd.mm.yyyy
give different instants; ISO is not local midnight). Going back to
`toISOString()` in `toIso()` (`scripts/build-data.mjs`) passes
`test-build-data.mjs` with `TZ=UTC` and fails it with `TZ=Europe/Berlin`
(2 failures: both dates lose a calendar day). The full `npm test` is green in
both zones, with the expected placeholder-address WARN.

### ✅ #63 The Sperrgrad note for the feed is untested
Status: done (review finding 24)

Only changes to the six `WATCH_FIELDS` (`scripts/diff-data.mjs`) reach "Neu"
and the feed (#28). The test checks only that an ampel change counts as a
change. If `['ampel', 'Sperrgrad']` is deleted, the suite stays green and Teil
→ Voll vanishes from the feed. **Fix:** change each of the six fields in turn
and assert the entry reaches the feed.
**DoD:** deleting any watched field fails `test-diff.mjs`. (Label: `data`)

**Done 2026-12-21.** `test-diff.mjs` changes each of the six fields in turn
and asserts that the `changelogEntry()` result has one changed case whose
notes name the field's label. Deleting each watched field from `WATCH_FIELDS`
in turn fails the test: `['ampel', 'Sperrgrad']`, `von`, `titel`,
`verursacher` and `info` with 1 failure each (the new feed check for that
field), `bis` with 4 (the three older checks on "Ende" fail too).

### ✅ #64 The licence check skips a missing attribution
Status: done (review finding 25)

`if (attrConst && daten.attribution)` (`scripts/test-attribution.mjs:157`)
checks only when the field exists. If the build drops `attribution` from the
snapshot, the suite stays green. **Fix:** `if (attrConst)`.
**DoD:** a snapshot without `attribution` fails the test. (Label: `data`)

**Done 2026-12-21.** `scripts/test-attribution.mjs` checks `if (attrConst)`.
With `attribution` dropped from a temporary copy of `data/baustellen.geojson`
the test fails (1 failure: `Datei: "undefined"`); with the old condition
restored the same snapshot passes. The committed snapshot was restored
unchanged.

### ✅ #65 No test checks that a site's id is its vorgangsnummer
Status: done (review finding 26)

Swap the two `pick()` calls in `buildFeature()` (`scripts/build-data.mjs:351`)
and the suite stays green. The next run would then report all 166 sites as
removed and added. **Fix:** one assertion in `test-build-data.mjs`: `id ===
'V-1'` (the fixture's per-geometry `id` differs).
**DoD:** swapping the two picks fails the test. (Label: `data`)

**Done 2026-12-21.** `test-build-data.mjs` asserts `properties.id === 'V-1'`
on a built feature (the fixture's per-geometry `id` is
`baustellen_aktuell.1`). Swapping the two `pick()` calls in `buildFeature()`
fails it (1 failure).

### ✅ #66 The history file's protection is untested
Status: done (review finding 27)

`loadHistory()` returns `null` for an unreadable file, so the run leaves the
file alone (ADR-006). If it returned `[]` like its neighbour
`loadChangelogJson()`, the suite would stay green and one run would replace 91
days with one. **Fix:** export it with a path parameter and test three cases:
broken → `null`, `{}` → `null`, missing → `[]`.
**DoD:** changing either `null` to `[]` fails `test-history.mjs`. (Label:
`data`)

**Done 2026-12-21.** `loadHistory(file = HISTORY_FILE)` is exported from
`scripts/build-data.mjs`; the build still calls it without an argument, and
the module still does nothing on import. `test-history.mjs` writes a broken
file and `{}` to a temporary directory in the OS temp dir (removed
afterwards) and checks broken → `null`, `{}` → `null`, missing → `[]`.
Changing the non-array `null` to `[]` fails the `{}` case, changing the
catch's `null` to `[]` fails the broken case, and returning `null` for a
missing file fails the missing case (1 failure each).

### ✅ #67 The privacy-notice check reads only JavaScript
Status: done (review finding 28)

`test-rechtstexte.mjs` collects external hosts only from `src/**/*.js`. A
Google Font in `index.html`, or one pulled in by `@import` in the CSS, would
send every visitor's IP to Google, and the check would stay green. **Fix:**
also scan resource tags in `index.html` (`link`, `script`, `img`, `iframe`;
not `a`) and `src/**/*.css`.
**DoD:** a font link from an undocumented host fails the test. (Label:
`docs`)

**Done 2026-12-21.** `test-rechtstexte.mjs` also collects hosts from the
`href`/`src`/`srcset` of `link`, `script`, `img`, `iframe` and `source` tags in
`index.html` (HTML comments stripped, `<a>` left out) and from `url(…)` and
`@import` in `src/**/*.css` (CSS comments stripped); protocol-relative URLs
count. The current code has no such host. A Google Fonts `<link>` in
`index.html`, an `@import url("https://fonts.googleapis.com/…")` in
`src/shell.css` and an `@import '…'` in `src/styles.css` each fail the test
(1 failure: `fonts.googleapis.com` not named, with the file it was found in);
the old test passed all three.

### ✅ #68 The language switch leaves the search line German; German shows "1.5 km"
Status: done (2026-12-21) (review finding 29)

The search message and the update banner are written once
(`src/ui/search.js`, `src/ui/pwa.js`), so they stay German after a switch to
English. The German text prints the radius as "1.5 km" (`km: RADIUS_KM` in
`search.js:58` and `list.js:80`). **Fix:** re-apply the last search message in
the language callback, and format the radius with `toLocaleString`.
**DoD:** checked in DE and EN. (Label: `frontend`)

**Done (2026-12-21):** `search.js` keeps the line's current message as a
function (`showStatus()`), and the language callback in `app.js` writes it
again through `refreshSearchStatus()`, error class included. The update
banner's text and button carry `data-i18n`, so `applyI18n()` swaps them like
the static texts. `formatKm()` in `src/ui/text.js` formats the radius with
`toLocaleString` in the UI's locale; the search line and the empty-search
list line use it. `test-i18n.mjs` section 5 fails on a `km:` parameter outside
`formatKm()` and on a missing banner `data-i18n` key; against the old code it
reports both. `CACHE_SHELL` v35 → v36. Browser check at 414 and 1280 px,
light and dark, Nominatim mocked and the banner triggered by a `CACHE_SHELL`
bump in a served copy: 36/36 green, the `before/` checkout 12/36 (the 12 are
checks that hold either way, such as the German banner).

### ✅ #69 Keyboard: after a selection from a full sheet the focused row is hidden
Status: done (2026-12-21) (review finding 30)

A list selection lowers a full sheet to half (`src/app.js:90`), and the row
with keyboard focus ends up below the screen edge (WCAG 2.4.11). **Fix:**
scroll the row into view once the sheet has settled.
**DoD:** checked with Enter on the lowest visible row of a full sheet.
(Label: `a11y`)

**Done:** `selectFeature()` now calls `whenSheetSettled()` (new in
`src/ui/panel.js`: the panel's `height` transitionend, a timeout as backup,
the next frame when there is no transition) and then
`scrollListItemIntoView()`. Checked in Playwright at 414 × 896 with Enter on
the lowest fully visible row of a full sheet: in the `before/` checkout the
focused row ended at 1032–1172 px, below the 896-px screen; now it sits at
747–887 px inside the half sheet's body, focus ring visible.
`CACHE_SHELL` → `v35`.

### ✅ #70 The skip link does nothing while the desktop panel is collapsed
Status: done (2026-12-21) (review finding 31)

The collapsed panel is `inert` (`src/ui/panel.js:204`), so "Zur
Baustellen-Liste springen" leaves focus on `<body>`. **Fix:** a click on the
skip link opens the panel first.
**DoD:** with the panel collapsed, the skip link lands focus in the list.
(Label: `a11y`)

**Done:** `initPanel()` hears a click on `.skip-link`; on desktop with the
panel collapsed it calls `setPanelCollapsed(false, { moveFocus: false })`, so
`inert` is gone before the link's default jump to `#liste`. Checked in
Playwright at 1280 × 800 with Enter on the skip link: in the `before/`
checkout focus stayed on `<body>` and the panel stayed collapsed; now the
panel opens, focus is on `#liste` and the next Tab reaches the first row. The
open panel and the phone's collapsed sheet behave as before.
`CACHE_SHELL` → `v35`.

### ✅ #71 The quality report misdates sites in a local run
Status: done (review finding 32)

`new Date(r.bis)` and `new Date(r.von)` (`scripts/quality-report.mjs:57`, `:68`)
read date-only strings as UTC midnight but compare them with local midnight. A
local run in Karlsruhe lists sites starting today as "beginnt erst später".
The Action's UTC runner is unaffected. **Fix:** use `parseDate` from
`src/lib/format.js`.
**DoD:** `test-quality.mjs` passes under `TZ=Europe/Berlin` with a site
starting today. (Label: `data`)

**Done 2026-12-21.** `analyzeQuality()` (`scripts/quality-report.mjs`) reads
`von` and `bis` with `parseDate()` from `src/lib/format.js` (local midnight for
date-only ISO) instead of `new Date()`; those were the file's only date-only
parses, and it has no `toISOString()` day logic. `test-quality.mjs` adds a site
starting today and one ending today, built from the runner's local date.
Reverting the fix passes the test with `TZ=UTC` and fails it with
`TZ=Europe/Berlin` (1 failure: the start today is listed as "beginnt erst
später"); the end-today case shows the mirror bug west of UTC
(`TZ=America/New_York`: listed as "abgelaufen"). With the fix it passes in all
three zones. The full `npm test` is green with `TZ=Europe/Berlin` and in the
default zone (UTC), with the expected placeholder-address WARN. `data/QUALITY.md`
is unaffected: the Action runs in UTC, where both parses agree.

### ✅ #72 A comment containing "/*" can hide modules from the UI guards
Status: done (review finding 33)

`withoutComments()` (`scripts/client-modules.mjs:23`) strips block comments
first, so `/*` inside a `//` comment (for example "src/ui/*") swallows
everything up to the next `*/`, imports included. No such comment exists
today. **Fix:** strip whole `//` lines first, then block comments.
**DoD:** a fixture with such a comment keeps its imports. (Label: `setup`)

**Done 2026-12-21.** `withoutComments()` strips both kinds in one pass,
whichever opens first (`/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g`), so a `/*` inside a
line comment stays part of that line; a `//` inside a string cuts the line as
before. `test-pwa.mjs` checks a fixture (a `// … src/ui/*` line above two
imports, a block comment, an `export … from`): the old function kept only the
last line (1 failure), the new one keeps all three. Seeded in `src/app.js` (the
comment above the imports, a block comment after them), the old function
shrank the module graph from 22 modules to 1: `test-pwa`, `test-theme` and
`test-changelog-feed` failed, while `test-attribution` and `test-i18n` stayed
green over the single file. With the fix the graph stays at 22 and all five
are green.

### ✅ #73 The storage-key check skips keys it cannot resolve
Status: done (review finding 34)

The localStorage key check (`scripts/test-rechtstexte.mjs:266`) resolves only
string literals and `const` names. It skips a template string or `KEYS.filter`
without failing, so such a key could go live undocumented. **Fix:** fail on an
argument it cannot resolve, as `test-i18n` does for `str()`.
**DoD:** `localStorage.setItem(KEYS.x, …)` fails the test. (Label: `docs`)

**Done 2026-12-21.** `extractLocalStorageKeys()` collects every argument that
is neither a string literal nor the name of a `const`/`let`/`var` assigned a
string, and a new check fails on any of them. The current code passes (both
keys go through `SPRACHE_KEY`/`THEME_KEY` or a literal). A
`localStorage.setItem(KEYS.x, '1')` and a ``localStorage.setItem(`bauwatch.${n}`, '1')``
seeded in `src/ui/theme.js` each fail it (1 failure, naming the argument); the
old test passed both.

### ✅ #74 Dead bootstrap block in the build
Status: done (review finding 35)

When QUALITY.md or changelog.json is missing, a no-change run creates it
(`scripts/build-data.mjs`, the `existsSync(QUALITY_FILE)` block). The
workflow's gate never sees untracked files, though, so nothing it creates is
committed. **Fix:** delete the block (about −15 lines).
**DoD:** the block is gone and `npm test` passes. (Label: `data`)

**Done 2026-12-21.** The two `existsSync()` writes in the no-change branch of
`scripts/build-data.mjs` are gone (−15 lines, one comment in their place);
that branch now only logs and returns. One test depended on the block:
`test-changelog-feed.mjs` required the no-change branch to bootstrap an empty
`changelog.json`. It now asserts the opposite — the branch writes no file —
and fails against the old `build-data.mjs`. `npm test` passes, with
`TZ=Europe/Berlin` and with the default zone.

### ✅ #75 Empty override table and unused colours in classify.js
Status: done (review finding 36)

`ART_MAP` is empty, and nothing reads `AMPEL.*.color` (`src/lib/classify.js`).
**Fix:** delete both (about −16 lines); the snapshot does not change.
**DoD:** a rebuild from the same input gives byte-identical features. (Label:
`data`)

**Done 2026-12-21.** `ART_MAP`, its lookup in `classifyArt()` and the three
`color` fields of `AMPEL` are gone from `src/lib/classify.js` (−15/+7 lines);
a repo-wide grep found no reader of either. The WFS is out of reach here, so
the DoD was proven offline: a scratch script imported `buildFeature()` and the
three `classify*()` functions from a pre-change checkout and from the changed
tree, rebuilt raw WFS properties from every distinct feature in all 363
committed snapshots of `data/baustellen.geojson` (2,745 features, each with
six `sperrung` values incl. none) plus cryptic and override-like `art` codes,
and compared the JSON output: 19,854 comparisons, 0 differences.

### ✅ #76 Dead export and a locale table written three times
Status: done (review finding 37)

`getMap()` (`src/ui/map.js:34-36`) has no caller. `{ de: 'de-DE', en: 'en-GB' }`
is written three times (`text.js`, `stats.js`, `history.js`), and all three
copies must change when a language is added. **Fix:** delete `getMap()` and
import `STAND_LOCALE` from `text.js` (about −5 lines).
**DoD:** one locale table, and `npm test` and a browser smoke check pass.
(Label: `frontend`)

**Done 2026-12-21.** `src/ui/stats.js` and `src/ui/history.js` import
`STAND_LOCALE` from `src/ui/text.js` and lost their own copies; the table is
now written once (`src/lib/` has none, so the DOM-free constraint is not
touched). **`getMap()` stays:** since A-19 (after the review) the "Neu" tab's
jump to a site calls it in `src/app.js`, so deleting it would break that.
`CACHE_SHELL` → `v32`. `npm test` passes in both zones; a Playwright smoke
check at 414 and 1280 px rendered 128 rows and markers, the Statistik tab's
history chart and figures in German (`20.07.2026`, `4,7 Monate`) and after
switching to English (`20/07/2026`, `4.7 months`, English month labels), with
no console errors besides the intercepted tiles.

### ✅ #77 The data workflow uses older action versions than CI
Status: done (follow-up from #61)

`update-data.yml` used `actions/checkout@v4` and `actions/setup-node@v4`,
`test.yml` already `@v5` for both. Code that only works under one set is
tested on a different setup from the one that writes the data. **Fix:** `@v5`
for both actions in `update-data.yml`; nothing else changes.
**DoD:** both workflows name the same action versions. (Label: `setup`)

**Done 2026-12-21.** Both workflows now use `actions/checkout@v5` and
`actions/setup-node@v5`. The v5 release notes list no change the commit step
depends on: checkout v5 only moves the action to the Node 24 runtime (runner
≥ v2.327.1, which GitHub-hosted runners have) and keeps `persist-credentials`
and the shallow `fetch-depth: 1` default, so #59's
`git pull --rebase --autostash` and `git push origin HEAD:<branch>` work as
before. setup-node v5 also moves to Node 24 and caches dependencies
automatically, but only when `package.json` has a `packageManager` field,
which this repo's does not have. The real check is the first scheduled data
run after this lands on `main`, since scheduled runs always use `main`'s
copy of the workflow.

### ✅ #78 No committed test drives the running page
Status: done (from a code-maintenance review, 2026-12-22)

`npm test` reads source files and pure functions. What only exists in the
running page (camera, sheet, selection, facet counts, service worker) was
checked with Playwright scripts written per task and deleted afterwards, so
nothing guarded it against the next change. Several entries above and in
`CLAUDE.md` say outright that `npm test` cannot see their regression.
**DoD:** a committed suite covers the core paths on desktop and phone, runs in
CI on every push as a job of its own, leaves `npm test` free of an install,
and is shown to fail on seeded defects. (Label: `setup`)

**Done 2026-12-22.** `npm run test:browser` (`scripts/browser/`), 23 tests in
about 12 s: start (also with the committed snapshot, without JavaScript and
after a failed load), filters and their numbers, district, selection and
emphasis, sheet, radius search, "Mein Arbeitsweg", the "Neu" tab, language,
colour scheme, offline and update. It runs on invented sites with dates
relative to today, serves the page below `/BauWatch-KA/` like Pages, and
stands in for tiles, Nominatim and the routing service; any other external
request fails the test. No app file changed.
- **Seeded defects:** 24, each in its own copy of the repository; all 24 are
  caught. The first round caught 23: #41's stale precache passed, because
  Playwright turns the HTTP cache off once a request is routed. The update
  test now runs without routes.
- **Stability:** 12 runs, four at a time on four cores, no failure. An
  earlier version failed now and then under load, because it took a sheet
  whose animation had not started yet for one at rest. There are no retries.
- `playwright-core` is pinned to 1.63.0 instead of a range: without a
  lockfile, CI would otherwise change its browser on its own.

### ✅ #79 `CLAUDE.md` is loaded in full in every session and has grown to 73 KB
Status: done (from a code-maintenance review, 2026-12-22)

Every finding since July was added with its whole story. The rule a session
needs stood in the middle of paragraphs of up to 4,390 characters, and the
list of `CACHE_SHELL` versions had to be corrected by hand on every bump.
**DoD:** `CLAUDE.md` keeps the rules and says which note to read before
touching an area; the reasons are moved, not lost; all links resolve.
(Label: `docs`)

**Done 2026-12-22.** 73 KB became 15 KB. The paragraphs moved word for word
into eight files under `docs/notes/`; only pointers such as "see above" were
adapted. Checked by script: every paragraph of the old file is in exactly one
note, or stays in `CLAUDE.md`. Shortened without a copy: the
list of the test scripts (it is in `package.json`) and introductory sentences.
The version list is closed at `v40`; `git log -G'bauwatch-shell-v' -- sw.js`
answers the same question.

### ✅ #80 The backlog is 90 % finished entries, and states its status twice
Status: done (from a code-maintenance review, 2026-12-22)

74 of 79 entries were done. Whoever looked for open work read past them, and
past a header of 110 lines that repeated the status of single numbers and had
to be corrected by hand with every change.
**DoD:** `BACKLOG.md` holds open work only; done entries are kept word for
word; a status is stated in one place; links lead to the right file.
(Label: `docs`)

**Done 2026-12-22.** Done entries are in this file, with their sections in the
old order; the old header is at the end. Checked by script: every line of the
old file is in one of the two, but for the old introduction, which is
rewritten, and a section title and a sentence that called done findings open. Links from other documents that
name a done number lead here.

### ✅ #81 No linter, 17 copies of `check()`, a dead link in A-8
Status: done (from a code-maintenance review, 2026-12-22)

Nothing checked for undefined names or unused code, and the rule that
`src/lib/` stays free of DOM and npm rested on reading. Each test script had
its own copy of `check()` and of the closing lines. A-8 linked `PRD.md`, which
was dropped on 2026-08-07.
**DoD:** ESLint runs in CI and is proven on seeded defects; one shared
`check()`, with unchanged output and exit codes; no dead relative link in any
Markdown file. (Label: `setup`)

**Done 2026-12-22.** ESLint runs as the CI job `lint`, with the recommended
rules and no globals in `src/lib/`; nine seeded defects are all caught. It
found no real bug. `no-useless-assignment` is off: its three findings were
harmless, and two were in shipped files. `scripts/check.mjs` replaces the
copies: the output of all 18 test scripts is the same line for line, and each
still exits 1 on a failing check.

### ✅ #82 The address search names a house by its number alone
Status: done (from a critical review of the app, 2026-12-23)

A search for "Kaiserstraße 100" reported a radius around "100": the label was
the first part of Nominatim's `display_name`, which starts with the house
number.
**DoD:** the label reads as what was typed; streets, squares, districts and
named places keep theirs; "Mein Arbeitsweg" and routes already saved work as
before. (Label: `frontend`)

**Done 2026-12-23.** `placeLabel()` in `src/lib/format.js` names the hit for
the search and the route alike; the route's own copy, which knew only part of
the problem, is gone. The request asks for `addressdetails` (same host, nothing
more is sent). Live answers showed a second case: "Kaiserstraße 217" came back
as "Postgalerie", because a shop at the address goes before its number. An
address that was asked for is therefore named as an address, a place asked for
by name by its name. Saved routes keep the label they were stored with; the
schema is unchanged. Tests: real answers in `test-format.mjs`, the page's two
lines and the stored label in the browser tests.

### ✅ #83 Popup and list card do not say what is being built
Status: done (from the same review, 2026-12-23)

Every site carries `art` ("Fernwärmeversorgung", "Gleisbau"), but outside the
statistics tab it was only a fallback for a missing Sperrgrad.
**DoD:** popup and card show it as the statistics tab does; an unknown or
missing value leaves no gap and no loose separator; no extra line on the card.
(Label: `frontend`)

**Done 2026-12-23.** A line of its own in the popup, before the city's free
text. On the card it stands in the badge row, as text and not as a pill: that
row has room, while in the meta line it made 59 of 124 cards taller at 390 px.
In the badge row it is one, with the longest of the 14 values. The text is the
dataset's own and stays German in English, as in the statistics tab.

### ✅ #84 The address search lands outside Karlsruhe
Status: done (found while fixing #82, 2026-12-23)

"Marktplatz 1" led to Rheinstetten, "Schloss" to the Regierungspräsidium. The
search took Nominatim's first answer unchecked.
**DoD:** a place that exists in Karlsruhe is found there, also if a
neighbouring town has a namesake; a place that exists only outside gets "nicht
gefunden"; search and "Mein Arbeitsweg" behave the same; still one request per
search. (Label: `frontend`)

**Done 2026-12-23.** Four causes, each measured against the live service:
(1) the suffix ", Karlsruhe" also matches the *Landkreis* Karlsruhe, and the
box reaches into its towns; `pickPlace()` (`src/lib/geocode.js`) now takes the
first of up to 40 answers whose `address.city` is Karlsruhe. (2) With a comma
before the city Nominatim does not return the palace for "Schloss" at all,
without one it does. (3) "Ettlingen" found a motorway exit and "Schloss
Ettlingen" a board beside the A 5, both on Karlsruhe ground; such signs no
longer count. (4) The box ended at 48.95° N and cut off the south of the city,
so "Palmbach" found nothing. The answer is asked for in German, because the
browser's language can change how the city is spelled. Of 20 typical entries, 8
were wrong before and none is now. A house number that OSM does not know in
Karlsruhe leads to its street or square, and the label says so ("Marktplatz").
Tests: real answers in `test-geocode.mjs`; the search and the route in the
browser tests, where a namesake outside now comes first.

### ✅ #85 The distance badge writes "0.1 km" in German
Status: done (seen on the screenshots of A-22)

The distance badge in `src/ui/feature-html.js` uses `toFixed(1)`, which always prints
a decimal point. The status line writes "1,5 km" through `formatKm()` since
#68.
**DoD:** the badge reads "0,1 km" in German and "0.1 km" in English, always
with one decimal, and a browser test covers both. (Label: `frontend`)

**Done 2026-12-31**, with A-25/E7: `formatDistance()` in `src/ui/text.js` writes the
distance in the page's language with one decimal, and it is no badge any more but
text at the card's right edge. The browser test "card: no builder, and the distance
whole at the right edge" covers both languages; it fails with `toFixed(1)`.

### ✅ #86 The commute form does not say how little there is to type
Status: done (from the idea's originator's own phone, 2026-12-23)

Her words: "Es ist mühselig, beim Arbeitsweg eine lange Adresse einzutippen."
The fields "Start" and "Ziel" were empty and gave no example, so a full
address with postcode and city looked necessary. Street and house number are
enough, because `placeQuery()` adds the city (#84).
**DoD:** the dialog says so with an example, in German and English; the
example and its short form are found by the live service; labels stay visible.
(Label: `frontend`)

**Done 2026-12-23.** One line above the fields: "Straße und Hausnummer
reichen, z. B. Kaiserstr. 100." It is a line and not a placeholder, because a
placeholder is gone with the first letter and can pass for a filled field.
Both fields name it in `aria-describedby`. `--text-muted` on `--surface`:
7.05:1 light, 7.00:1 dark. Asked at Nominatim with the app's own query:
"Kaiserstraße 100", "Kaiserstr. 100" and "kaiserstr 100" find the same house;
"Rheinstr. 20", "Pfinztalstr. 30", "Herrenalber Str. 40" and
"Karl-Friedrich-Str. 10" find theirs. Setting points on the map instead of
typing is a requirement of its own (A-23).

### ✅ #87 Start dates appear to be one day early
Status: done (found while measuring for A-24, 2026-12-23)

Of the 651 cases that appeared between 2026-07-21 and 2026-12-23, none showed up
on its `von` or before, and 560 exactly one day after it. 409 of all 837 cases
"start" on a Sunday. `bis` looks right: 141 cases end on the last day of a month,
and cases vanish the day after.

**Likely cause, not proven:** the WFS sends local midnight as a UTC timestamp
(`…T22:00:00Z`), and `toIso()` in `scripts/build-data.mjs` takes the calendar day
on a UTC runner. The WFS is blocked in cloud sessions, so the raw values need an
inspection step in an Action run (`docs/notes/data-pipeline.md`).
**DoD:** the raw format of both dates is recorded in the note; `von` is the day the
city means, on a runner in any time zone, with a test on the raw format; `bis` is
unchanged. The first run after the fix changes nearly every case: it must not
flood the "Neu" tab and the feed. (Label: `data`)

**Done 2026-12-24.** The cause is proven on the raw values of all 120 open cases,
read straight from the WFS. Both dates are `xsd:dateTime`, sent as UTC instants of
Karlsruhe days: a start is 00:00:00 local (`…T22:00:00Z`, in winter `…T23:00:00Z`),
an end 23:59:59 local (`…T21:59:59Z` or `…T22:59:59Z`). Read on a UTC runner, a
start falls on the day before and an end stays on its day. That explains both
halves of the finding.

- **Build:** `toIso()` takes the calendar day in Karlsruhe (`berlinDate()`) from
  every timestamp that names its zone. The quality report compares with today in
  Karlsruhe, or a site starting today would count as "beginnt erst später" late in
  the evening.
- **Duration:** `durationDays()` now counts the first and the last day. The missing
  day in `von` had hidden that it did not. "Am längsten" and the median tile keep
  their numbers; only the printed start dates move.
- **Committed files, same commit:** every `von` in `data/baustellen.geojson` and both
  dates of every "Beginn: … → …" in `data/changelog.json` and `data/CHANGELOG.md` are
  one day later, and `feeds/alle.xml` is generated again. `stand` and the feed's ids
  stay. `data/history.json` and `data/QUALITY.md` hold no start date.
- **Checked:** the fixed build, run with `TZ=UTC` against the live WFS, reports "Keine
  Änderung" for all 120 cases, so the first Action run logs nothing. The raw format is
  tested in four runner time zones, across both clock changes. A test on the
  committed snapshot fails if uncorrected starts come back.
- **Before landing:** if the data Action has committed in the meantime, take `main`'s
  data files and apply the same shift to them again.

**For A-24:** `data/cases.json` was not on `main` yet, so there was nothing to correct
in it. It has to build on the corrected `von`:
- Its backfill reads old snapshots from the Git history. Those keep the wrong start
  for good, so it adds one day to every `von` from a commit before this one. `stand`
  cannot tell them apart, because this commit keeps it.
- Its day-counting helper needs the `+ 1` of A-24/E11, as `durationDays()` has it now.

### ✅ #88 Long bars in the statistics tab are cut off
Status: done (found while preparing A-24)

`barsHtml()` in `src/ui/stats.js` sets the width as a share of the whole track, and
`.stats-bar` in `src/shell.css` caps it at `calc(100% - 2.5rem)` to leave room for the
number. At 414 px the cap is 156 of 196 px. Every bar above about 80 % of the largest
value is therefore drawn equally long, and the others are too long next to it: on
2026-12-23, 34 sites got 148 px next to 156 px for 45. The printed numbers are right.
**Fix:** scale the share to the space that is left, such as
`calc((100% - 2.5rem) * share)`, and drop the cap.
**DoD:** a browser test compares bar widths with their values at 414 and 1280 px. A-24
draws shares with the same bars and needs this first. (Label: `frontend`)

**Done 2026-12-24**, with A-24. The bar gets its share as `--share`, and the width is
`calc((100% - 2.75rem) * var(--share))`; the cap is gone. 2.75rem instead of 2.5rem,
because "100 %" is wider than a count. Test: "a bar is as long as its number
says" compares bars and values at 414 and 1280 px.

### ✅ #89 A browser test measures before the page has heard of the new size
Status: done (a red CI run on 2026-12-24, on a commit that was green elsewhere)

"pick (en): the card stands alone and leaves room on every layout" (A-23/E5) failed
once in CI at 320 × 640, on commit `d7de81b`: the credits ended at 506 px, the card
started at 480.5 px. The same commit passed on `main` and locally. 506 is 640 − 134,
the card's height on desktop: `--pick-height` was still the one from before the resize.
**DoD:** `settled()` waits until the page has followed a new window size; no retry, no
wider tolerance. The test still fails when `--pick-height` is never updated, and waits
when the page's handlers are late. Other tests that change the size are checked for the
same gap. (Label: `setup`)

**Done 2026-12-28.** Only the test was early, the page is right:

- **Measured:** after `setViewportSize()` a script can read the new layout before the
  page's `resize` event has run (seen locally, a gap of about 8 ms). In every picture
  the browser painted, the credits already sat on the card. So turning a phone while
  choosing a point shows nothing wrong.
- **Reproduced:** with the page's three signals (`resize`, `ResizeObserver`,
  `matchMedia`) delayed by 300 ms, the old `settled()` gives the CI's 506 px. That the
  CI machine was late in the same way is a conclusion from the numbers, not observed.
- **Fix:** `settled()` waits for two frames and, after a new window size, until the five
  values of `measure()` fit their elements, for at most 3 s. Then the test goes on, and
  its own assertion names the fault.
- **Same gap:** "buttons (de/en): free on every layout" (A-21/E6), the only other test
  that changes the size. It failed under the same delay and is covered by the same fix.
- **New test:** "pick: turning the phone, the credits are on the card with the next
  picture" counts frames, not time. `settled()` now forgives a page that follows late;
  this test does not.
- **Checked:** the four layout tests 20 of 20 without delay, 12 of 12 at 300 ms, 4 of 4
  at 1000 ms, and all 70 at 300 ms. With `--pick-height` frozen, the layout tests of A-23
  fail; with the app itself 300 ms late, the new test fails.

Seen on the way, not changed: with the desktop panel collapsed, `--quick-bottom` is 2 px
too small until something measures again, which puts the update banner 2 px closer to the
buttons.

---

## Implementing elaborated requirements

Tasks that technically implement an elaborated requirement from
[`anforderungen/`](./anforderungen/README.md). The *why* and the decisions
made live there, here only the build status.

### ✅ #24 Implement the PWA (installable & offline) — requirement A-3
Technical implementation of the elaborated requirement
[A-3](./anforderungen/A-3-pwa-installierbar-offline.md) (the decisions and
the Definition of Done live there; the status lives in the
[overview](./anforderungen/README.md#overview)).
**Done:** `manifest.webmanifest` + `<head>` wiring (manifest, two
`theme-color` entries light/dark, `apple-touch-icon`), `icons/icon.svg` as
the source plus the PNGs rendered from it (192/512/512-maskable/180-Apple,
`scripts/render-icons.mjs`, manual), `sw.js` with shell precache
(cache-first, all-or-nothing per `CACHE_SHELL` version) and
**network-first** for `data/baustellen.geojson`, registration + update
banner in `src/app.js`, offline marking of the data timestamp via the SW
header `X-Bauwatch-Cache`, disabling the address search offline,
`scripts/test-pwa.mjs` in `npm test`.
Non-goals honored: **no** `push`/`notificationclick`/`sync` handler
(guarded by the test), no tile cache, no install banner, no user-related
storage, no build toolchain.
Added beyond what the requirement needed: the `install` handler loads the
data snapshot once itself — the very first page load still bypasses the
service worker uncontrolled, otherwise after a single visit the shell would
be ready offline but not a single construction site would be. (Label:
`frontend`, `a11y`)

---

## Findings from the transparency-portal pre-review (2026-07-26)

Feedback from the open-data editorial team on the submission for the
transparency portal (the submission document has since been removed from
the repo — see git history). The
legal-notice/privacy-notice item from the same feedback is **not** a task,
it was taken up as requirement `A-4` — it has open product decisions (see
[process](./PROZESS.md#requirement-or-task-the-test)).

### ✅ #25 Attribution static in the served HTML
The CC-BY attribution was an **empty** paragraph in `index.html` and was
only filled in by `setFooter()` after the data fetch. Visible in the
browser — not in the served document, without JavaScript, or on a failed
data fetch. The wrong place for a license condition. The editorial team
noticed exactly that.
**DoD:** the attribution is static in the HTML, not overwritten by JS, a
test guards it. — **done:** a static paragraph in `index.html` (with a link
to the dataset in the portal and to the license text), `setFooter()` now
only writes the sample-data notice into the separate paragraph
`#attribution-hinweis`, `scripts/test-attribution.mjs` (in `npm test`)
checks existence, non-overwriting, and **word-for-word match with
`ATTRIBUTION`** from `build-data.mjs`. Cross-check: all three regressions
(empty attribution, overwritten by `app.js`, drift from the build constant)
turn the test red. Shell file changed →
`CACHE_SHELL` to `v2`. (Label: `frontend`, `docs`)

### ✅ #26 Screenshots for the portal entry
The portal entry needs a preview image ("without an image the entry looks
broken").
**DoD:** a screenshot exists and can be reproducibly generated. — **done:**
`scripts/screenshot.mjs` (manual, like `render-icons.mjs` deliberately
**not** in `npm test`/CI) generated a desktop (1440 × 900) and a mobile
(390 × 844) preview image, fixed to light mode.
The script **counted the loaded map tiles and aborted** instead of silently
writing a gray image — exactly the bug that would otherwise sneak into the
portal unnoticed in an environment without OSM egress. If the app's tile
host was blocked by egress policy but a subdomain mirror was reachable, it
fetched tiles from there and said so in the log; `src/app.js` stayed
untouched. Script and images were removed with the portal submission
(2026-08-07, see git history). (Label: `docs`, `frontend`)

---

## Also implemented (not in the original backlog)

- **Data change overview:** commit only on a real change,
  `data/CHANGELOG.md` (new/removed/changed with field details), a short
  summary in the commit message and the Action job summary. Every changed
  case carries a short note on what changed — for changes outside the
  observed fields, a generic notice ("other details updated"). That generic
  notice stays in `data/CHANGELOG.md` only; the user-facing "What's new?"
  feed leaves it out (#28).
- **WFS robustness:** several request variants with fallback; detects XML
  errors despite HTTP 200; CRS auto-detection guards against a wrong
  transform.
- **Leaflet bundled locally** (`vendor/leaflet/`) instead of a CDN — no
  fragile third-party runtime dependency.

---

## The old status header (closed on 2026-12-22)

Until #80, `BACKLOG.md` opened with this running summary. It is kept for the
record and no longer continued; "below" means the entries above.

**As of:** 2026-12-22 (**#37 done** via [A-20](./anforderungen/A-20-teil-marker-kontrast.md): in light mode, Teil markers are `#cc7700`, and the white ring against the fill reaches 3.13:1, measured against real tiles; **#49, #50, #51, #52, #53, #54, #55, #56, #57, #59, #61, #62, #63–#70, #71, #72, #73 and #74–#76 done, #58 and #60 partial**,
see the list below; **#79 added and done** the same day: `CLAUDE.md` keeps the
rules, their reasons moved to `docs/notes/`; **#78 added and done** the same day: browser tests for
the running page, as a CI job of their own; **#77 added and done** the same day: the data workflow
now uses `actions/checkout` and `actions/setup-node` `@v5`, like the Tests
workflow, the follow-up noted in #61; **2026-10-18: #40–#76 added:** the 37 findings of a
`ponytail-review` of the whole repository; each backlog number is the review
number plus 39.
- **#40–#48 are done.** They cover multi-part cases reordered by the WFS, the
  precache, other sites' caches, the full-sheet camera, the marker-tap scroll,
  "bus" in street names, the legal pages' back links, the growing search bar
  and the CHANGELOG intro.
- **#49–#76 are open**, except: **#49, #50, #51, #52, #53, #54, #55, #56, #57, #59, #61, #62,
  #63–#70, #71, #72, #73 and #74–#76 are done** (2026-12-21: after a failed
  load the status line keeps its error through filter clicks and the language
  switch; a page made visible again fetches the snapshot anew when the last
  fresh one is an hour old or from another day (#50); a 503, a 403 or a
  response stalled for 4 s shows the cached snapshot, marked offline (#55); a late search answer no longer replaces a district chosen after it;
  on a landscape phone a row tap shows its popup above the lowered sheet; a keyboard selection from a full sheet scrolls the focused row back into view once the sheet has settled (#69); the skip link opens the collapsed desktop panel before it jumps (#70); the search line and the update banner follow the language switch, and German prints the radius as "1,5 km" (#68); "Neu laden" works in a second window; offline, a link to a page
  that is not cached, the feed for one, redirects to the working start page; a malformed numeric entity no longer stops the data
  run; the feed drops characters XML forbids; the data commit is rebased onto
  whatever landed during the run; the data build runs on Node 22 like CI; the
  Tests workflow runs in `Europe/Berlin`, so the time-zone regression tests can
  fail there; tests now guard that each watched field reaches the feed, that
  the snapshot carries the attribution, that a site's id is its
  vorgangsnummer and that an unreadable history file is left alone; a local
  quality report no longer lists sites starting today as starting later; the
  privacy-notice check also reads the resource tags of `index.html` and the
  CSS, a `/*` inside a line comment no longer hides modules from the UI
  guards, and a localStorage key the check cannot resolve fails it; the build's dead
  bootstrap block, `classify.js`'s empty override table and unused colours,
  and the duplicated locale tables are gone — `getMap()` stays, A-19 uses it).
  **#58 is
  partial** (cron moved to minute 17; the one-week comparison is due a week
  after it lands on `main`, 2026-12-28 at the earliest). **#60 is partial**
  (`paths-ignore` removed from the Tests workflow; the proof, a data-only
  push that runs it, comes with the next hand-made data commit on `main`).

Earlier the same day, **#39 added
and done:** focus rings in the filter row were cut off. On a phone the district select's ring lost its top edge, and at
every width the segment buttons' ring lost its top and bottom. It was reported
from a phone on the day [A-16](./anforderungen/A-16-verlauf.md),
[A-2](./anforderungen/A-2-baustellen-abo-feed.md) and
[A-17](./anforderungen/A-17-stadtteile.md) went live.)
**Previously, as of:** 2026-10-17 (**[A-14](./anforderungen/A-14-vollbild-karte.md) and
[A-15](./anforderungen/A-15-statistik.md) implemented:** the full-screen map
with a bottom sheet or side panel, and the statistics tab. **#23, #33 and #35
are moot** since then, because the page they fixed is gone. They stay ✅, and
each carries a dated note. **#37 and #38 added, both open.** #37: light-mode
Teil markers reach only 1.8:1 against the light tiles, as they have since A-7.
#38: the portal preview images show the old page, to be redone after release.
Earlier the same day, **#36 was added and done.** `npm test` now runs in CI on
every push and pull request, and a deliberately broken commit proved the red
path. It was step 0 of A-14.)
**Before that, as of:** 2026-08-15 (**#32 done** — the light-mode `--amber` darkened
`#f08a00` → `#cc7700`: the dot now reaches 3.38:1 on `--surface` and 3.15:1 on
`--chip`; the map's `AMPEL_COLOR` deliberately keeps `#f08a00`, and
`scripts/test-theme.mjs` now computes all six dot/surface ratios statically.
Same day, **A-11 implemented** — selecting a construction site no
longer moves the camera: A-7/E5's `fitBounds`, the point-only zoom-to-15,
`popupPlatz()` and the `{ autoPan: false }` exception are gone; the popup's
readability at the map edge is carried by Leaflet's default `autoPan` again.
#30 is closed as moot by the same change. Before that, 2026-08-14: **A-13
implemented** — on a phone the filter row now stands
between map and list, so the whole map is on the first screen: `#map` starts at
247 px instead of 447 px at 375 × 667. In the same pass #33's width sentence was
clarified — "all three groups fit one row" was always meant per group, and the
three groups have never shared a line on a phone; #33 itself stays ✅ and closed.
Same day: #35 added and done — on desktop the list hung 39 px below
the map because both columns sized themselves independently. Same day: A-12
implemented — the dead "Zeitraum" filter is gone and A-10's metrics moved into
the closure-severity buttons; #21's "display-only" decision is superseded by it.
Before that: #34 added and done — the "Was ist neu?" dialog had two scrollbars,
and dragging the outer one scrolled the whole feed out of the frame.)

> Summary: Milestones 1–3 are implemented and the site is live via GitHub
> Pages (#5). From Milestone 4, #15 and #18 are done; #16 (push/subscription
> idea) is evaluated (result → requirement A-2), what remains open as an
> optional item is #17 (.ics export). From the requirements, **A-3 (PWA) is
> implemented** (#24); from the desktop UI review, #22 and #23 are done.
> From the transparency-portal pre-review, #25 and #26 are done. #27 (a follow-up
> desktop UI fix) and #28 (a follow-up on the "What's new?" feed) are done.
> **A-7 (construction-site areas) is implemented**; of its two follow-ups,
> #29 is done and #30 is closed as moot — **A-11 (selection without a map
> zoom) is implemented**, selection no longer auto-fits anything, and #29's
> mechanism (autoPan off + measured reserved strip) was removed with it while
> its entry stays as the record. #31 (a PWA
> manifest fix) is done. **A-10 (result metrics) is implemented**; #32, an
> a11y finding it surfaced in the shared traffic-light dot, is done. #33 (the
> small-phone layout) and #34 (the double scrollbar in the "Was ist neu?"
> dialog) are done. **A-12 (filter row) is implemented** — it supersedes #21's
> "display-only" decision and A-10's metrics strip; #32 was unaffected by it
> and is now done. #35 (the desktop column heights, a follow-up to #23 and
> #27) is done.
> #33 stays done and is only clarified; what it could not reach by tightening
> spacing — the whole map on the first screen — is **A-13, implemented** the same
> day (the filter row now stands between map and list on a phone).
> **Open:** #17 (.ics export, optional), #19 (public-transit routing,
> optional), #38 (new
> portal preview images, after the A-14 release) and #49–#76, the review's
> remaining findings (#49–#67 "should fix", #68–#76 "nice to have"; #50 was
> decided on 2026-12-21, #55 on 2026-12-22) — except those the "As of" list above marks done (2026-12-21). **#36** (CI test run) was
> added and done on 2026-10-17, as step 0 of the interface rebuild A-14.
> **A-14 and A-15 are implemented**. #23, #33 and #35 are moot since then and
> stay ✅ with a dated note. **A-16, A-2 and A-17 followed on 2026-10-18**, and
> **#39** (focus rings cut off in the filter row), found on a phone the same
> day, is done. The same report led to
> [A-18](./anforderungen/A-18-filter-zuruecksetzen.md), one reset for all
> filters. **#40–#48**, nine findings of a review of the whole repository, are
> done too.
