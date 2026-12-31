# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

BauWatch-KA ("Wo wird gebaut?" — German for "Where's it being built?") is a purely static map/list view of the
open construction sites in Karlsruhe. No server, no backend, no running costs
(GitHub Pages).

**This file holds the rules; the reasons, measurements and edge cases are in
[`docs/notes/`](docs/notes/).** It is loaded in full in every session, so it
stays short. **Before you change something in an area, read its note:**

| You are about to touch | Read first |
|---|---|
| build scripts, `update-data.yml`, `data/`, `feeds/` | [data-pipeline.md](docs/notes/data-pipeline.md) |
| `src/app.js`, `src/ui/`, `src/shell.css`, `index.html` | [map-and-panel.md](docs/notes/map-and-panel.md) |
| a colour, a CSS token, the theme switch | [colours.md](docs/notes/colours.md) |
| `sw.js`, the manifest, a new page or client module, a release | [pwa-and-release.md](docs/notes/pwa-and-release.md) |
| legal pages, credits footer, `localStorage`, a new external host | [legal-and-storage.md](docs/notes/legal-and-storage.md) |
| a test, or a browser check of your own | [testing.md](docs/notes/testing.md) |
| something the environment blocks | [cloud-sessions.md](docs/notes/cloud-sessions.md) |
| requirements, backlog, documentation, language | [repo-conventions.md](docs/notes/repo-conventions.md) |

A new finding goes into its note. It gets a line here only if someone could
break it without having opened the note: one or two sentences, no history.

## Commands

