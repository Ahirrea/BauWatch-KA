// classify.js — fachliche Einordnung der Rohfelder in Klartext.
//
// Reine Funktionen, keine DOM-Abhängigkeit. Geteilt von Build-Skript und Client.
//
// Drei Aufgaben:
//   1. `art`-Verwaltungscode -> Klartext (mit Fallback für Unbekanntes).
//   2. Sperrgrad -> Ampel (rot = Vollsperrung, gelb = Teilsperrung,
//      grün = geringe Behinderung).
//   3. Betroffene Verkehrsmittel (Fuß / Rad / Auto / ÖPNV).
//
// Da der amtliche Datensatz keine sauber getrennten Felder für Sperrgrad und
// Verkehrsmittel garantiert, arbeiten (2) und (3) schlüsselwortbasiert über den
// kombinierten Klartext (art-Label + lage + zusatzinfo). Das ist robust gegenüber
// wechselnden Feldnamen und lässt sich leicht erweitern. Die art-Codes selbst
// werden als Klartext übernommen; unbekannte Codes bekommen einen
// generischen, aber ehrlichen Fallback (siehe Backlog #15).

// ---------------------------------------------------------------------------
// 1. art-Code -> Klartext
// ---------------------------------------------------------------------------
// Der amtliche Datensatz liefert im Feld `art` bereits lesbaren Klartext — kein
// kryptischer Code (Stand 2026-07: 15 Kategorien, u. a. „Strom bzw. TK-Versorgung",
// „Fernwärmeversorgung", „Bauliche Sondernutzung", „Gas bzw. Wasserversorgung",
// „Straßenbau", „Kanalbau", „Gleisbau", „Brückenbau", „Tunnelbau", „Stützwand",
// „Abbruch/Rückbau", „Haltestellenumbau mit Straßenumgestaltung", „Kraneinsatz",
// „Baugrunduntersuchung", „geänderte Verkehrsführung im Zuge von Baumaßnahmen").
// Such values are taken over unchanged. (The empty override table ART_MAP
// was removed in #75; a rewording would go back in here.)

// Unterscheidet echten Klartext (enthält Kleinbuchstaben, z. B. „Straßenbau",
// „Stützwand") von einem kryptischen Code (z. B. „K12", „STRB-3", „0815").
function looksReadable(s) {
  return s.length >= 3 && /[a-zäöüß]/.test(s);
}

/**
 * Übersetzt/normalisiert den art-Wert in Klartext.
 * @param {string} art Rohwert aus dem Datensatz
 * @returns {{code: string, label: string, known: boolean}}
 */
export function classifyArt(art) {
  const code = String(art ?? '').trim();
  if (!code) return { code: '', label: 'Baustelle', known: false };
  // Bereits lesbare Kategorie -> direkt übernehmen.
  if (looksReadable(code)) return { code, label: code, known: true };
  // Ehrlicher Fallback: kryptischen Code sichtbar lassen, damit er auffällt.
  return { code, label: `Baustelle (${code})`, known: false };
}

// ---------------------------------------------------------------------------
// 2. Sperrgrad -> Ampel
// ---------------------------------------------------------------------------
export const AMPEL = {
  VOLL: { level: 'voll', label: 'Vollsperrung' },
  TEIL: { level: 'teil', label: 'Teilsperrung' },
  GERING: { level: 'gering', label: 'Geringe Behinderung' },
};

// Explizit „ohne/keine Behinderung" -> muss VOR der Teilsperrung geprüft werden,
// damit „keine Verkehrsbehinderung" nicht fälschlich als Behinderung (teil) zählt.
const OHNE_RE = /ohne (?:verkehrs)?(?:behinderung|einschränkung)|keine (?:verkehrs)?(?:sperrung|behinderung)/i;
// Eindeutige Voll­sperrung: nur explizite Formulierungen (ein bloßes „gesperrt"
// ist mehrdeutig — z. B. „Gehweg gesperrt" — und zählt bewusst NICHT hier).
const VOLL_RE =
  /vollsperrung|komplettsperrung|voll gesperrt|komplett gesperrt|gesamte fahrbahn gesperrt|durchfahrt (?:nicht möglich|gesperrt)/i;
// Teilsperrung / Behinderung: partielle Einschränkungen und die amtlichen
// `sperrung`-Werte („mit Verkehrsbehinderung", „Sperrung in eine Fahrtrichtung").
const TEIL_RE =
  /teilsperrung|halbseitig|einseitig|einbahn|eine fahrspur|(?:fahr)?spur (?:gesperrt|verengt)|fahrstreifen|verengt|ampelregelung|wechselseitig|(?:geh|rad|fuß|fuss)weg[^.]{0,25}gesperrt|verkehrsbehinderung|behinderung|einschränkung|(?:in eine|einer) (?:fahrtrichtung|richtung)/i;

/**
 * Bestimmt den Sperrgrad (Ampelstufe) aus dem kombinierten Klartext. Speist man
 * das amtliche Feld `sperrung` mit ein, dominiert dessen Klartext.
 * Reihenfolge: „ohne Behinderung" -> Vollsperrung -> Teilsperrung/Behinderung ->
 * sonst geringe Behinderung.
 * @param {string} text sperrung-Feld + art-Label + zusatzinfo (HTML-bereinigt)
 * @returns {{level: string, label: string}}
 */
