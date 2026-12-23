// Test script for src/lib/route.js — the corridor geometry and the stored
// entry of "Mein Arbeitsweg" (A-1, ADR-008).
// Run: node scripts/test-route.mjs (exit 0 = ok, 1 = failure)
//
// Pure, no network, no browser. Ground truth is the haversine distance, i.e.
// a different formula than the planar projection under test: agreement to a
// few centimetres over city distances is what makes the projection safe.

import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ARBEITSWEG_VERSION,
  BUFFER_METERS,
  MIN_ROUTE_METERS,
  MODI,
  OSRM_PROFILE,
  distanceAlongRouteKm,
  haversineKm,
  makeArbeitsweg,
  parseArbeitsweg,
  pointToPolylineDistanceKm,
  routeBounds,
  routeLengthKm,
  straightLine,
  withinCorridor,
} from '../src/lib/route.js';
import { check, finish } from './check.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');

const near = (a, b, tol) => Math.abs(a - b) <= tol;

// A point `m` metres from [lat, lon] in direction `bearing` (degrees from
// north), on the sphere — the inverse of haversine, for exact fixtures.
function offset([lat, lon], m, bearing) {
  const R = 6371000;
  const d = m / R;
  const th = (bearing * Math.PI) / 180;
  const p1 = (lat * Math.PI) / 180;
  const l1 = (lon * Math.PI) / 180;
  const p2 = Math.asin(Math.sin(p1) * Math.cos(d) + Math.cos(p1) * Math.sin(d) * Math.cos(th));
  const l2 = l1 + Math.atan2(Math.sin(th) * Math.sin(d) * Math.cos(p1), Math.cos(d) - Math.sin(p1) * Math.sin(p2));
  return [(p2 * 180) / Math.PI, (l2 * 180) / Math.PI];
}
const lonLat = ([lat, lon]) => [lon, lat];

const MARKT = [49.0094, 8.4044];

// --- 1. haversine (moved here from src/ui/geo.js) ----------------------------
check('haversine: zero distance', haversineKm(MARKT, MARKT) === 0);
check('haversine: 1 km north', near(haversineKm(MARKT, offset(MARKT, 1000, 0)), 1, 1e-6));
check('haversine: symmetric', haversineKm(MARKT, [49.0, 8.42]) === haversineKm([49.0, 8.42], MARKT));
check(
  'src/ui/geo.js re-exports haversineKm from src/lib/route.js (one copy)',
  /export\s*\{\s*haversineKm\s*\}\s*from\s*'\.\.\/lib\/route\.js'/.test(read('src/ui/geo.js')) &&
    !/function haversineKm/.test(read('src/ui/geo.js'))
);

// --- 2. point-to-segment distance against ground truth -----------------------
// A rotated segment (bearing 63°, like a street, not an axis-aligned box).
const A = MARKT;
const B = offset(A, 800, 63);
const seg = [lonLat(A), lonLat(B)];
const mid = offset(A, 400, 63);
for (const m of [0, 12, 75, 150, 300]) {
  for (const side of [63 - 90, 63 + 90]) {
    const p = offset(mid, m, side);
    const got = pointToPolylineDistanceKm(p, seg) * 1000;
    check(`perpendicular ${m} m (bearing ${side}°) → ${got.toFixed(3)} m`, near(got, m, 0.05));
  }
}
// Beyond the ends the nearest point is the end vertex, not the line's extension.
const beyond = offset(B, 120, 63);
check(
  'beyond the end → distance to the end vertex',
  near(pointToPolylineDistanceKm(beyond, seg) * 1000, 120, 0.05)
);
const before = offset(A, 90, 63 + 180 + 30);
check(
  'before the start, at an angle → distance to the start vertex',
  near(pointToPolylineDistanceKm(before, seg) * 1000, haversineKm(before, A) * 1000, 0.05)
);
check('empty polyline → Infinity', pointToPolylineDistanceKm(MARKT, []) === Infinity);
check(
  'one-vertex polyline → distance to that vertex',
  near(pointToPolylineDistanceKm(offset(MARKT, 50, 10), [lonLat(MARKT)]) * 1000, 50, 0.01)
);
check(
  'degenerate segment (two equal vertices) → distance to the vertex',
  near(pointToPolylineDistanceKm(offset(MARKT, 70, 200), [lonLat(MARKT), lonLat(MARKT)]) * 1000, 70, 0.01)
);

