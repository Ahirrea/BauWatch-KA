// sw.js — Service Worker für „Wo wird gebaut?" (Anforderung A-3).
//
// Klassisches Skript, bewusst kein `type: 'module'` (in Safari noch löchrig) und
// bewusst ohne Build-Toolchain (kein Workbox) — die Precache-Liste ist von Hand
// gepflegt, weil der Asset-Satz klein und unversioniert ist.
//
// ALLE Pfade relativ: die Seite liegt unter https://<user>.github.io/BauWatch-KA/.
// Ein einziger führender „/" würde auf den github.io-Root zeigen und die
// installierte App still unbenutzbar machen.
//
// ►► WARTUNGSPFLICHT ◄◄
// Ändert sich EINE Datei aus SHELL (index.html, impressum.html,
// datenschutz.html, styles.css, app.js, lib/*, vendor/leaflet/*, icons/*,
// Manifest), muss CACHE_SHELL hochgezählt werden.
// Sonst behalten bereits installierte Clients unbegrenzt die alte Fassung.
// Die Shell wird absichtlich alles-oder-nichts pro Version ausgetauscht: ein
// revalidierender Mix aus alter app.js und neuer styles.css wäre inkonsistent.
// Dasselbe gilt für JEDE neue HTML-Seite: ohne SHELL-Eintrag und Versions-Bump
// bekommen installierte Clients sie nie zu sehen (siehe ADR-002).
//
// Ausdrücklich NICHT vorhanden und auch nicht nachzurüsten (Nicht-Ziel „kein
// echtes Push", siehe A-2): kein `push`-, kein
// `notificationclick`-, kein `sync`-/`periodicsync`-Handler.

const CACHE_SHELL = 'bauwatch-shell-v49';
const CACHE_DATA = 'bauwatch-data-v1';

// App-Shell. `'./'` ist der Navigations-Einstieg (liefert index.html aus) und
// steht deshalb statt eines zweiten Eintrags „index.html" in der Liste.
// src/lib/classify.js und src/lib/transform.js fehlen hier mit Absicht: sie
// werden nur von den Node-Build-Skripten importiert, der Browser holt sie nie.
// scripts/test-pwa.mjs prüft das gegen den echten Importgraphen ab src/app.js.
const SHELL = [
  './',
  // Rechtstexte (A-4). Reine Textseiten ohne JS — sie sind mit drin, weil ein
  // Impressum, das offline verschwindet während die App offline weiterläuft,
  // eine unnötige Inkonsistenz wäre (E7 in A-4).
  'impressum.html',
  'datenschutz.html',
  'src/styles.css',
  'src/shell.css',
  'src/app.js',
  // Feature modules of the client (A-14/E11). scripts/test-pwa.mjs follows the
  // whole import graph from src/app.js and fails on any module missing here.
  'src/ui/districts.js',
  'src/ui/dom.js',
  'src/ui/feature-html.js',
  'src/ui/feed.js',
  'src/ui/filters.js',
  'src/ui/geo.js',
  'src/ui/history.js',
  'src/ui/list.js',
  'src/ui/locate.js',
  'src/ui/map.js',
  'src/ui/menu.js',
  'src/ui/panel.js',
  'src/ui/pick.js',
  'src/ui/pwa.js',
  'src/ui/route.js',
  'src/ui/search.js',
  'src/ui/state.js',
  'src/ui/stats.js',
  'src/ui/text.js',
  'src/ui/theme.js',
  'src/lib/boundary.js',
  'src/lib/changelog.js',
  'src/lib/format.js',
  'src/lib/geocode.js',
  'src/lib/i18n.js',
  'src/lib/modes.js',
  'src/lib/order.js',
  'src/lib/refresh.js',
  'src/lib/route.js',
  'src/lib/stats.js',
  'vendor/leaflet/leaflet.css',
  'vendor/leaflet/leaflet.js',
  'vendor/leaflet/images/layers.png',
  'vendor/leaflet/images/layers-2x.png',
  'vendor/leaflet/images/marker-icon.png',
  'vendor/leaflet/images/marker-icon-2x.png',
  'vendor/leaflet/images/marker-shadow.png',
  'manifest.webmanifest',
  'icons/icon.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-512-maskable.png',
  'icons/apple-touch-icon.png',
  // District boundaries (A-17, ADR-007): a committed static input that
  // changes only with a commit bumping CACHE_SHELL — shell, not data.
  'data/districts.geojson',
];

