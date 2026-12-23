// Testscript für die Rechtstexte (Anforderung A-4): Impressum & Datenschutzhinweis.
// Ausführen: node scripts/test-rechtstexte.mjs (Exit 0 = ok, 1 = Fehler)
//
// Reines Node, KEIN Netz, kein Browser.
//
// Warum ein eigener Test — dieselbe Logik wie bei test-attribution.mjs: Der
// Datenschutzhinweis ist eine **Aussage über den Code**. Aussagen über Code
// veralten, sobald der Code sich ändert, und niemand merkt es, weil die Seite
// weiterhin gut aussieht. Ein unvollständiger Datenschutzhinweis ist dann nicht
// nur lückenhaft, sondern schlicht falsch.
//
// Abgesichert werden deshalb vier Dinge:
//   1. Struktur — beide Seiten existieren, sind verlinkt, relativ gepfadet,
//      ohne JavaScript nutzbar (E6) und haben die Pflichtabschnitte.
//   2. Drift „Code → Text": JEDER externe Host, der in src/*.js vorkommt, muss
//      im Datenschutzhinweis genannt sein. Baut jemand einen Drittdienst ein
//      (z. B. routing.openstreetmap.de bei A-1), wird npm test rot.
//   3. Drift „Text → Code": Der Hinweis behauptet „keine Cookies, kein
//      Tracking, keine Speicherung". Sobald localStorage, Cookies o. Ä. im
//      Frontend auftauchen, ist diese Behauptung unwahr — auch das wird rot.
//   4. Der Kontakt-Platzhalter darf nicht heimlich dauerhaft werden.

import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { check, finish } from './check.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

let warnungen = 0;
// Bewusst nicht-fatal: für Zustände, die heute richtig sind (ein offener Punkt
// ist als offen dokumentiert), aber sichtbar bleiben müssen.
function warn(name, detail) {
  console.log(`[WARN] ${name}${detail ? ` — ${detail}` : ''}`);
  warnungen++;
}

const lies = (p) => readFileSync(join(ROOT, p), 'utf8');
const nurText = (s) =>
  s
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&larr;/g, '←')
    .replace(/\s+/g, ' ')
    .trim();

const SEITEN = ['impressum.html', 'datenschutz.html'];

// --- 1. Existenz und Verlinkung --------------------------------------------

for (const seite of SEITEN) {
  check(`${seite} existiert`, existsSync(join(ROOT, seite)));
}
if (SEITEN.some((s) => !existsSync(join(ROOT, s)))) {
  console.error('\nOhne die Rechtstexte kann der Rest nicht geprüft werden.');
  process.exit(1);
}

const index = lies('index.html');
const impressum = lies('impressum.html');
const datenschutz = lies('datenschutz.html');

// Aus dem Footer heraus verlinkt — nicht irgendwo im Dokument. „Leicht
// erkennbar und unmittelbar erreichbar" heißt: von jeder Seite aus.
const footer = index.match(/<footer[\s\S]*?<\/footer>/);
check('index.html hat einen Footer', Boolean(footer));
for (const seite of SEITEN) {
  check(
    `index.html verlinkt ${seite} im Footer`,
    Boolean(footer) && footer[0].includes(`href="${seite}"`)
  );
}
check('impressum.html verlinkt den Datenschutzhinweis', impressum.includes('href="datenschutz.html"'));
check('datenschutz.html verlinkt das Impressum', datenschutz.includes('href="impressum.html"'));

// --- 2. Sub-Pfad-Falle, JS-Freiheit, Grundgerüst ---------------------------