// --- 3. a street-like route: several rotated legs ----------------------------
const legs = [
  [400, 80],
  [250, 150],
  [500, 95],
  [300, 30],
  [450, 120],
];
const route = [MARKT];
for (const [m, b] of legs) route.push(offset(route.at(-1), m, b));
const routeCoords = route.map(lonLat);
check('route length = sum of legs', near(routeLengthKm(routeCoords) * 1000, 1900, 0.5));

// --- 4. corridor boolean at the buffer edge, per profile --------------------
check('profiles are exactly fuss, rad, auto (E3; no ÖPNV, E6)', MODI.join() === 'fuss,rad,auto');
check('buffers 150/200/300 m (E4)', BUFFER_METERS.fuss === 150 && BUFFER_METERS.rad === 200 && BUFFER_METERS.auto === 300);
check(
  'OSRM path prefixes routed-foot/-bike/-car (E11, step 0)',
  OSRM_PROFILE.fuss === 'routed-foot' && OSRM_PROFILE.rad === 'routed-bike' && OSRM_PROFILE.auto === 'routed-car'
);
const leg3mid = offset(route[2], 250, 95); // middle of the third leg
for (const modus of MODI) {
  const buf = BUFFER_METERS[modus];
  const inside = offset(leg3mid, buf - 1, 95 - 90);
  const outside = offset(leg3mid, buf + 1, 95 - 90);
  check(`${modus}: ${buf - 1} m from the line is inside`, withinCorridor(inside, routeCoords, buf));
  check(`${modus}: ${buf + 1} m from the line is outside`, !withinCorridor(outside, routeCoords, buf));
}
check('a vertex itself is inside', withinCorridor(route[3], routeCoords, 1));

// --- 5. distance along the route: monotone in travel order ------------------
const samples = [];
for (let i = 0; i < legs.length; i++) {
  for (const f of [0.2, 0.5, 0.8]) {
    const [m, b] = legs[i];
    // a point beside the line, alternating sides, within the foot buffer
    samples.push(offset(offset(route[i], m * f, b), 25, b + (samples.length % 2 ? 90 : -90)));
  }
}
const along = samples.map((p) => distanceAlongRouteKm(p, routeCoords));
check(
  'distanceAlongRoute is strictly increasing for points placed in travel order',
  along.every((v, i) => i === 0 || v > along[i - 1]),
  along.map((v) => v.toFixed(3)).join(' ')
);
check('the start is at 0', near(distanceAlongRouteKm(MARKT, routeCoords), 0, 1e-9));
check(
  'the destination is at the full length',
  near(distanceAlongRouteKm(route.at(-1), routeCoords), routeLengthKm(routeCoords), 0.002)
);

// --- 6. the straight line is a two-point polyline (E1 fallback) -------------
const ziel = offset(MARKT, 2000, 140);
const line = straightLine(MARKT, ziel);
check('straightLine gives two [lon, lat] vertices', line.length === 2 && line[0][0] === MARKT[1] && line[0][1] === MARKT[0]);
check('straightLine length = haversine start → destination', near(routeLengthKm(line), haversineKm(MARKT, ziel), 1e-9));
const besideLine = offset(offset(MARKT, 1000, 140), 199, 50);
check('straight-line corridor uses the same rule (199 m, bike)', withinCorridor(besideLine, line, BUFFER_METERS.rad));
check('MIN_ROUTE_METERS is ~150 m (edge-case table)', MIN_ROUTE_METERS === 150);