- `npm test` — all static and logic tests, plain Node, no install. One of them: `node scripts/test-<name>.mjs` (list in `package.json`).
- `npm run test:browser` — drives the real page in Chromium (`scripts/browser/`). Runs in a cloud session without `npm install`; `-- <text>` runs only the tests with that text in the name. CI runs both suites on every push (not on the data Action's own pushes).
- `npm run lint` — ESLint, correctness rules only, a CI job of its own. Needs `npm install` (Node ≥ 20.19).
- View locally: `python3 -m http.server 8080`, then `http://localhost:8080`. **No build step for the frontend.** ES modules need HTTP, not `file://`.
- Node ≥ 18 (global `fetch`). The `devDependencies` are pure dev tools; `node_modules` is not shipped.
- `npm run build:data` — pulls the live data and builds `data/baustellen.geojson`. Needs `mobil.trk.de`, which is blocked in most cloud sessions; the Action reaches it.

Run by hand, never by `npm test` or the Action (details in [data-pipeline.md](docs/notes/data-pipeline.md)):

- `node scripts/backfill-history.mjs`, `node scripts/backfill-cases.mjs` (both need a full clone), `node scripts/annotate-districts.mjs` and `node scripts/annotate-modes.mjs` — rerun **right before landing** a branch that touches history, cases, districts or modes of transport; `npm test` fails while they lag behind the snapshot.
- `node scripts/feed.mjs` — only after hand-editing `data/changelog.json`.
- `node scripts/fetch-districts.mjs` — cannot run here (egress); only through a dispatched Action run.
- `node scripts/render-icons.mjs` — after a change to `icons/icon.svg`.

## Architecture — the big picture

**Static hosting with a periodic data snapshot** (see `docs/adr/ADR-001-statisches-hosting.md`). The city's WFS endpoint sends no CORS headers and is too large to fetch directly. So a **GitHub Action** takes on the role of the server:

```
City WFS ─(Action: scripts/build-data.mjs, every 4 h)→ data/baustellen.geojson (committed)
                                                              │ Browser loads static file (same origin)
                                              index.html + src/app.js → map + list
```

**The shared library `src/lib/` is the core of it.** `transform.js`, `classify.js`, `format.js` and `boundary.js` (point in district: the build assigns, the browser judges a device position, A-22, and names a tapped point, A-23) are **pure, DOM-free, dependency-free ES modules** and are imported by **both** sides: the Node build script and the browser client. This property is a hard constraint — no `document`/`window`, no npm import in `src/lib/`, or either the build or the client breaks. `src/lib/i18n.js` (A-5, client-only) holds the same property but is imported only by the client (`src/ui/`) — nothing on the build side needs UI strings. The same goes for `src/lib/stats.js` (A-10, A-12, A-15, A-24), `src/lib/refresh.js` (#50) and `src/lib/route.js` (A-1: corridor geometry, the stored commute's schema, and `haversineKm`, which `src/ui/geo.js` re-exports) and `src/lib/geocode.js` (#84: which Nominatim answer counts) and `src/lib/modes.js` (A-26: whom a site affects) and `src/lib/order.js` (A-25: the order of the list): pure and tested, used only by the browser. The routing `fetch` lives in `src/ui/route.js`, never in `src/lib/`. The UI modules in `src/ui/` are the opposite: DOM by design, and therefore never in `src/lib/`.

**Data pipeline (`scripts/build-data.mjs`):** fetch WFS (several version variants with fallback) → filter to `gemeinde="Karlsruhe"` → **deduplicate by `vorgangsnummer`** → transform coordinates EPSG:25832→WGS84 → clean up/classify fields → write lean GeoJSON. Helper modules: `diff-data.mjs` (change comparison), `quality-report.mjs` (data quality).

**Client (`src/app.js` + `src/ui/`) — a map app shell since A-14 ([ADR-005](docs/adr/ADR-005-neuaufbau-oberflaeche.md)):** the map fills the viewport and the page itself never scrolls; one panel (`#panel`) floats above it — a bottom sheet with three heights on a phone, a collapsible side panel on desktop — holding the search bar, the status line, and the tabs Liste · Statistik · Neu (filters + synchronized list; the statistics of A-15; the "Was ist neu?" feed). A row of labelled buttons on the map (`#quick`, A-21) holds "In meiner Nähe" (A-22) and the commute, set up in a `<dialog>` of its own; settings live in a ☰ menu (`<dialog>`), the CC-BY attribution and the legal links in a static credits `<footer>` on the map. `src/app.js` is the entry module (render pipeline, selection/hover, data load, boot order); the feature modules live in `src/ui/` (state, dom, geo, text with `str()`, theme, filters, districts, feature-html, map, list, search, locate, route, pick, panel, menu, feed, stats, history, pwa) and talk through callbacks, not circular imports. `src/styles.css` holds the palette tokens, the base and the text-page rules the legal pages need; `src/shell.css` the map page's own styles (A-14/E12). Leaflet is **bundled locally under `vendor/leaflet/` (no CDN)** — `vendor/leaflet/` is the source of truth for the frontend, not `node_modules`.

**PWA (A-3):** `manifest.webmanifest`, `icons/` and `sw.js` in the repo root. The service worker serves the app shell **cache-first** and the four data files (`DATA_PATHS`) **network-first**, from the cache only if the network fails, answers without `ok` or takes over 4 s. Such an answer carries `X-Bauwatch-Cache: hit`, and the page marks itself offline. Without a service worker the page behaves the same.

## Rules

### Process

- **Requirements go through `docs/PROZESS.md`, not directly into code.** A non-trivial idea, even phrased as a question ("Could we do X?"), gets refined first. **Implementation starts only on an explicit green light**; a pre-chosen branch name is not one. Small fixes and technical tasks go directly through `docs/BACKLOG.md`.
- `docs/adr/` is **append-only**. A requirement's decision that implementation disproves is revised in place, with the original left visible (`E<n> revised (<date>)`).
- **`docs/BACKLOG.md` holds open tasks only.** A finished entry gets ✅ and what was done, and moves to `docs/BACKLOG-ARCHIVE.md` in the same commit. The mark on the entry is its only status; for requirements, `docs/anforderungen/README.md` is.
- **Language:** code comments, commits, new identifiers and docs are English. The app is German; the map page alone also has English (`src/lib/i18n.js`). Legal pages, manifest identity, the attribution and dataset text stay German. Don't translate file names under `docs/`.

### Data

- **Deduplicate on `vorgangsnummer`, not on `id`.** Every case comes as a point and a shape with different `id`s.
- **Real WFS field names** (don't guess): `vorgangsnummer`, `vorgangszeitraum_von`/`_bis`, `lage`, `art`, `verursacher`, `zusatzinfo`, `sperrung`, `gemeinde`. **`sperrung` is authoritative** for the traffic-light status; free text must not override it.
- **The WFS dates are UTC instants of Karlsruhe days** (`…T22:00:00Z` is the *next* day). Take the day through `berlinDate()`, never from the runner's time zone. Snapshots in the Git history from before #87 hold a `von` one day early.
- **`geometry` is always the `Point`**; all shapes of a case go into `properties.area`. About 20 % of shapes are lines, and none is an axis-aligned rectangle: rotate fake shapes.
- `transformGeometry()` transforms unconditionally; check `looksLikeUtm32` first, as `buildArea()` does.
- **Coordinate order:** GeoJSON is `[lon, lat]`, Leaflet expects `[lat, lng]`.
- **Write and commit only on a real data change.** `stand` is the time of the last *change*. **Never write a value into `data/` or `feeds/` that differs per run or per day** (run time, "ends within 7 days").
- **A new artifact must be added to the `git add` list in `update-data.yml`** in the same commit, or it is silently never committed.
- **A new feature property reaches the snapshot only with the next Action run after the merge.** The client must tolerate its absence, or the snapshot is rebuilt in the same commit.
- **Narrowing what a data file may contain** needs the same filter on read as on write, and the committed file cleaned in the same commit.
- **The feed shows less than `data/CHANGELOG.md` on purpose (#28):** feed ⊆ `changelog.json` ⊆ `CHANGELOG.md`. Don't restore the symmetry.
- **The build assigns the `district` of a site; the browser only reads it.** In the quality report, `hasArea` and `startetSpaeter` are observations, not problems.
- **Check a new filter against the committed snapshots** (`git log -- data/baustellen.geojson`): one that never narrows anything passes every test.

### Interface

- **`src/lib/` stays free of DOM, network and npm imports.**
- **Selecting a site in the list or on the map never moves the camera** (A-11); only the popup's `autoPan` may shift it. Views that do move it go through `setViewInVisibleArea()` / `fitInVisibleArea()`, never a plain `setView()` / `fitBounds()`: panel and sheet cover part of the map. Never open a popup right after an animated fit.
- **The Sperrgrad numbers count `filteredBase()`, never the finished list** (A-12/E3). Radius search, district and route replace each other.
- **Whether a site affects a mode of transport is asked through `affectsMode()`** (A-26), never read from `verkehrsmittel`: that only holds what the city names.
- **Only the list's rows are sorted** (`byRelevance()`, A-25), never what the map draws. A filter behind the "Filter" button must show as a chip.
- **`render()` rebuilds rows, markers and areas.** Clear pointer state there, and put nothing inside `#list-status`: it is overwritten every time.
- **Hover is bound only under `(hover: hover)`, keyboard focus always.** Style areas per child layer and geometry type; a line gets no fill.
- **The sheet animates `height`, never `transform`**: the search bar inside it is `position: fixed`. Sheet drags are heard on `window`.
- **While a point is tapped for the commute (A-23), `body.is-picking` alone hides and fades the rest.** Never offer or preset the device's position there (ADR-009).
- **`str('key')` with a literal key** is the only way to look up a UI string.
- **`<dialog>`: set `display` only under `[open]`**, and check the closed state.
- **Focus rings are clipped by any ancestor with `overflow`**, on both axes.
- **Paths in HTML, CSS and JS stay relative**: Pages serves below `/BauWatch-KA/`.
- The inline `<script>` in `index.html`'s `<head>` stays there, before the stylesheet (no light flash). The legal pages stay script-free.

### Colours

- **`--amber` is not a text colour** (~3.4:1 in light mode). Use `--accent` or `--text`.
- **The traffic-light colours never stand alone**: always with a word and a number. Other charts use `--bar`.
- **The map has its own tokens (`--map-*`)**; don't merge them with the page's, and don't darken `--map-teil` further.
- **`--bg` is the page background**, not "a subtle surface". Pick a token by its role.
- **The dark palette is written twice in `src/styles.css` on purpose.** A new token goes into all three blocks: light, system dark, chosen dark.
- **Calculate contrast, don't estimate it**, in light *and* dark mode.

### Release, licence and privacy

- **Changed a shell file (`index.html`, `src/*`, a legal page, `vendor/`, `icons/`, manifest, `data/districts.geojson`)? Bump `CACHE_SHELL` in `sw.js`**, from whatever it says there today. Otherwise installed clients keep the old version for good.
- **Every new page and client module goes into `SHELL`.** A typo there stops the service worker from installing at all.
- **Pages deploys `main`/root directly.** Don't switch to an Actions-based deployment.
- **The CC-BY attribution is static in `index.html`**, never touched by JS, and word for word `ATTRIBUTION` in `scripts/build-data.mjs`. It is a licence condition.
- **`datenschutz.html` is a claim about the code.** A new external host or `localStorage` key goes into it in the same commit. Never weaken `test-rechtstexte.mjs` to get green.
- **The device location is asked for on an explicit tap only, once per tap, kept in memory, and goes into no request and no storage** (ADR-009). Only `src/ui/locate.js` names the API. Never claim that the location stays on the device: the map tiles show the rough area.
- `localStorage` allows two categories only: anonymous display preferences (ADR-004) and data the visitor entered on purpose (ADR-008). Anything else needs an ADR.
- No `push`, `notificationclick` or `sync` handler in the service worker.

### Tests

- **A changed UI rule gets a test in `scripts/browser/tests.mjs`**, not a throwaway script. Prove it by breaking the code it guards.
- **A test script imports `check` and `finish` from `scripts/check.mjs`** and ends with `finish('…')`. Don't write another copy.
- **UI guards read the module graph** (`scripts/client-modules.mjs`), not single files.
- **A guard for a deliberately open item warns** (`[WARN]`) instead of keeping `npm test` red.
- "This string must not appear" guards also match comments: name the constant, not its value.
- Address list items by id, never by title; titles repeat.

## Working and reporting

- **`main` moves under you**: the data Action commits to it every few hours. `git fetch origin main` before every push. **Finished work lands on `main` by fast-forward, without a pull request**, once the user asks for it.
- **Verify it yourself**: `npm test`, plus `npm run test:browser` and a browser check for UI changes. For moved or split docs, check links and lost text mechanically.
- **Keep the result report short and visual** (explicit wish of the idea's originator): (1) one line with the result and the check count ("✅ A-1 live · 72/72 checks green"); (2) the screenshots, sent first; (3) at most three points to decide or act on, each with why it matters. No file lists, measurements or check details; they belong in the requirement file or backlog entry. Progress updates are one line.
- **UI changes always come with screenshots**, unprompted: phone (414 px) and desktop (1280 px), each light and dark, plus a close-up of the change, through `SendUserFile`.
- Temporary scripts and screenshots go into the scratchpad. After an `npm install`, remove `node_modules` and leave `package*.json` uncommitted.

## Agent skills

- **Issue tracker:** in-repo Markdown — technical tasks in `docs/BACKLOG.md` (`#<n>`, done ones in `docs/BACKLOG-ARCHIVE.md`), requirements in `docs/anforderungen/A-<n>-*.md`. GitHub Issues is deliberately unused; never call `gh issue create`. See `docs/agents/issue-tracker.md`.
- **Triage labels:** the five canonical roles, unchanged, as a `Status:` line on the item. See `docs/agents/triage-labels.md`.
- **Domain docs:** single-context — this file, `docs/notes/`, `CONTEXT.md` if it exists, and the append-only `docs/adr/`. See `docs/agents/domain.md`.

## Further reading

`README.md` (setup, Action, "tracking changes"), `docs/PROZESS.md` (idea → implementation-ready requirement), `docs/anforderungen/` (requirements; its `README.md` is the overview), `docs/adr/` (decisions), `docs/BACKLOG.md` (open technical tasks; done ones in `docs/BACKLOG-ARCHIVE.md`).
