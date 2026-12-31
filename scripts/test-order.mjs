// test-order.mjs — the order of the list (A-25/E2).
// Run: node scripts/test-order.mjs (exit 0 = ok, 1 = failure)

import { readFileSync } from 'node:fs';
import { byRelevance } from '../src/lib/order.js';
import { check, finish } from './check.mjs';

const f = (id, ampel, von, titel = 'Weg') => ({ properties: { id, ampel, von, titel } });
const ids = (list) => list.map((x) => x.properties.id).join();

// In the order they must come out in.
const SITES = [
  f('v-new', 'voll', '2026-12-30'),
  f('v-old', 'voll', '2024-01-01'),
  f('v-none', 'voll', undefined),
  f('t-new', 'teil', '2026-12-31'),
  f('t-umlaut', 'teil', '2026-12-01', 'Äußerer Weg'), // German collation: Ä with A
  f('t-title', 'teil', '2026-12-01', 'Bachweg'),
  f('t-id-1', 'teil', '2026-12-01', 'Zielweg'),
  f('t-id-2', 'teil', '2026-12-01', 'Zielweg'),
  f('g-new', 'gering', '2026-12-31'),
  f('g-none', 'gering', ''),
  f('x', 'unbekannt', '2026-12-31'),
];
const want = ids(SITES);

check('byRelevance: Sperrgrad, then latest start, then title, then id', ids(byRelevance(SITES)) === want, ids(byRelevance(SITES)));

const reversed = [...SITES].reverse();
const before = ids(reversed);
check('byRelevance: the same order from any input', ids(byRelevance(reversed)) === want, ids(byRelevance(reversed)));
check('byRelevance: the input stays as it was', ids(reversed) === before);
check('byRelevance: the features themselves, not copies', byRelevance(SITES)[0] === SITES[0]);
check('byRelevance: an empty list stays empty', byRelevance([]).length === 0);
check('byRelevance: a missing Sperrgrad or missing fields do not break it', ids(byRelevance([{ properties: { id: 'a' } }, SITES[0]])) === 'v-new,a');

const { features } = JSON.parse(readFileSync(new URL('../data/baustellen.geojson', import.meta.url), 'utf8'));
const real = byRelevance(features);
check('byRelevance: the committed snapshot keeps every site', real.length === features.length && new Set(real).size === features.length);

finish('The order of the list holds.');
