// Testscript für die Dedup- und Flächenlogik in build-data.mjs (Anforderung A-7).
// Ausführen: node scripts/test-build-data.mjs (Exit 0 = ok, 1 = Fehler)
//
// Der WFS-Abruf selbst ist hier nicht testbar (Egress, siehe CLAUDE.md) — und
// muss es auch nicht sein. Geprüft wird die reine Aufbereitung: dass Punkt und
// Polygon eines Vorgangs zu EINEM Feature zusammenfallen, dass dabei die
// Polygon-Geometrie als properties.area erhalten bleibt statt verworfen zu
// werden, und dass die Randfälle aus A-7 (nur Punkt, nur Polygon, mehrere
// Flächen, Linien statt Flächen, kaputte Koordinaten) sich wie beschrieben
// verhalten.
//
// Die Mengenverhältnisse dahinter stammen aus der einmaligen WFS-Inspektion
// (2026-07-28, 444 Karlsruher Features): 159 Vorgänge mit genau einer Fläche,
// 24 mit zwei bis sechs, und ein Fünftel aller Flächen sind Linien
// (LineString/MultiLineString) statt Polygone.

import { readFileSync } from 'node:fs';
import { buildFeature, buildArea, dedupeFeatures, prependChangelogText } from './build-data.mjs';
import { check, finish } from './check.mjs';

// Rohe WFS-Properties, wie sie der echte Dienst liefert (Feldnamen NICHT
// geraten — siehe CLAUDE.md).
const props = (o = {}) => ({
  vorgangsnummer: 'V-1',
  id: 'baustellen_aktuell.1',
  gemeinde: 'Karlsruhe',
  art: 'Straßenbau',
  lage: 'Teststraße 1',
  vorgangszeitraum_von: '2026-07-01',
  vorgangszeitraum_bis: '2026-07-20',
  verursacher: 'TBA',
  sperrung: 'mit Verkehrsbehinderung',
  zusatzinfo: '',
  ...o,
});

// UTM32-Koordinaten (EPSG:25832) rund um den Marktplatz.
const PUNKT = { type: 'Point', coordinates: [456447.518, 5428668.258] };
const RING = [
  [456400, 5428600],
  [456500, 5428600],
  [456500, 5428700],
  [456400, 5428700],
  [456400, 5428600],
];
const POLYGON = { type: 'Polygon', coordinates: [RING] };
const RING2 = [
  [461400, 5427500],
  [461500, 5427500],
  [461500, 5427600],
  [461400, 5427500],
];
const POLYGON2 = { type: 'Polygon', coordinates: [RING2] };

const feat = (geometry, o) => ({ type: 'Feature', properties: props(o), geometry });

// --- Deduplizierung: ein Vorgang, zwei Geometrien ---------------------------

// Reihenfolge Punkt-zuerst und Polygon-zuerst müssen dasselbe Ergebnis liefern:
// die WFS-Reihenfolge ist nicht garantiert.
for (const [name, features] of [
  ['Punkt zuerst', [feat(PUNKT), feat(POLYGON, { id: 'baustellen_aktuell.2' })]],
  ['Polygon zuerst', [feat(POLYGON, { id: 'baustellen_aktuell.2' }), feat(PUNKT)]],
]) {
  const byKey = dedupeFeatures(features);
  check(`${name}: ein Vorgang statt zwei`, byKey.size === 1);
  const entry = [...byKey.values()][0];
  check(`${name}: Punkt bleibt Marker-Geometrie`, entry.feature.geometry.type === 'Point');
  check(`${name}: Polygon als Fläche behalten`, entry.areas.length === 1);
}

// Der Dedup-Schlüssel ist die Vorgangsnummer, nicht die per-Geometrie-id —
// sonst verdoppelt sich der komplette Datensatz (CLAUDE.md).
const zweiVorgaenge = dedupeFeatures([
  feat(PUNKT, { vorgangsnummer: 'V-1' }),
  feat(POLYGON, { vorgangsnummer: 'V-1', id: 'x' }),
  feat(PUNKT, { vorgangsnummer: 'V-2', id: 'y' }),
]);
check('Dedup nach vorgangsnummer, nicht nach id', zweiVorgaenge.size === 2);

