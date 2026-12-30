// test-modes.mjs — whom a full closure counts for (A-26).
// Run: node scripts/test-modes.mjs (exit 0 = ok, 1 = failure)
//
// Pure, no network: the rule of src/lib/modes.js; its numbers on a fixed day,
// which the changing snapshot cannot give; and the committed snapshot against
// what the build computes, so that no data run logs a change of ours as news.

import { readFileSync } from 'node:fs';
import { siteModes } from '../src/lib/classify.js';
import { affectsMode, modeUnstated } from '../src/lib/modes.js';
import { BUFFER_METERS, withinCorridor } from '../src/lib/route.js';
import { hasFeedContent } from '../src/lib/changelog.js';
import { changelogEntry, diffFeatures } from './diff-data.mjs';
import { check, finish } from './check.mjs';

const json = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const MODES = ['fuss', 'rad', 'auto', 'oepnv'];
const props = (ampel, named, modesFree) => ({
  ampel,
  verkehrsmittel: Object.fromEntries(MODES.map((m) => [m, named.includes(m)])),
  ...(modesFree ? { modesFree } : {}),
});
const affected = (p) => MODES.filter((m) => affectsMode(p, m)).join();
const unstated = (p) => MODES.filter((m) => modeUnstated(p, m)).join();

// --- the rule -------------------------------------------------------------------
for (const [name, p, whom, open] of [
  ['full closure, nothing on foot or bike', props('voll', ['auto']), 'fuss,rad,auto', 'fuss,rad'],
  ['full closure, both named', props('voll', ['fuss', 'rad', 'auto']), 'fuss,rad,auto', ''],
  ['full closure, both free', props('voll', ['auto'], ['fuss', 'rad']), 'auto', ''],
  ['full closure, only walking free', props('voll', ['rad', 'auto'], ['fuss']), 'rad,auto', ''],
  ['full closure, only the bicycle free', props('voll', ['auto'], ['rad']), 'fuss,auto', 'fuss'],
  ['full closure with track work', props('voll', ['auto', 'oepnv']), 'fuss,rad,auto,oepnv', 'fuss,rad'],
  ['partial closure, nothing named', props('teil', ['auto']), 'auto', ''],
  ['partial closure on the cycle path', props('teil', ['rad']), 'rad', ''],
  ['minor obstruction', props('gering', ['auto']), 'auto', ''],
  // A snapshot from before A-26, still in a service worker's cache.
  ['old snapshot: track work', props('voll', ['oepnv']), 'fuss,rad,auto,oepnv', 'fuss,rad'],
  ['no modes at all', { ampel: 'teil' }, '', ''],
]) {
  check(`${name}: counts for ${whom || 'nobody'}`, affected(p) === whom, affected(p));
  check(`${name}: not stated for ${open || 'nobody'}`, unstated(p) === open, unstated(p));
}

// --- a fixed day ------------------------------------------------------------------
{
  const sites = json('./fixtures/sites-2026-12-25.json').sites.map(([id, ampel, [lon, lat], art, titel, info]) => ({
    id, ampel, at: [lat, lon], ...siteModes({ art, titel, info, ampel }),
  }));
  const count = (m) => sites.filter((s) => affectsMode(s, m)).length;
  // Before A-26: 16, 35, 71 and 5.
  for (const [mode, n] of [['fuss', 62], ['rad', 58], ['auto', 77], ['oepnv', 5]]) {
    check(`2026-12-25: ${n} of 114 sites count for ${mode}`, count(mode) === n, String(count(mode)));
  }
  // Mühlburg to Südstadt, district centres, straight line. It used to say "1
  // site, no full closure".
  const way = [[8.342567, 49.014789], [8.413993, 48.999167]];
  const onWay = sites.filter((s) => affectsMode(s, 'rad') && withinCorridor(s.at, way, BUFFER_METERS.rad));
  check('by bicycle from Mühlburg to Südstadt: 5 sites', onWay.length === 5, onWay.map((s) => s.id).join());
  check('… 4 of them full closures', onWay.filter((s) => s.ampel === 'voll').length === 4);
}

// --- the committed snapshot -------------------------------------------------------
{
  const snapshot = json('../data/baustellen.geojson');
  if (!snapshot.sample) {
    const own = ({ verkehrsmittel, modesFree }) => JSON.stringify([verkehrsmittel, modesFree ?? null]);
    const stale = snapshot.features.map((f) => f.properties).filter((p) => own(p) !== own(siteModes(p)));
    check(
      'every site has the modes the build computes (rerun annotate-modes.mjs if not)',
      stale.length === 0,
      `${stale.length} differ, ${stale.slice(0, 3).map((p) => p.id).join()}`
    );
  }
  // Should one ever slip through, it is in the change log but never in "Neu" or
  // the feed (#28).
  const [f] = snapshot.features;
  const other = { ...f, properties: { ...f.properties, verkehrsmittel: { ...f.properties.verkehrsmittel, rad: !f.properties.verkehrsmittel.rad }, modesFree: ['fuss'] } };
  const diff = diffFeatures([f], [other]);
  check('a site that differs in its modes only is a change', diff.changed.length === 1);
  check('… but no news', !hasFeedContent(changelogEntry(diff, '2026-12-30T00:00:00.000Z', 1)));
}

// --- the build's wiring -----------------------------------------------------------
{
  const build = readFileSync(new URL('./build-data.mjs', import.meta.url), 'utf8');
  check('buildFeature takes the modes from siteModes()', /\.\.\.siteModes\(\{ art: art\.label, titel, info, ampel: ampel\.level \}\)/.test(build));
}

finish('All mode tests passed.');
