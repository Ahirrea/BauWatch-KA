// test-cases.mjs — the archive with one line per case (A-24, ADR-010).
// Run: node scripts/test-cases.mjs (exit 0 = ok, 1 = failure)
//
// Pure, no network, no browser. Covers the write side the build and the backfill
// share (scripts/cases.mjs), the read side (src/lib/stats.js), the committed
// data/cases.json, and the workflow's explicit file list.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { serializeCases, shiftStarts, updateCases } from './cases.mjs';
import { MIN_CASES, PLAN_BANDS, RUHE_TAGE, endDateReliability, finishedDurations } from '../src/lib/stats.js';
import { check, finish } from './check.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// --- Writing: updateCases ---------------------------------------------------
const snap = (day, sites, extra = {}) => ({
  stand: `${day}T10:00:00Z`,
  features: sites.map(([id, von, bis]) => ({ properties: { id, von, bis } })),
  ...extra,
});
{
  const one = updateCases([], snap('2026-08-01', [['B', '2026-07-30', '2026-08-10'], ['A', '2026-07-31', '2026-08-05']]));
  check(
    'a new case opens an entry; the file is sorted by day, then id',
    same(one, [
      { id: 'A', seen: '2026-08-01', von: '2026-07-31', bis0: '2026-08-05', bis: '2026-08-05', gone: null },
      { id: 'B', seen: '2026-08-01', von: '2026-07-30', bis0: '2026-08-10', bis: '2026-08-10', gone: null },
    ]),
    JSON.stringify(one)
  );
  const two = updateCases(one, snap('2026-08-04', [['A', '2026-08-03', '2026-08-20']]));
  check('a changed end moves bis and keeps bis0, seen and von', same(two[0], { ...one[0], bis: '2026-08-20' }), JSON.stringify(two[0]));
  check('a missing case gets the day it was gone', two[1].gone === '2026-08-04');
  const three = updateCases(two, snap('2026-08-09', [['A', '2026-08-03', '2026-08-20'], ['B', '2026-08-08', '2026-08-30']]));
  check('a case that comes back gets a second entry', three.length === 3 && same(three[2], { id: 'B', seen: '2026-08-09', von: '2026-08-08', bis0: '2026-08-30', bis: '2026-08-30', gone: null }));
  check('the closed entry stays as it was', same(three[1], two[1]));
  check('the same snapshot again gives identical bytes', serializeCases(updateCases(three, snap('2026-08-12', [['A', '2026-08-03', '2026-08-20'], ['B', '2026-08-08', '2026-08-30']]))) === serializeCases(three));
  check('the input is not changed', one[0].bis === '2026-08-05' && one[1].gone === null);
  check('sample data changes nothing', updateCases(one, snap('2026-08-04', [], { sample: true })) === one);
  check('a snapshot without a valid stand changes nothing', updateCases(one, { features: [] }) === one);
  const again = updateCases(updateCases(one, snap('2026-08-04', [['A', '2026-07-31', '2026-08-05']])), snap('2026-08-04', [['A', '2026-07-31', '2026-08-05'], ['B', '2026-07-30', '2026-08-10']]));
  check('gone and back on one day: two entries, one of them open', same(again.filter((e) => e.id === 'B').map((e) => e.gone), ['2026-08-04', null]));
  check('the day is the one in Karlsruhe', updateCases([], { stand: '2026-08-01T22:30:00Z', features: [{ properties: { id: 'A' } }] })[0].seen === '2026-08-02');
  check('missing dates are stored as null', same(updateCases([], { stand: '2026-08-01T10:00:00Z', features: [{ properties: { id: 'A' } }] })[0], { id: 'A', seen: '2026-08-01', von: null, bis0: null, bis: null, gone: null }));
  const old = snap('2026-10-26', [['A', '2026-10-24', '2026-10-31'], ['B', '2026-12-31', '2027-01-02'], ['C', null, null]]);
  const shifted = shiftStarts(old, 1);
  check('shiftStarts: every start one day later, also over a clock change and the year; ends stay', same(shifted.features.map((f) => [f.properties.von, f.properties.bis]), [['2026-10-25', '2026-10-31'], ['2027-01-01', '2027-01-02'], [null, null]]), JSON.stringify(shifted));
  check('shiftStarts: keeps stand and leaves the input alone', shifted.stand === old.stand && old.features[0].properties.von === '2026-10-24');
  const out = serializeCases(three);
  check('serialize: one entry per line, valid JSON', out.split('\n').length === 6 && same(JSON.parse(out), three));
  check('serialize: an empty archive is "[]"', serializeCases([]) === '[]\n');
}