// E8 (revidiert nach der WFS-Inspektion): mehrere Nicht-Punkt-Geometrien je
// Vorgang werden ZUSAMMENGEFASST, nicht auf die erste reduziert. 24 der 183
// Vorgänge sind echt mehrteilig — bei „erste gewinnt" fehlten dort Teile der
// Sperrung, und eine unvollständige Fläche wirkt trotzdem verbindlich.
const mehrere = dedupeFeatures([
  feat(PUNKT),
  feat(POLYGON, { id: 'a' }),
  feat(POLYGON2, { id: 'b' }),
]);
check('E8: alle Nicht-Punkt-Geometrien werden behalten', [...mehrere.values()][0].areas.length === 2);

// #40: the WFS order changes between runs. A case with several points and
// shapes must give the same marker and the same area in any order, or every
// run reports it as changed and its marker jumps between its points.
{
  const PUNKT2 = { type: 'Point', coordinates: [461450.0, 5427550.0] };
  const teile = [feat(PUNKT), feat(PUNKT2, { id: 'p2' }), feat(POLYGON, { id: 'a' }), feat(POLYGON2, { id: 'b' })];
  const bau = (liste) => {
    const { feature, areas } = [...dedupeFeatures(liste).values()][0];
    return JSON.stringify(buildFeature(feature.properties, feature.geometry, areas));
  };
  const vorwaerts = bau(teile);
  check('#40: umgekehrte WFS-Reihenfolge ergibt dasselbe Feature', bau([...teile].reverse()) === vorwaerts);
  check('#40: gemischte WFS-Reihenfolge ergibt dasselbe Feature', bau([teile[2], teile[1], teile[3], teile[0]]) === vorwaerts);
}

// Nur Punkt -> keine Fläche. Nur Polygon -> Fläche UND abgeleiteter Marker.
const nurPunkt = [...dedupeFeatures([feat(PUNKT)]).values()][0];
check('nur Punkt: keine Fläche', nurPunkt.areas.length === 0);
const nurPolygon = [...dedupeFeatures([feat(POLYGON)]).values()][0];
check('nur Polygon: Fläche vorhanden', nurPolygon.areas.length === 1);

// Ein Feature ohne Geometrie darf den Dedup nicht zum Absturz bringen.
let ohneGeometrieOk = true;
try {
  dedupeFeatures([feat(null), feat(PUNKT)]);
} catch {
  ohneGeometrieOk = false;
}
check('Feature ohne Geometrie stürzt nicht ab', ohneGeometrieOk);

// --- properties.area im gebauten Feature ------------------------------------

const mitFlaeche = buildFeature(props(), PUNKT, [POLYGON]);
check('area gesetzt, wenn zweite Geometrie da ist', mitFlaeche.properties.area?.type === 'Polygon');
check('area ist in WGS84 umgerechnet', mitFlaeche.properties.area.coordinates[0][0][0] === 8.403798);
check(
  'area auf 6 Nachkommastellen gerundet wie die Punkt-Koordinaten',
  mitFlaeche.properties.area.coordinates[0].every(
    ([lon, lat]) => lon === Math.round(lon * 1e6) / 1e6 && lat === Math.round(lat * 1e6) / 1e6
  )
);
check('geometry bleibt der Marker-Punkt (E1)', mitFlaeche.geometry.type === 'Point');
check('Ring bleibt geschlossen', mitFlaeche.properties.area.coordinates[0].length === RING.length);

// #65: the feature id is the vorgangsnummer, not the per-geometry WFS id —
// the diff keys on it, so swapping the two would report every site as
// removed and added in the next run.
check('id ist die vorgangsnummer (V-1), nicht die Geometrie-id', mitFlaeche.properties.id === 'V-1');

for (const [name, leer] of [
  ['leeres Array', []],
  ['null', null],
]) {
  const ohneFlaeche = buildFeature(props(), PUNKT, leer);
  check(`area null bei ${name}`, ohneFlaeche.properties.area === null);
  check(`area ist auch bei ${name} als Feld vorhanden`, 'area' in ohneFlaeche.properties);
}

// Ein Vorgang, der nur als Polygon geliefert wird: Marker aus dem Mittelwert
// (bisheriges Verhalten) UND dieselbe Geometrie als Fläche.
const nurPolygonFeature = buildFeature(props(), POLYGON, [POLYGON]);
check(
  'nur Polygon: Marker abgeleitet und Fläche gesetzt',
  nurPolygonFeature.geometry.type === 'Point' && nurPolygonFeature.properties.area?.type === 'Polygon'
);

