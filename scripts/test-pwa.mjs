// Testscript für die PWA-Artefakte (Anforderung A-3): Manifest, Icons, Service Worker.
// Ausführen: node scripts/test-pwa.mjs (Exit 0 = ok, 1 = Fehler)
//
// Reines Node, KEIN Netz, kein Browser. Der Test deckt genau die Fehler ab, die
// sich sonst erst auf dem Handy zeigen und dort still sind:
//   - ein absoluter Pfad (führender „/") → auf dem Sub-Pfad /BauWatch-KA/ tot
//   - ein Tippfehler in der SHELL-Liste → cache.addAll() scheitert komplett,
//     der Service Worker installiert sich nie, es gibt gar kein Offline
//   - eine in index.html verlinkte Datei, die nicht precacht ist → die klassische
//     Precache-Lücke: online alles gut, offline fehlt genau diese eine Datei

import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { clientModules, functionBody, withoutComments } from './client-modules.mjs';
import { check, finish } from './check.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

const lies = (p) => readFileSync(join(ROOT, p), 'utf8');

// --- Manifest --------------------------------------------------------------

let manifest = null;
try {
  manifest = JSON.parse(lies('manifest.webmanifest'));
  check('manifest.webmanifest ist valides JSON', true);
} catch (err) {
  check('manifest.webmanifest ist valides JSON', false, err.message);
}

if (manifest) {
  for (const feld of [
    'name',
    'short_name',
    'description',
    'lang',
    'start_url',
    'scope',
    'display',
    'background_color',
    'theme_color',
    'icons',
  ]) {
    check(`Manifest hat Pflichtfeld „${feld}"`, manifest[feld] != null && manifest[feld] !== '');
  }

  check('display ist „standalone"', manifest.display === 'standalone');
  // Android kürzt das Label unter dem Icon bei ~12 Zeichen.
  check(
    'short_name ist kurz genug für den Startbildschirm (≤ 14 Zeichen)',
    typeof manifest.short_name === 'string' && manifest.short_name.length <= 14,
    `${manifest.short_name?.length} Zeichen`
  );

  const istRelativ = (p) => typeof p === 'string' && !p.startsWith('/') && !/^[a-z]+:/i.test(p);
  check('start_url ist relativ', istRelativ(manifest.start_url), manifest.start_url);
  check('scope ist relativ', istRelativ(manifest.scope), manifest.scope);

  const icons = Array.isArray(manifest.icons) ? manifest.icons : [];
  check('Manifest listet Icons', icons.length > 0);
  for (const icon of icons) {
    check(`Icon-Pfad ist relativ: ${icon.src}`, istRelativ(icon.src));
    const vorhanden = existsSync(join(ROOT, icon.src));
    check(`Icon-Datei existiert: ${icon.src}`, vorhanden);
    if (vorhanden) {
      const maße = pngMaße(join(ROOT, icon.src));
      check(
        `Icon ${icon.src} hat die angegebene Größe ${icon.sizes}`,
        maße && `${maße.w}x${maße.h}` === icon.sizes,
        maße ? `real ${maße.w}x${maße.h}` : 'kein lesbarer PNG-Header'
      );
    }
  }
  check(
    'mindestens ein Icon mit purpose „maskable"',
    icons.some((i) => String(i.purpose || '').split(/\s+/).includes('maskable'))
  );
  check(
    'Icon-Größen 192 und 512 vorhanden',
    ['192x192', '512x512'].every((s) => icons.some((i) => i.sizes === s))
  );
  check(
    'theme_color/background_color stammen aus den Farbvariablen',
    manifest.theme_color === '#1b4b73' && manifest.background_color === '#f7f7f5',
    `${manifest.theme_color} / ${manifest.background_color}`
  );
}

// PNG-Kopf lesen: 8 Byte Signatur, 4 Byte Länge, „IHDR", dann Breite/Höhe.
function pngMaße(pfad) {
  const buf = readFileSync(pfad);
  if (buf.length < 24 || buf.toString('ascii', 12, 16) !== 'IHDR') return null;
  return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
}