// --- Reading ------------------------------------------------------------------
check('one quiet period of 14 days, 30 cases per figure', RUHE_TAGE === 14 && MIN_CASES === 30);
const START = { id: 'START', seen: '2026-08-01', von: '2026-01-01', bis0: '2027-12-31', bis: '2027-12-31', gone: null };
const entry = (more) => ({ id: 'X', seen: '2026-08-11', von: '2026-08-10', bis0: '2026-08-20', bis: '2026-08-20', gone: '2026-08-21', ...more });
const TODAY = '2026-12-01';
const rel = (list, today = TODAY) => endDateReliability([START, ...list], today);
const verdict = (list, today) => {
  const r = rel(list, today);
  return r.total === 0 ? 'none' : r.kept ? 'kept' : r.later ? `later ${r.medianLater}` : 'earlier';
};
check('gone the day after its end: kept', verdict([entry()]) === 'kept');
check('a data run that came days late: still kept (E8)', verdict([entry({ gone: '2026-08-24' })]) === 'kept');
check('gone on its last day: earlier', verdict([entry({ gone: '2026-08-20' })]) === 'earlier');
check('end moved back by 10 days: later, by 10', verdict([entry({ bis: '2026-08-30', gone: '2026-08-31' })]) === 'later 10');
check('end moved forward: earlier', verdict([entry({ bis: '2026-08-15', gone: '2026-08-16' })]) === 'earlier');
check('still listed past its first end: later', verdict([entry({ bis: '2026-12-31', gone: null })]) === 'later 133');
check('judged 14 days after the announced end, not 13', verdict([entry()], '2026-09-03') === 'kept' && verdict([entry()], '2026-09-02') === 'none');
const back = (seen) => [entry(), entry({ seen, bis0: '2026-10-10', bis: '2026-10-10', gone: '2026-10-11' })];
check('back after 13 days: the same run, later', verdict(back('2026-09-03')) === 'later 51');
check('back after 14 days: a new phase, the first one was kept', verdict(back('2026-09-04')) === 'kept' && rel(back('2026-09-04')).total === 1);
check('a case from the archive’s first day is not judged (E6)', endDateReliability([START, entry({ seen: '2026-08-01' })], TODAY).total === 0);
check('a case with an unusable date is left out as a whole', verdict([entry(), entry({ seen: '2026-09-20', bis: null, gone: null })]) === 'none');
check('since: the first day a counted case appeared', rel([entry()]).since === '2026-08-11');
{
  const planned = (days) => rel([entry({ von: '2026-08-11', bis0: `2026-0${days > 21 ? 9 : 8}-${String(days > 21 ? days - 21 : days + 10).padStart(2, '0')}`, bis: '2026-09-30', gone: '2026-10-01' })]).bands.findIndex((b) => b.total);
  check('rows: 7 | 8 and 30 | 31 days', same([7, 8, 30, 31].map(planned), [0, 1, 1, 2]), JSON.stringify([7, 8, 30, 31].map(planned)));
  check('the rows add up to the total', PLAN_BANDS.length === 3 && rel([entry()]).bands.reduce((n, b) => n + b.total, 0) === 1);
}
{
  const fin = (list, today = TODAY) => finishedDurations([START, ...list], today);
  check('duration: the first and the last day both count (#87)', fin([entry()]).median === 11 && fin([entry()]).total === 1);
  check('duration: finished 14 days after it was gone, not 13', fin([entry()], '2026-09-04').total === 1 && fin([entry()], '2026-09-03').total === 0);
  check('duration: pauses included, from the earliest start', fin([entry(), entry({ seen: '2026-10-01', von: '2026-09-30', bis0: '2026-10-09', bis: '2026-10-09', gone: '2026-10-10' })]).median === 61);
  check('duration: a start corrected backwards on return counts', fin([entry(), entry({ seen: '2026-08-25', von: '2026-08-05', bis: '2026-08-30', gone: '2026-08-31' })]).median === 26);
  check('duration: a case that is back is not finished', fin([entry(), entry({ seen: '2026-10-01', gone: null })]).total === 0);
  check('duration: cases of the first day count (E7)', finishedDurations([entry()], TODAY).total === 1);
  check('duration: the bands add up to the total', fin([entry()]).bands.reduce((n, b) => n + b.count, 0) === 1);
  check('nothing in: no figures', endDateReliability([], TODAY).total === 0 && finishedDurations(undefined, TODAY).median === null);
}

