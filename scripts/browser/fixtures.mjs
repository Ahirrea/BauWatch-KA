// fixtures.mjs — the data the browser tests run against (#78).
//
// Not the committed snapshot: that changes several times a day, and a test
// that needs "a full closure ending within 7 days" would turn red on a day
// without one. These sites are invented; dates are relative to today, so the
// set reads the same on every day. One separate test loads the committed
// snapshot as it is.
//
// The shapes are rotated on purpose — no real shape is an axis-aligned
// rectangle (CLAUDE.md) — and cover all three kinds buildArea() produces:
// polygon, line, and a GeometryCollection of both. One site has no area.

import { join } from 'node:path';
import { GENERIC_CHANGE_NOTE } from '../../src/lib/changelog.js';
import { berlinDate } from '../../src/lib/stats.js';
import { ROOT } from '../client-modules.mjs';
import { assignDistrict, loadDistrictsFile } from '../districts.mjs';
import { historyEntry } from '../history.mjs';

const DAY = 86_400_000;
const isoDay = (offset) => {
  const noon = new Date(`${berlinDate(new Date())}T12:00:00Z`);
  return new Date(noon.getTime() + offset * DAY).toISOString().slice(0, 10);
};

// A strip of about 90 × 15 m, turned by 25° — a lane, not a map square.
function strip([lon, lat], { length = 90, width = 15, turn = 25 } = {}) {
  const a = (turn * Math.PI) / 180;
  const at = (x, y) => [
    lon + (x * Math.cos(a) - y * Math.sin(a)) / 73_000,
    lat + (x * Math.sin(a) + y * Math.cos(a)) / 111_200,
  ];
  const [l, w] = [length / 2, width / 2];
  return [at(-l, -w), at(l, -w), at(l, w), at(-l, w), at(-l, -w)];
}
const SHAPES = {
  polygon: (p) => ({ type: 'Polygon', coordinates: [strip(p)] }),
  line: (p) => ({ type: 'LineString', coordinates: strip(p).slice(0, 2) }),
  both: (p) => ({ type: 'GeometryCollection', geometries: [SHAPES.polygon(p), SHAPES.line(p)] }),
};

export const XSS_TITLE = 'Hofweg <img src=x onerror="window.__xss=1"> & Söhne';

// id, title, [lat, lon], Sperrgrad, ends in n days, modes of transport, shape.
// The order is deliberately neither by distance nor along the test route.
const SITES = [
  ['F-001', 'Testweg Mitte West', [49.01, 8.396], 'voll', 3, ['fuss', 'rad'], 'polygon'],
  ['F-002', 'Testweg Mitte Süd', [49.008, 8.395], 'teil', 10, ['auto'], 'polygon'],
  ['F-003', 'Testallee Ost', [49.0094, 8.42], 'teil', 60, ['rad', 'auto'], 'line'],
  ['F-004', 'Testweg Südstadt', [48.997, 8.403], 'gering', 5, ['rad'], 'line'],
  ['F-005', 'Testweg Durlach', [48.999, 8.471], 'voll', 25, ['auto', 'oepnv'], 'polygon'],
  ['F-006', 'Testweg Mühlburg', [49.012, 8.356], 'teil', 40, ['rad', 'auto'], 'both'],
  ['F-007', 'Testweg Neureut', [49.045, 8.38], 'gering', 100, ['fuss'], null],
  ['F-008', 'Testweg Rüppurr', [48.978, 8.406], 'teil', 6, ['oepnv', 'auto'], 'line'],
  ['F-009', 'Testallee West', [49.01, 8.378], 'teil', 15, ['rad'], 'polygon'],
  ['F-010', XSS_TITLE, [49.006, 8.415], 'gering', 0, ['auto'], 'polygon'],
  ['F-011', 'Testweg Rintheim', [49.023, 8.435], 'voll', 200, ['rad', 'auto'], 'polygon'],
  ['F-012', 'Testweg Wolfartsweier', [48.975, 8.456], 'teil', 28, ['auto'], 'polygon'],
];

const AMPEL_LABEL = { voll: 'Vollsperrung', teil: 'Teilsperrung', gering: 'Geringe Behinderung' };

const districts = loadDistrictsFile(join(ROOT, 'data/districts.geojson'));

export const STAND = new Date(Date.now() - 2 * 3_600_000).toISOString();

export const SNAPSHOT = {
  type: 'FeatureCollection',
  stand: STAND,
  attribution: 'Testdaten',
  count: SITES.length,
  features: SITES.map(([id, titel, [lat, lon], ampel, endsIn, modes, shape]) => ({
    type: 'Feature',
    geometry: { type: 'Point', coordinates: [lon, lat] },
    properties: {
      id,
      titel,
      art: 'Straßenbau',
      artCode: 'Straßenbau',
      artKnown: true,
      info: 'Erfundene Baustelle für die Browser-Tests.',
      von: isoDay(-20),
      bis: isoDay(endsIn),
      verursacher: 'Testamt',
      ampel,
      ampelLabel: AMPEL_LABEL[ampel],
      verkehrsmittel: Object.fromEntries(['fuss', 'rad', 'auto', 'oepnv'].map((m) => [m, modes.includes(m)])),
      ...(shape ? { area: SHAPES[shape]([lon, lat]) } : {}),
      district: assignDistrict([lon, lat], districts),
    },
  })),
};

