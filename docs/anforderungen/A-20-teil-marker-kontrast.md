# A-20 Light-mode Teil markers get a 3:1 edge

[← Requirements](./README.md) · [Process](../PROZESS.md)
· status: see [Overview](./README.md#overview)

**User story:** As someone looking at the light map, I want every
construction-site marker to stand out from the map tiles, so that I can find
partial closures without relying on hue alone.

**Refined on:** 2026-12-22 (from [BACKLOG #37](../BACKLOG-ARCHIVE.md))
**Constrained by:** [A-14](./A-14-vollbild-karte.md)/E8 (light map values are
the old `AMPEL_COLOR`, revised by this requirement),
[A-9](./A-9-flaechen-hervorhebung.md)/E6 (markers unchanged, upheld),
[A-15](./A-15-statistik.md) (the traffic light is not a categorical palette).
No ADR touched.
**Target branch:** `claude/fix-37-teil-marker-contrast`

## Touchpoints in the code

- `--map-teil` in the light `:root` block of `src/styles.css`. The two dark
  blocks (`#ffb02e`) stay as they are.
- `src/shell.css` colours markers and areas from the token (`m-teil`), and
  every marker keeps its white ring (`stroke: #ffffff`, A-9/E6).
- `src/ui/map.js`: markers are `circleMarker`s with `weight: 2` and
  `fillOpacity: 0.9`. The fill is therefore blended with the tile, and the
  contrasts below use that blend.
- `sw.js`: `CACHE_SHELL` v38 → v39.

## Tension with non-goals — and resolution

A-14/E8 decided that the light map keeps the old colours, so that Teil reads
clearly lighter than Voll on the always-light tiles (#32 deliberately left
the map at `#f08a00`). A darker Teil runs into that. It is resolved by
measurement: `#cc7700` is still twice as light as Voll (luminance 0.26 vs
0.13) and clears every distinguishability floor (E2). A darker step does not
(E3). A-14/E8 is revised in place, with the original kept visible.

## Measurement

Real OSM tiles were loaded on the test side through `a.tile.openstreetmap.org`
(the app itself still requests the bare host). The overlay and the chrome were
hidden, and the start view was taken at 1280 × 800. That gives
1,024,000 pixels:

| Tile luminance | p10 | p25 | **median** | p75 |
|---|---|---|---|---|
| light | 0.449 | 0.570 | **0.665** (`#c9dbb7`) | 0.755 |

#37 had measured 0.700 on a 200 × 200 px patch. The full-view median is a
little stricter. The figures below use 0.665; at 0.700 and at p25 they move
by ±0.2 at most.

| Light Teil marker | tile/ring | ring/fill | fill/tile |
|---|---|---|---|
| before: white ring, `#f08a00` | 1.47 | 2.42 | 1.65 |
| Option 1: ring `#333333` | **8.60** | **5.23** | 1.65 |
| **Option 2: `#cc7700`** | 1.47 | **3.13** | 2.13 |
| Option 2b: `#b86b00` | 1.47 | 3.69 | 2.51 |

Distinguishability uses the dataviz palette validator (OKLab ΔE × 100, CVD
simulated). It is the same method that gave A-15's ΔE 7.4.

| Pair | normal | protan | deutan |
|---|---|---|---|
| Voll `#c02626` ↔ Teil `#f08a00` (before) | 22.9 | 25.4 | 20.7 |
| Voll ↔ Teil `#cc7700` | 16.6 | 18.2 | 12.4 |
| Voll ↔ Teil `#b86b00` | **13.6** ✗ | 13.8 | 7.5 |
| Teil `#cc7700` ↔ Gering `#197a3d` | — | 7.4 | 16.9 |
| Teil `#b86b00` ↔ Gering | — | **4.1** ✗ | 12.3 |

## Decisions (with rationale)

**E1 — Teil becomes `#cc7700` in light mode; the white ring stays.** Chosen
by the idea's originator on 2026-12-22, from the measurement and screenshots
above. The ring/fill edge reaches 3.13:1, above the 3:1 WCAG 1.4.11 sets for
graphical objects. It hardly depends on the tile (only through the 0.9
fill opacity): 3.11 at 0.700 and 3.18 at p25. The white ring keeps
separating overlapping markers, which is what it does on a dense inner-city
view. The map barely changes. The value equals the dot's `--amber`, so one
amber now stands for Teil in light mode. The token stays separate, because
the dark map has its own set.
*Discarded:*
- **A dark ring (`#333333`).** It gives every marker 8.6:1 against the tiles
  but loses the white separation between overlapping markers. In the
  close-up, clusters merge into dark lumps and the whole map reads heavier.
  It would have revised A-9/E6.
- **Accept it.** The list and the popup name the severity as text, so the
  map was never the only carrier. A cheap fix that meets the bar existed,
  though.

**E2 — Voll and Teil stay apart.** At ΔE 16.6 the pair is above the 15
normal-vision floor, and at 18.2 under protanopia. Teil is twice as light as
Voll. Teil ↔ Gering at 7.4 under protanopia is in the 6–8 band, which is
legal only with secondary encoding. It is the same value as the dot (A-15),
and the secondary encoding is there: the severity as a word in the list, the
popup and the filter buttons.

**E3 — No darker step than `#cc7700`.** `#b86b00` fails the normal-vision
floor for Voll ↔ Teil (13.6) and drops Teil ↔ Gering to 4.1 under
protanopia.

**E4 — Areas are not part of this.** Teil areas use the same token, so their
stroke darkens with it. The DoD in #37 is about the marker. Areas are
`interactive: false` context (A-7/E3), and their fill at 0.18 opacity is
not a graphical object that has to be identified on its own.

## Scope / Non-scope

- **In:** the light value of `--map-teil`, its comments, the `CACHE_SHELL`
  bump, and the docs.
- **Out:** the ring colour (A-9/E6 holds), the dark map values, the dot
  tokens, and Voll/Gering. The tile/ring edge stays at 1.47:1 for every
  marker. That is acceptable because each marker has another edge at 3:1:
  Voll 5.4 and Gering 4.7 (ring/fill), and now Teil 3.1.

## Specification

No UX flow changes. In light mode, a Teil marker and a Teil area are drawn
in `#cc7700` instead of `#f08a00`. Dark mode is untouched, which the pixel
diff below proves. Installed clients get the change through the shell cache
bump.

## Definition of Done

- [x] Light Teil marker: ring/fill ≥ 3:1, computed in the browser against
  real tiles (`getComputedStyle`), with the fill blended over the tile median.
- [x] Voll ↔ Teil ΔE ≥ 15 (normal), and protan/deutan reported.
- [x] Dark mode: system-dark and chosen-dark compute the same `--map-teil`
  as before, and the dark screenshots are pixel-identical to the `before/`
  checkout.
- [x] `CACHE_SHELL` bumped and the CLAUDE.md version line updated.
- [x] `npm test` green.

## Implementation steps

1. Set `--map-teil: #cc7700` in the light block of `src/styles.css`, and
   update the comments there and in `src/ui/map.js`.
2. Bump `CACHE_SHELL` to v39.
3. Revise A-14/E8, close #37 with a pointer here, and update CLAUDE.md.
4. Run the browser check against a `before/` checkout (`git archive HEAD`):
   computed contrasts and screenshots.
