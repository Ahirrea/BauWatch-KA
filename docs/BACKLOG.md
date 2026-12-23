# Backlog

The open technical tasks and small fixes. Done ones are in the
[archive](./BACKLOG-ARCHIVE.md); **elaborated feature ideas** live in
[Requirements](./anforderungen/README.md), one file per feature, and come out
of the [refinement process](./PROZESS.md).

An entry has a title, its context and a Definition of Done. Its mark is the
only place that states its status: ⬜ open · 🟡 partial. When it is done, mark
it ✅, say what was done, and move it to the archive in the same commit.
Numbers are never reused; the next one is one above the highest in either
file (`grep -ohE '^### .* #[0-9]+' docs/BACKLOG*.md`).
Labels: `setup`, `data`, `frontend`, `a11y`, `docs`, `enhancement`.

### ⬜ #17 Calendar export of planned construction sites
`.ics` for "planned soon" closures in a chosen radius. — **open.**

### ⬜ #19 Public-transit routing for "Mein Arbeitsweg"
The "Mein Arbeitsweg" ("my commute") feature (see
[A-1](./anforderungen/A-1-mein-arbeitsweg.md)) initially only covers
foot/bike/car, because street routing doesn't know bus/tram lines. Evaluate
a transit-capable variant for public transit (GTFS/transit routing) —
notably more effort, hence deliberately later. — **open.**

### ⬜ #38 The portal preview images show the page before A-14
Status: ready-for-human (after the A-14 release; the upload is the
maintainer's)

#26's two preview images (desktop 1440 × 900 and mobile 390 × 844, light)
show the document page that A-14 replaced. A-14 names their renewal as a
follow-up after release.
**DoD:** after the release, two new images of the full-screen map with real
tiles exist and are handed to the open-data editorial team. The script that
makes them is restored from git history (`scripts/screenshot.mjs`, removed on
2026-08-07) or rewritten, again outside `npm test` and CI. Its tile-count
abort stays: a gray map must not reach the portal. (Label: `docs`)

### 🟡 #58 The data run often starts hours late or not at all
Status: ready-for-human (review finding 19; cron changed, the one-week comparison is open)

`cron: "0 */4 * * *"` fires at the top of the hour, when GitHub delays and
drops scheduled runs. Of the last 100 scheduled runs (2026-09-19 to
2026-10-18), 72 started over an hour late, with a median of 101 minutes, and
about 40 % of the slots had no run at all. **Fix:** an odd minute, such as
`cron: "17 */4 * * *"`, as GitHub recommends.
**DoD:** a week later, start delays and dropped slots are compared with these
figures. (Label: `data`)

**Partial, 2026-12-21.** The cron is now `"17 */4 * * *"`
(`update-data.yml`). The comparison is still open: scheduled runs always use
`main`'s copy of the workflow, so the clock starts when this lands on `main`.
The comparison is due one week after that, i.e. **2026-12-28** if it lands on
2026-12-21, later by as many days as landing is delayed.

### 🟡 #60 Hand-made data commits skip the tests
Status: ready-for-human (review finding 21; fix in, the proof on a data-only push is open)

`paths-ignore: data/**` (`.github/workflows/test.yml`) skips CI for pushes
that touch only `data/`. The Action's own pushes start no workflow anyway, so
what is skipped are exactly the documented hand steps: backfill, annotate and
a #28 cleanup. Those are what `test-feed`, `test-history` and `test-districts`
check. **Fix:** delete both `paths-ignore` blocks and the comment sentence
that justifies them.
**DoD:** a data-only push runs the Tests workflow. (Label: `setup`)

**Partial, 2026-12-21.** Both `paths-ignore` blocks and the sentence that
justified them are gone from `test.yml`; its header comment now says why
data-only pushes are tested and that the Action's own pushes still start no
run (`GITHUB_TOKEN`). The `npm test` line in `CLAUDE.md` and the CI section in
`README.md` no longer say "touches more than `data/`". The DoD is open on
purpose: no artificial data-only commit was made to prove it. The proof is the
next hand-made data commit on `main` (a history backfill, a district
annotation or a #28-style cleanup) — check in the Actions tab that it started
a Tests run, then mark this done.

### ⬜ #85 The distance badge writes "0.1 km" in German
Status: ready-for-agent (seen on the screenshots of A-22)

The distance badge in `src/ui/feature-html.js` uses `toFixed(1)`, which always prints
a decimal point. The status line writes "1,5 km" through `formatKm()` since
#68.
**DoD:** the badge reads "0,1 km" in German and "0.1 km" in English, always
with one decimal, and a browser test covers both. (Label: `frontend`)

### ⬜ #87 Start dates appear to be one day early
Status: needs-triage (found while measuring for A-24; the raw values are unseen)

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

### ⬜ #88 Long bars in the statistics tab are cut off
Status: ready-for-agent (found while preparing A-24)

`barsHtml()` in `src/ui/stats.js` sets the width as a share of the whole track, and
`.stats-bar` in `src/shell.css` caps it at `calc(100% - 2.5rem)` to leave room for the
number. At 414 px the cap is 156 of 196 px. Every bar above about 80 % of the largest
value is therefore drawn equally long, and the others are too long next to it: on
2026-12-23, 34 sites got 148 px next to 156 px for 45. The printed numbers are right.
**Fix:** scale the share to the space that is left, such as
`calc((100% - 2.5rem) * share)`, and drop the cap.
**DoD:** a browser test compares bar widths with their values at 414 and 1280 px. A-24
draws shares with the same bars and needs this first. (Label: `frontend`)
