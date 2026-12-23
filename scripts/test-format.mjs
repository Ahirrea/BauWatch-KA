// Testscript für format.js — Datums-Parsing und Anzeige-Aufbereitung.
// Ausführen: node scripts/test-format.mjs (Exit 0 = ok, 1 = Fehler)
//
// Anlass (2026-08-07): parseDate() hat ISO-Datumsangaben (yyyy-mm-dd) als
// UTC-Mitternacht geparst — der Spec-Sonderfall von new Date(string) für
// reine Datumsangaben —, deutsche (dd.mm.yyyy) dagegen als LOKALE
// Mitternacht. Westlich von UTC rutscht der Kalendertag eines ISO-Datums
// damit auf den Vortag (formatDate, daysBetween, „endet heute", Zeitraum-
// filter); östlich von UTC unterscheiden sich nur die Uhrzeiten. Die
// Konsistenz-Invariante unten vergleicht die beiden Formate direkt: sie ist
// in jeder Zeitzone außer UTC verletzbar — auf UTC selbst fallen lokale und
// UTC-Mitternacht zusammen, ein CI-Läufer auf UTC kann den Fehler also
// prinzipiell nicht sehen, ein Rechner in Europa schon.

import { parseDate, formatDate, daysBetween, restdauer, formatRange, stripHtml, placeLabel } from '../src/lib/format.js';
import { check, finish } from './check.mjs';

// --- parseDate: Formate und Konsistenz ---------------------------------------

const iso = parseDate('2026-08-07');
const de = parseDate('07.08.2026');
check(
  'ISO- und dd.mm.yyyy-Schreibweise desselben Tages ergeben denselben Zeitpunkt',
  iso?.getTime() === de?.getTime(),
  `ISO=${iso?.toString()} vs de=${de?.toString()}`
);
check(
  'ISO-Datum wird als lokale Mitternacht geparst',
  iso?.getFullYear() === 2026 && iso?.getMonth() === 7 && iso?.getDate() === 7 &&
    iso?.getHours() === 0 && iso?.getMinutes() === 0,
  iso?.toString()
);
check('zweistelliges Jahr wird als 20xx gelesen', parseDate('07.08.26')?.getTime() === de?.getTime());

// ISO MIT Uhrzeit ist kein reines Datum und bleibt beim normalen Parser —
// ohne Offset-Angabe ist das per Spec ohnehin lokale Zeit.
const mitZeit = parseDate('2026-08-07T12:30:00');
check('ISO mit Uhrzeit bleibt gültig und am selben Tag', mitZeit?.getDate() === 7 && mitZeit?.getHours() === 12);

check('null ergibt null', parseDate(null) === null);
check('leerer String ergibt null', parseDate('') === null);
check('Unfug ergibt null', parseDate('kein Datum') === null);
const durchgereicht = new Date(2026, 7, 7);
check('Date-Objekt wird durchgereicht', parseDate(durchgereicht) === durchgereicht);
check('Zahl (Epoch-ms) wird akzeptiert', parseDate(durchgereicht.getTime())?.getTime() === durchgereicht.getTime());

// --- formatDate / formatRange: Round-Trip ------------------------------------

check('formatDate(ISO) trifft den Kalendertag', formatDate('2026-08-07') === '07.08.2026', formatDate('2026-08-07'));
check('formatDate(dd.mm.yyyy) ist stabil', formatDate('07.08.2026') === '07.08.2026');
check('formatRange aus zwei ISO-Daten', formatRange('2026-08-07', '2026-08-09') === '07.08.2026 – 09.08.2026');

// --- daysBetween / restdauer: Grenzen mit ISO-Eingaben ------------------------
// Dieselben Grenzfälle wie in test-stats.mjs, nur dass das Enddatum hier als
// ISO-String hereinkommt — so, wie es im committeten Snapshot steht.

const NOW = new Date(2026, 7, 7); // 07.08.2026, lokale Mitternacht

check('daysBetween: selber Tag = 0', daysBetween(NOW, parseDate('2026-08-07')) === 0);
check('daysBetween: morgen = 1', daysBetween(NOW, parseDate('2026-08-08')) === 1);
check('daysBetween: gestern = -1', daysBetween(NOW, parseDate('2026-08-06')) === -1);

check('restdauer: ISO-Enddatum heute -> „endet heute"', restdauer('2026-08-07', NOW).days === 0);
check('restdauer: ISO-Enddatum gestern -> abgelaufen', restdauer('2026-08-06', NOW).expired === true);
check('restdauer: ISO-Enddatum morgen -> 1 Tag', restdauer('2026-08-08', NOW).days === 1);

// --- stripHtml: numeric entities (#56) ---------------------------------------
// An out-of-range entity made String.fromCodePoint throw, and build-data.mjs
// exited 1 on every run until the city fixed its text.

