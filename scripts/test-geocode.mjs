// Test script for src/lib/geocode.js — which Nominatim answer counts (#84).
// Run: node scripts/test-geocode.mjs (exit 0 = ok, 1 = failure)
//
// The hits are Nominatim's answers of 2026-12-23, in its order, cut to the
// fields that count.

import { pickPlace, placeQuery } from '../src/lib/geocode.js';
import { check, finish } from './check.mjs';

// --- placeQuery: what is asked ------------------------------------------------

for (const [typed, asked] of [
  // No comma: with one, Nominatim does not find the palace.
  ['Schloss', 'Schloss Karlsruhe'],
  [' Kaiserallee 12, 76133 ', 'Kaiserallee 12, 76133 Karlsruhe'],
  // The city is named already.
  ['Karlsruhe', 'Karlsruhe'],
  ['Kaiserstraße 100, karlsruhe', 'Kaiserstraße 100, karlsruhe'],
  ['Karlsruhe-Durlach', 'Karlsruhe-Durlach'],
  // A street that only starts like it.
  ['Karlsruher Weg 5', 'Karlsruher Weg 5 Karlsruhe'],
]) {
  const q = placeQuery(typed);
  check(`placeQuery: "${typed}" → "${asked}"`, q === asked, q);
}

// --- pickPlace: which answer counts -------------------------------------------

const hit = (name, category, type, address) => ({ name, category, type, address });
const KA = { city: 'Karlsruhe' };
const RHEINSTETTEN = { town: 'Rheinstetten', county: 'Landkreis Karlsruhe' };

for (const [what, hits, expected] of [
  [
    'Marktplatz 1: the square in Karlsruhe, not the house in Rheinstetten',
    [
      hit('Bürger- und Kulturhaus', 'building', 'public', RHEINSTETTEN),
      hit('', 'building', 'apartments', { village: 'Waldbrücke', county: 'Landkreis Karlsruhe' }),
      hit('Marktplatz', 'place', 'square', KA),
      hit('Marktplatz', 'highway', 'pedestrian', KA),
    ],
    2,
  ],
  ['Rheinstetten: only outside', [hit('Rheinstetten', 'boundary', 'administrative', RHEINSTETTEN)], null],
  [
    'a town with a `city` of its own is not Karlsruhe',
    [hit('Seehof Ettlingen', 'landuse', 'farmyard', { city: 'Ettlingen', county: 'Landkreis Karlsruhe' })],
    null,
  ],
  ['Ettlingen: the motorway exit is no place', [hit('Ettlingen', 'highway', 'motorway_junction', KA)], null],
  ['Schloss Ettlingen: neither is the board beside the A 5', [hit('Schloss Ettlingen', 'information', 'board', KA)], null],
  ['Tourist-Information: an office is a place', [hit('Tourist-Information Karlsruhe', 'information', 'office', KA)], 0],
  [
    'Wettersbach: a village inside the city',
    [hit('Friedhof Grünwettersbach', 'landuse', 'cemetery', { village: 'Grünwettersbach', ...KA })],
    0,
  ],
  [
    'several in the city: Nominatim’s order stands',
    [hit('Hauptbahnhof (Vorplatz)', 'highway', 'platform', KA), hit('Karlsruhe Hauptbahnhof', 'railway', 'station', KA)],
    0,
  ],
  ['a hit without an address', [{ name: 'Marktplatz' }], null],
  ['nothing found', [], null],
  ['an answer that is no list', { error: 'x' }, null],
]) {
  const picked = pickPlace(hits);
  check(`pickPlace: ${what}`, picked === (expected === null ? null : hits[expected]), JSON.stringify(picked));
}

finish('All geocode checks passed.');