// --- Service Worker --------------------------------------------------------

const sw = lies('sw.js');

// Prüfungen sollen auf echten Code schauen, nicht auf die Kommentare, die ihn
// erklären (die nennen z. B. absichtlich das, was NICHT passieren darf).
const ohneKommentare = (s) => s.replace(/\/\/[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '');

const cacheNamen = [...sw.matchAll(/const (CACHE_\w+) = '([^']+)'/g)];
check('sw.js definiert CACHE_SHELL und CACHE_DATA', cacheNamen.length === 2);
for (const [, konstante, wert] of cacheNamen) {
  check(`${konstante} trägt eine Version (…-vN)`, /-v\d+$/.test(wert), wert);
}

// Nicht-Ziele hart absichern: kein Push, keine Notifications, kein Sync.
for (const verboten of ['push', 'notificationclick', 'notificationclose', 'sync', 'periodicsync']) {
  check(
    `sw.js hat keinen „${verboten}"-Handler (Nicht-Ziel)`,
    !new RegExp(`addEventListener\\(\\s*['"\`]${verboten}['"\`]`).test(sw)
  );
}
check('sw.js ruft skipWaiting() nur nutzerausgelöst auf', !/^\s*self\.skipWaiting\(\)/m.test(sw));

// #41: the install fetches the shell past the browser's HTTP cache, or a new
// version found within Pages' 10 minutes is filled with the old files.
const installFn = sw.match(/addEventListener\('install',([\s\S]*?)\n\}\);/);
check(
  'install lädt die Shell am HTTP-Cache vorbei (#41)',
  Boolean(installFn) && /addAll\(\s*SHELL\.map\([^;]*cache:\s*'reload'/.test(ohneKommentare(installFn[1]))
);
// #42: every site on ahirrea.github.io shares the origin's cache storage, so
// activate deletes only caches named like ours.
const activateFn = sw.match(/addEventListener\('activate',([\s\S]*?)\n\}\);/);
check(
  'activate löscht nur eigene Caches (#42)',
  Boolean(activateFn) &&
    /startsWith\('bauwatch-'\)/.test(ohneKommentare(activateFn[1])) &&
    /const CACHE_SHELL = 'bauwatch-/.test(sw) &&
    /const CACHE_DATA = 'bauwatch-/.test(sw)
);

// SHELL-Liste aus dem Quelltext lesen (der SW selbst ist nicht importierbar —
// klassisches Skript, das self/caches erwartet).
const shellBlock = sw.match(/const SHELL = \[([\s\S]*?)\];/);
check('sw.js enthält eine SHELL-Liste', !!shellBlock);
const SHELL = shellBlock ? [...shellBlock[1].matchAll(/'([^']+)'/g)].map((m) => m[1]) : [];
check('SHELL-Liste ist nicht leer', SHELL.length > 0);

// „./" ist der Navigations-Einstieg und liefert index.html aus.
const aufDatei = (eintrag) => (eintrag === './' ? 'index.html' : eintrag);

for (const eintrag of SHELL) {
  check(`SHELL-Eintrag ist relativ: ${eintrag}`, !eintrag.startsWith('/') && !/^[a-z]+:/i.test(eintrag));
  check(`SHELL-Eintrag existiert auf der Platte: ${eintrag}`, existsSync(join(ROOT, aufDatei(eintrag))));
}
check('SHELL-Liste hat keine Doppelten', new Set(SHELL).size === SHELL.length);
check('SHELL enthält den Navigations-Einstieg „./"', SHELL.includes('./'));

// --- Navigation ist pfadbewusst (ADR-002) ----------------------------------
// Bis A-4 war die App einseitig und navigationAntwort() beantwortete JEDE
// Navigation mit INDEX_URL. Mit einer zweiten HTML-Seite wird daraus ein
// stiller Fehler: installierte Clients bekämen unter …/impressum.html die
// Kartenseite zu sehen. Lokal fällt das nie auf (kein alter Cache), im Browser
// gibt es keine Meldung — deshalb hier statisch abgesichert.

const navFn = sw.match(/async function navigationAntwort\(request\)\s*\{([\s\S]*?)\n\}/);
check('sw.js hat eine navigationAntwort()', Boolean(navFn));
if (navFn) {
  const rumpf = ohneKommentare(navFn[1]);
  check(
    'navigationAntwort() schaut auf den angefragten Pfad (ADR-002)',
    /SHELL_PATHS/.test(rumpf) && /pathname/.test(rumpf)
  );
  const posShell = rumpf.indexOf('SHELL_PATHS');
  const posIndex = rumpf.indexOf('INDEX_URL');
  check(
    'navigationAntwort() prüft den Pfad VOR dem Rückfall auf INDEX_URL',
    posShell !== -1 && (posIndex === -1 || posShell < posIndex),
    'INDEX_URL zuerst = jede Navigation bekäme wieder index.html'
  );
  // #54: the offline fallback redirects to the start page. Its body served
  // under another path (feeds/alle.xml) resolves every relative path of the
  // page against that path's folder — a dead, unstyled page.
  check(
    'navigationAntwort() redirects to INDEX_URL offline instead of serving its body (#54)',
    /Response\.redirect\(\s*INDEX_URL/.test(rumpf) && !/return\s+start\b/.test(rumpf)
  );
}

// --- Precachete HTML-Seiten gegen die SHELL-Liste --------------------------
// Früher wurde hier nur index.html gescannt. Seit A-4 gibt es weitere Seiten;
// eine von ihnen referenzierte, nicht precachete Datei wäre genau dieselbe
// Precache-Lücke — online alles gut, offline fehlt sie.

const shellSet = new Set(SHELL.map(aufDatei));
const htmlSeiten = [...shellSet].filter((p) => p.endsWith('.html'));
check('SHELL enthält mindestens eine HTML-Seite', htmlSeiten.length > 0);
check('SHELL enthält die Rechtstexte (A-4)',
  ['impressum.html', 'datenschutz.html'].every((p) => shellSet.has(p)),
  [...shellSet].join(', '));

// Referenced from the page but deliberately NOT shell: the Atom feed (A-2,
// amendment decision 12) is data for feed readers, written by the Action —
// precached cache-first it would be served stale. A named list, so that a
// missing shell file can never hide behind a blanket exception.
const NICHT_SHELL = new Set(['feeds/alle.xml']);

// "Precached" means in SHELL as written. The service worker matches paths,
// and to it './' is not 'index.html': a link to index.html went to the
// network and mixed a new page with the old cached scripts (#46).
const shellWieGeschrieben = new Set(SHELL);
check(
  'deliberately non-shell references are really not in SHELL',
  [...NICHT_SHELL].every((p) => !shellSet.has(p)),
  [...NICHT_SHELL].filter((p) => shellSet.has(p)).join(', ')
);

for (const seite of htmlSeiten) {
  if (!existsSync(join(ROOT, seite))) continue; // Existenz meldet schon die SHELL-Prüfung
  const html = lies(seite);

  // Alle lokalen href/src — Anker, externe Links und Daten-URLs raus.
  const referenzen = [...html.matchAll(/(?:href|src)="([^"]+)"/g)]
    .map((m) => m[1])
    .filter((p) => !p.startsWith('#') && !/^[a-z]+:/i.test(p) && !p.startsWith('//'));

  check(
    `${seite} referenziert nur relative lokale Pfade`,
    referenzen.every((p) => !p.startsWith('/')),
    referenzen.filter((p) => p.startsWith('/')).join(', ')
  );

  for (const ref of referenzen) {
    check(`aus ${seite} referenzierte Datei existiert: ${ref}`, existsSync(join(ROOT, ref)));
    // manifest.webmanifest, styles.css, app.js, leaflet, apple-touch-icon,
    // die Querverweise der Rechtstexte untereinander …
    if (NICHT_SHELL.has(ref)) continue;
    check(`aus ${seite} referenzierte Datei ist precacht: ${ref}`, shellWieGeschrieben.has(ref));
  }

  check(`${seite} verlinkt das Manifest`, /<link[^>]+rel="manifest"[^>]+href="manifest\.webmanifest"/.test(html));
  check(
    `${seite} setzt theme-color für hell und dunkel`,
    /name="theme-color"[^>]*prefers-color-scheme: light/.test(html) &&
      /name="theme-color"[^>]*prefers-color-scheme: dark/.test(html)
  );
  check(`${seite} verlinkt ein apple-touch-icon`, /rel="apple-touch-icon"/.test(html));
}

// --- The client's module graph against the SHELL list ---------------------
// The HTML scan above finds no ES-module imports. This used to follow only
// src/app.js's own imports; since A-14 the client is a graph of modules
// (E11), and a module imported by another module would be missed — online
// everything works, offline that one file is gone. So: every module reachable
// from src/app.js must be precached, and every import must resolve to a file.

const { modules: clientModule, missing: fehlendeModule } = clientModules();
const app = clientModule.map((m) => m.source).join('\n');
check('src/app.js has relative imports (the guard engages)', clientModule.length > 1, `${clientModule.length} module(s)`);
check('every client import resolves to a file', fehlendeModule.length === 0, fehlendeModule.join(', '));
for (const { path } of clientModule) {
  check(`client module is precached: ${path}`, shellSet.has(path), path);
}

// #72: a line comment that contains "/*" (a path like src/ui/ plus an
// asterisk) must not open a block comment that swallows the imports below it
// — the graph would lose those modules and every guard built on it with them.
{
  const fixture = [
    '// The feature modules live in src/ui/*, wired up here.',
    "import { a } from './ui/a.js';",
    "import './ui/b.js';",
    '/* a real block comment */',
    "export { c } from './ui/c.js';",
  ].join('\n');
  const stripped = withoutComments(fixture);
  check(
    'withoutComments keeps the imports after a line comment containing "/*" (#72)',
    ["from './ui/a.js'", "import './ui/b.js'", "from './ui/c.js'"].every((x) => stripped.includes(x)) &&
      !stripped.includes('src/ui/') &&
      !stripped.includes('real block comment'),
    JSON.stringify(stripped)
  );
}

// --- Registrierung ---------------------------------------------------------

// --- Zweiter Datenpfad: data/changelog.json (A-6, E7) ----------------------
// Die Regel „Daten: network-first, Shell: cache-first" verallgemeinert sich
// mechanisch auf eine kleine, explizite Menge — hier abgesichert, dass der
// Feed genau wie baustellen.geojson behandelt wird und NICHT als Shell-Datei
// (precacht, cache-first) endet, was ihn dauerhaft veraltet servieren würde.

check(
  'sw.js kennt data/changelog.json als zweiten Datenpfad (E7)',
  /new URL\('data\/changelog\.json', self\.location\)/.test(sw)
);
check(
  'data/changelog.json ist NICHT Teil der SHELL-Liste (es ist Daten, kein Shell-Asset)',
  !SHELL.includes('data/changelog.json')
);
{
  const fetchHandlerMatch = sw.match(/self\.addEventListener\('fetch'[\s\S]*$/);
  check('sw.js hat einen fetch-Handler (Absicherung greift)', Boolean(fetchHandlerMatch));
  const fetchHandler = fetchHandlerMatch ? ohneKommentare(fetchHandlerMatch[0]) : '';
  check(
    'beide Datenpfade (DATA_PATH, CHANGELOG_PATH) laufen über dieselbe network-first-Behandlung',
    /DATA_PATHS/.test(fetchHandler) && /datenAntwort\(request(, event)?\)/.test(fetchHandler)
  );
  const dataPaths = (sw.match(/const DATA_PATHS = new Set\(\[([^\]]*)\]\)/)?.[1] ?? '').split(',').map((x) => x.trim());
  check(
    'DATA_PATHS enthält DATA_PATH, CHANGELOG_PATH, HISTORY_PATH und CASES_PATH',
    ['DATA_PATH', 'CHANGELOG_PATH', 'HISTORY_PATH', 'CASES_PATH'].every((p) => dataPaths.includes(p)),
    dataPaths.join(', ')
  );
}

// --- Third data path: data/history.json (A-16, ADR-006) --------------------
// The daily series is data like the snapshot: network-first, never shell. In
// SHELL it would be precached cache-first and served stale indefinitely.
check(
  'sw.js knows data/history.json as a data path (A-16)',
  /HISTORY_PATH = new URL\('data\/history\.json', self\.location\)/.test(sw)
);
check('data/history.json is NOT in SHELL (data, not shell)', !SHELL.includes('data/history.json'));

// --- Fourth data path: data/cases.json (A-24, ADR-010) ----------------------
check(
  'sw.js knows data/cases.json as a data path (A-24)',
  /CASES_PATH = new URL\('data\/cases\.json', self\.location\)/.test(sw)
);
check('data/cases.json is NOT in SHELL (data, not shell)', !SHELL.includes('data/cases.json'));

// The registration and the offline marker may live in any client module
// (A-14/E11) — checked across the whole graph, not just the entry file.
check("the client registers 'sw.js' relatively", /register\('sw\.js'\)/.test(app));
check('the client registers only after the load event', /addEventListener\('load'/.test(app));
check("the client checks 'serviceWorker' in navigator", /'serviceWorker' in navigator/.test(app));
check('the client reads the offline header X-Bauwatch-Cache', /X-Bauwatch-Cache/.test(app));
check('sw.js setzt den Offline-Header X-Bauwatch-Cache', /X-Bauwatch-Cache/.test(sw));
// navigator.onLine ist für das Bedien-Angebot der Adresssuche richtig, für die
// Frische der Daten falsch (Captive Portals melden fälschlich „online"). Die
// Prüfung schaut nur auf echten Code, nicht auf die Kommentare, die das erklären.
// The body is found by brace matching wherever loadData() lives; until A-14 it
// was a slice up to a section comment, which became an empty — and silently
// passing — string the moment the comment moved.
// #53: with the app open twice, the other window's click has already
// activated the waiting worker; SKIP_WAITING then changes nothing and no
// controllerchange follows. The banner button must reload directly.
const banner = functionBody(clientModule, 'zeigeUpdateBanner');
check(
  "the update button reloads directly when the worker is already 'activated' (#53)",
  Boolean(banner) &&
    /state\s*===\s*'activated'\s*\)\s*\{\s*location\.reload\(\)/.test(ohneKommentare(banner.body)),
  banner ? banner.path : 'zeigeUpdateBanner() not found'
);

// Since #50 loadData() only guards against a second fetch in flight; the
// fetch and the header check live in ladeSnapshot().
const loadData = functionBody(clientModule, 'ladeSnapshot') ?? functionBody(clientModule, 'loadData');
check('the client defines ladeSnapshot()/loadData() (the guard engages)', Boolean(loadData));
check(
  'loadData() nutzt navigator.onLine nicht (Captive-Portal-Falle)',
  Boolean(loadData) && !/navigator\.onLine/.test(ohneKommentare(loadData.body)),
  loadData ? loadData.path : 'loadData() not found'
);

// --- The data strategy, run (#55) -------------------------------------------
// sw.js evaluated in a vm with stubbed caches and fetch: an HTTP error and a
// stalled answer must both fall back to the cached copy, marked
// X-Bauwatch-Cache: hit, and a late answer must still land in the cache.
{
  const { default: vm } = await import('node:vm');
  const TIMEOUT = 40;
  const src = sw.replace(/const DATA_TIMEOUT_MS = \d+;/, `const DATA_TIMEOUT_MS = ${TIMEOUT};`);
  check('sw.js defines DATA_TIMEOUT_MS (#55)', src !== sw);
  check('DATA_TIMEOUT_MS is 4 s, the decided number (#55)', /const DATA_TIMEOUT_MS = 4000;/.test(sw));

  async function run({ cached, network }) {
    const store = new Map();
    if (cached) store.set('data', new Response(cached, { headers: { 'Content-Type': 'application/json' } }));
    const handlers = {};
    const waits = [];
    const ctx = {
      self: { location: new URL('https://example.invalid/BauWatch-KA/sw.js'), addEventListener: (t, fn) => (handlers[t] = fn) },
      caches: {
        match: async () => store.get('data')?.clone() ?? undefined,
        open: async () => ({ put: async (_req, res) => store.set('data', res) }),
        keys: async () => [],
      },
      fetch: network,
      Response, Headers, Request, URL, Promise, setTimeout, clearTimeout,
      console: { warn() {}, log() {}, error() {} },
    };
    vm.createContext(ctx);
    vm.runInContext(src, ctx);
    let answer;
    handlers.fetch({
      request: new Request('https://example.invalid/BauWatch-KA/data/baustellen.geojson'),
      respondWith: (p) => (answer = p),
      waitUntil: (p) => waits.push(p),
    });
    let res = null;
    let error = null;
    try {
      res = await answer;
    } catch (err) {
      error = err;
    }
    return { res, error, store, waits };
  }
  const later = (ms, fn) => () => new Promise((resolve, reject) => setTimeout(() => fn(resolve, reject), ms));
  const ok = (body) => new Response(body, { status: 200 });

  let r = await run({ cached: 'OLD', network: async () => ok('NEW') });
  check('#55: a good answer wins and is cached', r.res?.status === 200 && !r.res.headers.get('X-Bauwatch-Cache') && (await r.res.text()) === 'NEW' && (await r.store.get('data').text()) === 'NEW');

  r = await run({ cached: 'OLD', network: async () => new Response('down', { status: 503 }) });
  check('#55: a 503 answers from the cache, marked', r.res?.status === 200 && r.res.headers.get('X-Bauwatch-Cache') === 'hit' && (await r.res.text()) === 'OLD');

  r = await run({ cached: 'OLD', network: async () => new Response('no', { status: 403 }) });
  check('#55: a 403 answers from the cache, marked', r.res?.headers.get('X-Bauwatch-Cache') === 'hit');

  r = await run({ cached: 'OLD', network: async () => { throw new TypeError('offline'); } });
  check('a network error answers from the cache, marked', r.res?.headers.get('X-Bauwatch-Cache') === 'hit');

  const t0 = Date.now();
  r = await run({ cached: 'OLD', network: later(TIMEOUT * 4, (res) => res(ok('LATE'))) });
  const took = Date.now() - t0;
  check('#55: a stalled answer falls back to the cache after the timeout', r.res?.headers.get('X-Bauwatch-Cache') === 'hit' && took < TIMEOUT * 3, `${took} ms`);
  await Promise.all(r.waits);
  check('#55: the late answer still updates the cache', (await r.store.get('data').text()) === 'LATE');

  r = await run({ cached: null, network: async () => new Response('down', { status: 503 }) });
  check('first visit, 503: the error answer passes through', r.res?.status === 503);

  r = await run({ cached: null, network: async () => { throw new TypeError('offline'); } });
  check('first visit, offline: the network error passes through', r.error instanceof TypeError || r.error?.name === 'TypeError');

  r = await run({ cached: null, network: later(TIMEOUT * 3, (res) => res(ok('SLOW'))) });
  check('first visit, slow: waits for the network instead of failing', r.res?.status === 200 && (await r.res.text()) === 'SLOW');
}

finish('Alle PWA-Tests bestanden.');