function safeStrip(input) {
  try {
    return { value: stripHtml(input) };
  } catch (e) {
    return { error: e };
  }
}
for (const [name, input, expected] of [
  ['decimal entity above 0x10FFFF stays as written', 'a &#12345678; b', 'a &#12345678; b'],
  ['hex entity above 0x10FFFF stays as written', 'a &#x110000; b', 'a &#x110000; b'],
  ['huge hex entity stays as written', 'a &#xFFFFFFFFFF; b', 'a &#xFFFFFFFFFF; b'],
  ['surrogate entity stays as written', 'a &#55296; b', 'a &#55296; b'],
  ['NUL entity stays as written', 'a &#0; b', 'a &#0; b'],
  ['valid decimal entity is decoded', 'Stra&#223;e', 'Straße'],
  ['valid hex entity is decoded', 'Stra&#xDF;e &#XE4;', 'Straße ä'],
  ['largest code point is decoded', '&#x10FFFF;', String.fromCodePoint(0x10ffff)],
  ['astral decimal entity is decoded', '&#128679;', '🚧'],
]) {
  const r = safeStrip(input);
  check(
    `stripHtml: ${name}`,
    !r.error && r.value === expected,
    r.error ? `threw ${r.error.name}: ${r.error.message}` : JSON.stringify(r.value)
  );
}

// --- placeLabel: what a Nominatim hit is called (#82) ------------------------
// Answers as Nominatim gave them on 2026-12-23, cut to the fields that count.

for (const [query, name, display_name, house_number, road, expected] of [
  ['Kaiserstraße 100', '', '100, Kaiserstraße, Innenstadt-West, Karlsruhe', '100', 'Kaiserstraße', 'Kaiserstraße 100'],
  // An address with a shop or an office in it is still the address asked for.
  ['Kaiserstraße 217', 'Postgalerie', 'Postgalerie, 217, Kaiserstraße, Karlsruhe', '217', 'Kaiserstraße', 'Kaiserstraße 217'],
  ['kaiserallee 12 E', 'Volkshochschule Karlsruhe', 'Volkshochschule Karlsruhe, 12e, Kaiserallee, Karlsruhe', '12e', 'Kaiserallee', 'Kaiserallee 12e'],
  ['Erbprinzenstraße 4-12', 'Südstern', 'Südstern, 4-12, Erbprinzenstraße, Karlsruhe', '4-12', 'Erbprinzenstraße', 'Erbprinzenstraße 4-12'],
  // Asked for by name: the name stays, whatever its address.
  ['Rathaus', 'Rathaus', 'Rathaus, 10, Karl-Friedrich-Straße, Karlsruhe', '10', 'Karl-Friedrich-Straße', 'Rathaus'],
  ['Rathaus 76133', 'Rathaus', 'Rathaus, 10, Karl-Friedrich-Straße, Karlsruhe', '10', 'Karl-Friedrich-Straße', 'Rathaus'],
  // No house number in the answer.
  ['Kaiserstraße', 'Kaiserstraße', 'Kaiserstraße, Innenstadt-West, Karlsruhe', undefined, 'Kaiserstraße', 'Kaiserstraße'],
  ['Pforzheimer Straße 5a', 'Pforzheimer Straße', 'Pforzheimer Straße, Durlach, Karlsruhe', undefined, 'Pforzheimer Straße', 'Pforzheimer Straße'],
  ['Durlach', 'Durlach', 'Durlach, Karlsruhe', undefined, undefined, 'Durlach'],
  ['76133', '76133', '76133, Innenstadt-West, Karlsruhe', undefined, undefined, '76133'],
  // Invented: a house that belongs to no street.
  ['Lindenplatz 3', '', '3, Lindenplatz, Karlsruhe', '3', undefined, 'Lindenplatz 3'],
]) {
  const label = placeLabel({ name, display_name, address: { house_number, road } }, query);
  check(`placeLabel: "${query}" → "${expected}"`, label === expected, label);
}
check('placeLabel: an answer without name and address still has a label', placeLabel({ display_name: 'Marktplatz, Karlsruhe' }, 'Markt') === 'Marktplatz');

// --- Reinheit: keine DOM-/npm-Abhängigkeit ----------------------------------
// (dieselbe harte Zusicherung wie für die übrigen src/lib/-Module)

const quelle = await import('node:fs').then(({ readFileSync }) =>
  readFileSync(new URL('../src/lib/format.js', import.meta.url), 'utf8')
);
check('format.js nutzt kein document/window', !/\b(document|window)\b/.test(quelle));
check(
  'format.js importiert höchstens relativ aus src/lib/',
  [...quelle.matchAll(/from\s+'([^']+)'/g)].every((m) => m[1].startsWith('./'))
);

finish('Alle Format-Tests bestanden.');