// --- 7. bounds --------------------------------------------------------------
const bb = routeBounds(routeCoords);
const lats = route.map((p) => p[0]);
const lons = route.map((p) => p[1]);
check(
  'routeBounds = [[S, W], [N, E]]',
  bb[0][0] === Math.min(...lats) && bb[0][1] === Math.min(...lons) && bb[1][0] === Math.max(...lats) && bb[1][1] === Math.max(...lons)
);
check('routeBounds of an empty line is null', routeBounds([]) === null);

// --- 8. the stored entry (ADR-008) ------------------------------------------
const good = {
  version: ARBEITSWEG_VERSION,
  start: { label: 'Marktplatz', center: MARKT },
  ziel: { label: 'Durlach', center: ziel },
  modus: 'rad',
  route: { coordinates: routeCoords, quelle: 'osrm' },
};
const parsed = parseArbeitsweg(good);
check('a valid entry parses', parsed !== null && parsed.modus === 'rad' && parsed.route.coordinates.length === route.length);
check(
  'the parsed entry holds exactly version, start, ziel, modus, route (no timestamp, E8)',
  parsed && Object.keys(parsed).sort().join() === 'modus,route,start,version,ziel'
);
check('extra fields are dropped, not kept', parseArbeitsweg({ ...good, gespeichert_am: '2026-12-22' })?.gespeichert_am === undefined);
// A-23/E8: a tapped point is marked, and nothing else changes for old entries.
check('an entry without a point parses exactly as saved', JSON.stringify(parseArbeitsweg(good)) === JSON.stringify(good));
const withPoint = { ...good, start: { label: 'Südstadt', center: MARKT, punkt: true } };
check(
  'a tapped point survives the round trip',
  JSON.stringify(parseArbeitsweg(JSON.parse(JSON.stringify(withPoint)))) === JSON.stringify(withPoint)
);
check(
  'a point without a district name is valid',
  parseArbeitsweg({ ...good, start: { label: '', center: MARKT, punkt: true } })?.start.punkt === true
);
for (const punkt of [false, 1, 'true', null, {}]) {
  const start = parseArbeitsweg({ ...good, start: { ...good.start, punkt } })?.start;
  check(`punkt: ${JSON.stringify(punkt)} is dropped, the entry stays`, Boolean(start) && !('punkt' in start));
}
const bad = {
  'unknown version': { ...good, version: 2 },
  'no version': { ...good, version: undefined },
  'ÖPNV profile': { ...good, modus: 'oepnv' },
  'start without centre': { ...good, start: { label: 'x' } },
  'label not a string': { ...good, ziel: { label: 5, center: ziel } },
  'centre out of range': { ...good, start: { label: 'x', center: [91, 8] } },
  'unknown source': { ...good, route: { coordinates: routeCoords, quelle: 'google' } },
  'one vertex': { ...good, route: { coordinates: [routeCoords[0]], quelle: 'osrm' } },
  'a broken vertex': { ...good, route: { coordinates: [routeCoords[0], ['x', 1], routeCoords[2]], quelle: 'osrm' } },
};
for (const [name, value] of Object.entries(bad)) check(`rejected: ${name}`, parseArbeitsweg(value) === null);
for (const v of [null, undefined, 'text', 42, []]) check(`rejected: ${JSON.stringify(v)}`, parseArbeitsweg(v) === null);
check(
  'makeArbeitsweg builds a parseable entry (straight-line source)',
  makeArbeitsweg({ start: good.start, ziel: good.ziel, modus: 'fuss', coordinates: line, quelle: 'luftlinie' })?.route.quelle === 'luftlinie'
);

// --- 9. src/lib stays DOM-, network- and dependency-free (CLAUDE.md) --------
const src = read('src/lib/route.js').replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
for (const [name, re] of [
  ['document', /\bdocument\b/],
  ['window', /\bwindow\b/],
  ['fetch', /\bfetch\s*\(/],
  ['localStorage', /localStorage/],
  ['XMLHttpRequest', /XMLHttpRequest/],
  ['navigator', /\bnavigator\b/],
  ['an import', /^\s*import\b/m],
  ['a URL', /https?:\/\//],
]) {
  check(`src/lib/route.js uses no ${name}`, !re.test(src));
}

finish('All route tests passed.');
