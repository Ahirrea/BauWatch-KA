# ADR-009: The device location, on request only and never stored or sent

**Status:** accepted
**Date:** 2026-12-23
**Takes effect with:** [A-22](../anforderungen/A-22-in-meiner-naehe.md). Until
that is implemented, the privacy notice's "keine Standortabfrage" holds.

## Context

Since A-4 the privacy notice has promised "keine Standortabfrage des Geräts".
[ADR-003](./ADR-003-sprachumschalter-localstorage.md) kept
`navigator.geolocation` under an unconditional guard, and A-14 put "locate me"
out of scope for that reason. A review on 2026-12-23 found that on a phone the
most obvious question, "what is being built around me?", can only be answered
by typing an address.

A location is personal data. But this project has no server, and a radius
around a point is computed on the device. The one thing that shows outside is
indirect: a map that moves to the visitor loads the tiles of that area from
`tile.openstreetmap.org`.

The idea's originator decided for the button with that consequence spelled out.

## Decision

The page may ask the browser for the device location, within all of these
bounds:

- **Only on an explicit tap** on a control that names the purpose. Never at
  start, on resume or as a side effect.
- **Once per tap.** No continuous watching.
- **Kept in memory only.** Not in `localStorage` or any other storage, not in
  the URL, not in a log. This is no third storage category.
- **Never part of a request the page makes**, neither to Nominatim or the
  routing service nor to any other host.
- **Moving the map there is allowed**, and the privacy notice says what the
  tile server can infer from it. Neither the notice nor the interface may claim
  that the location never leaves the device.
- **Optional.** Everything else works without it, and a refusal is final until
  the visitor taps again.

## Rationale

What the old promise protected was that nobody learns where a visitor is.
These bounds keep that as far as a map can: the operator learns nothing, no
service receives coordinates, and the tile server sees what it already sees
after an address search. The typed address is in fact the more revealing path,
because it goes to Nominatim in words.

A precise statement is worth more than a short one. The bounds are written so
that `scripts/test-rechtstexte.mjs` can check them.

## Discarded alternatives

- **Keep the promise.** The shortest notice, but the phone's most obvious
  question stays unanswered.
- **Locate without moving the map.** Nothing would show at all, but the circle
  is often out of view, and dragging the map there loads the same tiles.
- **Follow the visitor.** Permanent processing for a question asked once.
- **Look up the address of the location.** Would send the coordinates to
  Nominatim for a label nobody needs.
- **Remember the last location.** ADR-004 rules out location data, and ADR-008
  covers only what the visitor entered on purpose.

## Consequences

- `datenschutz.html` replaces "keine Standortabfrage" with the bounded
  statement and a section of its own, in the same commit as the code.
- The unconditional check for `navigator.geolocation` that ADR-003 kept becomes
  a bounded one: one module names the API, that module neither stores nor
  fetches, and the notice describes it. The rest of ADR-003 stands.
- **What must not happen anymore:** a location request without a tap, a
  watcher, coordinates in storage or in any request, or the sentence "your
  location never leaves your device". The location as start of the commute
  would send it to the routing service and store it; that needs an ADR of its
  own.