// Absolute Pfade einmalig aus den relativen Angaben ableiten — self.location ist
// das SW-Skript im Repo-Root, also genau die Scope-Wurzel.
const INDEX_URL = new URL('./', self.location).href;
const DATA_URL = new URL('data/baustellen.geojson', self.location).href;
const DATA_PATH = new URL(DATA_URL).pathname;
// data/changelog.json (A-6) — zweiter Datenpfad, dieselbe network-first-
// Behandlung wie baustellen.geojson (E7 in A-6: die bestehende Regel „Daten:
// network-first, Shell: cache-first" verallgemeinert sich mechanisch auf eine
// kleine, explizite Menge). Bewusst NICHT beim install-Prefetch dabei (siehe
// dort) — ein fehlender/veralteter Feed ist kein Grund, den allerersten
// Seitenaufruf zu verzögern oder scheitern zu lassen.
const CHANGELOG_URL = new URL('data/changelog.json', self.location).href;
const CHANGELOG_PATH = new URL(CHANGELOG_URL).pathname;
// data/history.json (A-16, ADR-006) — the third data path, same rule: the
// daily series is data, not shell, so network-first and not prefetched.
const HISTORY_PATH = new URL('data/history.json', self.location).pathname;
// data/cases.json (A-24, ADR-010) — the fourth: the archive per case.
const CASES_PATH = new URL('data/cases.json', self.location).pathname;
const DATA_PATHS = new Set([DATA_PATH, CHANGELOG_PATH, HISTORY_PATH, CASES_PATH]);
const SHELL_PATHS = new Set(SHELL.map((p) => new URL(p, self.location).pathname));

// --- Lebenszyklus ----------------------------------------------------------

self.addEventListener('install', (event) => {
  // Kein skipWaiting(): der Austausch passiert erst, wenn die Nutzerin im
  // Update-Banner „Neu laden" drückt (Entscheidung 4 in A-3 — primär A11y:
  // ein unerwarteter Reload räumt Filter, Suche und Kartenposition weg).
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_SHELL);
      // `cache: 'reload'` goes past the browser's HTTP cache, where Pages
      // lets a file stay fresh for 10 minutes. Without it, a version found
      // within those minutes was filled with the previous version's files
      // and kept them until the next CACHE_SHELL bump (#41). The data
      // prefetch below does the same.
      await cache.addAll(SHELL.map((url) => new Request(url, { cache: 'reload' })));

      // Den Datenstand einmal mitnehmen. Der allererste Seitenaufruf läuft noch
      // unkontrolliert am Service Worker vorbei — ohne diesen Schritt stünde
      // nach einem einzigen Besuch offline zwar die Shell, aber keine einzige
      // Baustelle bereit. Bewusst NICHT fatal: schlägt es fehl (Netz weg,
      // Quota), bleibt die Shell trotzdem installiert.
      try {
        const antwort = await fetch(new Request(DATA_URL, { cache: 'reload' }));
        if (antwort.ok) await ablegen(CACHE_DATA, new Request(DATA_URL), antwort.clone());
      } catch (err) {
        console.warn('[sw] Datenstand nicht vorgeladen:', err);
      }
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const namen = await caches.keys();
      await Promise.all(
        namen
          // Only our own: every site on ahirrea.github.io shares this
          // origin's cache storage, and the Lieferkarte keeps its offline
          // shell, data and tiles there (#42).
          .filter((n) => n.startsWith('bauwatch-') && n !== CACHE_SHELL && n !== CACHE_DATA)
          .map((n) => caches.delete(n))
      );
      await self.clients.claim();
    })()
  );
});

// Nur nutzerausgelöst (Klick im Update-Banner), nie von selbst.
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

// --- Strategien ------------------------------------------------------------

// Schreiben darf nie den Antwortpfad kippen: ist die Quota erschöpft, bekommt
// die Seite trotzdem ihre Netzantwort.
async function ablegen(cacheName, request, response) {
  try {
    const cache = await caches.open(cacheName);
    await cache.put(request, response);
  } catch (err) {
    console.warn('[sw] konnte nicht cachen:', request.url, err);
  }
}