for (const [seite, html] of [
  ['impressum.html', impressum],
  ['datenschutz.html', datenschutz],
]) {
  const lokal = [...html.matchAll(/(?:href|src)="([^"]+)"/g)]
    .map((m) => m[1])
    .filter((p) => !p.startsWith('#') && !/^[a-z]+:/i.test(p) && !p.startsWith('//'));
  check(
    `${seite}: alle lokalen Pfade relativ (Sub-Pfad /BauWatch-KA/)`,
    lokal.every((p) => !p.startsWith('/')),
    lokal.filter((p) => p.startsWith('/')).join(', ')
  );

  // E6: die Seiten kommen ohne JavaScript aus — auch ohne Service-Worker-
  // Registrierung, denn ohne app.js gibt es hier nichts zu registrieren.
  check(`${seite}: kein <script> (E6, ohne JS nutzbar)`, !/<script[\s>]/i.test(html));

  check(`${seite}: lang="de" gesetzt`, /<html[^>]+lang="de"/.test(html));
  const h1 = [...html.matchAll(/<h1[\s>]/g)];
  check(`${seite}: genau eine <h1>`, h1.length === 1, `${h1.length} gefunden`);

  // Lückenlose Überschriftenhierarchie: nach h1 nur h2, kein Sprung auf h3+.
  const sprung = [...html.matchAll(/<h([3-6])[\s>]/g)].map((m) => m[1]);
  check(`${seite}: keine übersprungene Überschriftenebene`, sprung.length === 0, `h${sprung.join(', h')}`);

  // Rücksprung als erste Tab-Station: der erste Link im <body> führt zur Karte.
  // To './', the precached start page; 'index.html' is not a shell path and
  // mixed a new page with the old cached scripts after a release (#46).
  const body = html.slice(html.indexOf('<body'));
  const ersterLink = body.match(/<a[^>]+href="([^"]+)"/);
  check(
    `${seite}: erster Link im Body ist der Rücksprung zur Karte`,
    Boolean(ersterLink) && ersterLink[1] === './',
    ersterLink ? ersterLink[1] : 'kein Link gefunden'
  );
}

// Tabellen mit Spaltenköpfen statt Layout-Tabellen.
const tabellen = [...datenschutz.matchAll(/<table[\s\S]*?<\/table>/g)].map((m) => m[0]);
check('datenschutz.html hat die Datenfluss-Tabelle', tabellen.length > 0);
for (const t of tabellen) {
  check('Tabelle nutzt <th scope="col"> für die Spaltenköpfe', /<th scope="col">/.test(t));
  check('Tabelle hat eine <caption>', /<caption>/.test(t));
}

// --- 3. Pflichtabschnitte ---------------------------------------------------

const impressumText = nurText(impressum);
const datenschutzText = nurText(datenschutz);

const PFLICHT_IMPRESSUM = [
  ['Verantwortliche/r benannt', /Verantwortlich für den Inhalt/i],
  ['Einordnung als privates Bürgerprojekt', /Bürgerprojekt/i],
  ['kein Angebot der Stadt Karlsruhe', /kein Angebot der Stadt Karlsruhe/i],
  ['Haftung für Inhalte', /Haftung für Inhalte/i],
  ['Haftung für Links', /Haftung für Links/i],
  ['Verweis auf die Beschilderung vor Ort', /Beschilderung vor Ort/i],
  ['Lizenz des Quellcodes (MIT)', /MIT-Lizenz/i],
  ['Lizenz der Daten (CC-BY 4.0)', /CC-BY 4\.0/i],
  ['Lizenz der Kartendaten (ODbL)', /ODbL/i],
  ['Link zum Quellcode', /github\.com\/Ahirrea\/BauWatch-KA/i],
];
for (const [name, re] of PFLICHT_IMPRESSUM) {
  check(`impressum.html: ${name}`, re.test(impressumText) || re.test(impressum));
}

