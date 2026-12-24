# A-23 Start and destination on the map

[← Requirements](./README.md) · [Process](../PROZESS.md)
· status: see [Overview](./README.md#overview)

**User story:** As someone setting up my commute on a phone, I want to point at
start and destination on the map, so that I don't have to type addresses.

**Refined on:** 2026-12-23
**Constrained by:** [A-1](./A-1-mein-arbeitsweg.md),
[A-21](./A-21-arbeitsweg-nach-vorn.md), [A-22](./A-22-in-meiner-naehe.md),
[ADR-008](../adr/ADR-008-arbeitsweg-speicherung.md),
[ADR-009](../adr/ADR-009-standort-auf-knopfdruck.md)

It gets its own number, because A-1 and A-21 are done
([step 7a](../PROZESS.md#7a-amending-an-already-refined-requirement)). The small
half of the same feedback, saying how little there is to type, is
[#86](../BACKLOG-ARCHIVE.md).

## Touchpoints in the code

| What | Where | Finding |
|---|---|---|
| Setup form | `#route-dialog`, `submit()` in `src/ui/route.js` | looks up **both** fields on every submit, also a label that "Anderen Weg wählen" put there unchanged. A point's name would be looked up as an address. A field therefore has to hold a *place* until someone types in it |
| Opening | `openRouteDialog()` | always starts from the saved state; coming back from the map needs a way in that keeps the half-filled form |
| Closing | `wireDialog()` | returns focus to the button on the map with every `close`, also when the dialog closes only to show the map |
| Labels | `#route-saved-start`, `#route-saved-ziel`, the two fields | shown in the dialog **only**. The head line ("Auf deinem Weg: …") does not name start or destination |
| Schema | `isPlace()`, `parseArbeitsweg()` in `src/lib/route.js` | wants a string label; drops fields it does not know; an unknown `version` deletes the saved route |
| In the city, and where | `assignDistrict()` in `src/lib/boundary.js`, `state.districts` | answers both in one call, without a request |
| Markers | `renderMarkers()` in `src/ui/map.js` | a tap on one opens its popup and does not reach the map |
| Covered map | `measure()`, `chromeInsets()` in `src/ui/panel.js` | have to learn whatever stands on the map while choosing |

Reusable as it is: routing, straight-line fallback, corridor, storage, camera
helpers. Missing: the mode in which a tap means "here", and a name for a point.

## Tension with non-goals — and resolution

- **The dialog covers the map.** It closes while a point is chosen and comes back
  with the field filled. Everything else that floats on the map leaves with it,
  so no other control can be hit by accident. The credits stay: they are a
  licence condition. A small map inside the dialog was considered and dropped:
  too small to aim at 414 px, and it would load a second set of tiles.
- **A tap already means "this site".** While choosing, areas and markers are faded
  and take no pointer events. Tried on the real page at 390 px: a tap on a
  marker then reaches the map, opens no popup and does not move the camera.
- **Accuracy.** A finger is off by about 22 px, half a touch target. Effect on
  the list, for 1,500 random pairs in the city (straight lines, snapshot of
  2026-12-23, both ends off by that much):

  | Zoom | Off by | List changes, bike | List changes, car |
  |---|---|---|---|
  | 13 (initial view) | 276 m | 33 % | 47 % |
  | 14 | 138 m | 19 % | 31 % |
  | 15 | 69 m | 11 % | 21 % |
  | **16** | 34 m | **6 %** | **14 %** |

  One tap in the initial view is not enough. The first tap has to bring the map
  closer, and a second one must be able to correct it.
- **A-11** (a selection never moves the camera) is about sites and stays. Coming
  closer after the first tap is a new view that moves the camera; it goes
  through `setViewInVisibleArea()` and never zooms out.
- **ADR-009.** A tapped point is something the visitor enters, like an address,
  and may go to the routing service. The *device's* position may not. The two
  meet in one place: after "In meiner Nähe" the device is in the middle of the
  free map (measured: 0 / 1.5 px off). A fixed needle in the middle would
  therefore offer the device's position as start, one tap away from the routing
  service and the storage (E1).
- **ADR-008.** Holds without a change: the point is entered on purpose and
  written by "Weg anzeigen" only. No new ADR.
- **Nominatim.** A name from there would be a new kind of request, coordinates
  instead of a typed address (E2 does without).
- **CLAUDE.md, "the build assigns `district`; the browser only reads it"** is
  about sites. Naming a visitor's own point does not touch it.

## Solution space

**How to aim**

| Option | For | Against |
|---|---|---|
| **A — tap the map** (chosen, E1) | what the idea says; the map stands still; one tap is often enough | the finger covers the spot, so the map has to come closer after the first tap |
| B — needle fixed in the middle, the map moves below it | the finger never covers the spot | many drags from the city centre to the edge; offers the device's position after "In meiner Nähe" |
| C — long press on the map, without the dialog | no mode at all | nobody finds it |

**What a point is called**

| Option | For | Against |
|---|---|---|
| **A — by its district: "Punkt in Südstadt"** (chosen, E2) | no request, no new data flow, there at once | start and destination in one district read the same |
| B — by its address, from Nominatim | reads like a typed address | sends the coordinates of home and work to a second service; new text in the privacy notice. Of three points tried, one was named after a radio station and one in the palace gardens after the museum |

**Set aside**

- *Street suggestions while typing:* Nominatim's usage policy forbids
  autocomplete; a street list of our own needs a data source first.
- *"Mein Standort als Start":* not part of this idea. It would send the device's
  position to the routing service and store it, which ADR-009 rules out without
  an ADR of its own.
- *Points outside Karlsruhe:* refused with a message, as an address is
  (A-1/E11). Whoever comes from outside taps where their way enters the city;
  there are no sites beyond it.

## Decisions (with rationale)

**E1 — The visitor taps the map; there is no fixed needle.** *Decided by the
idea's originator, 2026-12-23* ("Empfehlungen übernehmen", passed on by the
session that coordinates this work). It is what the idea says, and nothing is
offered before the visitor has pointed at something. That keeps the device's
position out (ADR-009).

**E2 — A point is named by its district.** *Decided by the idea's originator,
2026-12-23* (same answer). "Punkt in Südstadt" needs no request. The name shows
in the dialog only, so two ends in one district reading the same is acceptable.

The following have no fork in them; they follow from the survey.

**E3 — The first tap brings the map closer, "Übernehmen" confirms.** Below zoom
16 a tap sets the pin and moves the view there at zoom 16; from 16 on the map
stands still. Every further tap moves the pin. Nothing is taken over without
"Übernehmen", because the first tap is a guess (276 m at zoom 13).

**E4 — One point at a time, from a button at each field.** Above each field, on
the line of its label, stands "Auf der Karte". Start and destination can so be
mixed: one tapped, one typed. "Übernehmen" and "Zurück" both lead back to the
dialog. *Discarded:* going straight on to the destination, which saves one tap
and leaves whoever wants to type it in the wrong place.

**E5 — One card replaces everything that floats on the map.** At the bottom on a
phone, at the top left on desktop. Panel, search bar, buttons and update banner
are gone meanwhile, for the eye, the finger and the keyboard. The credits and
the zoom control stay.

**E6 — Leaving restores the view from before.** After a pin at zoom 16 the
destination would start with zooming out. So both ways out put back centre and
zoom, and "Zurück" changes nothing at all. "Weg anzeigen" then fits the route
as today (A-1/E12).

**E7 — A field holds a place until someone types in it.** The place is a tapped
point, or start and destination of the saved route after "Anderen Weg wählen".
"Weg anzeigen" looks up typed text only. Two points need no request to
Nominatim, and an address left unchanged is no longer looked up again.

**E8 — The stored entry gets one optional field; the version stays 1.**
`"punkt": true` marks a tapped point, `label` then holds the district's name and
nothing else. "Punkt in …" is added when it is shown, so it follows the
language. Saved routes stay valid as they are. *Discarded:* version 2, because
`parseArbeitsweg()` deletes what it does not know, and with it every saved
route on an older copy of the page; the finished sentence as `label`, because it
would stay German.

**E9 — Typing remains the full equivalent.** Pointing needs a finger or a mouse.
Whoever uses a keyboard or a screen reader reaches the same result through the
address field, and the hint names both ways. *Discarded:* Enter for the middle
of the map: after "In meiner Nähe" that is the device's position (ADR-009).

**Untouched:** A-1/E1–E6 and E9–E16 (routing, fallback, buffers, replacing
search and district, offline), A-11, A-17, A-21 (button, states, cancel on
close; its focus on "Start" when the dialog is opened from the button), A-22,
ADR-008, ADR-009, #84.

## Scope / Non-scope

- **In:** the buttons at the fields, the mode with its card and pin, the name,
  the field's place (E7), the optional field in the schema, texts DE/EN, the
  privacy notice, tests.
- **Out:** the device's position as start; looking up a point's address; points
  outside the city; stops on the way; dragging the pin; dragging the route;
  setting the radius search by a tap; own names such as "Zuhause".

## Specification

### Flow

1. In the dialog, "Auf der Karte" at Start. The dialog closes, the form keeps
   what it holds, the card appears. An open popup closes. The camera stays.
2. A tap in the city sets the pin (E3). The card names the point, and
   "Übernehmen" becomes available.
3. "Übernehmen": back to the dialog, "Start" reads "Punkt in Südstadt".
4. The same for the destination, or type it. "Weg anzeigen" as today.

If the field already holds a place, the pin stands there from the start and
"Übernehmen" is available. The other end, if known, shows as the small dot the
route uses.

### Texts

| Where | German | English |
|---|---|---|
| hint in the dialog (extends #86) | Straße und Hausnummer reichen, z. B. Kaiserstr. 100. Oder tippe den Ort auf der Karte an. | Street and house number are enough, e.g. Kaiserstr. 100. Or tap the place on the map. |
| button at a field | Auf der Karte | On the map |
| its accessible name | Auf der Karte: Start wählen / Ziel wählen | On the map: choose start / destination |
| card, title before a tap | Start auf der Karte antippen / Ziel … | Tap your start on the map / destination … |
| card, line before a tap | Ein ungefährer Tipp genügt, die Karte zoomt dann heran. | A rough tap is enough, the map then zooms in. |
| card, title with a pin | Start: Punkt in {Stadtteil} / Ziel: … | Start: Point in {district} / Destination: … |
| card, line with a pin | Passt nicht genau? Einfach noch einmal tippen. | Not quite right? Just tap again. |
| outside the city | Das liegt außerhalb von Karlsruhe. Tippe dort, wo dein Weg in die Stadt kommt. | That is outside Karlsruhe. Tap where your route enters the city. |
| name without boundaries | Punkt auf der Karte | Point on the map |
| buttons of the card | Übernehmen · Zurück | Use this point · Back |

### Edge cases

| Case | Behaviour |
|---|---|
| Tap on a marker or an area | sets the pin, no popup |
| Tap outside Karlsruhe | message; pin, name and camera stay as they were |
| Boundaries not loaded | `CITY_BOX` decides, the name is "Punkt auf der Karte" (`label` empty) |
| Tap while the map is still zooming | ignored: the position under the finger is not settled |
| Dragging or pinching | moves the map only |
| "Zurück" or Escape | dialog as before, view as before, field unchanged |
| Typing in a field that holds a point | the point is dropped, the text counts. Focus selects the whole name, so the first letter replaces it |
| Start and destination under 150 m apart | today's message in the dialog |
| Dialog closed with ✕ and opened again | as with typed text today |
| "Weg löschen" | clears both fields and their places |
| Offline | both buttons disabled with the form, today's hint. Going offline while choosing: finish, then the hint |
| After "In meiner Nähe" | the circle and its dot are hidden while choosing, and no pin is preset |
| An address or a position is still awaited when choosing starts | dropped: its answer would move the map meanwhile *(added while building, 2026-12-23)* |
| Snapshot reloads, screen turns or crosses 900 px | the mode, the pin and the name stay |
| Browser's back button | leaves the page, as everywhere in the app |
| Side panel was collapsed before | is collapsed again afterwards |

### Storage

```json
"start": { "label": "Südstadt", "center": [49.0045, 8.412], "punkt": true }
```

`punkt` is kept only if it is exactly `true`; otherwise the entry is read as
today. An older cached page ignores the field and shows "Südstadt".

### Privacy notice

Changed in the same commit as the code. Proposed wording, not legal advice:

- **Nominatim, "Mein Arbeitsweg" row:** "… und die eingegebenen Adressen von
  Start und Ziel (höchstens zwei Anfragen). Ein auf der Karte angetippter Punkt
  geht nicht an Nominatim."
- **Tile row:** the area shown may also be the one around a tapped point. At
  zoom 16 a tile is about 400 m wide.
- **Routing row:** unchanged. It names the coordinates of start and destination
  already.
- **"Speicherung auf Ihrem Gerät":** "Start und Ziel als Adressbezeichnung (bei
  einem angetippten Punkt: als Stadtteil) und Koordinaten".
- **"Stand":** the date of the change.

The dialog must not say that a point stays on the device: "Weg anzeigen" sends
it to the routing service.

### Accessibility

- The card is a labelled region. Focus goes to its title on entering, and the
  line with the name or the message is a live region.
- After "Übernehmen" focus goes to the other field's "Auf der Karte" if that
  field is empty, else to "Weg anzeigen"; after "Zurück" to the button it came
  from. Never into a text field: that would open the phone's keyboard.
- Escape means "Zurück". What is hidden is out of the tab order, the skip link
  included.
- Touch targets 44 px. No animation under `prefers-reduced-motion`.
- The pin is `--map-search`. Its contrast against the tiles, and that of the
  card, is computed in both schemes.

### Code

- `src/ui/pick.js` (new, in `SHELL`): the mode, its card and pin. Resolves with
  a place or nothing; knows neither route nor storage.
- `src/ui/route.js`: the place per field (E7), the way back into a half-filled
  form, the name.
- `src/ui/map.js`: the pin, the faded layers as **one class on the map
  container**, so that a `render()` meanwhile does not undo it. *Revised
  (2026-12-23): the class is on `<body>`, because the same one also hides panel,
  buttons, banner and skip link.*
- `src/ui/panel.js`: `chromeInsets()` answers for the card while it is there.
- `src/lib/boundary.js`: one pure function "in the city, and in which district";
  `judgePosition()` uses it too.
- `src/lib/route.js`: `punkt` in `parseArbeitsweg()`.

Traps found in the survey:
- `wireDialog()` hands focus to the button on the map on `close`, and that event
  comes later than the call. Focus in the card has to be set after it.
- The collapsed desktop panel is `inert` already. Leaving must restore that, not
  remove it.
- Leaflet's `path.leaflet-interactive` sets `pointer-events` itself; the rule
  that switches it off has to be more specific.
- E6 restores the map's own centre and zoom and is the one place for a plain
  `setView()`. The step closer (E3) goes through `setViewInVisibleArea()`.

### Test plan

`npm test`
- `test-route.mjs`: an entry without `punkt` parses exactly as before; with
  `true` it survives a round trip; any other value is dropped.
- `test-boundary.mjs`: district, tolerance, outside, missing boundaries.
- `test-i18n`, `test-pwa` and `test-rechtstexte` cover strings, `SHELL` and the
  notice; new there: the notice says that a tapped point does not go to
  Nominatim.

Browser, phone and desktop, each proven by breaking what it guards:
- both ends tapped: **no** request to Nominatim, one to the routing service with
  the tapped coordinates, nothing stored before "Weg anzeigen";
- one tapped, one typed: one request to Nominatim;
- "Anderen Weg wählen" with one end changed: the other is not looked up;
- a tap on a marker sets the pin and opens no popup; afterwards markers work
  again;
- the first tap reaches zoom 16 with the pin in the middle of the free map, the
  second moves the pin and not the map;
- outside Karlsruhe: message, nothing changed;
- "Zurück" and Escape: fields, storage, centre and zoom as before;
- after "In meiner Nähe": no pin is preset, and the device's coordinates are in
  no request;
- while choosing, Tab reaches the map, its zoom buttons, the credits and the
  card only; the focus targets above;
- the card leaves at least half the height free at 320, 414 and 667 × 375 px,
  DE and EN, and covers neither credits nor zoom control;
- a route saved before this change still loads; the name follows the language.

Screenshots: 414 and 1280 px, light and dark, plus the card and the filled
dialog.

### Docs

`README.md` ("Mein Arbeitsweg"); `docs/notes/map-and-panel.md` (the mode, the
view that moves the camera, the restore); `docs/notes/legal-and-storage.md` (a
tapped point is entered, the device's position is not). In `CLAUDE.md` the list
of modules in `src/ui/`, and "the build assigns `district`" gets "of a site".

## Definition of Done

- [x] Start and destination can each be tapped or typed, in any mix, on phone
  and desktop.
- [x] Two tapped points lead to a route without any request to Nominatim.
- [x] One rough tap from the initial view plus "Übernehmen" is enough; a second
  tap corrects.
- [x] While choosing, no popup opens and no hidden control can be reached; the
  credits stay visible.
- [x] "Zurück" and Escape leave form, storage and view unchanged.
- [x] Routes saved before the change are shown as before.
- [x] The device's position is never offered or preset as a point.
- [x] `datenschutz.html` changed in the same commit as the code.
- [x] `SHELL` complete, `CACHE_SHELL` bumped, docs updated.
- [x] `npm test`, `npm run test:browser` and `npm run lint` green.
- [x] Tried by hand on a real phone: hitting the spot, the zoom after the first
  tap, no keyboard popping up on the way back. *Tested by the idea's originator
  on her own phone on 2026-12-24: it works. Which system was not recorded, nor
  the single points.*

## Implementation notes (2026-12-23)

Two things only the running page showed:

- **Escape closed the dialog as well.** The dialog is open again before the key
  press is over, and the browser closed it with the same Escape. `pick.js`
  cancels the key press.
- **"Zurück" right after the first tap ended at zoom 16.** Leaflet starts a zoom
  animation one frame after the call, and `_animatingZoom` is false until then.
  `startPicking()` keeps its own flag from the call on.

Each new browser test was proven by breaking the code: 20 seeded breaks, all
caught. Contrast on the card: text 17.40:1 light and 13.96:1 dark, second line
7.05 and 7.00, message 5.92 and 5.62; the pin against the tile background 7.95
and 8.32 (background colour assumed, #f2efe9 and #23211d).

**Tested on a real phone on 2026-12-24** by the idea's originator, on the live
page, where map and routing service are the real ones: it works. That is one
successful run, not more. A cloud session reaches neither service: the tests
use stand-ins, the screenshots a drawn map.

## Implementation steps

1. `src/lib/`: `punkt` in the schema, the shared city/district function, tests.
2. E7 in `src/ui/route.js`, still without the map: the form keeps places and
   looks up typed text only.
3. `src/ui/pick.js` with card, pin, faded layers, insets and the restored view.
4. The buttons at the fields, texts, focus.
5. `datenschutz.html` in the same commit as step 4; docs, `SHELL`,
   `CACHE_SHELL`, browser tests, screenshots.