// Navigation: cache-first aus dem Precache — aber PFADBEWUSST (ADR-002).
//
// Bis A-4 gab es genau eine Seite, und diese Funktion beantwortete jede
// Navigation mit INDEX_URL. Mit einer zweiten HTML-Seite wird daraus ein
// stiller Fehler: installierte Clients bekämen unter …/impressum.html die
// Kartenseite. Kein Fehler, keine Meldung — die falsche Seite. Deshalb zuerst
// der ANGEFRAGTE Pfad, INDEX_URL nur noch als Offline-Rückfall.
async function navigationAntwort(request) {
  const url = new URL(request.url);

  // Eigene precachete Seite? Dann die — unabhängig von einem Query-String,
  // der an einer statischen Seite ohnehin nichts ändert.
  if (SHELL_PATHS.has(url.pathname)) {
    const seite = await caches.match(new URL(url.pathname, self.location).href, { ignoreVary: true });
    if (seite) return seite;
  }

  // Unbekannter Pfad: ins Netz, damit GitHub Pages seine echte 404-Seite
  // ausliefern darf, statt dass wir sie mit der Karte überdecken.
  try {
    return await fetch(request);
  } catch (netzfehler) {
    // Offline und keine passende Seite im Cache — die Startseite ist die
    // brauchbarere Antwort als die Browser-Fehlerseite. A redirect, not the
    // start page's body (#54): served under the requested path, e.g. the
    // Atom feed's, every relative path of the page pointed into that path's
    // folder, and it stayed unstyled at "wird geladen …".
    if (await caches.match(INDEX_URL)) return Response.redirect(INDEX_URL, 302);
    throw netzfehler;
  }
}

// Shell-Assets: cache-first, bei Miss aus dem Netz und nachlegen.
async function shellAntwort(request) {
  const treffer = await caches.match(request, { ignoreVary: true });
  if (treffer) return treffer;
  const antwort = await fetch(request);
  if (antwort && antwort.ok) await ablegen(CACHE_SHELL, request, antwort.clone());
  return antwort;
}

// Daten: network-first — schützt das Erfolgskriterium „nie älter als der letzte
// Action-Lauf". Aus dem Cache nur, wenn das Netz nicht liefert, dann aber
// gekennzeichnet, damit die Seite „offline, Stand von X" anzeigen kann.
//
// "Nicht liefert" means three things since #55: a network error, an answer
// without `ok` (a 503 from Pages, a 403 from a proxy — before, those reached
// the page as "konnten nicht geladen werden" although a copy was cached), and
// no answer within DATA_TIMEOUT_MS (a stalled response left the list at
// "wird geladen …" for good). After a timeout the network request keeps
// running and a late answer still updates the cache — the page picks it up
// on its next load (#50 does not count a cached answer as fresh).
const DATA_TIMEOUT_MS = 4000;

async function ausDemCache(request) {
  const treffer = await caches.match(request, { ignoreVary: true });
  if (!treffer) return null;
  const headers = new Headers(treffer.headers);
  headers.set('X-Bauwatch-Cache', 'hit');
  return new Response(await treffer.blob(), {
    status: 200,
    statusText: 'OK',
    headers,
  });
}

async function datenAntwort(request, event) {
  const netz = (async () => {
    const antwort = await fetch(request);
    if (antwort && antwort.ok) await ablegen(CACHE_DATA, request, antwort.clone());
    return antwort;
  })();
  // Keeps the worker alive until a late answer is in the cache.
  if (event) event.waitUntil(netz.catch(() => {}));

  let timer;
  const frist = new Promise((resolve) => {
    timer = setTimeout(() => resolve(null), DATA_TIMEOUT_MS);
  });
  let antwort = null;
  let netzfehler = null;
  try {
    antwort = await Promise.race([netz, frist]);
  } catch (err) {
    netzfehler = err;
  }
  clearTimeout(timer);
  if (antwort && antwort.ok) return antwort;

  const kopie = await ausDemCache(request);
  if (kopie) return kopie;
  // Nothing cached (first visit): pass on what the network did — its error,
  // its non-ok answer, or, after a timeout, the answer whenever it comes.
  if (netzfehler) throw netzfehler;
  return antwort || netz;
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return; // alles andere ungefiltert durchlassen

  const url = new URL(request.url);
  // Fremde Origins bewusst NICHT abfangen: OSM-Kacheln (nur Besuchtes cachen ist
  // deren Nutzungsregel) und Nominatim (Adress-Eingaben gehören nicht in einen
  // Cache, ein gecachtes Geocoding-Ergebnis wäre ohnehin wertlos).
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(navigationAntwort(request));
    return;
  }
  if (DATA_PATHS.has(url.pathname)) {
    event.respondWith(datenAntwort(request, event));
    return;
  }
  if (SHELL_PATHS.has(url.pathname)) {
    event.respondWith(shellAntwort(request));
  }
});
