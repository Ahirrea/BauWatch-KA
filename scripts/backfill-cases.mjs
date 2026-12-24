// backfill-cases.mjs — derives data/cases.json from the Git history of
// data/baustellen.geojson (A-24, ADR-010).
//
// Replays every committed snapshot through the helper the build uses, so the
// result is what the Action would have written, had it kept the archive from
// the start.
//
// Run by hand, like backfill-history.mjs, and outside npm test:
//   node scripts/backfill-cases.mjs
// Run it again right before landing: the data Action keeps committing to main,
// and test-cases.mjs fails while the archive is behind the snapshot.

import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { serializeCases, shiftStarts, updateCases } from './cases.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SNAPSHOT = 'data/baustellen.geojson';
const OUT_FILE = join(ROOT, 'data', 'cases.json');

// The first snapshot after the dedup fix. The two before it list every case
// twice, under per-geometry ids that never appear again.
const FIRST_STAND = '2026-07-20T20:30';

// The fix of #87. Every snapshot committed before it holds each `von` one day
// early, and history cannot be corrected. `stand` does not show the difference,
// because the fix kept it: the commit is the only border.
const START_FIX = 'd7de81b7af49200a4e3e12a340d56944d188ab18';

const git = (...args) => execFileSync('git', ['-C', ROOT, ...args], { encoding: 'utf8', maxBuffer: 256 << 20 });

if (git('rev-parse', '--is-shallow-repository').trim() === 'true') {
  console.error('Shallow clone: the snapshot history is incomplete. Run `git fetch --unshallow` first.');
  process.exit(1);
}

const hashes = git('log', '--reverse', '--format=%H', '--', SNAPSHOT).trim().split('\n').filter(Boolean);
const uncorrected = new Set(git('rev-list', `${START_FIX}^`, '--', SNAPSHOT).trim().split('\n'));
let cases = [];
let skipped = 0;
for (const hash of hashes) {
  let collection;
  try {
    collection = JSON.parse(git('show', `${hash}:${SNAPSHOT}`));
  } catch {
    skipped++; // the file did not exist or did not parse at that commit
    continue;
  }
  if (collection.sample === true || !(collection.stand >= FIRST_STAND)) {
    skipped++;
    continue;
  }
  cases = updateCases(cases, uncorrected.has(hash) ? shiftStarts(collection, 1) : collection);
}

const out = serializeCases(cases);
writeFileSync(OUT_FILE, out, 'utf8');
console.log(`${hashes.length} snapshot commits, ${skipped} skipped (sample, unparsable or before the dedup fix)`);
console.log(`${cases.length} entries for ${new Set(cases.map((e) => e.id)).size} cases, ${cases.filter((e) => !e.gone).length} still listed, ${Math.round(out.length / 1000)} KB`);
