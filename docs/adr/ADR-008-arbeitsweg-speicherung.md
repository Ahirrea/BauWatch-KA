# ADR-008: A second storage category for the saved commute

**Status:** accepted
**Date:** 2026-12-22
**Context:** [A-1](../anforderungen/A-1-mein-arbeitsweg.md) ("Mein
Arbeitsweg") shows on opening whether construction sites lie on a saved
route. To do that without asking again on every visit, the route has to
survive a reload: start, destination, profile and the route geometry. The
amendment pass of 2026-12-22 (A-1/E8) put the question to the idea's
originator, who chose `localStorage` with its own ADR.

## Problem

[ADR-003](./ADR-003-sprachumschalter-localstorage.md) opened `localStorage`
for one anonymous language flag, and
[ADR-004](./ADR-004-farbschema-zweiter-localstorage-schluessel.md) widened
that to a **bounded category**: anonymous display preferences with a closed
set of values, and explicitly "no free text, no identifier … however small".

A saved commute does not fit. Start and destination are typed addresses,
most likely a home and a work place. That is free text and location data,
and together it says something about the person using the device. Squeezing
it into ADR-004 would break the bound that ADR-004 exists to keep; refusing
it would remove A-1's user story ("immediately see, when I open the site").

## Decision

`localStorage` gets a **second, separate category**: *data the visitor
entered on purpose to configure a feature, kept only on their device*. The
first category (ADR-004) stays exactly as it is. A key in the new category
must meet all of the following:

- **Written only by an explicit action** ("Weg anzeigen"), never by
  browsing, a default or a side effect.
- **Removable by one visible control** ("Weg löschen"), which calls
  `removeItem` for the key, not an overwrite with an empty value.
- **Never sent anywhere by the page.** The stored value is read only to
  draw and filter locally. A request that the visitor triggers to *create*
  the value (Nominatim for the addresses, the routing service for the
  route) is a data flow of its own and is documented as one.
- **Minimal:** only what is needed to show the feature again. No timestamp,
  no counter, no history of earlier values.
- **Failure-tolerant:** a blocked or full storage leaves the feature working
  for the session; a corrupt or unknown-version value is discarded and the
  key removed.
- **Documented** in `datenschutz.html`'s "Speicherung auf Ihrem Gerät":
  the key, what it holds in words, that it stays on the device, and how to
  delete it. The sentence that lists the stored keys and the claim "keine
  eigene Speicherung personenbezogener Daten" are qualified accordingly.

Under this rule A-1 adds `bauwatch.arbeitsweg`.

## Rationale

- The operator still stores nothing: there is no server and no database.
  What the device keeps is what the visitor typed, kept for the visitor,
  deletable by the visitor. That is the point of the project's "no data
  storage of our own" line, and it still holds for the operator.
- A separate category keeps ADR-004's promise intact. A reader who sees
  `bauwatch.sprache` and `bauwatch.theme` can still rely on "anonymous,
  closed values" for that category; the commute is visibly a different
  kind of thing with stricter rules of its own.
- The rules are written so that `scripts/test-rechtstexte.mjs` can keep
  finding the key automatically (documented-key check), and so that a later
  feature of the same kind has a rule to follow instead of this discussion.

## Discarded alternatives

- **Stretch ADR-004's category.** It would make "anonymous, closed values"
  false for every key, the old ones included in the reader's mind.
- **The route in the URL fragment.** Nothing stored and nothing sent (the
  fragment never reaches a server), but an installed PWA always starts at
  its fixed `start_url`, i.e. without the route.
- **Session only.** No storage question at all, but the feature would ask
  for start and destination on every visit, which the user story rules out.
- **A cookie.** Sent with every request; contradicts "no cookies" (ADR-003).

## Consequences

- `datenschutz.html` changes in "Was diese Seite nicht tut", "Speicherung
  auf Ihrem Gerät", "Datenflüsse an Dritte" (the routing service) and
  "Speicherdauer", in the same change that adds the key (A-1/E8).
- `test-rechtstexte.mjs` keeps its documented-key check unchanged; A-1 adds
  a check that the delete path calls `removeItem` for the key.
- **What must not happen anymore:** a key of this category written without
  an explicit action, kept after "löschen", read to build any request, or
  extended with metadata (timestamps, counts) that drawing the feature does
  not need. Nothing from ADR-004's category may hold free text or location
  data because this category now exists.