// --- The committed data/cases.json --------------------------------------------
const cases = JSON.parse(readFileSync(join(ROOT, 'data', 'cases.json'), 'utf8'));
{
  const snapshot = JSON.parse(readFileSync(join(ROOT, 'data', 'baustellen.geojson'), 'utf8'));
  check('serialized as the build would', serializeCases([...cases]) === readFileSync(join(ROOT, 'data', 'cases.json'), 'utf8'));
  check('sorted by seen, then id', cases.every((e, i) => i === 0 || cases[i - 1].seen < e.seen || (cases[i - 1].seen === e.seen && cases[i - 1].id <= e.id)));
  const open = cases.filter((e) => e.gone === null);
  check('at most one open entry per case', new Set(open.map((e) => e.id)).size === open.length);
  check('no entry is gone before it was seen', cases.every((e) => e.gone === null || e.gone >= e.seen));
  // Shown on the day it starts or later. Unless the backfill corrects the old
  // snapshots, nearly every case is first seen the day after its start (#87).
  const lead = (days) => cases.filter((e) => (Date.parse(e.seen) - Date.parse(e.von)) / 864e5 === days).length;
  check('starts are corrected: most new cases appear on the day they start (#87)', lead(0) > 10 * lead(1), `${lead(0)} on the day, ${lead(1)} one day later`);
  if (!snapshot.sample) {
    const pairs = (list) => list.map(([id, bis]) => `${id} ${bis}`).sort().join();
    check(
      'the open entries equal the committed snapshot (rerun backfill-cases.mjs if not)',
      pairs(open.map((e) => [e.id, e.bis])) === pairs(snapshot.features.map((f) => [f.properties.id, f.properties.bis ?? null]))
    );
  }
}
// The figures A-24 was decided on, measured with a separate script: the archive
// as it stood on 2026-12-23. Only what later data cannot move: closed entries and
// first announcements never change, the end of a still open case does.
{
  const day = '2026-12-23';
  const then = cases.filter((e) => e.seen <= day).map((e) => (e.gone > day ? { ...e, gone: null } : e));
  const r = endDateReliability(then, day);
  const d = finishedDurations(then, day);
  check('reference: 490 judged, 336 kept, 97 later, 57 earlier', same([r.total, r.kept, r.later, r.earlier], [490, 336, 97, 57]), JSON.stringify(r));
  check('reference: 200/223, 83/136 and 53/131 by planned duration', same(r.bands.map((b) => [b.kept, b.total]), [[200, 223], [83, 136], [53, 131]]), JSON.stringify(r.bands));
  check('reference: judged since 2026-07-21', r.since === '2026-07-21');
  check('reference: 644 finished, median 20 days', d.total === 644 && d.median === 20 && d.since === '2026-07-20', JSON.stringify(d));
  check('reference: 227, 150, 155, 96 and 16 by duration', same(d.bands.map((b) => b.count), [227, 150, 155, 96, 16]), JSON.stringify(d.bands));
}

// --- The workflow commits the file ----------------------------------------------
{
  const workflow = readFileSync(join(ROOT, '.github', 'workflows', 'update-data.yml'), 'utf8');
  const addLines = workflow.split('\n').filter((l) => /^\s*git add /.test(l));
  check("update-data.yml's git add lists data/cases.json (ADR-006)", addLines.some((l) => l.split(/\s+/).includes('data/cases.json')), addLines.join(' | '));
}

finish('All archive tests passed.');
