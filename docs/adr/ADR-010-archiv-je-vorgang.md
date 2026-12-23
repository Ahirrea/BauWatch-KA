# ADR-010: A committed archive with one line per case

**Status:** accepted
**Date:** 2026-12-23
**Context:** [A-24](../anforderungen/A-24-statistik-aus-dem-archiv.md) shows how often
announced end dates hold and how long finished sites took. The WFS publishes only the
sites open right now. What happened to earlier ones is recorded only in the Git
history of `data/baustellen.geojson`, which the browser cannot read.

## Problem

- [ADR-006](./ADR-006-verlauf-zeitreihe.md) allows one unbounded file: counts per day.
  Counts cannot tell what became of a single case.
- The figures A-24 needs depend on today's date ("ended at least 14 days ago"). A
  finished figure in a committed file would change without a data change, which the
  data rules forbid.

## Decision

The Action maintains **`data/cases.json`**: one entry per uninterrupted presence of a
case in the snapshot, with its number, the day it appeared, its start, its first and
latest announced end, and the day it vanished. The browser derives every figure from it.

It is written in the same real-change branch as the snapshot, dated by the snapshot's
`stand`, never pruned, and seeded once from the Git history by hand.

## Rationale

- **Facts do not age.** An entry changes only when the snapshot changes. What counts as
  "ended" or "extended" is a definition, and it can change later without touching the data.
- **One entry per presence, not per case.** 157 of 837 cases vanished and came back.
  Merging them in the file would bake one definition in and lose the gap.
- **Small enough.** 1,024 entries for the first five months are 120 KB, 12 KB
  compressed, fetched only when the statistics tab opens. About 230 KB are added a year.
- **Nothing new is published.** Numbers and dates are already public in this
  repository, and the file names neither place nor builder.

## Discarded alternatives

- **Store finished figures:** changes with the calendar, see above.
- **Extend `history.json`:** one entry per day has no place for a single case.
- **Read the Git history in every Action run:** a full clone every four hours, and
  slower with every commit.
- **Prune after a year:** the figures get better with every year, above all for long
  sites, and the size does not call for it.

## Consequences

- The file belongs on the `git add` list in `update-data.yml` and into `DATA_PATHS` in
  `sw.js`. It does not belong into `SHELL`.
- `scripts/backfill-cases.mjs` runs by hand, and again right before landing. A test
  compares the open entries with the committed snapshot and fails until it has.
- A correction to how the build reads `von` or `bis` has to correct this file in the
  same commit.
- Unbounded growth is accepted for now. Look at it again when the file passes 500 KB.
- The archive knows the official end of a case, not the end of the work. Every text
  built on it has to say so.
