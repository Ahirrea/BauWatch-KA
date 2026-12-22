# F-1 Mein Arbeitsweg (My Commute)

[← Requirements](./README.md) · [Process](../PROZESS.md)
· status: see [Overview](./README.md#overview)

**User story:** As a user, I want to save my daily commute (start →
destination) with my chosen mode of transport and immediately see, when I
open the site, whether there are disruptions **on exactly this route**.

**Refined on:** 2026-07-23 · amended 2026-12-22 ([step 7a](../PROZESS.md#7a-amending-an-already-refined-requirement), after A-14)
**Target branch:** `claude/commute-transport-disruptions-g852lq` (2026-07-23;
the implementation branch is named at the green light)

## Touchpoints in the code
*As surveyed on 2026-07-23. The code has moved since; the re-survey of
2026-12-22 follows below this list.*
- Mode-of-transport classification/filter exists (`src/lib/classify.js`,
  `matchesVerkehrsmittel` in `src/app.js`) → "my mode of transport" already
  exists functionally, what's missing is **persisting** the choice.
- Address geocoding + radius search exists (`geocode`, `haversineKm`, the
  radius branch in `currentFiltered`) → but it only knows **one point**, not
  a **route**.

**Re-survey (2026-12-22), checked against the code, not the old list:**
- `app.js` no longer holds any of this (A-14/E11). `matchesVerkehrsmittel`
  lives in `src/ui/filters.js`; the filter values are `fuss`, `rad`, `auto`,
  `oepnv`. `currentFiltered()` is gone: `filteredBase()` holds everything but
  the Sperrgrad, including the radius branch (`state.search`), and feeds the
  facet counts (A-12/E3); `districtCounts()` counts without the district
  (A-17/E4).
- The "Zeitraum" filter is gone (A-12/E1). Its successor "Endet in"
  (`restdauer`) defaults to "Alle"; there is no "today" default any more,
  because the WFS delivers running cases only.
- `haversineKm`, `latLngOf`, `RADIUS_KM` and `KA_CENTER` are in
  **`src/ui/geo.js`**. A new `src/lib/geo.js` would share that file name
  across two folders (see E11).
- `geocode()` is private to `src/ui/search.js`: `limit=1`, `bounded=1` to a
  box around Karlsruhe, `", Karlsruhe"` appended to the query. A search is
  guarded by a sequence number (#51) and disabled offline (A-3, decision 8).
- Radius search and district replace each other (`resetDistrict()`,
  `clearSearch()` in `src/app.js`; A-17/E5). "Filter zurücksetzen" resets the
  four filter groups and leaves the search alone (A-18/E2). A "Neu" entry
  whose site is hidden resets filters and search (A-19/E3).
- Camera: five views move it (`setViewInVisibleArea()`,
  `fitInVisibleArea()` in `src/ui/map.js`, both padded by the chrome insets
  from `src/ui/panel.js`). Selection never does (A-11).
- Shell: map → panel (bottom sheet / side panel) with tabs Liste · Statistik
  · Neu, ☰ menu as a `<dialog>`, static credits footer (A-14). The panel
  head is visible in every sheet state; its height is measured
  (`--sheet-collapsed`), never hardcoded. `#list-status` is rewritten with
  `textContent` on every `render()` (A-18 pitfall).
- Storage: two keys, `bauwatch.sprache` and `bauwatch.theme`, under ADR-004's
  category "anonymous display preference with a closed value set".
  `datenschutz.html` says "keine eigene Speicherung personenbezogener Daten"
  with exactly that exception and "Mehr als diese zwei Schlüssel sind es
  nicht". `test-rechtstexte.mjs` finds every `localStorage` key and every
  external host in the client code and fails while one is undocumented.
- Map colours are CSS tokens in three palette blocks (A-14/E8);
  `--map-search` and `--map-district` already pass 3:1 against the tiles in
  both schemes. The service worker ignores cross-origin requests.

## Tension with non-goals — and resolution
`../PRD.md` excludes "**no routing / no navigation**". Resolved: the
non-goal applies to the **core load path** (that's why Leaflet is bundled
locally instead of via a CDN). "Mein Arbeitsweg" uses routing only as an
**optional, user-triggered** enrichment with a fallback — the same category
as the already-existing Nominatim address search. No navigation/turn-by-turn;
we still only show relevance. The PRD will be tightened accordingly during
implementation.

*Amendment note (2026-12-22):* `docs/PRD.md` was dropped on 2026-08-07, so
there is nothing left to tighten. The resolution itself stands; it is quoted
as the worked example in [`PROZESS.md` step 3](../PROZESS.md#3-surface-tensions--constraints).
Two tensions are new since A-14 and A-17, and both are resolved below:
storing addresses goes beyond ADR-004's category (E8,
[ADR-008](../adr/ADR-008-arbeitsweg-speicherung.md)), and a third answer to
"where" next to the radius search and the district (E9).

## Decisions (with rationale)
- **E1 — Route model: routing service at runtime + straight-line fallback.**
  Input is just start + destination (convenient); a real route instead of a
  straight line; on failure, a transparent fallback to a buffered straight
  line. Discarded: manual waypoints (too tedious for long routes), a pure
  straight line (the Rhine/railway/Alb creek distort it too much).
- **E2 — Routing keyless via FOSSGIS OSRM** (`routing.openstreetmap.de`),
  profiles `routed-foot`/`routed-bike`/`routed-car`. No API key in the
  static frontend. Same OSM ecosystem as Nominatim.
- **E3 — Exactly one mode of transport per route** (the route hinges on the
  profile); the existing multi-select filter is coupled to the profile in
  route mode.
- **E4 — Buffer widths:** foot **150 m**, bike **200 m**, car **300 m**.
- **E5 — Persistence in `localStorage`** (anonymous, client-side → doesn't
  violate "no user account/login"). The route is stored along with it →
  **no re-routing on every visit** (goes easy on the public instance).
- **E6 — Public transit deliberately left out for now** (street routing doesn't
  know lines) → see [`BACKLOG.md`](../BACKLOG.md) #19.

*The six decisions above were unnumbered until 2026-12-22. They got the
labels E1–E6 in their original order so the amendment can refer to them;
nothing referenced them by number before.*

### Amendment decisions (2026-12-22)

The interface A-1 was written for no longer exists (A-14, ADR-005). This
pass re-surveys the code (above) and places the feature in the new shell.

**Survive unchanged:** E1 (routing service at runtime, straight-line
fallback), E2 (FOSSGIS OSRM, keyless; only the URL form is corrected, see
E11), E3 (exactly one profile per route), E4 (buffer widths 150/200/300 m),
E5 (persistence in `localStorage`, no re-routing on a visit; now under
ADR-008, schema trimmed by E8) and E6 (no public transit, #19). The
geometry module, the edge-case table and the accessibility rules survive
with the adjustments named below.

**Superseded:** the UX flow's "a new mode alongside the radius search,
switchable via segment/tab" (→ E7, E9) and "the mode-of-transport filter in
route mode is coupled to the route's profile" (→ E10). "Time period … default
'today'" is obsolete since A-12 (→ E11).

**E7 — Set up in the ☰ menu, shown in the panel head.** *Decided by the
idea's originator.*
- **Setup:** a section "Mein Arbeitsweg" in the ☰ menu (`<dialog>`, A-14/E6)
  with the fields Start and Ziel, the profile as three buttons
  (zu Fuß · Rad · Auto, `role="group"`, `aria-pressed`) and "Weg anzeigen".
  Submitting closes the menu and shows the route. With a route saved, the
  section shows the two labels and the profile, plus "Weg anzeigen" (while
  hidden), "Anderen Weg wählen" and "Weg löschen".
- **Result:** one line in the panel head, its own element (not inside
  `#list-status`, which `render()` overwrites), present only while the route
  is shown: "Auf deinem Weg: **3 Baustellen**, davon **1 Vollsperrung**", or
  the positive empty state. `aria-live="polite"`. It is visible in every
  sheet state, collapsed included: that is the user story's "immediately
  when I open the site". A × in the line hides the route (the saved route
  stays); the menu brings it back.
- **Map and list:** route line and buffer band on the map (E13); the Liste
  tab shows the sites in the corridor in travel order (start → destination).
- **Cost:** the collapsed head grows by one line while a route is shown.
  The collapsed height is measured (`--sheet-collapsed`), so the credits
  footer and the popup padding follow by themselves; the growth is measured
  at 320/360/414 px in the browser check.
- *Discarded:* a fourth tab "Weg" (A-14/E6 already found four tabs too
  crowded at 360 px, and a collapsed sheet would not show the result
  without a tap); a mode switch in the search bar (a second field makes the
  bar two lines tall on a phone and covers map, and there is no room at
  360 px either).

**E8 — The route is stored on the device under a new ADR.** *Decided by the
idea's originator.* Start and destination are most likely home and work
place. That is free text and location data, outside ADR-004's category
("anonymous display preference, closed value set"), so
[ADR-008](../adr/ADR-008-arbeitsweg-speicherung.md) adds a second, separate
category instead of stretching the first. Consequences for A-1:
- Key `bauwatch.arbeitsweg`, written only by "Weg anzeigen", removed
  entirely (`removeItem`) by "Weg löschen". Hiding the route (×) changes
  nothing in storage.
- The schema of E5 loses `gespeichert_am`: nothing reads it, and ADR-008
  stores nothing that is not needed to draw the route.
- `datenschutz.html` changes in four places: the qualifying clause in "Was
  diese Seite nicht tut", a paragraph in "Speicherung auf Ihrem Gerät"
  (key, what it holds, that it never leaves the device, how to delete it),
  the sentence "Mehr als diese zwei Schlüssel …", and a new row in
  "Datenflüsse an Dritte" for `routing.openstreetmap.de` (start and
  destination coordinates, once per "Weg anzeigen"; Nominatim receives the
  two addresses as it does a search today). Plus "Speicherdauer": until the
  visitor deletes it.
- *Discarded:* the route in the URL fragment (no storage, but an installed
  PWA always starts without it); session only (fails the user story).

**E9 — Route, radius search and district replace each other.** *Decided by
the idea's originator.* A-17/E5's reasoning extends to a third answer to
"where": combined, they mostly produce empty sets.
- Showing the route clears the radius search and resets the district (with
  its outline).
- A new search or a chosen district hides the route (saved route stays).
- The facet rules follow from this: the corridor belongs to
  `filteredBase()` like the radius search, so the Sperrgrad numbers count
  within the corridor; `districtCounts()` ignores it, because choosing a
  district hides the route.
- "Filter zurücksetzen" leaves the route alone, as it leaves the radius
  search alone (A-18/E2): the route has its own × in the head line.
- A "Neu" entry whose site lies outside the corridor hides the route, along
  with A-19/E3's reset of filters and search.
- `#list-status` names the route as it names a district or a searched
  place.
- *Discarded:* route combinable with a district (more empty results, a
  third facet rule).

**E10 — The profile presets the Verkehrsmittel filter once.** *Decided by
the idea's originator.* When the route is shown (on "Weg anzeigen" and on
the automatic load at start), the filter is set to the profile
(`fuss`/`rad`/`auto`). After that it is an ordinary filter: the user may
change it, and "Filter zurücksetzen" sets it to "Alle" as usual. *Discarded:*
locking the filter while the route is shown (A-18's reset would have to skip
one group); no coupling at all (the banner would count sites that only
affect other modes).

**E11 — Corrections from the re-survey** (no fork; the earlier text was
stale or wrong):
- **Module names.** The pure module is `src/lib/route.js`, not
  `src/lib/geo.js` (that name exists as `src/ui/geo.js`). `haversineKm`
  moves there and `src/ui/geo.js` imports it, so build-free sharing stays
  one copy. The fetch and the map layer live in a new `src/ui/route.js`;
  `src/lib/` stays network-free. The test is `scripts/test-route.mjs`.
- **OSRM URL.** FOSSGIS selects the profile by path prefix, not by
  subdomain: `https://routing.openstreetmap.de/routed-{foot|bike|car}/route/v1/driving/{lon},{lat};{lon},{lat}?overview=full&geometries=geojson`.
  The host is blocked by egress in this session (403 at the proxy on
  2026-12-22), so the first implementation step verifies the form and the
  service's usage terms, from an environment that reaches it.
- **Filters.** No "Zeitraum", no "today": the banner counts the set the
  Sperrgrad numbers count, everything but the Sperrgrad (Endet in,
  Verkehrsmittel, the corridor; A-12/E3). Its numbers therefore stand still
  while the Sperrgrad is toggled, and "davon Y Vollsperrungen" stays
  meaningful with "Voll" active.
- **Geocoding** reuses `geocode()` (exported from `src/ui/search.js`), with
  its Karlsruhe box: start and destination must lie in it. An address
  outside gets the field message "nur Adressen in Karlsruhe". A route may
  still pass outside the city (edge-case table).

**E12 — The camera: showing the route is the sixth view that moves it.**
`fitInVisibleArea(bounds of the route)` with the chrome insets as padding
and `maxZoom` 15, as the district fit; no animation under
`prefers-reduced-motion`. With a saved route, this fit replaces the initial
view at start. Hiding the route (×) returns to the initial view, centred as
the search reset is. Selection keeps A-11: no camera move.

**E13 — The route takes the search colour.** Line and buffer band use
`--map-search`: route and search circle never coexist (E9), the token
already passes 3:1 against the tiles in both schemes, and the traffic light
and the district violet stay free. The layer is non-interactive and sits in
the district outline's pane, below areas and markers. The band is a faint
stroke or polygon whose width is the buffer in metres at the current zoom;
the technique is settled during implementation. The line gets no CSS fill
rule (a polyline's hull would be painted, CLAUDE.md).

**E14 — The corridor tests the marker point.** As the radius search does
(A-7/E1: `geometry` stays a Point). A site whose area touches the route but
whose point lies outside the buffer is missed; with buffers of 150 m or
more, that is accepted. Testing areas can follow if it turns out to matter.

**E15 — Offline: a saved route works, setting one up does not.** The
corridor is computed from the stored geometry, so the head line and the
list work without network (A-3). The setup form is disabled offline with
the same `navigator.onLine` guard as the search. The service worker stays
untouched: it ignores cross-origin requests, so routing answers are never
cached.

**E16 — No personalisation outside the route view.** The "Neu" tab and
the Atom feed stay global (A-6/E2, A-2), and the statistics tab keeps
counting all of Karlsruhe (A-15). Every new UI string goes through
`str('literal-key')` in DE and EN (A-14/E11); addresses appear as Nominatim
returns them, like a searched place. The banner's emphasis uses `--text` or
`--accent`, never a traffic-light colour as text.

**Step 0 result (2026-12-22): E11's URL form holds; the usage terms add
three duties.** Checked from a GitHub Action run (the temporary probe step
in `update-data.yml` on `claude/a1-mein-arbeitsweg`, dispatched with
`ref=<branch>`, then reset to `main`'s version), because the session's
egress blocks the host.
- **URL and answer.** All three profiles answer `HTTP/2 200`, JSON, in
  0.35–0.7 s for `…/routed-{foot|bike|car}/route/v1/driving/8.4044,49.0094;8.4200,49.0000?overview=full&geometries=geojson`.
  The body starts `{"code":"Ok","routes":[{"legs":[…],"weight_name":…,"geometry":{"coordinates":[[lon,lat],…]`
  with `distance` and `duration` per leg (the probe printed the first
  1500 bytes; the rest is OSRM v5's documented shape, v5.27.1 per the about
  page). The client reads only `code` and `routes[0].geometry.coordinates`;
  the first vertex is snapped to the street (`8.404416,49.00957` for the
  Marktplatz). The path segment stays `driving` for every profile, the
  prefix selects the graph: E11 confirmed, nothing to revise.
- **Browser access.** `access-control-allow-origin: *`, methods `GET`;
  the preflight answers 200 with the same headers. No key, no sign-up.
- **Usage terms** ([FOSSGIS "Nutzungsbedingungen OSM-Server"](https://www.fossgis.de/arbeitsgruppen/osm-server/nutzungsbedingungen/),
  which covers `routing.openstreetmap.de`, and the excerpt on
  `routing.openstreetmap.de/about.html`): OSM attribution plus a link to
  `https://www.openstreetmap.org/fixthemap`; a valid user agent and
  referrer (an unmodified browser sends both, as for Nominatim); at most
  one request per second, no scraping, no heavy use; "Webseiten mit hohem
  Trafficaufkommen" may not use the service; on websites, **an e-mail
  address of the operator must be easy to find**; recommended, not
  required: no hardcoded service URL. The about page adds that every route
  request lands in the server log.
- **Consequences, all within the decisions:** one request per "Weg
  anzeigen", none while one is running and none on a visit (E5 already);
  the route section in the menu carries the routing credit with the
  OSM/ODbL line and a "Fehler melden" link to `fixthemap`; the privacy
  notice says the request is logged by FOSSGIS. The URL stays one constant
  in `src/ui/route.js`; the fallback (E1) covers the service going away.
- **Open before landing on `main`:** the operator e-mail. Both legal pages
  still carry the placeholder `kontakt@example.invalid` (A-4, the `[WARN]`
  in `test-rechtstexte.mjs`). The FOSSGIS terms make a reachable address a
  condition of use, so the real address has to land before or with the
  release of this feature. Nothing in the code depends on it.

## Scope / Non-scope
- **In:** start/destination input, profile choice (foot/bike/car), fetch +
  buffer the route, construction sites along the route, summary banner,
  persistence + auto-load, straight-line fallback.
- **Out:** navigation/turn-by-turn, public transit, multiple saved routes,
  detour suggestions.
- **Amendment (2026-12-22), in:** the menu section and the head line (E7),
  ADR-008 and the privacy-notice changes (E8), the three-way exclusion with
  radius search and district (E9), the one-time Verkehrsmittel preset (E10),
  the route fit (E12), the route layer in `--map-search` (E13), offline use
  of a saved route (E15), `SHELL`/`CACHE_SHELL`, DE/EN strings.
- **Amendment, out:** a route-filtered "Neu" tab, feed or statistics (E16);
  start or destination outside the Karlsruhe geocoding box (E11); testing
  areas instead of points (E14); a route combined with a district (E9).

## Specification

**UX flow** *(amended 2026-12-22: placement per E7, exclusion per E9; the
first bullet is superseded)*
- ~~A new **mode** alongside the radius search (mutually exclusive, switchable
  via segment/tab; reset → "all of Karlsruhe").~~ → setup in the ☰ menu,
  result line in the panel head, × hides the route (E7); route, radius
  search and district replace each other (E9).
- Fields **start** and **destination** (Nominatim, search only on submit),
  **profile choice** (exactly one), a "show route" button.
- After submitting: geocode both addresses → fetch the route for the profile
  → draw it as a line with a buffer band → `fitBounds` → filter construction
  sites along the line. *(Amended: the fit is `fitInVisibleArea()` per E12;
  the Verkehrsmittel filter is preset to the profile per E10; search and
  district are cleared per E9; the menu closes.)*
- **Banner** (`aria-live="polite"`): "On your route today: **X disruptions**
  (of which **Y full closures**)." — at X=0, a positive empty state "…no
  construction sites… Have a good trip."
- Matches sorted **in travel order** (start → destination).
- Return visits: the saved route loads automatically, the banner shows
  immediately, **without** new routing. Buttons "Choose a different route" /
  "Delete route". *(Amended: the buttons live in the menu section, E7; the
  route fit replaces the initial view, E12; works offline, E15.)*

**Interaction with existing filters** *(rewritten 2026-12-22; the original
said "time period + traffic light apply additionally; the banner counts
within the active time period (default 'today')" and "the mode-of-transport
filter in route mode is coupled to the route's profile")*
- Endet in, Verkehrsmittel and Sperrgrad apply additionally to map and list.
  The corridor is part of `filteredBase()`; the banner counts that set
  (without the Sperrgrad), as the Sperrgrad numbers do (E11).
- The Verkehrsmittel filter is preset to the profile once per showing, then
  free (E10).
- Radius search and district: mutually exclusive with the route (E9);
  `districtCounts()` does not see the corridor.
- "Filter zurücksetzen" (A-18) leaves the route shown (E9).
- "Neu" entries (A-19): a site outside the corridor hides the route before
  the jump (E9).
- Selection: no camera move (A-11); the list stays synchronized with the
  markers in travel order.

**Geometry — new pure module `src/lib/route.js`** (DOM-/dependency-free;
named `src/lib/geo.js` until 2026-12-22, see E11):
`haversineKm` (moved here from `src/ui/geo.js`), `pointToPolylineDistanceKm` (a
local equirectangular projection → planar point-to-segment distance),
`withinCorridor(point, polyline, bufferMeters)`, `distanceAlongRouteKm` (for
sorting in travel order). A straight line = the special case of a two-point
polyline.

**Routing**
- `…/route/v1/driving/{lon},{lat};{lon},{lat}?overview=full&geometries=geojson`,
  profile via ~~subdomain~~ path prefix `routed-foot|bike|car/` (E11).
  Response geometry = `[lon,lat]` vertices.
- One fetch per save; `fetch` lives **only** in ~~`app.js`~~
  `src/ui/route.js`, not in `src/lib/`.
- Fallback on timeout/error/no result → straight-line corridor + a notice
  "route roughly estimated (straight line)".

**Persistence (`localStorage`, key `bauwatch.arbeitsweg`)**
```json
{ "version": 1,
  "start": { "label": "…", "center": [lat, lon] },
  "ziel":  { "label": "…", "center": [lat, lon] },
  "modus": "rad",
  "route": { "coordinates": [[lon,lat], …], "quelle": "osrm|luftlinie" } }
```
*(Amended 2026-12-22: `gespeichert_am` dropped, E8. The key falls under
[ADR-008](../adr/ADR-008-arbeitsweg-speicherung.md), not ADR-004.)*
`version` allows migration; discard corrupt/stale entries defensively
(never crash on load). No `localStorage` (private browsing) → the feature
runs per session, persistence silently disabled.

**Edge cases**
| Case | Behavior |
|---|---|
| Start/destination not found | field-specific message, no routing |
| Start ≈ destination (< ~150 m) | notice, point to the radius search |
| Routing service down/timeout | straight-line fallback + a visible notice |
| Route leaves Karlsruhe | only Karlsruhe construction sites appear (no error) |
| No construction site on the route | positive empty state |
| `localStorage` unavailable | per session, persistence off |
| *Added 2026-12-22:* | |
| Start or destination outside the Karlsruhe geocoding box | field message "nur Adressen in Karlsruhe" (E11) |
| Stored entry corrupt or of an unknown `version` | discarded and the key removed; no crash, no route shown |
| Offline at start with a saved route | head line, layer and list from the stored geometry (E15) |
| Offline in the setup form | fields and button disabled, hint as in the search (E15) |
| A search or a district chosen while the route is shown | route hidden, saved route kept, menu offers "Weg anzeigen" (E9) |
| "Neu" entry outside the corridor | route hidden, then A-19's jump (E9) |
| Saved route came from the straight-line fallback | the head line keeps the "grob geschätzt" notice on every visit |
| Head line in English at 320 px | wraps; the measured collapsed height grows with it (E7) |

**Accessibility:** mode/profile choice with `role=group`/`aria-pressed`,
visible focus; banner `aria-live`; respect `prefers-reduced-motion` (no
animated `fitBounds`); route/buffer as an SVG layer (works without tiles).
*Amended 2026-12-22:* the menu section's controls follow the menu's focus
order and need visible focus rings that no clipping ancestor cuts (#39); the
head line's × has an accessible name ("Weg ausblenden"); the menu
`<dialog>` keeps `display` under `[open]` only. The route line meets 3:1
against the tiles in both schemes (E13).

**Test plan:** `scripts/test-geo.mjs` → `scripts/test-route.mjs` (E11) (in `npm test`): point-to-segment
distance against ground truth, corridor boolean at the buffer edge,
`distanceAlongRoute` monotonicity, the straight-line special case. Browser
smoke test (Playwright pattern, intercept tiles): route layer + filtered
list + banner + fallback path.
*Added 2026-12-22:*
- `npm test` picks up the new host and key by itself
  (`test-rechtstexte.mjs`), the new strings (`test-i18n.mjs`) and the new
  modules (`test-pwa.mjs`, via `client-modules.mjs`). Added checks:
  the `bauwatch.arbeitsweg` delete path calls `removeItem`; `src/lib/route.js`
  is DOM- and fetch-free; the ADR-008 wording ("bleibt auf Ihrem Gerät") is in
  `datenschutz.html` while the key is in the code.
- Browser, with OSM tiles and `routing.openstreetmap.de` intercepted (a
  fixture route served by `page.route`, rotated and street-like, not a
  straight box):
  - head line present in every sheet state; collapsed height at 320/360/414
    px, DE and EN, credits footer above it;
  - E9 both ways: route → search, route → district, search/district → route;
    the Sperrgrad numbers count inside the corridor; `districtCounts()`
    unchanged by the route;
  - E10: preset on show and on auto-load, then changeable; A-18's reset
    keeps the route;
  - E12: `getBounds()`/`getZoom()` after the fit, through the `L.map` handle;
    no animation under `reducedMotion: 'reduce'`; selection leaves the zoom
    alone;
  - routing aborted → straight-line fallback and notice; `localStorage`
    throwing → session-only; offline auto-load with same-origin cut off by
    `context.route`;
  - closed-state pass for the menu `<dialog>`;
  - computed contrast of the route line against the tiles in a light and a
    dark context.
- Screenshots: 414 and 1280 px, light and dark, plus a close-up of the head
  line (CLAUDE.md).

**Docs/backlog impact:** PRD (tighten the non-goal, feature scope), README
("Mein Arbeitsweg" section), [`BACKLOG.md`](../BACKLOG.md) #19
(public-transit routing).

## Definition of Done
- Start+destination+profile yield a buffered route; construction sites
  along the route in travel order; banner correct (including X=0).
- Straight-line fallback kicks in on a routing failure, with a visible
  notice.
- Route + profile + route geometry persisted; auto-load without re-routing.
- `src/lib/geo.js` DOM-/network-/dependency-free; `scripts/test-geo.mjs`
  green in `npm test`.
- **Privacy notice kept up to date** ([`datenschutz.html`](../../datenschutz.html), from
  [A-4](./A-4-impressum-datenschutz.md)): A-1 brings `localStorage`
  (key `bauwatch.arbeitsweg`) **and** another third-party service
  (FOSSGIS OSRM, `routing.openstreetmap.de`). Both must appear there —
  the claim "no own storage" is then no longer true, and the routing
  service belongs in the data-flow table. This isn't optional busywork:
  `scripts/test-rechtstexte.mjs` checks both directions mechanically,
  `npm test` goes red without the text update.
- Accessibility considered; PRD/README/BACKLOG updated.
- *Added 2026-12-22:*
  - Placement per E7: setup in the ☰ menu, result line in the panel head,
    visible collapsed; × hides, the menu shows again.
  - Route, radius search and district replace each other (E9); facet counts
    as specified; A-18 and A-19 behave per E9.
  - Verkehrsmittel preset once (E10).
  - Route fit through `fitInVisibleArea()`; CLAUDE.md's camera pitfall
    lists the sixth view (E12).
  - Route layer in `--map-search`, contrast computed in both schemes (E13).
  - [ADR-008](../adr/ADR-008-arbeitsweg-speicherung.md) holds; the privacy
    notice is changed in the places E8 names; "PRD updated" is void (no PRD
    since 2026-08-07), README instead.
  - New modules in `SHELL`, `CACHE_SHELL` bumped, the CLAUDE.md version line
    corrected.
  - OSRM URL form and FOSSGIS usage terms verified from a reachable
    environment (E11).

## Implementation notes (2026-12-22)

Branch `claude/a1-mein-arbeitsweg`. No decision was revised; the facts the
implementation measured, where they go beyond the text above:

- **Head-line wording.** "Auf deinem Weg: **6 Baustellen**, keine
  Vollsperrung" (EN "On your route: …"), as E7 words it. A profile label in
  the line ("Auf deinem Weg (Rad): …") was tried and dropped: it pushed the
  line to two rows at every phone width, and the preset Verkehrsmittel
  button already names the profile. With no full closure the line says
  "keine Vollsperrung" rather than "davon 0 Vollsperrungen".
- **What the collapsed head costs (E7), measured.** The head grows from
  122 px to 200 px at 360 and 414 px (DE and EN) and to 219 px at 320 px
  (DE). That is more than one line, for two reasons: the head line itself
  wraps to two rows below ~430 px of panel width, and E10's preset makes a
  filter active, so A-18's "Filter zurücksetzen" appears and the status row
  wraps as well. Both are measured heights (`--sheet-collapsed`); the
  credits footer sits on the sheet at every width, nothing overflows.
- **Map layer (E13).** Line 4 px, a round-capped band at 16 % opacity whose
  stroke width is twice the buffer in pixels at the current zoom (redrawn
  on `zoomend`), two end points; all in the `districts` pane,
  non-interactive. The straight-line fallback is dashed. Contrast of the
  line against the band over the median real tile around the route
  (tiles rewritten to `a.tile` on the test side only): **5.3:1 light,
  5.3:1 dark** (against the bare median tile 6.8:1 and 7.4:1).
- **Labels.** Nominatim names a street address by its house number first;
  the stored label puts the street in front ("Kaiserallee 12"). Two
  Nominatim requests per setup are spaced one second apart (its usage
  policy).
- **Not found vs. outside Karlsruhe (E11).** With `bounded=1` both look the
  same to the client, so one field message covers both rows of the
  edge-case table: "Nicht gefunden. Nur Adressen in Karlsruhe."
- **Verification.** `npm test` green (new `scripts/test-route.mjs`; ADR-008
  checks in `test-rechtstexte.mjs`). Browser check with tiles,
  Nominatim and `routing.openstreetmap.de` intercepted and a rotated,
  street-like fixture route: 72/72, covering the test plan above.

## Implementation steps
*Rewritten 2026-12-22 for the A-14 shell. The original seven steps were:
`src/lib/geo.js` + test; corridor branch in `currentFiltered()`; commute UI
(mode switch …); routing fetch + fallback; persistence + auto-load;
accessibility and browser smoke test; docs.*

0. Verify the OSRM URL form and the FOSSGIS usage terms from an environment
   that reaches `routing.openstreetmap.de` (E11).
1. `src/lib/route.js` (with `haversineKm` moved from `src/ui/geo.js`) +
   `scripts/test-route.mjs`, wired into `npm test`.
2. Corridor branch in `filteredBase()`, travel-order sort, status-line
   wording; `districtCounts()` untouched (E9, E11).
3. `src/ui/route.js`: geocoding (exported `geocode()`), routing fetch,
   straight-line fallback, map layer in the district pane (E13), fit (E12).
4. Menu section and head line (E7); three-way exclusion with search,
   district and A-19's jump (E9); Verkehrsmittel preset (E10).
5. Persistence under ADR-008, auto-load at start, offline behaviour (E8,
   E15).
6. `datenschutz.html` (E8), DE/EN strings, `SHELL` + `CACHE_SHELL`.
7. Accessibility, browser check and screenshots per the test plan.
8. Docs: README ("Mein Arbeitsweg"), CLAUDE.md (camera views, facet rule,
   storage categories, `SHELL` version line), BACKLOG #19 unchanged.