const PFLICHT_DATENSCHUTZ = [
  ['Verantwortliche Stelle', /Verantwortliche Stelle/i],
  ['Abschnitt „Was diese Seite nicht tut"', /Was diese Seite nicht tut/i],
  ['Datenflüsse an Dritte', /Datenflüsse an Dritte/i],
  ['Speicherung auf dem eigenen Gerät', /Speicherung auf Ihrem Gerät/i],
  ['Rechtsgrundlage (Art. 6 Abs. 1 lit. f DSGVO)', /Art\. 6 Abs\. 1 lit\. f DSGVO/i],
  ['Betroffenenrechte (Auskunft/Berichtigung/Löschung)', /Auskunft[\s\S]{0,120}Löschung/i],
  ['Widerspruchsrecht', /Widerspruch/i],
  ['Aufsichtsbehörde', /Landesbeauftragte[rn]? für den Datenschutz und die Informationsfreiheit Baden-Württemberg/i],
  ['Beschwerderecht', /beschweren|Beschwerderecht/i],
];
for (const [name, re] of PFLICHT_DATENSCHUTZ) {
  check(`datenschutz.html: ${name}`, re.test(datenschutzText));
}

// „Stand" statisch im HTML, nicht per JS nachgetragen (Lehre aus der
// Namensnennung) — maschinenlesbar als <time datetime="JJJJ-MM-TT">.
const stand = datenschutz.match(/<time datetime="(\d{4}-\d{2}-\d{2})"/);
check('datenschutz.html nennt einen Stand als <time datetime="…">', Boolean(stand), stand?.[1]);

// --- 4. Kontaktangabe -------------------------------------------------------

