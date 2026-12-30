// annotate-modes.mjs — brings `verkehrsmittel` and `modesFree` of the committed
// data/baustellen.geojson to what the build computes (A-26).
//
// Why: both take part in the diff signature. Without this step the first Action
// run after a change to the reading in classify.js logs every site it touches
// as "sonstige Angaben aktualisiert" (34 of 114 when A-26 landed). The same
// pattern as annotate-districts.mjs; both properties come from others the
// snapshot already holds.
//
// Run by hand: after a change to classifyVerkehrsmittel(), and again right
// before landing, because the data Action keeps committing snapshots made by
// main's code. test-modes.mjs fails while a site differs.
//   node scripts/annotate-modes.mjs
//
// `stand` stays as it is: the city's data did not change.

import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { siteModes } from '../src/lib/classify.js';

const SNAPSHOT = join(dirname(fileURLToPath(import.meta.url)), '..', 'data', 'baustellen.geojson');

const collection = JSON.parse(readFileSync(SNAPSHOT, 'utf8'));
let changed = 0;
for (const f of collection.features ?? []) {
  const before = JSON.stringify(f.properties);
  // Same key order as buildFeature(): `modesFree` right after `verkehrsmittel`.
  const props = {};
  for (const [k, v] of Object.entries(f.properties ?? {})) {
    if (k === 'verkehrsmittel') Object.assign(props, siteModes(f.properties));
    else if (k !== 'modesFree') props[k] = v;
  }
  f.properties = props;
  if (JSON.stringify(props) !== before) changed++;
}
// Serialised exactly as build-data.mjs writes it.
writeFileSync(SNAPSHOT, JSON.stringify(collection) + '\n', 'utf8');
console.log(`${(collection.features ?? []).length} sites read again: ${changed} changed.`);
