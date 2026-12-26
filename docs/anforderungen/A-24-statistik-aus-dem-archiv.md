# A-24 Statistics from our own archive

[← Requirements](./README.md) · [Process](../PROZESS.md)
· status: see [Overview](./README.md#overview)

**User story:** As a Karlsruhe resident, I want to know how construction sites
turned out in the past, so that I can judge how far to trust the end date of the
one in front of me.

**Refined on:** 2026-12-23
**Constrained by:** [ADR-001](../adr/ADR-001-statisches-hosting.md),
[ADR-006](../adr/ADR-006-verlauf-zeitreihe.md),
[ADR-010](../adr/ADR-010-archiv-je-vorgang.md) (the file per case),
[A-15](./A-15-statistik.md) (E1, E2, E3, E8), [A-16](./A-16-verlauf.md) (its
"Out" list), [A-17](./A-17-stadtteile.md)

It gets its own number, because A-15 to A-17 are done
([step 7a](../PROZESS.md#7a-amending-an-already-refined-requirement)).

## Touchpoints in the code

- **`scripts/build-data.mjs`**, the real-change branch in `main()`: writes
  `history.json` and leaves a damaged one alone. The new file goes next to it.
- **`scripts/history.mjs`, `scripts/backfill-history.mjs`**: the pattern for the
  pure write helper and the walk through the Git history.
- **`update-data.yml`**: the `git add` list. **`sw.js`**: `DATA_PATHS`.
- **`src/lib/stats.js`**: `median()`, `berlinDate()`, `RESTDAUER_BANDS` are
  reusable. `durationDays()` stays for "Am längsten".
- **`src/ui/stats.js`**: tiles, `section()`, `barsHtml()`, `dauerText()`.
  `barsHtml()` scales to the largest value and draws long bars wrongly
  ([#88](../BACKLOG-ARCHIVE.md)); a share needs a fixed scale to 100 %.
- **`src/ui/history.js`**: the pattern for loading on the first opening, with its
  loading, error and offline states.

## What the archive holds (measured on 2026-12-23)

All 367 commits of `data/baustellen.geojson` on `main`, without the sample
snapshot and the two 440-feature snapshots from before the dedup fix: 364
snapshots, 2026-07-20 to 2026-12-23. `area`, `district` and `artKnown` came later
and play no part: only `id`, `von`, `bis` and presence are compared.

| Finding | Number |
|---|---|
| Distinct cases | 837: 186 there on the first day, 651 new since |
| No longer in the latest snapshot | 713 |
| … last seen up to and including its `bis`, gone the day after | 616 of 713 |
| … gone on its last `bis` or before | 97 of 713 |
| Snapshots with an expired case in them | 8 of 364 |
| Cases that vanished and came back under the same number | 157, with 187 gaps, from hours to over 60 days |
| … of these gaps, right after the case had expired | 114 of 187 |
| Changes of `bis` | 331 to a later date (median 21 days), 89 to an earlier one (median 8 days) |

**What "ended" means.** The city removes a case when its permitted period is over.
The archive therefore knows the *official* end, not the day the last barrier went.
Every wording has to say so ("laut Angaben der Stadt").

**A case can come back.** The gaps have no natural break between "extended a few
days late" and "next phase". A return within 14 days counts as the same run, a
later one as a new phase. The share of kept dates hardly depends on this: 71 % at
4 days, 69 % at 14, 67 % at 30.

**Renumbering** cannot be ruled out. 69 pairs of an ended and a new case lie
within 3 days and 30 m of each other or share the title. The samples looked at
are mixed: some are neighbouring lots of one project. They are not merged.

## Candidates

### 1. How reliable is the end date?

New cases whose first published end date is at least 14 days past: 490.

| Planned duration | Cases | On the announced day | Later | Earlier |
|---|---|---|---|---|
| all | 490 | 336 (69 %) | 97 (20 %), median 16 days | 57 (12 %) |
| up to 7 days | 223 | 200 (90 %) | 21 (9 %) | 2 (1 %) |
| 8–30 days | 136 | 83 (61 %) | 35 (26 %) | 18 (13 %) |
| over 30 days | 131 | 53 (40 %) | 41 (31 %) | 37 (28 %) |

It holds up. The 186 cases of the first day are left out, because their first
published date is unknown; with them it is 66 %. Counting up to 3 days off as kept
gives 73 %. Over 91 days there are only 31 cases, too few for a row of their own.
By builder it gets thin and turns into a ranking (Stadtwerke 54 % of 147,
Verkehrsbetriebe 52 % of 61, Gartenbauamt 95 % of 22): mostly the length of the
job, not the care of the builder. Not recommended.

### 2. How long does a site really take?

644 cases that ended at least 14 days ago: **median 20 days**. Up to 7 days 227,
8–30 days 150, 1–3 months 155, 3–12 months 96, over a year 16. Stable by month
of ending, August to November: 16 to 26 days.

The tab says "typische Bauzeit (Median)" today and shows **4.8 months**. That is
the median of the sites open *right now*, where long ones are over-represented
because they stay longer. The number is computed as specified (A-15/E8), but its
label promises something else.

### 3. New and ended per week

New per full week: 18 to 54; ended: 21 to 55. Mostly the two cancel out, and the
net effect is already the line of A-16. It is sound data, but it answers no
question a resident acts on. Not recommended now; it can be added later from the
same file.

### 4. History per district or per builder

- **District:** 27 districts, most with 0 to 5 open sites. A line jumping
  between 1 and 3 shows chance. Not recommended.
- **Builder:** five carry most sites (109 of 124), and the movement so far is mostly
  the drop towards Christmas. Worth another look after a full year.

### Not possible

- **Before 2026-07-20.** Counting back from the open sites would miss everything
  that ended since. Whether the city keeps an archive is **not known**: its portal
  is blocked from here, and a web search showed none. A question for the city.
- **A comparison between years.** Summer 2027 at the earliest.

## Tension with non-goals — and resolution

- **"Never write a value that differs per day."** "Ended at least 14 days ago"
  changes at midnight. Finished shares can therefore not be stored: the file has to
  hold facts per case, and the browser does the counting.
- **No forecasts.** The section describes past cases. It puts no "will probably
  take longer" on a single site.
- **No visitor statistics.** Unchanged.
- **Licence.** Derived figures from the CC-BY dataset; the attribution stays as it is.

## Options for the data

| Option | For | Against |
|---|---|---|
| **A: one line per case and presence in a new file** | facts only; definitions can change without a new backfill | grows: 1,024 lines and 120 KB today (12 KB compressed), roughly 230 KB a year |
| B: finished shares in a small file | tiny | breaks the rule above; the build would still need A's facts |
| C: more fields in `history.json` | no new file | one entry per day cannot hold outcomes per case |
| D: compute from the Git history in every Action run | no state | full clone every four hours, slower with every commit |

## Decisions (with rationale)

E1 to E3 were *decided by the idea's originator* on 2026-12-23, in the words
"Empfehlungen für A-24 übernehmen". The answer reached this refinement through the
coordinating session, where the three points were put to her in words. The two
drafts were sent as pictures in this session only.

**E1 — Two evaluations: how reliable the end date is, and how long a site really
takes.** Discarded: new and ended per week, and the history per district or builder.
The reasons are under [Candidates](#candidates).

**E2 — One sentence plus simple bars.** Discarded: bars split into earlier / on the
day / later. They need a legend, and their numbers wrap at 414 px. The sentence
carries the later and earlier shares.

**E3 — The tile "typische Bauzeit" shows the finished sites.** Its label becomes
"typische Dauer beendeter Baustellen (Median)". It never falls back to the median of
the open sites: that would be a different number under the same label.

**E4 — The build stores facts, the browser counts** (option A,
[ADR-010](../adr/ADR-010-archiv-je-vorgang.md)). "At least 14 days ago" depends on
today, so a finished share may not be stored.

**E5 — One threshold, 14 days (`RUHE_TAGE`), for two questions.**
- A case that returns less than 14 days after it vanished never ended. The run
  goes on. A later return is a new phase.
- A case is judged only when 14 days have passed: since its announced end for the
  reliability, since it vanished for the duration.

The gaps show no natural break, and the result hardly depends on the value (see
above).

**E6 — Reliability counts the first announcement.** It compares the first published
`bis` of a case with the end of the run it belongs to.
- "Am angekündigten Tag" is exact, without a tolerance. A tolerance of 3 days would
  only move 69 % to 73 % and would have to be explained.
- Cases of the archive's first day are left out: their first announcement is unknown.
- Later phases of a case are not counted again.

**E7 — Duration is the whole span of a case**, from its earliest `von` to the end of
its last run, pauses included. Cases of the first day count, because `von` reaches
back before the archive.

**E8 — The end of a run is the day before it vanished, but never later than its last
`bis`.** The city removes a case the day after `bis`; a run that starts late must not
turn that into an extension.

**E9 — Rows of the reliability chart: up to 1 week, 1–4 weeks, over 1 month**
(≤ 7, 8–30, > 30 days). A row with fewer than 30 cases is not drawn, and below 30
cases in total the section says "Noch zu wenige beendete Baustellen". "Über 3 Monate"
gets no row of its own yet (31 cases, and only those that fit into five months).

**E10 — Everything since 2026-07-20 counts.** No range switch and no comparison
between years. Revisit after a full year.

**E11 — #87 is not fixed here, and not needed first.** `von` is used for the planned
duration (E9) and the actual one (E7), nowhere else.
- Durations count the first and the last day. If `von` is one day early, `bis − von`
  is that number already. If #87 turns out to be wrong, it is `bis − von + 1`.
- Measured by moving `von` one day: the median goes from 20 to 19 days, the first row
  from 223 to 232 cases, and its share stays at 90 %.
- **Whoever fixes #87** corrects `von` in `data/cases.json` in the same commit and
  adds the `+ 1` to the one helper that counts days.

**E11 revised (2026-12-24)** — #87 was proven and landed first, so its correction is
part of A-24 from the start.
- `spanDays()` counts `bis − von + 1`, like `durationDays()`.
- `scripts/backfill-cases.mjs` moves every `von` from a snapshot before the fix by one
  day. All 1,026 entries carry the corrected start.
- **No figure changes:** the reference numbers of the test plan are the same before
  and after. The 19 days measured above would come from moving `von` without the `+ 1`.

## Superseded decisions

| Decision | Was | Now | Why |
|---|---|---|---|
| A-15/E8 (in part) | tile: median total duration of the open sites | median of the finished sites (E3) | the open ones over-represent long sites: 4.8 months against 20 days |
| A-15, tension 6 | nothing but the loaded snapshot | the tile needs `data/cases.json` | same |

"Median, not mean" and the units of A-15/E8 stay. A-15 itself is not rewritten.

## Scope / Non-scope

- **In:** `data/cases.json` with backfill and upkeep by the Action; two sections; the
  tile; DE/EN strings; tests; docs.
- **Out:** the candidates 3 and 4; a hint on a single site or in its popup; forecasts;
  a ranking of builders; visitor statistics; export; the fix of #87; data from before
  2026-07-20.

## Specification

### Data model

`data/cases.json`, an array with one entry per uninterrupted presence of a case, one
per line, sorted by `seen`, then `id`:

```json
{"id":"2026V4804","seen":"2026-08-03","von":"2026-08-02","bis0":"2026-08-08","bis":"2026-08-15","gone":"2026-08-16"}
```

| Field | Meaning |
|---|---|
| `id` | `vorgangsnummer` |
| `seen` | day of the first snapshot with the case |
| `von` | its `von` on that day |
| `bis0`, `bis` | its `bis` on that day, and the latest one |
| `gone` | day of the first snapshot without it, or `null` |

Days are calendar days in Europe/Berlin, taken from `stand`, never from the run.

**Upkeep**, in the real-change branch only: a listed case updates `bis` of its open
entry or opens a new one; an open entry whose case is missing gets `gone`. A closed
entry never changes again. Without a data change nothing can change here either.

**Backfill:** `scripts/backfill-cases.mjs` replays all snapshots through the same
helper. It skips sample data and everything before 2026-07-20T20:30Z, the first
snapshot after the dedup fix. By hand, and again right before landing.

### Reading it (`src/lib/stats.js`, pure)

One helper merges the entries of a case into runs (E5) and one counts days (E11). On
top of them: `endDateReliability(entries, today)` and `finishedDurations(entries,
today)`. A malformed entry is skipped.

### UX flow & states

Order in the tab: tiles, Sperrgrad, Verlauf, **"Wie verlässlich ist das Enddatum?"**,
**"Wie lange dauert eine Baustelle?"**, then the rest as before.

> **Wie verlässlich ist das Enddatum?**
> Von 490 Baustellen endeten **69 %** am angekündigten Tag, 20 % später und 12 %
> früher. Bei den späteren lag das Ende im Mittel (Median) 16 Tage nach dem
> angekündigten.
> *Am angekündigten Tag beendet, je nach geplanter Dauer:* three bars, 0–100 %
> *Neue Baustellen seit 21.07.2026, laut Angaben der Stadt. Gerundet.*

> **Wie lange dauert eine Baustelle?**
> Die Hälfte ist nach **20 Tagen** vorbei. Was gerade offen ist, dauert meist länger,
> weil lange Baustellen länger im Bestand bleiben.
> five bars with counts, the bands of "Wie lange noch?"
> *644 beendete Baustellen seit 20.07.2026, laut Angaben der Stadt.*

All numbers and dates come from the file. The wording never claims that work was
finished on a day, only that the site ended according to the city.

| State | Behaviour |
|---|---|
| Loading | "Wird geladen …" in both sections, "…" in the tile |
| Load error, or offline without a copy | one line per section, "–" in the tile; the rest of the tab renders |
| Offline with a copy | rendered, with the note `history.js` uses |
| Too few cases | see E9; the tile shows "–" below 30 finished cases |
| Language or theme switch | as in A-15 |

The file is fetched on the tab's first opening, once, and read again when a refresh
brings a new snapshot.

### Interaction with existing features

- **A-15:** `barsHtml()` gets a fixed maximum for shares. #88 has to be fixed with it
  or before it, otherwise 90 % and 80 % would be drawn equally long.
- **A-16, A-17, filters, "Neu", feed:** untouched.
- **PWA:** the file joins `DATA_PATHS` (network-first), not `SHELL`, and is not
  prefetched. `CACHE_SHELL` is bumped for the changed shell files.
- **Privacy and licence:** same origin, no new host, no storage, no personal data. The
  attribution stays as it is.

### Edge cases & error handling

- **File missing or damaged in the build:** left alone, with a warning in the job
  summary, like `history.json`. The next backfill repairs it.
- **An outage at the city empties half the snapshot:** the cases get `gone` and new
  entries a few hours later. E5 merges them.
- **Vanished and back on the same day:** two entries, merged on reading.
- **`bis` missing** (never seen so far): the case is not judged.
- **The Action did not run for days:** `gone` is late. E8 catches it for a case that
  ran out; an early end is then judged a few days too late.
- **Renumbered cases** count as two. Known and accepted.

### Accessibility

Sentences and values are text in the DOM, so there is no table and no tooltip
(A-15/E4 holds). Bars use `--bar`, never the traffic-light colours. Computed on
`--surface`: text 17.40:1 light and 13.96:1 dark, muted text 7.05:1 and 7.00:1, bars
9.13:1 and 6.10:1.

### Test plan

- **`npm test`**, a new `scripts/test-cases.mjs`:
  - writing: new, changed `bis`, vanished, back again, unchanged input gives identical
    bytes, damaged file;
  - reading: returns after 13 and 14 days; judged after 13 and 14 days; kept, later,
    earlier; first-day cases; a late run (E8); the row limits at 7/8 and 30/31; fewer
    than 30 cases;
  - the committed file: sorted, at most one open entry per case, and the open entries
    match the committed snapshot in `id` and `bis`. This fails until the backfill ran
    before landing;
  - `update-data.yml` lists the file; `test-pwa.mjs` knows the data path.
- **`scripts/browser/tests.mjs`:** values equal a recomputation; a failed fetch leaves
  the rest of the tab intact; the tile never shows the median of the open sites; bar
  widths match their shares; no overflow at 320 px in German and English.
- **Reference:** for the archive up to 2026-12-23T00:28Z and that day as today, 490
  judged: 336 on the day, 97 later, 57 earlier; rows 200/223, 83/136, 53/131; 644
  finished, median 20, bands 227/150/155/96/16.
- **Screenshots:** 414 and 1280 px, light and dark, plus a close-up.

### Docs/backlog impact

`docs/notes/data-pipeline.md` (the file, the backfill, E11), `CLAUDE.md` (the backfill
next to the other two), `README.md` (features, "tracking changes"), the overview status.

## Definition of Done

- `data/cases.json` is committed with the backfill, kept up by the build, and on the
  workflow's `git add` list.
- Both sections and the tile match a recomputation, and the reference numbers hold.
- All states of the table are checked in the browser; `npm test` and
  `npm run test:browser` are green.
- No new host, no storage, no value that changes without a data change.
- Screenshots are sent, the docs are updated, the overview shows 🏁.

## Implementation steps

1. #88, the bar widths.
2. The pure write helper, the backfill and their tests.
3. The build, `update-data.yml` and `sw.js`.
4. The pure read helpers and their tests, with the reference numbers.
5. The two sections, the tile, strings and styles.
6. Browser tests, screenshots, docs.
7. Right before landing: both backfills once more.

## Implementation record (2026-12-24)

Built as specified, on the originator's green light, together with
[#88](../BACKLOG-ARCHIVE.md). `npm test`, `npm run lint` and all 69 browser tests
pass; the reference numbers of the test plan hold.

Settled while building:

- **The earliest `von` over all entries of a case counts** (E7), not that of the
  first one. A returning case can have its start corrected backwards.
- **A case with an unusable date is left out as a whole.** Dropping one of its
  entries would make a listed case look finished.
- **`barsHtml()` takes shares and a format, not a maximum.** Its scale never ends
  below 1, so a share is drawn against 100 % by itself.
- **The build reads `cases.json` with the loader of `history.json`**, so a damaged
  file is treated the same way.
- **#87 landed first**, so the archive starts out with corrected starts (E11 revised).

Checked beyond the suites: a simulated build with a stand-in for the city's service
(vanished, moved and new cases; a second run changes no byte; a damaged file stays as
it is), and seeded breaks in end-date cap, refresh, minimum number, rows and service
worker, each caught by a test.

**Checked after landing:** the first Action run with a data change (2026-12-25) closed
the entries of six vanished cases and logged no false change of a start date. The
idea's originator looked at the tab on a real phone (2026-12-26): fine.

## Open question for the city

Is there an archive of construction sites from before 2026-07-20, and may it be
published? Nothing here depends on the answer.

## Side findings

[#87](../BACKLOG-ARCHIVE.md): `von` was one day early throughout the app (E11).
[#88](../BACKLOG-ARCHIVE.md): long bars in the statistics tab are cut off.