// The same sites with what the city usually leaves out (A-26). Full closures:
// F-001 (on the test route) and F-005 say nothing on foot or bicycle, F-011
// says nothing on walking only, F-007 nothing on cycling only. F-003 becomes one that calls both free, also on
// the route, and F-012 one that lets only walkers through.
const CLOSURES = {
  'F-001': [['auto']],
  'F-003': [['auto'], ['fuss', 'rad']],
  'F-005': [['auto', 'oepnv']],
  'F-007': [['fuss', 'auto']],
  'F-011': [['rad', 'auto']],
  'F-012': [['rad', 'auto'], ['fuss']],
};
export const CLOSURE_SNAPSHOT = structuredClone(SNAPSHOT);
for (const { properties: p } of CLOSURE_SNAPSHOT.features) {
  if (!CLOSURES[p.id]) continue;
  const [named, modesFree] = CLOSURES[p.id];
  p.ampel = 'voll';
  p.ampelLabel = AMPEL_LABEL.voll;
  for (const m of Object.keys(p.verkehrsmittel)) p.verkehrsmittel[m] = named.includes(m);
  if (modesFree) p.modesFree = modesFree;
}

export const site = (id) => {
  const f = SNAPSHOT.features.find((x) => x.properties.id === id);
  const [lon, lat] = f.geometry.coordinates;
  return { ...f.properties, latLon: [lat, lon] };
};

const entry = (id, more = {}) => ({ titel: site(id).titel, district: site(id).district, id, ...more });

export const CHANGELOG = [
  {
    stand: STAND,
    firstFill: false,
    hinzugefuegt: [entry('F-005')],
    entfernt: [{ titel: 'Testweg Vorbei', district: null, id: 'F-900' }],
    // The second one changed nothing a resident would care about (#28).
    geaendert: [entry('F-007', { changes: ['Ende: gestern → morgen'] }), entry('F-003', { changes: [GENERIC_CHANGE_NOTE] })],
  },
];

export const HISTORY = [3, 2, 1, 0].map((n) => ({ ...historyEntry(SNAPSHOT), date: isoDay(-n) }));

// The archive (A-24): `n` cases planned for `plan` days that ended `off` days after
// (or before) the announced day. All of them long over, the first entry apart: it
// marks the archive's first day, whose cases are not judged.
const over = (n, plan, off, key) =>
  Array.from({ length: n }, (_, i) => ({
    id: `C-${key}-${String(i).padStart(2, '0')}`,
    seen: isoDay(-120),
    von: isoDay(-120),
    bis0: isoDay(-121 + plan),
    bis: isoDay(-121 + plan + off),
    gone: isoDay(-120 + plan + off),
  }));
export const CASES = [
  { id: 'C-000', seen: isoDay(-130), von: isoDay(-900), bis0: isoDay(300), bis: isoDay(300), gone: null },
  ...over(36, 5, 0, 'week-kept'),
  ...over(4, 5, 10, 'week-later'),
  ...over(18, 20, 0, 'month-kept'),
  ...over(6, 20, 10, 'month-later'),
  ...over(6, 20, -4, 'month-earlier'),
  // Fewer than 30: no row of their own (A-24/E9).
  ...over(10, 60, 0, 'long-kept'),
];

// --- The outside world -----------------------------------------------------------

/**
 * What Nominatim would answer (with addressdetails), best first, by the first
 * word of the query. As in the live answers, a namesake in a neighbouring town
 * can come first, and a motorway exit carries the name of the town it leads to.
 */
export const PLACES = {
  Marktplatz: [
    { lat: 48.9672, lon: 8.306, name: 'Bürgerhaus', display_name: 'Bürgerhaus, 1, Marktplatz, Rheinstetten, Landkreis Karlsruhe', address: { house_number: '1', road: 'Marktplatz', town: 'Rheinstetten', county: 'Landkreis Karlsruhe' } },
    { lat: 49.0094, lon: 8.4044, name: 'Marktplatz', display_name: 'Marktplatz, Innenstadt-West, Karlsruhe', address: { city: 'Karlsruhe' } },
  ],
  Rheinstetten: [
    { lat: 48.9685, lon: 8.3097, name: 'Rheinstetten', display_name: 'Rheinstetten, Landkreis Karlsruhe', address: { town: 'Rheinstetten', county: 'Landkreis Karlsruhe' } },
  ],
  Ettlingen: [
    { lat: 48.9615, lon: 8.41, category: 'highway', type: 'motorway_junction', name: 'Ettlingen', display_name: 'Ettlingen, A 5, Rüppurr, Karlsruhe', address: { city: 'Karlsruhe' } },
  ],
  Startweg: [{ lat: 49.0093, lon: 8.37, name: '', display_name: '12, Startweg, Weststadt, Karlsruhe', address: { house_number: '12', road: 'Startweg', city: 'Karlsruhe' } }],
  Zielweg: [{ lat: 49.0093, lon: 8.435, name: 'Zielweg', display_name: 'Zielweg, Oststadt, Karlsruhe', address: { road: 'Zielweg', city: 'Karlsruhe' } }],
};

/** A route from Startweg to Zielweg, west to east, [lon, lat]. */
export const ROUTE = [
  [8.37, 49.0093],
  [8.385, 49.0097],
  [8.4044, 49.0094],
  [8.42, 49.0092],
  [8.435, 49.0093],
];

// Within 200 m of ROUTE and passable by bike, in travel order.
export const ON_ROUTE_BY_BIKE = ['F-009', 'F-001', 'F-003'];
