// Test script for src/lib/boundary.js — what a device position is good for
// (A-22/E4, E5). Run: node scripts/test-boundary.mjs (exit 0 = ok, 1 = failure)
//
// The point-in-polygon geometry is tested in test-districts.mjs, through the
// build's re-export; here it meets the city's real boundaries.

import { readFileSync } from 'node:fs';
import { CITY_BOX, NEAREST_MAX_M, PRECISE_M, USABLE_M, cityDistrict, distanceToBoundaryM, judgePosition } from '../src/lib/boundary.js';
import { RADIUS_KM } from '../src/ui/geo.js';
import { check, finish } from './check.mjs';

const city = JSON.parse(readFileSync(new URL('../data/districts.geojson', import.meta.url), 'utf8'));
const at = (lat, lon, accuracyM = 20) => ({ lat, lon, accuracyM });
const is = (name, position, districts, want) => {
  const got = judgePosition(position, districts);
  check(`${name} → ${want}`, got === want, got);
};

// --- inside or outside (E5) ---------------------------------------------------

is('Marktplatz', at(49.0094, 8.4044), city, 'ok');
is('Durlach', at(48.9993, 8.4727), city, 'ok');
// Towns the search box reaches into; the boundaries tell them apart (#84).
for (const [name, lat, lon] of [
  ['Rheinstetten', 48.9685, 8.3097],
  ['Pfinztal-Berghausen', 49.0041, 8.5324],
  ['Ettlingen', 48.9406, 8.4075],
]) {
  const { left, top, right, bottom } = CITY_BOX;
  check(`${name} lies in the box`, lon > left && lon < right && lat > bottom && lat < top);
  is(name, at(lat, lon), city, 'outside');
}
is('Mannheim', at(49.4875, 8.466), city, 'outside');

// The tolerance of the build: one square, 0.001° of latitude is 111 m.
const square = {
  features: [
    {
      properties: { name: 'Quadrat' },
      geometry: { type: 'Polygon', coordinates: [[[8.4, 49], [8.41, 49], [8.41, 49.01], [8.4, 49.01], [8.4, 49]]] },
    },
  ],
};
is('on the edge', at(49.01, 8.405), square, 'ok');
is('90 m beyond the edge', at(49.0108, 8.405), square, 'ok');
is('111 m beyond the edge', at(49.011, 8.405), square, 'outside');
check(
  'the two points lie on either side of the tolerance',
  distanceToBoundaryM(square.features[0].geometry, [8.405, 49.0108]) < NEAREST_MAX_M &&
    distanceToBoundaryM(square.features[0].geometry, [8.405, 49.011]) > NEAREST_MAX_M
);

// --- accuracy (E4) ------------------------------------------------------------

for (const [m, want] of [
  [0, 'ok'],
  [PRECISE_M, 'ok'],
  [PRECISE_M + 1, 'imprecise'],
  [USABLE_M, 'imprecise'],
  [USABLE_M + 1, 'inaccurate'],
  [NaN, 'inaccurate'],
]) {
  is(`accurate to ${m} m`, at(49.0094, 8.4044, m), city, want);
}
is('inaccurate and outside: accuracy is checked first', at(49.4875, 8.466, 5000), city, 'inaccurate');
is('imprecise and outside', at(49.4875, 8.466, 400), city, 'outside');
check('the limit is half the radius', USABLE_M === (RADIUS_KM * 1000) / 2);

// --- without the boundaries the box decides -----------------------------------

for (const districts of [null, undefined, { features: [] }]) {
  const name = JSON.stringify(districts) ?? 'undefined';
  is(`${name}, Marktplatz`, at(49.0094, 8.4044), districts, 'ok');
  is(`${name}, Rheinstetten (the coarser answer)`, at(48.9685, 8.3097), districts, 'ok');
  is(`${name}, Mannheim`, at(49.4875, 8.466), districts, 'outside');
}

// --- a tapped point: in the city, and in which district (A-23) -----------------

const names = (name, lat, lon, districts, want) => {
  const got = cityDistrict([lon, lat], districts);
  check(`${name} → ${JSON.stringify(want)}`, JSON.stringify(got) === JSON.stringify(want), JSON.stringify(got));
};
names('point in Durlach', 48.9993, 8.4727, city, { district: 'Durlach' });
names('point in Rheinstetten', 48.9685, 8.3097, city, null);
names('point 90 m beyond the edge', 49.0108, 8.405, square, { district: 'Quadrat' });
names('point 111 m beyond the edge', 49.011, 8.405, square, null);
for (const districts of [null, { features: [] }]) {
  names('point without boundaries', 49.0094, 8.4044, districts, { district: null });
  names('point without boundaries, outside the box', 49.4875, 8.466, districts, null);
}

finish('All boundary tests passed.');
