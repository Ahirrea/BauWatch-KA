// harness.mjs — what the browser tests stand on (#78): a small static server
// that can misbehave on request, a stand-in for every external service, and
// the measurements several tests share.
//
// The failures come from the server, not from Playwright's network emulation:
// setOffline() and route() do not reach the service worker's own fetches.

import { createServer } from 'node:http';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { extname, join, normalize, sep } from 'node:path';
import { ROOT } from '../client-modules.mjs';
import { CASES, CHANGELOG, HISTORY, PLACES, ROUTE, SNAPSHOT } from './fixtures.mjs';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.geojson': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.xml': 'application/atom+xml; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};

// The page lives below a sub-path on GitHub Pages; served the same way here,
// a leading "/" in an asset path fails the tests instead of only production.
const BASE = '/BauWatch-KA/';

/**
 * Serves the repository. `files` maps a path to a body (object = JSON) or a
 * status number that replaces the file; `offline = true` drops every
 * connection. Both may change while a test runs.
 */
export async function startServer(files = {}) {
  const site = { files: { ...files }, offline: false, requests: [] };
  const server = createServer(async (req, res) => {
    if (site.offline) return req.socket.destroy();
    const { pathname } = new URL(req.url, 'http://localhost');
    if (!pathname.startsWith(BASE)) return res.writeHead(404).end();
    const path = decodeURIComponent(pathname.slice(BASE.length)) || 'index.html';
    site.requests.push(path);
    const replaced = site.files[path];
    if (typeof replaced === 'number') return res.writeHead(replaced).end();
    let body = replaced;
    if (body === undefined) {
      const file = normalize(join(ROOT, path));
      if (!file.startsWith(ROOT + sep)) return res.writeHead(404).end();
      body = await readFile(file).catch(() => null);
      if (body === null) return res.writeHead(404).end();
    } else if (typeof body === 'object') {
      body = JSON.stringify(body);
    }
    // Pages lets the browser keep every file for 10 minutes; without that
    // header here, #41 (a new version precached from old files) cannot show.
    res.writeHead(200, {
      'content-type': MIME[extname(path)] ?? 'application/octet-stream',
      'cache-control': 'max-age=600',
    });
    res.end(body);
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  site.url = `http://localhost:${server.address().port}${BASE}`;
  site.close = () => {
    server.closeAllConnections();
    return new Promise((resolve) => server.close(resolve));
  };
  return site;
}

export const FIXTURE_FILES = {
  'data/baustellen.geojson': SNAPSHOT,
  'data/changelog.json': CHANGELOG,
  'data/history.json': HISTORY,
  'data/cases.json': CASES,
};

/** Playwright from node_modules (CI), or the one a cloud session has globally. */
export async function launchBrowser() {
  const require = createRequire(import.meta.url);
  let playwright;
  for (const name of ['playwright-core', 'playwright']) {
    try {
      playwright = require(name);
      break;
    } catch (err) {
      if (err.code !== 'MODULE_NOT_FOUND') throw err;
    }
  }
  if (!playwright) {
    throw new Error('Playwright is missing. Run: npm install && npx playwright-core install chromium');
  }
  // A cloud session's own Chromium, whatever build number Playwright expects.
  const image = '/opt/pw-browsers/chromium';
  return playwright.chromium.launch({
    ...(existsSync(image) ? { executablePath: image } : {}),
    // Nothing but the test server exists, also for a test without the
    // stand-ins below.
    args: ['--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE localhost'],
  });
}

// 1 × 1 px, grey: the map needs an image, no test needs a real tile.
const TILE = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mM8c+bMfwAGgAL+3n1zJwAAAABJRU5ErkJggg==',
  'base64'
);

/**
 * Stands in for the three services the page talks to. Anything else that
 * leaves the origin is recorded in `unexpected`, and the runner fails the
 * test: a new third party needs a line in datenschutz.html first.
 */
async function fakeOutside(context, origin) {
  const outside = { nominatim: [], routing: [], unexpected: [], routingStatus: 200, holdSearch: null };
  const json = (route, body, status = 200) =>
    route.fulfill({ status, json: body, headers: { 'access-control-allow-origin': '*' } });
  await context.route(
    (url) => url.origin !== origin && url.protocol.startsWith('http'),
    async (route) => {
      const url = new URL(route.request().url());
      if (url.host === 'tile.openstreetmap.org') return route.fulfill({ contentType: 'image/png', body: TILE });
      if (url.host === 'nominatim.openstreetmap.org') {
        const q = url.searchParams.get('q') ?? '';
        outside.nominatim.push(q);
        if (outside.holdSearch) await outside.holdSearch;
        const hits = structuredClone(PLACES[q.split(/[\s,]/)[0]] ?? []);
        // Without a language of its own the request gets the browser's, and
        // with it other spellings of the city.
        if (url.searchParams.get('accept-language') !== 'de') {
          for (const { address } of hits) if (address.city) address.city = 'Карлсруэ';
        }
        return json(route, hits.slice(0, Number(url.searchParams.get('limit') ?? 10)));
      }
      if (url.host === 'routing.openstreetmap.de') {
        outside.routing.push(url.pathname);
        return json(route, { code: 'Ok', routes: [{ geometry: { coordinates: ROUTE } }] }, outside.routingStatus);
      }
      outside.unexpected.push(url.href);
      return route.abort();
    }
  );
  return outside;
}

export const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
export const DESKTOP = { viewport: { width: 1280, height: 800 } };

/**
 * One isolated visit: its own server, browser context and page. The service
 * worker is off unless a test is about it, so no other test depends on when
 * it takes over. `httpCache` keeps the browser's own cache, which Playwright
 * turns off as soon as a request is routed: such a test has no stand-ins for
 * the services outside, and their requests fail.
 */
export async function visit(browser, { files, serviceWorker = false, httpCache = false, ...options } = {}) {
  const site = await startServer({ ...FIXTURE_FILES, ...files });
  const context = await browser.newContext({
    ...DESKTOP,
    locale: 'de-DE',
    timezoneId: 'Europe/Berlin',
    colorScheme: 'light',
    serviceWorkers: serviceWorker ? 'allow' : 'block',
    ...options,
  });
  context.setDefaultTimeout(10_000);
  const outside = httpCache ? { unexpected: [] } : await fakeOutside(context, new URL(site.url).origin);
  // src/ui/map.js keeps the Leaflet map to itself; catch it at creation.
  await context.addInitScript(() => {
    let leaflet;
    Object.defineProperty(window, 'L', {
      configurable: true,
      get: () => leaflet,
      set(value) {
        const create = value.map;
        value.map = (...args) => (window.__map = create(...args));
        leaflet = value;
      },
    });
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (err) => errors.push(`uncaught: ${err.message}`));
  page.on('console', (msg) => msg.type() === 'error' && errors.push(`console: ${msg.text()}`));
  return {
    page,
    context,
    site,
    outside,
    errors,
    async close() {
      await context.close();
      await site.close();
    },
  };
}

/** Opens the map page and waits until the snapshot is rendered. */
export async function openMap(page, site) {
  await page.goto(site.url);
  await page.waitForSelector('#liste li', { state: 'attached' });
  await settled(page);
}

// --- Reading the page ------------------------------------------------------------

// What measure() in src/ui/panel.js hands to the CSS, and the box it comes from.
const MEASURED = [
  ['--sheet-collapsed', 'panel-head', 'height'],
  ['--searchbar-bottom', 'searchbar', 'bottom'],
  ['--quick-width', 'quick', 'width'],
  ['--quick-bottom', 'quick', 'bottom'],
  ['--pick-height', 'pick-card', 'height'],
];
// Long enough for a busy machine. After that the test goes on and its own
// assertion says what is wrong; a timeout in here would not.
const MEASURE_LIMIT_MS = 3000;

/**
 * Waits until map, sheet and popup have come to rest. It asks for running
 * animations instead of comparing positions alone: on a busy machine an
 * animation that has not taken its first step looks exactly like rest.
 *
 * The same goes for a new window size (#89): the layout has it at once, the
 * page hears of it with its next frame. Until then the old measurements stand
 * still too. So two frames must have passed, and after a new size the
 * measurements must fit; without one, nothing here forgives a wrong one.
 */
export async function settled(page) {
  await page.evaluate(() => {
    const still = (window.__still = { at: '', looks: 0, frames: 0, since: performance.now(), size: window.__still?.size });
    requestAnimationFrame(() => requestAnimationFrame(() => (still.frames = 2)));
  });
  await page.waitForFunction(
    ({ measured, limit }) => {
      const still = window.__still;
      const map = window.__map;
      const c = map.getCenter();
      const popups = [...document.querySelectorAll('.leaflet-popup')].map((p) => p.getBoundingClientRect().top);
      // Reading the layout first starts a transition that is still pending.
      const at = [c.lat, c.lng, map.getZoom(), document.getElementById('panel').offsetHeight, ...popups].join();
      // Leaflet has no public flag for these two; the vendored copy is pinned.
      const moving = map._animatingZoom || map._panAnim?._inProgress || document.getAnimations().length > 0;
      const tokens = document.documentElement.style;
      const fits = measured.every(
        ([token, id, side]) =>
          parseFloat(tokens.getPropertyValue(token)) === Math.ceil(document.getElementById(id).getBoundingClientRect()[side])
      );
      const size = `${window.innerWidth} × ${window.innerHeight}`;
      const heard = still.frames === 2 && (size === still.size || fits || performance.now() - still.since > limit);
      still.looks = at === still.at && !moving && heard ? still.looks + 1 : 0;
      still.at = at;
      if (still.looks < 2) return false;
      still.size = size;
      return true;
    },
    { measured: MEASURED, limit: MEASURE_LIMIT_MS },
    { polling: 60 }
  );
}

/** The ids of the listed sites, in order. */
export const listedIds = (page) =>
  page.$$eval('#liste li', (rows) => rows.map((li) => li.dataset.key.replace(/^id:/, '')));

export const markerCount = (page) => page.locator('.leaflet-overlay-pane path.m-marker').count();

export const row = (page, id) => page.locator(`#liste li[data-key="id:${id}"] .list-item-btn`);

export const text = async (page, selector) => (await page.locator(selector).textContent()).replace(/\s+/g, ' ').trim();

export const camera = (page) =>
  page.evaluate(() => ({ ...window.__map.getCenter(), zoom: window.__map.getZoom() }));

export const sheetState = (page) => page.getAttribute('#panel', 'data-sheet');

/**
 * The part of the map nothing covers, measured from the elements themselves
 * and not from the app's own insets — those are what is being tested.
 */
export const uncoveredMap = (page) =>
  page.evaluate(() => {
    const box = (id) => document.getElementById(id).getBoundingClientRect();
    const [panel, bar, credits, quick] = [box('panel'), box('searchbar'), box('map-credits'), box('quick')];
    const desktop = window.matchMedia('(min-width: 900px)').matches;
    // While a point is chosen the card is all that covers the map (A-23).
    if (!document.getElementById('pick-card').hidden) {
      return { left: desktop ? box('pick-card').right : 0, top: 0, right: window.innerWidth, bottom: credits.top };
    }
    if (desktop) {
      return { left: panel.right, top: quick.bottom, right: window.innerWidth, bottom: credits.top };
    }
    const collapsed = document.getElementById('panel').dataset.sheet === 'collapsed';
    return { left: 0, top: Math.max(bar.bottom, quick.bottom), right: window.innerWidth, bottom: collapsed ? credits.top : panel.top };
  });

/** Where a [lat, lon] sits on screen, relative to the middle of the uncovered map. */
export async function offCentre(page, latLon) {
  const free = await uncoveredMap(page);
  const p = await page.evaluate((ll) => ({ ...window.__map.latLngToContainerPoint(ll) }), latLon);
  return { x: p.x - (free.left + free.right) / 2, y: p.y - (free.top + free.bottom) / 2 };
}