// --- Datumsnormalisierung (toIso über buildFeature) ---------------------------
// toIso() muss den Kalendertag aus parseDate() unverändert übernehmen,
// unabhängig von der Zeitzone des Läufers. toISOString() täte das nicht:
// parseDate() liefert lokale Mitternacht, und östlich von UTC serialisiert
// toISOString() daraus den VORTAG. Der Action-Läufer (UTC) sieht den
// Unterschied nie — ein lokaler Build in Europa schon.

const datum = buildFeature(
  props({ vorgangszeitraum_von: '07.08.2026', vorgangszeitraum_bis: '2026-08-20' }),
  PUNKT,
  []
);
check('toIso: dd.mm.yyyy behält den Kalendertag (zeitzonenfest)', datum.properties.von === '2026-08-07');
check('toIso: ISO-Datum behält den Kalendertag', datum.properties.bis === '2026-08-20');

// The raw format of the WFS (read on 2026-12-24, #87): both dates are UTC instants
// of Karlsruhe days, a start at 00:00:00 and an end at 23:59:59 local time. The
// day must come out the same on a runner in any zone, so the zone is switched
// here: CI runs in Europe/Berlin, where the old code was right by accident.
const runnerZone = process.env.TZ;
for (const zone of ['UTC', 'Europe/Berlin', 'America/New_York', 'Asia/Tokyo']) {
  process.env.TZ = zone;
  for (const [what, rawVon, rawBis, von, bis] of [
    ['summer', '2026-07-19T22:00:00Z', '2026-07-20T21:59:59Z', '2026-07-20', '2026-07-20'],
    ['winter', '2026-12-23T23:00:00Z', '2027-01-10T22:59:59Z', '2026-12-24', '2027-01-10'],
    ['start in summer, end in winter', '2026-09-27T22:00:00Z', '2027-01-21T22:59:59Z', '2026-09-28', '2027-01-21'],
    ['day the clocks go back', '2026-10-24T22:00:00Z', '2026-10-25T22:59:59Z', '2026-10-25', '2026-10-25'],
    ['day the clocks go forward', '2027-03-27T23:00:00Z', '2027-03-28T21:59:59Z', '2027-03-28', '2027-03-28'],
  ]) {
    const p = buildFeature(props({ vorgangszeitraum_von: rawVon, vorgangszeitraum_bis: rawBis }), PUNKT, []).properties;
    check(`raw WFS dates, runner in ${zone}, ${what}`, p.von === von && p.bis === bis, `${p.von} – ${p.bis}`);
  }
}
if (runnerZone === undefined) delete process.env.TZ;
else process.env.TZ = runnerZone;

// The committed snapshot must hold corrected starts too. Work starts on Mondays:
// in all 365 snapshots up to 2026-12-24 the uncorrected starts fell on a Sunday
// more than twice as often as on a Monday. A snapshot from before #87 that slips
// back in (a rebase, a restored file) fails here instead of flooding "Neu".
{
  const { features } = JSON.parse(readFileSync(new URL('../data/baustellen.geojson', import.meta.url), 'utf8'));
  const startsOn = (day) => features.filter((f) => new Date(f.properties.von).getUTCDay() === day).length;
  check('committed snapshot: more sites start on a Monday than on a Sunday', startsOn(1) > startsOn(0), `${startsOn(1)} Mo, ${startsOn(0)} So`);
}

// --- buildArea() im Detail --------------------------------------------------

check('buildArea: Punkt ergibt keine Fläche', buildArea([PUNKT]) === null);
check('buildArea: leeres Array ergibt keine Fläche', buildArea([]) === null);
check('buildArea: null ergibt keine Fläche', buildArea(null) === null);
check('buildArea: Liste aus null ergibt keine Fläche', buildArea([null, undefined]) === null);
check('buildArea: leere Koordinaten ergeben keine Fläche', buildArea([{ type: 'Polygon', coordinates: [] }]) === null);
check(
  'buildArea: kaputte Koordinaten stürzen nicht ab',
  buildArea([{ type: 'Polygon', coordinates: [[]] }]) === null
);
check(
  'buildArea: MultiPolygon bleibt MultiPolygon',
  buildArea([{ type: 'MultiPolygon', coordinates: [[RING], [RING2]] }])?.coordinates.length === 2
);
check(
  'buildArea: LineString bleibt LineString (ein Fünftel der echten Flächen)',
  buildArea([{ type: 'LineString', coordinates: RING }])?.type === 'LineString'
);
check(
  'buildArea: eine einzelne Fläche wird NICHT in Multi* verpackt',
  buildArea([POLYGON])?.type === 'Polygon'
);