export function classifySperrgrad(text) {
  const t = String(text ?? '');
  if (OHNE_RE.test(t)) return AMPEL.GERING;
  if (VOLL_RE.test(t)) return AMPEL.VOLL;
  if (TEIL_RE.test(t)) return AMPEL.TEIL;
  return AMPEL.GERING;
}

// 3. Betroffene Verkehrsmittel
// ---------------------------------------------------------------------------
// Walking and cycling are read clause by clause (A-26/E3), because the city
// writes both "Geh- und Radweg gesperrt" and "Fuß- und Radverkehr frei". The
// phrases are formulaic: about 100 different ones in 838 cases.
const FUSS_RE =
  /gehweg|fu(?:ß|ss)weg|fu(?:ß|ss)gänger|bürgersteig|gehbahn|\b(?:geh|fu(?:ß|ss))-?\s*und\s*rad/i;
const RAD_RE = /rad(?:weg|verkehr|fahr|streifen)|schutzstreifen|\brad-?\s*und\s*(?:geh|fu(?:ß|ss))/i;
const ALLE_RE = /alle verkehrsteilnehmer/i;
const FREI_RE = /\b(?:frei|offen|auf provisorium)\b/i;
// Bewusst OHNE "straße/strasse": das steckt in fast jedem Straßennamen und
// wäre kein echtes Signal. Straßenbaustellen ohne Detailhinweis fängt der
// Auto-Fallback unten ab.
const AUTO_RE = /fahrbahn|fahrspur|fahrstreifen|\bkfz\b|\bpkw\b|durchfahrt|einbahn|parkplatz|parken/i;
// "bus" only as a word end (Linienbus, Bus-Umleitung) or before a bus word
// (Busse, Buslinie, Bushaltestelle …). The text includes the title, i.e.
// street names, and a bare "bus" matched "Busenbacher Str." and
// "Buschwiesenweg": both sites were ÖPNV-only and hidden from "Auto" (#45).
const OEPNV_RE =
  /bus(?=\b|se|linie|halt|spur|verkehr|bahnhof|umleitung|ersatz|fahr|bucht|steig)|straßenbahn|strassenbahn|tram|haltestelle|linie \d|öpnv|oepnv|gleis|bahnverkehr/i;

// "Geh-, und Radweg" and "Fuß- u. Radverkehr" are one phrase each and must not
// be cut at their comma or full stop.
const clausesOf = (text) =>
  text
    .replace(/\bu\.\s*/gi, 'und ')
    .replace(/\b(geh|fuß|fuss|rad)-?\s*,\s*und\b/gi, '$1- und')
    .split(/[,;]|\.(?:\s|$)/);

/**
 * Which modes of transport the city's text names, and which it calls free.
 * "Auto" also stands for a site whose text names no mode, and for every full
 * closure (A-26/E6): track work closes the street for cars too.
 * What a full closure means for a mode the text does not name is not decided
 * here but in modes.js (A-26/E1).
 * @param {string} text kind of work, title and zusatzinfo, separated by commas
 * @param {string} [ampel] the Sperrgrad level
 * @returns {{fuss: boolean, rad: boolean, auto: boolean, oepnv: boolean, free: string[]}}
 */
export function classifyVerkehrsmittel(text, ampel) {
  const t = String(text ?? '');
  const named = { fuss: false, rad: false, auto: AUTO_RE.test(t), oepnv: OEPNV_RE.test(t) };
  const free = { fuss: false, rad: false };
  for (const clause of clausesOf(t)) {
    const alle = ALLE_RE.test(clause);
    const fuss = alle || FUSS_RE.test(clause);
    const rad = alle || RAD_RE.test(clause);
    const frei = FREI_RE.test(clause);
    const to = frei ? free : named;
    if (fuss) to.fuss = true;
    if (rad) to.rad = true;
    if (alle && !frei) named.auto = true;
    // "nur Fußweg frei" says something about the bicycle as well.
    if (frei && fuss !== rad && /\bnur\b/i.test(clause)) named[fuss ? 'rad' : 'fuss'] = true;
  }
  if (ampel === AMPEL.VOLL.level || !Object.values(named).some(Boolean)) named.auto = true;
  // Affected in one clause and free in another: affected.
  return { ...named, free: ['fuss', 'rad'].filter((m) => free[m] && !named[m]) };
}

/**
 * The two properties of a site that say whom it affects, from its other
 * properties. The build and scripts/annotate-modes.mjs both use this, so the
 * committed snapshot can be brought to exactly what the build computes.
 * `modesFree` is left out when the text calls nothing free.
 * @param {{art?: string, titel?: string, info?: ?string, ampel?: string}} props
 */
export function siteModes({ art, titel, info, ampel }) {
  const { free, ...verkehrsmittel } = classifyVerkehrsmittel([art, titel, info].filter(Boolean).join(', '), ampel);
  return { verkehrsmittel, ...(free.length ? { modesFree: free } : {}) };
}
