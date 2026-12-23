# A-22 "In meiner Nähe" (construction sites around my location)

[← Requirements](./README.md) · [Process](../PROZESS.md)
· status: see [Overview](./README.md#overview)

**User story:** As someone out in the city with a phone, I want to see the
construction sites around me with one tap, so that I don't have to know and
type the address I am standing at.

**Refined on:** 2026-12-23
**Constrained by:** [ADR-009](../adr/ADR-009-standort-auf-knopfdruck.md),
[ADR-003](../adr/ADR-003-sprachumschalter-localstorage.md),
[A-14](./A-14-vollbild-karte.md) (geolocation was out of scope),
[A-21](./A-21-arbeitsweg-nach-vorn.md) (the row the button stands in)

## Touchpoints in the code

| What | Where | Use |
|---|---|---|
| Radius search | `state.search = { center, label }`, read by `filteredBase()` | **reused as it is:** filter, order by distance, distance badges and Sperrgrad numbers follow from it |
| Circle, camera | `drawSearchCircle()`, `setViewInVisibleArea(center, 14)` in `wireSearch`'s `onResult` | reused |
| Mutual exclusion | `resetDistrict()`, `hideRoute()`, `clearSearch()` in `src/app.js` | reused |
| Late answers | `searchSeq` in `src/ui/search.js` (#51) | has to cover the location request too |
| Messages | `#search-status`, `showStatus()` | reused, new texts |
| Offline hint | `netzZustand()` in `src/ui/search.js` | would overwrite a location message (E8) |
| Place name | `state.search.label` in `renderStatus()` (`src/ui/list.js`), fixed when the search is made | needs a variant that follows a language switch |
| "Is this in Karlsruhe?" | `assignDistrict()` in `scripts/districts.mjs`, pure but on the build side; `state.districts` holds the boundaries in the browser | the geometry moves to `src/lib/` (E5) |
| Guard | `test-rechtstexte.mjs`: `navigator.geolocation` must not appear | has to change (E9) |
| Promise | `datenschutz.html`: "keine Standortabfrage des Geräts" | has to change (E2) |

Missing: the request itself, its error paths, the button, the texts.

## Tension with non-goals — and resolution

**The privacy notice says "keine Standortabfrage", and A-14 ruled the feature
out because of it.** The promise can only be given up knowingly, so the
question is what really leaves the device:

| Data | Leaves the device? |
|---|---|
| Coordinates to this site | No. There is no server to send them to. |
| Coordinates to Nominatim or the routing service | No. A radius needs no address, so nothing is looked up. |
| Coordinates into storage, the URL or a log | No. They live in the page's memory until reset or closed. |
| **The rough area, to `tile.openstreetmap.org`** | **Yes, indirectly.** The map moves there and loads its tiles. At zoom 14 a tile is about 1.6 km wide, so the requests show the neighbourhood, not the address. Zooming in narrows it. A typed address already does the same. |
| The position request itself | Depends on browser and system: their location service may use Wi-Fi or cell data and its own provider. The page neither sees nor controls that. |

The fourth row is why "your location never leaves your device" would be
**wrong** and must not appear in the notice or the interface. A location that
goes to Nominatim would be something else again, and it is excluded for good
(ADR-009).

Resolution: the unconditional promise is replaced by a precise one, and the
bounds become an ADR and a guard. This was put to the idea's originator with
the tile consequence spelled out.

**`localStorage` stays untouched.** Neither ADR-004's nor ADR-008's category
applies, because nothing is stored.

## Solution space

| Option | For | Against |
|---|---|---|
| **1 — the location is another centre for the radius search** | no new filter logic; the exclusion rules hold by themselves | the camera moves, so tiles show the area |
| 2 — as 1, but the camera stays | nothing leaves the device at all | the circle is often out of view, and dragging the map there loads the same tiles |
| 3 — a live dot that follows the visitor | feels like a navigation app | permanent tracking, battery; the question is asked once, not all the time |
| 4 — keep the promise, no button | the shortest privacy notice | the finding stays: on a phone the most obvious question needs typing |

## Decisions (with rationale)

**E1 — One request per tap, handled as a radius search.** *Decided by the
idea's originator, 2026-12-23* (option 1). `getCurrentPosition()` runs only on
a tap on "In meiner Nähe", never at start, never as `watchPosition()`. The
result sets `state.search`, with a marker that the place is the location.
Everything the radius search does follows.

**E2 — The promise in the privacy notice becomes a precise statement.**
*Decided by the idea's originator, 2026-12-23.* Text under
[Privacy notice](#privacy-notice). [ADR-009](../adr/ADR-009-standort-auf-knopfdruck.md)
sets the bounds: on a tap only, never stored, never put into a request.

**E3 — The radius stays 1.5 km, shared with the address search.** Sites within
the radius, from the snapshot of 2026-12-23 (124 sites):

| Around | 0.5 km | 1 km | **1.5 km** | 2 km |
|---|---|---|---|---|
| Marktplatz | 9 | 22 | **40** | 52 |
| Hauptbahnhof | 0 | 3 | **18** | 40 |
| Durlach | 2 | 10 | **17** | 24 |
| Mühlburg | 0 | 0 | **7** | 16 |
| Neureut | 0 | 1 | **3** | 3 |
| share of 4,000 random points in the city with no site | 77 % | 48 % | **30 %** | 18 % |

A smaller radius suits walking but mostly answers "nothing". The list is sorted
by distance, so in the centre the nearest sites come first anyway. Two radii
for one control would have to be explained. *Discarded:* an adjustable radius,
which is a requirement of its own.

**E4 — An inaccurate position is named, a useless one is refused.** The browser
reports an accuracy in metres:

| Accuracy | Behaviour |
|---|---|
| up to 200 m | shown, nothing said |
| over 200 m, up to 750 m | shown, with "auf etwa 400 m genau" |
| over 750 m | not shown: "Standort zu ungenau …", with the way out |

750 m is half the radius. With the centre off by that much, about two thirds of
the circle still cover the right area; beyond it the list describes somewhere
else. Desktops located by their IP address and phones that share only an
approximate location typically land in the last row.

**E5 — Outside Karlsruhe nothing is shown, and the message says why.** The data
ends at the city limits. A radius in Rheinstetten with "keine Baustellen" would
be a false statement. "Inside" means inside one of the city's districts, with
the 100 m tolerance the build uses for sites. For that, the pure geometry of
`scripts/districts.mjs` moves to `src/lib/boundary.js`, and the build imports
it from there. The browser asks only "in the city?"; which district a *site*
is in stays the build's answer (A-17). Accuracy (E4) is checked first.
*Discarded:* the search box from #84, which reaches into three neighbouring
towns; showing the circle whenever it touches the city, because the part
outside would look free of construction. If the boundaries could not be loaded,
the box from `geocode()` decides, as the coarser answer.

**E6 — A failure changes nothing on the map.** Route, district, search and
camera stay as they were until a position is accepted. The message stands in
the search status line, in the error style.

**E7 — A filled button means "this radius is around you"; a tap asks again.**
The visitor may have moved on. The × in the search bar resets it, as for a
searched address. A second tap while a request runs starts a new one: some
browsers never answer when the permission prompt is dismissed, and a locked
button would stay locked. Each request takes a number from `searchSeq`, and
`clearSearch()` moves it on, so a late position never replaces a district, a
route or a newer search.

**E8 — The button works offline.** Position and construction data do not need
the network; only the background map may stay grey. That makes it the one new
"where" that is available offline, while the address search is not. The offline
hint of the search must not overwrite a location message, and coming back
online must not clear it.

**E9 — The guard gets stricter, not weaker.** Today `test-rechtstexte.mjs`
forbids `navigator.geolocation` as long as the notice says "keine Cookies" and
"keine eigene Speicherung", two claims that stay true and have nothing to do
with it. The new checks are in the [test plan](#test-plan).

### Superseded decisions

| Decision | Was | Now |
|---|---|---|
| A-14, "Out: geolocation" | ruled out by the notice and the test | allowed within ADR-009 |
| ADR-003, consequence on `navigator.geolocation` | unconditional check | the bounded check of ADR-009; the rest of ADR-003 stands |

**Untouched:** A-11 (a selection never moves the camera) and A-14/E13: the
result uses the search's existing view, so no seventh view is added. A-17/E5
and A-1/E9 (search, district and route replace each other). A-12/E3 (what the
numbers count). A-15 and A-6 (statistics and "Neu" stay city-wide). ADR-004,
ADR-008. #84 (which address counts).

## Scope / Non-scope

- **In:** the button in A-21's row, the request and its error paths, the check
  against the city limits, texts DE/EN, privacy notice, ADR-009, guards.
- **Out:** following the visitor, compass, a live position dot; asking at
  start; the location as start of the commute; finding the address of the
  location; an adjustable radius; notifications.

## Specification

### Flow

1. Tap on "In meiner Nähe" (EN "Near me").
2. Status line: "Standort wird bestimmt …". The browser asks for permission if
   it has to.
3. A position arrives and passes E4 and E5: district and route are cleared,
   circle and centre are drawn, zoom 14 in the uncovered map. The address field
   is emptied, the × appears, the button is filled. The sheet does not move.
4. Status line: "Umkreis 1,5 km um deinen Standort." List status: "40
   Baustellen · Umkreis um deinen Standort". Rows sorted by distance.
5. × → as after an address search: circle gone, initial view.

Request options: `enableHighAccuracy: true`, because E4 needs better than
750 m; `timeout: 10000`, which starts after permission is given;
`maximumAge: 60000`.

### Messages

| Case | German | English |
|---|---|---|
| waiting | Standort wird bestimmt … | Finding your location … |
| shown | Umkreis {km} km um deinen Standort. | {km} km radius around your location. |
| shown, imprecise | Umkreis {km} km um deinen Standort (auf etwa {m} m genau). | {km} km radius around your location (accurate to about {m} m). |
| denied | Standort nicht freigegeben. Erlaube ihn in den Browser-Einstellungen oder gib eine Adresse ein. | Location not shared. Allow it in the browser settings or enter an address. |
| unavailable, timeout | Standort gerade nicht bestimmbar. Bitte eine Adresse eingeben. | Your location cannot be determined right now. Please enter an address. |
| too inaccurate | Standort zu ungenau (etwa {km} km). Bitte eine Adresse eingeben. | Location too inaccurate (about {km} km). Please enter an address. |
| outside | Dein Standort liegt außerhalb von Karlsruhe. Hier sind nur Baustellen im Stadtgebiet verzeichnet. | Your location is outside Karlsruhe. Only sites within the city are listed here. |

No message claims that the location stays on the device (see the tension
above). Offline, "oder gib eine Adresse ein" would lead nowhere, so the
messages end before it.

### Edge cases

| Case | Behaviour |
|---|---|
| Browser without geolocation, or an insecure context | button hidden |
| Denied for good | every tap shows the message again; the page cannot ask again |
| Prompt dismissed, the browser never answers | "wird bestimmt …" stays until the next action; every control keeps working |
| District, route or search chosen while waiting | the late position is dropped (E7) |
| No site within 1.5 km | circle and the empty-list text with "um deinen Standort" |
| Language switched | status and list text follow; there is no fixed label |
| "Neu" entry outside the radius | resets it like a search (A-19/E3) |
| Page resumed after hours | the old radius stays; a tap refreshes it |
| Boundaries not loaded | the search box decides (E5) |

### Accessibility

A real button with a visible label. Its name is "In meiner Nähe", and "In
meiner Nähe, Standort neu bestimmen" while filled. Messages arrive through the
live region that exists. Focus stays on the button. Motion follows
`prefers-reduced-motion` as in the search.

### Code

- `src/ui/locate.js` (new, in `SHELL`): wraps the browser's request and nothing
  else. The only file that names the API.
- `src/lib/boundary.js` (new, in `SHELL`): the pure geometry from
  `scripts/districts.mjs`, plus one pure function that turns position, accuracy
  and boundaries into "ok", "imprecise", "too inaccurate" or "outside".
- `src/ui/search.js`: the flow, because it owns `searchSeq` and the status line.
- `src/ui/list.js`: the text for a location.

### Privacy notice

Proposed wording for `datenschutz.html`. It describes what the code does and is
not legal advice.

- **"Was diese Seite nicht tut":** "**keine automatische Standortabfrage** — den
  Standort Ihres Geräts fragt die Seite nur ab, wenn Sie „In meiner Nähe"
  antippen; siehe „Standort auf Knopfdruck" unten".
- **New section "Standort auf Knopfdruck":** "Wenn Sie „In meiner Nähe"
  antippen, fragt die Seite Ihren Browser einmalig nach dem Standort des
  Geräts. Der Browser bittet Sie dafür um Erlaubnis. Die Koordinaten verwendet
  die Seite nur im Arbeitsspeicher, um die Baustellen im Umkreis
  herauszusuchen. Sie werden nicht gespeichert und an keinen Dienst gesendet,
  auch nicht an die Adresssuche. Die Karte bewegt sich aber an diese Stelle und
  lädt dort Kartenkacheln: `tile.openstreetmap.org` kann daraus die ungefähre
  Gegend erkennen, wie bei jeder Bewegung der Karte. Wie Ihr Browser den
  Standort ermittelt und ob er dafür einen eigenen Dienst nutzt, bestimmen
  Browser und Betriebssystem. Die Erlaubnis können Sie dort jederzeit
  zurücknehmen."
- **"Datenflüsse an Dritte", tile row:** the area shown may be the one around
  the location, after "In meiner Nähe". No new recipient; "Vier Dienste" stays.
- **"Rechtsgrundlage":** the request is triggered by the visitor, like the
  address search.
- **"Stand":** the date of the change.

### Test plan

`npm test`
- `test-rechtstexte.mjs`, replacing the "Standortabfrage" row: the API is named
  in `src/ui/locate.js` only; no continuous watching anywhere; `locate.js`
  contains no `fetch` and no storage; the notice has the new section, names the
  tile host in it, and no longer carries the unconditional promise. Without the
  API in the code, the reverse holds.
- New `test-boundary.mjs`: inside, outside, on the edge, the 100 m tolerance;
  the thresholds of E4 on both sides; missing boundaries. `test-districts.mjs`
  stays green with the moved geometry.

Browser, with Playwright's `geolocation` and `permissions`:
- nothing is requested before the tap (the API is stubbed and counts);
- Marktplatz: same list, order and view as the address search for it, **no**
  request to Nominatim, storage unchanged, no request URL containing the
  coordinates;
- a route or district is replaced, and replaces the location in turn;
- denied, timeout, 5 km accuracy, Rheinstetten: message, map and list unchanged;
- 400 m accuracy: shown, with the note;
- a district chosen while a position is pending wins;
- offline: works, the message survives going online;
- a language switch while active.

Screenshots: 414 and 1280 px, light and dark, plus one error message.

**By hand, on a real phone:** the permission prompt in iOS Safari, in the
installed app on iOS, and in Chrome on Android. A headless browser shows no
prompt. This check needs a person.

### Docs

`README.md`; `docs/notes/legal-and-storage.md` (the new guard and the tile
sentence); `docs/notes/map-and-panel.md`; in `CLAUDE.md` one line under
"Release, licence and privacy" with ADR-009's bounds.

## Definition of Done

- [x] One tap shows the sites around the visitor, on phone and desktop.
- [x] Without a tap, no location is requested. The coordinates appear in no
  request and in no storage, checked in the browser.
- [x] Denied, timed out, inaccurate and outside each show their message and
  leave map, list and filters alone.
- [x] Location, address search, district and route replace each other in every
  direction, also with a late answer.
- [x] `datenschutz.html` changed in the same commit as the code; the guards are
  in place and fail on seeded violations.
- [ ] Checked by hand on an iPhone and an Android phone. *Partly: the idea's
  originator tested it successfully on her own phone on 2026-12-23; which
  system it runs is not recorded, so the other one is still open.*
- [x] `SHELL` complete, `CACHE_SHELL` bumped, docs updated.
- [x] `npm test`, `npm run test:browser` and `npm run lint` green.

## Implementation steps

1. Move the geometry to `src/lib/boundary.js`, add the judging function and its
   test. The build output must stay byte-identical.
2. `src/ui/locate.js`, the flow in `src/ui/search.js`, texts, list status.
3. The button in A-21's row with its states.
4. `datenschutz.html` and the guards, in the same commit as step 2.
5. Browser tests, docs, `SHELL` and `CACHE_SHELL`, screenshots, the check on
   real phones.

## Implementation notes (2026-12-23)

- Built as specified; no decision had to be revised.
- **Tested on a real phone on 2026-12-23** by the idea's originator: it works.
  The kind of device is not recorded.
- **Still open: the check on the other system** (iPhone or Android), the one item
  not ticked above. It needs a person, because a headless browser shows no
  permission prompt. Everything after the prompt is covered by browser tests.
- The box an address is searched in and the fallback of E5 are now one
  constant, `CITY_BOX`.
- The offline hint of the address search comes back after a reset. Before, any
  reset wiped it while the field stayed off.
- The accuracy in a message is rounded up to the next 50 m, so that it never
  promises more than the browser does.
