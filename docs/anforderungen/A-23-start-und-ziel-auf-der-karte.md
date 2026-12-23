# A-23 Start and destination on the map

[← Requirements](./README.md) · [Process](../PROZESS.md)
· status: see [Overview](./README.md#overview)

**User story:** As someone setting up my commute on a phone, I want to point at
start and destination on the map, so that I don't have to type addresses.

**Captured on:** 2026-12-23. Steps 1–4 of the process are below. The
[open forks](#open-forks) wait for the idea's originator; the specification
follows her answers.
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
  service and the storage. See fork 1.
- **ADR-008.** Holds without a change: the point is entered on purpose and
  written by "Weg anzeigen" only. No new ADR.
- **Nominatim.** A name from there would be a new kind of request, coordinates
  instead of a typed address. See fork 2.
- **CLAUDE.md, "the build assigns `district`; the browser only reads it"** is
  about sites. Naming a visitor's own point does not touch it.

## Solution space

**How to aim**

| Option | For | Against |
|---|---|---|
| **A — tap the map** (recommended) | what the idea says; the map stands still; one tap is often enough | the finger covers the spot, so the map has to come closer after the first tap |
| B — needle fixed in the middle, the map moves below it | the finger never covers the spot | many drags from the city centre to the edge; offers the device's position after "In meiner Nähe" |
| C — long press on the map, without the dialog | no mode at all | nobody finds it |

**What a point is called**

| Option | For | Against |
|---|---|---|
| **A — by its district: "Punkt in Südstadt"** (recommended) | no request, no new data flow, there at once | start and destination in one district read the same |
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

## Open forks

1. **How to aim:** A (tap) or B (needle in the middle).
2. **What a point is called:** A (district) or B (address).