const mailto = (html) => [...html.matchAll(/mailto:([^"']+)/g)].map((m) => m[1]);
const mailsImpressum = mailto(impressum);
const mailsDatenschutz = mailto(datenschutz);
check('impressum.html nennt eine Kontaktadresse als mailto:', mailsImpressum.length > 0);
check('datenschutz.html nennt eine Kontaktadresse als mailto:', mailsDatenschutz.length > 0);
// E5: ein Kontaktweg, nicht zwei — sonst driften die Seiten auseinander.
check(
  'Impressum und Datenschutzhinweis nennen dieselbe Adresse (E5)',
  new Set([...mailsImpressum, ...mailsDatenschutz]).size === 1,
  [...new Set([...mailsImpressum, ...mailsDatenschutz])].join(' ≠ ')
);

// Der Platzhalter ist erlaubt, bleibt aber bei jedem Lauf als Warnung
// sichtbar, bis eine projekteigene Adresse eingetragen ist.
const PLATZHALTER = /@example\.(invalid|com|org|net)$/i;
const istPlatzhalter = [...mailsImpressum, ...mailsDatenschutz].some((m) => PLATZHALTER.test(m));
if (istPlatzhalter) {
  warn(
    'Kontaktadresse ist noch ein Platzhalter',
    `${mailsImpressum[0]} — projekteigene Adresse anlegen und in impressum.html und datenschutz.html eintragen`
  );
}

// --- 5. Drift „Code → Text": externe Hosts --------------------------------

function dateien(verzeichnis, endung) {
  const treffer = [];
  for (const eintrag of readdirSync(join(ROOT, verzeichnis))) {
    const rel = `${verzeichnis}/${eintrag}`;
    if (statSync(join(ROOT, rel)).isDirectory()) treffer.push(...dateien(rel, endung));
    else if (eintrag.endsWith(endung)) treffer.push(rel);
  }
  return treffer;
}

const frontend = dateien('src', '.js');
check('Frontend-Quellen gefunden (Absicherung greift)', frontend.length > 0);

const hosts = new Set();
for (const datei of frontend) {
  for (const m of lies(datei).matchAll(/https?:\/\/([a-z0-9.-]+)/gi)) hosts.add(m[1].toLowerCase());
}
check('externe Hosts im Frontend gefunden (Absicherung greift)', hosts.size > 0);

// #67: a browser fetches more than what the JS fetches. A stylesheet, script,
// image or frame tag in index.html, and an @import or url() in the CSS, load
// from their host on every visit (a web font sends every visitor's IP to its
// host). Links (<a>) are not loaded until clicked and stay out. Comments are
// stripped first: a commented-out tag loads nothing.
const hostAus = (url) => url.trim().match(/^(?:https?:)?\/\/([a-z0-9.-]+)/i)?.[1].toLowerCase();
const ressourcenHosts = new Map(); // host → where it was found
const merke = (url, wo) => {
  const host = hostAus(url);
  if (host && !ressourcenHosts.has(host)) ressourcenHosts.set(host, wo);
};
const indexOhneKommentare = index.replace(/<!--[\s\S]*?-->/g, '');
let ressourcenTags = 0;
for (const tag of indexOhneKommentare.matchAll(/<(?:link|script|img|iframe|source)\b[^>]*>/gi)) {
  ressourcenTags++;
  for (const a of tag[0].matchAll(/\s(?:href|src|srcset)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi)) {
    for (const teil of (a[1] ?? a[2] ?? a[3]).split(',')) merke(teil.trim().split(/\s+/)[0], 'index.html');
  }
}
check('Ressourcen-Tags in index.html gefunden (Absicherung greift)', ressourcenTags > 0);
const css = dateien('src', '.css');
check('CSS-Quellen gefunden (Absicherung greift)', css.length > 0);
for (const datei of css) {
  const code = lies(datei).replace(/\/\*[\s\S]*?\*\//g, '');
  for (const m of code.matchAll(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^)]*))\s*\)/gi)) merke(m[1] ?? m[2] ?? m[3], datei);
  for (const m of code.matchAll(/@import\s+(?:"([^"]*)"|'([^']*)')/gi)) merke(m[1] ?? m[2], datei);
}
for (const host of ressourcenHosts.keys()) hosts.add(host);

for (const host of [...hosts].sort()) {
  check(
    `Drittdienst „${host}" ist im Datenschutzhinweis genannt`,
    datenschutz.toLowerCase().includes(host),
    `neuer Drittdienst im Code (${ressourcenHosts.get(host) ?? 'src/**/*.js'}), aber nicht im Hinweis beschrieben`
  );
}

// Das Hosting selbst taucht in keinem fetch auf, gehört aber in die Tabelle.
check('Hosting (GitHub Pages) ist im Datenschutzhinweis genannt', /GitHub Pages/i.test(datenschutzText));

// --- 6. Drift „Text → Code": die Negativ-Aussagen müssen stimmen -----------
// Der Hinweis behauptet, es gebe keine Cookies und keine Speicherung. Das ist
// heute wahr. A-1 bringt localStorage mit — spätestens dann muss der Text
// mitwachsen, und bis dahin schlägt hier an, wer es vergisst.

const clientCode = frontend.map(lies).join('\n') + lies('index.html');
const SPEICHER = [
  ['Cookies', /document\.cookie/],
  ['sessionStorage', /sessionStorage/],
  ['IndexedDB', /indexedDB/i],
];
for (const [name, re] of SPEICHER) {
  const imCode = re.test(clientCode);
  const behauptetKeine =
    /keine Cookies/i.test(datenschutzText) && /keine eigene Speicherung personenbezogener Daten/i.test(datenschutzText);
  check(
    `Behauptung deckt sich mit dem Code: ${name}`,
    !imCode || !behauptetKeine,
    `${name} wird im Frontend genutzt, der Datenschutzhinweis behauptet aber das Gegenteil`
  );
}

// E6 (A-5): localStorage got a narrow, documented exception (ADR-003) for the
// anonymous language preference — an unconditional "must not appear" check
// would now permanently fail. Instead: every localStorage key actually used
// in the frontend must be named in datenschutz.html's "Speicherung auf Ihrem
// Gerät" section. An undocumented key still fails the build.
// The call site may pass either a string literal directly or a named
// constant (as src/app.js does with SPRACHE_KEY) — resolve the latter
// against its own `const NAME = '…'` assignment in the same code.
function extractLocalStorageKeys(code) {
  const keys = new Set();
  for (const m of code.matchAll(/localStorage\.(?:getItem|setItem)\(\s*([^,)]+)/g)) {
    const arg = m[1].trim();
    const literal = arg.match(/^['"]([^'"]+)['"]$/);
    if (literal) {
      keys.add(literal[1]);
      continue;
    }
    const ident = arg.match(/^[A-Za-z_$][\w$]*$/);
    const assign =
      ident && code.match(new RegExp(`(?:const|let|var)\\s+${arg}\\s*=\\s*['"]([^'"]+)['"]`));
    if (assign) keys.add(assign[1]);
    // #73: anything else (a template string, KEYS.x, a call) used to be
    // skipped, so its key could go live undocumented. Like a computed str()
    // key in test-i18n, it fails: spell the key out or name a constant.
    else unresolved.push(arg);
  }
  return keys;
}
const unresolved = [];
const localStorageKeys = extractLocalStorageKeys(clientCode);
check(
  'jeder localStorage-Schlüssel ist ein Literal oder eine benannte Konstante (#73)',
  unresolved.length === 0,
  `nicht auflösbar: ${unresolved.join(', ')}`
);
check('localStorage-Nutzung im Frontend gefunden (Absicherung greift)', localStorageKeys.size > 0);
const speicherAbschnitt =
  (datenschutz.match(/<h2>Speicherung auf Ihrem Gerät<\/h2>([\s\S]*?)(?=<h2>|$)/) || [])[1] || '';
check('Abschnitt „Speicherung auf Ihrem Gerät" gefunden (Absicherung greift)', speicherAbschnitt.length > 0);
for (const key of [...localStorageKeys].sort()) {
  check(
    `localStorage-Schlüssel „${key}" ist im Abschnitt „Speicherung auf Ihrem Gerät" dokumentiert (E6)`,
    speicherAbschnitt.includes(key),
    'neuer Schlüssel im Code, aber nicht im Datenschutzhinweis benannt'
  );
}

// A-1 / ADR-008: the second storage category. The commute key must be
// removable by one visible control with removeItem (not an overwrite), and
// the privacy notice must say that the entry stays on the device for as long
// as the key is in the code.
if (localStorageKeys.has('bauwatch.arbeitsweg')) {
  const routeModule = lies('src/ui/route.js');
  const constName = routeModule.match(/const\s+([A-Z_]+)\s*=\s*['"]bauwatch\.arbeitsweg['"]/)?.[1];
  check('ADR-008: the commute key is a named constant in src/ui/route.js', Boolean(constName));
  check(
    'ADR-008: "Weg löschen" removes the key with removeItem',
    Boolean(constName) && new RegExp(`localStorage\\.removeItem\\(\\s*${constName}\\s*\\)`).test(routeModule)
  );
  check(
    'ADR-008: no other write than setItem/removeItem touches the key (no overwrite with an empty value)',
    !new RegExp(`setItem\\(\\s*${constName}\\s*,\\s*(?:''|""|null|undefined)`).test(routeModule)
  );
  check(
    'ADR-008: datenschutz.html says the commute "bleibt auf Ihrem Gerät"',
    /bauwatch\.arbeitsweg[\s\S]{0,1200}bleibt auf Ihrem Gerät/.test(speicherAbschnitt)
  );
  check('ADR-008: datenschutz.html tells how to delete it ("Weg löschen")', /Weg löschen/.test(speicherAbschnitt));
}

// A-22 / ADR-009: the device location, within bounds. One module names the
// API, it asks once per call and neither stores nor sends; the notice
// describes it, with what the tile server can infer. Without the API in the
// code the notice must not describe a request that does not exist.
{
  const LOCATE = 'src/ui/locate.js';
  const API = /\bgeolocation\b/;
  const users = [...frontend, 'index.html', 'sw.js'].filter((f) => API.test(lies(f)));
  const abschnitt = nurText((datenschutz.match(/<h2>Standort auf Knopfdruck<\/h2>([\s\S]*?)(?=<h2>|$)/) || [])[1] || '');
  const bedingungslos = /keine Standortabfrage/i.test(datenschutzText);
  if (users.length > 0) {
    check(`ADR-009: only ${LOCATE} names the location API`, users.join() === LOCATE, users.join(', '));
    check('ADR-009: no continuous watching', !/watchPosition/.test(clientCode));
    const code = lies(LOCATE);
    check(
      `ADR-009: ${LOCATE} contains no request and no storage`,
      !/\bfetch\b|XMLHttpRequest|sendBeacon|WebSocket|EventSource|new Image|Storage\b|indexedDB|\bcookie\b|\bcaches\b|\bhistory\b|\blocation\.|\bimport\b/.test(code)
    );
    check('ADR-009: datenschutz.html has the section „Standort auf Knopfdruck"', abschnitt.length > 0);
    check('ADR-009: … it names the button', /„In meiner Nähe"/.test(abschnitt));
    check(
      'ADR-009: … it says what the tile server can infer',
      /tile\.openstreetmap\.org kann daraus die ungefähre Gegend erkennen/.test(abschnitt)
    );
    check('ADR-009: … it says the coordinates are neither stored nor sent', /nicht gespeichert und an keinen Dienst gesendet/.test(abschnitt));
    check('ADR-009: the unconditional promise is gone', !bedingungslos);
    check('ADR-009: „keine automatische Standortabfrage" stands in its place', /keine automatische Standortabfrage/i.test(datenschutzText));
    const zuViel = /(Standort|location)[^.<>'`]{0,60}(verlässt|bleibt auf|bleibt immer|never leaves|stays on)/i;
    const behauptet = [...frontend, 'index.html', 'datenschutz.html'].filter((f) => zuViel.test(lies(f).replace(/^\s*\/\/.*$/gm, '')));
    check('ADR-009: nothing claims that the location never leaves the device', behauptet.length === 0, behauptet.join(', '));
  } else {
    check('without a location request, datenschutz.html describes none', abschnitt === '' && bedingungslos);
  }
}

// A-23: a point tapped on the map is entered on purpose, like an address. It
// goes to the routing service with "Weg anzeigen" and never to Nominatim; the
// module that takes the tap neither sends nor stores.
{
  const PICK = 'src/ui/pick.js';
  check(
    `A-23: ${PICK} contains no request and no storage`,
    !/\bfetch\b|\bgeocode\b|XMLHttpRequest|sendBeacon|WebSocket|EventSource|new Image|Storage\b|indexedDB|\bcookie\b|\bcaches\b/.test(lies(PICK))
  );
  check('A-23: datenschutz.html says a tapped point does not go to Nominatim', /angetippter Punkt geht nicht an Nominatim/.test(datenschutzText));
  check('A-23: … and that the tiles around it are requested', /Kacheln\)[^|]{0,200}angetippten Punkt/.test(datenschutzText));
  check('A-23: … and what is stored for it', /angetippten Punkt: als Stadtteil/.test(datenschutzText));
}

// Gegenprobe zur Gegenprobe: die Behauptungen stehen auch wirklich drin —
// sonst ginge die Prüfung oben stillschweigend durch.
check('datenschutz.html sagt „keine Cookies"', /keine Cookies/i.test(datenschutzText));
check('datenschutz.html sagt „kein Tracking"', /kein Tracking/i.test(datenschutzText));
check(
  'datenschutz.html sagt „keine eigene Speicherung personenbezogener Daten"',
  /keine eigene Speicherung personenbezogener Daten/i.test(datenschutzText)
);

// --- 7. Die Namensnennung bleibt unberührt ---------------------------------
// Der Footer-Umbau darf die statische CC-BY-Zeile nicht anfassen. Das prüft
// test-attribution.mjs im Detail; hier nur die grobe Anwesenheit, damit ein
// versehentliches Aufräumen im Footer sofort auffällt.
check('index.html hat weiterhin den Absatz id="attribution"', /id="attribution"/.test(index));
check('index.html hat weiterhin den Haftungshinweis', /Beschilderung vor Ort/.test(index));

finish(`Alle Rechtstext-Tests bestanden${warnungen > 0 ? ` (${warnungen} Warnung(en) — siehe oben)` : ''}.`);
