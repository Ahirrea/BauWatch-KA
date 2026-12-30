// Testscript für classify.js — art-Klartext, Sperrgrad-Ampel, Verkehrsmittel.
// Ausführen: node scripts/test-classify.mjs (Exit 0 = ok, 1 = Fehler)

import { readFileSync } from 'node:fs';
import { classifyArt, classifySperrgrad, classifyVerkehrsmittel, siteModes } from '../src/lib/classify.js';
import { check, finish } from './check.mjs';

// --- classifyArt: reale Kategorien werden als Klartext übernommen ---
for (const v of [
  'Straßenbau', 'Strom bzw. TK-Versorgung', 'Fernwärmeversorgung',
  'Bauliche Sondernutzung', 'Stützwand', 'Kraneinsatz', 'Abbruch/Rückbau',
]) {
  const r = classifyArt(v);
  check(`art "${v}" -> known & unverändert`, r.known === true && r.label === v);
}
// Kryptischer Code -> Fallback, sichtbar
const k = classifyArt('K12');
check('art "K12" -> Fallback, known=false', k.known === false && k.label === 'Baustelle (K12)');
// Leerwert
check('art "" -> Baustelle', classifyArt('').label === 'Baustelle');

// --- classifySperrgrad ---
check('Vollsperrung -> voll', classifySperrgrad('Vollsperrung der Fahrbahn').level === 'voll');
check('halbseitig gesperrt -> teil', classifySperrgrad('Gehweg halbseitig gesperrt').level === 'teil');
check('bloßes "gesperrt" nicht automatisch voll', classifySperrgrad('Radweg gesperrt').level !== 'voll');
check('neutraler Text -> gering', classifySperrgrad('Bauliche Sondernutzung').level === 'gering');
// Amtliche `sperrung`-Feldwerte (real vorkommend) -> konsistente Ampel
check('sperrung "mit Verkehrsbehinderung" -> teil', classifySperrgrad('mit Verkehrsbehinderung').level === 'teil');
check('sperrung "mit Vollsperrung" -> voll', classifySperrgrad('mit Vollsperrung').level === 'voll');
check('sperrung "mit Sperrung in eine Fahrtrichtung" -> teil', classifySperrgrad('mit Sperrung in eine Fahrtrichtung').level === 'teil');
check('sperrung "keine Verkehrsbehinderung" -> gering', classifySperrgrad('keine Verkehrsbehinderung').level === 'gering');
check('sperrung "ohne Verkehrsbehinderung" -> gering', classifySperrgrad('ohne Verkehrsbehinderung').level === 'gering');

// --- classifyVerkehrsmittel ---
check('Gehweg -> fuss', classifyVerkehrsmittel('Gehweg gesperrt').fuss === true);
check('Bus -> oepnv', classifyVerkehrsmittel('Buslinie umgeleitet').oepnv === true);
for (const t of ['Ersatzbusse fahren', 'Linienbus hält nicht', 'Bushaltestelle verlegt', 'Busumleitung', 'Bus-Umleitung']) {
  check(`"${t}" -> oepnv`, classifyVerkehrsmittel(t).oepnv === true);
}
// #45: real titles from the snapshot. A street that merely starts with "Bus"
// is no bus; with no other hint the Auto fallback applies.
for (const t of ['Busenbacher Str. 13', 'Silcherstraße, Rabenweg, Buschwiesenweg']) {
  const r = classifyVerkehrsmittel(t);
  check(`"${t}" -> kein oepnv, Auto-Fallback`, r.oepnv === false && r.auto === true);
}
check('Fahrbahn -> auto', classifyVerkehrsmittel('Fahrbahn verengt').auto === true);
check('kein Hinweis -> Auto-Fallback', classifyVerkehrsmittel('Bauliche Sondernutzung').auto === true);

// --- Walking and cycling, as the city writes about them (A-26/E3) ---
{
  const phrases = JSON.parse(readFileSync(new URL('./fixtures/mode-phrases.json', import.meta.url), 'utf8'));
  const EXPECTED = {
    both: ['fuss,rad', ''],
    foot: ['fuss', ''],
    bike: ['rad', ''],
    bothFree: ['', 'fuss,rad'],
    bikeFree: ['', 'rad'],
    onlyFootFree: ['rad', 'fuss'],
  };
  for (const [group, expected] of Object.entries(EXPECTED)) {
    const wrong = phrases[group].filter((p) => {
      const r = classifyVerkehrsmittel(p);
      const named = ['fuss', 'rad'].filter((m) => r[m]).join();
      return named !== expected[0] || r.free.join() !== expected[1];
    });
    check(`all ${phrases[group].length} phrases of "${group}" are read right`, phrases[group].length > 0 && wrong.length === 0, wrong.join(' | '));
  }
}
for (const [text, fuss, rad, free] of [
  // One phrase, in spite of the comma and the full stop inside it.
  ['Fuß- u. Radverkehr Ständehausstraße gesperrt', true, true, ''],
  ['Fuß- u. Radverkehr frei', false, false, 'fuss,rad'],
  // "frei" belongs to its own clause only.
  ['Geh- und Radweg gesperrt, Zufahrt Tankstelle frei', true, true, ''],
  ['Radverkehr frei, Gehweg gesperrt', true, false, 'rad'],
  // Affected in one clause, free in another: affected.
  ['Radweg gesperrt, Radverkehr in Gegenrichtung frei', false, true, ''],
  // Words that only look like it.
  ['Konrad-Adenauer-Ring, Gehrnstraße, Wanderbaustellen', false, false, ''],
]) {
  const r = classifyVerkehrsmittel(text);
  check(`"${text}"`, r.fuss === fuss && r.rad === rad && r.free.join() === free, JSON.stringify(r));
}
check('"alle Verkehrsteilnehmer" gesperrt -> auch Auto', classifyVerkehrsmittel('Gleisüberfahrt für alle Verkehrsteilnehmer gesperrt').auto === true);
// Track work names only ÖPNV, but a closed street is closed for cars.
check('Gleisbau, Teilsperrung -> kein Auto', siteModes({ art: 'Gleisbau', titel: 'Testweg', ampel: 'teil' }).verkehrsmittel.auto === false);
check('Gleisbau, Vollsperrung -> Auto', siteModes({ art: 'Gleisbau', titel: 'Testweg', ampel: 'voll' }).verkehrsmittel.auto === true);
check('nothing free -> no modesFree property', !('modesFree' in siteModes({ art: 'Gleisbau', titel: 'Testweg', info: null, ampel: 'voll' })));
check('modesFree names what is free', siteModes({ titel: 'Zirkel', info: 'Fuß- und Radverkehr frei', ampel: 'voll' }).modesFree?.join() === 'fuss,rad');

finish('Alle Classify-Tests bestanden.');