// Zusammenfassen mehrerer Flächen (E8 revidiert).
const zweiPolygone = buildArea([POLYGON, POLYGON2]);
check('buildArea: zwei Polygone -> MultiPolygon', zweiPolygone.type === 'MultiPolygon');
check('buildArea: beide Polygone sind enthalten', zweiPolygone.coordinates.length === 2);
check(
  'buildArea: kein Teil geht beim Zusammenfassen verloren',
  zweiPolygone.coordinates[0][0].length === RING.length &&
    zweiPolygone.coordinates[1][0].length === RING2.length
);
const polyPlusMulti = buildArea([POLYGON, { type: 'MultiPolygon', coordinates: [[RING2], [RING]] }]);
check(
  'buildArea: Polygon + MultiPolygon werden flach zusammengeführt',
  polyPlusMulti.type === 'MultiPolygon' && polyPlusMulti.coordinates.length === 3
);
const zweiLinien = buildArea([
  { type: 'LineString', coordinates: RING },
  { type: 'MultiLineString', coordinates: [RING2, RING] },
]);
check(
  'buildArea: Linien -> MultiLineString mit allen Teilen',
  zweiLinien.type === 'MultiLineString' && zweiLinien.coordinates.length === 3
);
const gemischt = buildArea([POLYGON, { type: 'LineString', coordinates: RING2 }]);
check('buildArea: Polygon + Linie -> GeometryCollection', gemischt.type === 'GeometryCollection');
check(
  'buildArea: GeometryCollection behält beide Typen',
  gemischt.geometries.map((g) => g.type).join(',') === 'Polygon,LineString'
);
check(
  'buildArea: eine kaputte Geometrie kippt die anderen nicht',
  buildArea([{ type: 'Polygon', coordinates: [[]] }, POLYGON])?.type === 'Polygon'
);

// CRS-Autoerkennung: liefert die Quelle wider Erwarten schon WGS84, darf die
// Fläche NICHT ein zweites Mal transformiert werden (looksLikeUtm32, CLAUDE.md).
const schonWgs84 = buildArea([
  {
    type: 'Polygon',
    coordinates: [[[8.4038, 49.0088], [8.4052, 49.0088], [8.4052, 49.0097], [8.4038, 49.0088]]],
  },
]);
check(
  'buildArea: bereits WGS84 bleibt unverändert',
  schonWgs84.coordinates[0][0][0] === 8.4038 && schonWgs84.coordinates[0][0][1] === 49.0088
);

// --- CHANGELOG.md (#48) ------------------------------------------------------
// Three runs must leave one header with its intro sentence and three entries,
// newest first. The old cut kept the intro and added it again on every run.
{
  const INTRO = 'Automatisch von der Daten-Action gepflegt.';
  const count = (text, s) => text.split(s).length - 1;
  let md = '';
  for (const n of [1, 2, 3]) md = prependChangelogText(md, `## Lauf ${n}\n\n- Eintrag ${n}`);
  check('#48: nach drei Läufen genau ein Vorspann', count(md, INTRO) === 1 && count(md, '# Änderungsprotokoll') === 1);
  check('#48: alle drei Einträge, neueste zuerst', /## Lauf 3[\s\S]*## Lauf 2[\s\S]*## Lauf 1/.test(md));
  const ohneKopf = prependChangelogText('## Alt\n\n- alt\n', '## Neu\n\n- neu');
  check('#48: eine Datei ohne Kopf verliert keinen Eintrag', ohneKopf.includes('## Alt') && ohneKopf.includes('## Neu'));
  const committed = readFileSync(new URL('../data/CHANGELOG.md', import.meta.url), 'utf8');
  check('#48: data/CHANGELOG.md trägt den Vorspann genau einmal', count(committed, INTRO) === 1);
}

finish('Alle Build-Data-Tests bestanden.');
