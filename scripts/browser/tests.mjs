// tests.mjs — the browser tests (#78). Each one guards a rule that npm test
// cannot see because it only exists in the running page; the requirement or
// backlog number names where the rule comes from.
//
// Sites are addressed by id, never by title: real titles repeat, and a click
// on the wrong row reads like a bug in the code.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from '../client-modules.mjs';
import { haversineKm } from '../../src/lib/route.js';
import { ON_ROUTE_BY_BIKE, PLACES, SNAPSHOT, XSS_TITLE, site as siteOf } from './fixtures.mjs';
import {
  PHONE,
  camera,
  listedIds,
  markerCount,
  offCentre,
  openMap,
  row,
  settled,
  sheetState,
  text,
  uncoveredMap,
} from './harness.mjs';

export const TESTS = [];
const test = (name, options, run) => {
  const { expectsErrors = false, ...rest } = options;
  TESTS.push({ name, options: rest, run, expectsErrors });
};

const readRepo = (path) => readFileSync(join(ROOT, path), 'utf8');
const ALL_IDS = SNAPSHOT.features.map((f) => f.properties.id);
const idsWhere = (pred) => SNAPSHOT.features.map((f) => f.properties).filter(pred).map((p) => p.id);
const sorted = (ids) => [...ids].sort();

const segment = (page, group, value) => page.locator(`.filter-group[data-filter="${group}"] button[data-value="${value}"]`);
const closureCounts = async (page) =>
  Object.fromEntries(
    await page.$$eval('.seg-count', (spans) => spans.map((s) => [s.dataset.count, s.textContent]))
  );
const storage = (page) => page.evaluate(() => ({ ...localStorage }));
const popup = (page) => page.locator('.leaflet-popup');

/** Popup and marker of a site lie in the part of the map nothing covers. */
async function assertPopupVisible(page, id) {
  // By content: the previous popup is still fading out next to the new one.
  const mine = popup(page).filter({ hasText: siteOf(id).titel });
  await mine.waitFor();
  await settled(page);
  const free = await uncoveredMap(page);
  const box = await mine.boundingBox();
  const at = `popup ${JSON.stringify(box)} in ${JSON.stringify(free)}`;
  assert.ok(box.x >= free.left - 1 && box.x + box.width <= free.right + 1, `popup cut off sideways: ${at}`);
  assert.ok(box.y >= free.top - 1 && box.y + box.height <= free.bottom + 1, `popup covered above or below: ${at}`);
  const marker = await page.evaluate((ll) => ({ ...window.__map.latLngToContainerPoint(ll) }), siteOf(id).latLon);
  assert.ok(marker.y + 8 <= free.bottom + 1, `marker covered: y ${marker.y}, free down to ${free.bottom}`);
}

async function assertCentred(page, latLon, what) {
  await settled(page);
  const off = await offCentre(page, latLon);
  assert.ok(Math.hypot(off.x, off.y) <= 20, `${what} is ${Math.round(off.x)}/${Math.round(off.y)} px off the centre`);
}

// --- What a site says about itself --------------------------------------------------

// F-001 has a kind of work, F-002 a cryptic code, F-003 an empty field and
// F-004 none at all.
const mixedArt = structuredClone(SNAPSHOT);
const setArt = (id, art) => Object.assign(mixedArt.features.find((f) => f.properties.id === id).properties, art);
setArt('F-001', { art: 'Strom bzw. TK-Versorgung' });
setArt('F-002', { art: 'Baustelle (K12)', artCode: 'K12', artKnown: false });
setArt('F-003', { art: '' });
setArt('F-004', { art: undefined, artKnown: undefined });

for (const [device, options] of [['desktop', {}], ['phone', PHONE]]) {
  test(`kind of work (${device}): in card and popup, and no gap where it is unknown (#83)`, { ...options, files: { 'data/baustellen.geojson': mixedArt } }, async ({ page, site }) => {
    await openMap(page, site);
    // By script: on a phone the rows sit in the collapsed sheet.
    const open = async (id) => {
      await row(page, id).evaluate((btn) => btn.click());
      // The previous popup is still fading out, on the second round with the
      // same title.
      await page.waitForFunction(
        (title) => {
          const all = document.querySelectorAll('.leaflet-popup');
          return all.length === 1 && all[0].textContent.includes(title);
        },
        siteOf(id).titel
      );
      return popup(page);
    };
    for (const lang of ['de', 'en']) {
      await page.evaluate((l) => document.querySelector(`[data-lang="${l}"]`).click(), lang);
      assert.equal(await row(page, 'F-001').locator('.item-art').textContent(), 'Strom bzw. TK-Versorgung');
      // It shares the badges' line, so the card grows by nothing.
      const middles = await row(page, 'F-001').locator('.item-badges > *').evaluateAll((all) =>
        all.map((e) => e.getBoundingClientRect()).map((r) => (r.top + r.bottom) / 2)
      );
      assert.equal(middles.length, 3);
      assert.ok(Math.max(...middles) - Math.min(...middles) < 2, `the card's last line is broken up: ${middles}`);
      assert.equal(await (await open('F-001')).locator('.popup-art').textContent(), 'Strom bzw. TK-Versorgung');

      for (const id of ['F-002', 'F-003', 'F-004']) {
        const mine = await open(id);
        assert.equal(await row(page, id).locator('.item-art').count(), 0, `${id}: empty element in the card`);
        assert.equal(await mine.locator('.popup-art').count(), 0, `${id}: empty line in the popup`);
        for (const said of [await row(page, id).textContent(), await mine.locator('.leaflet-popup-content').textContent()]) {
          assert.doesNotMatch(said, /undefined|K12|·\s*(·|$)/);
        }
      }
    }
  });
}

// --- Start ------------------------------------------------------------------------

for (const [device, options] of [['desktop', {}], ['phone', PHONE]]) {
  test(`start (${device}): map, list and status line show the same sites`, options, async ({ page, site }) => {
    await openMap(page, site);
    assert.deepEqual(await listedIds(page), ALL_IDS);
    assert.equal(await markerCount(page), ALL_IDS.length);
    assert.equal(await text(page, '#list-status'), `${ALL_IDS.length} Baustellen`);
    assert.equal((await camera(page)).zoom, 13);
    await assertCentred(page, [49.0094, 8.4044], 'the Marktplatz'); // A-14/E13

    // #34: `display` set outside [open] shows a dialog nobody opened.
    for (const id of ['#menu', '#route-dialog']) {
      assert.equal(await page.$eval(id, (d) => getComputedStyle(d).display), 'none');
    }
    // The dataset is third-party text: shown as text, never run as markup.
    assert.ok((await row(page, 'F-010').textContent()).includes(XSS_TITLE));
    await page.evaluate(() => document.querySelector('#liste li[data-key="id:F-010"] button').click());
    await popup(page).waitFor();
    assert.ok((await popup(page).textContent()).includes(XSS_TITLE));
    assert.equal(await page.evaluate(() => window.__xss), undefined);
  });
}

const committed = Object.fromEntries(
  ['data/baustellen.geojson', 'data/changelog.json', 'data/history.json'].map((f) => [f, undefined])
);
test('start: the committed snapshot renders completely, in all three tabs', { files: committed }, async ({ page, site }) => {
  const { features } = JSON.parse(readRepo('data/baustellen.geojson'));
  await openMap(page, site);
  assert.equal((await listedIds(page)).length, features.length);
  assert.equal(await markerCount(page), features.length);
  const counts = await closureCounts(page);
  assert.equal(Number(counts.voll) + Number(counts.teil) + Number(counts.gering), features.length);
  await page.click('#tab-statistik');
  await page.locator('#stats h3').first().waitFor();
  await page.click('#tab-neu');
  await page.locator('.whats-new-run').first().waitFor();
});

test('start: without JavaScript the credits are there', { javaScriptEnabled: false }, async ({ page, site }) => {
  await page.goto(site.url);
  // A licence condition, so it must not depend on a script or a data fetch.
  assert.match(await text(page, '#attribution'), /Stadt Karlsruhe, Lizenz CC-BY 4\.0/);
  assert.ok(await page.locator('#attribution').isVisible());
  assert.ok(await page.locator('#map-credits a[href="impressum.html"]').isVisible());
  assert.ok(await page.locator('#map-credits a[href="datenschutz.html"]').isVisible());
  assert.ok(!(await page.locator('#quick').isVisible()), 'buttons that do nothing');
});

// --- The buttons on the map (A-21) -------------------------------------------------

/** What a tap in the middle of the element would hit is the element itself. */
const onTop = (page, selector) =>
  page.$eval(selector, (e) => {
    const r = e.getBoundingClientRect();
    return e.contains(document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2));
  });
const routeName = (page) => page.getAttribute('#route-btn', 'aria-label');

// Phones upright and landscape, the narrowest side panel layout, desktop.
const SIZES = [[320, 640], [360, 640], [399, 800], [414, 800], [568, 320], [667, 375], [740, 360], [900, 700], [1280, 760]];
for (const lang of ['de', 'en']) {
  test(`buttons (${lang}): free on every layout, clear of search bar, zoom and edge (A-21/E6)`, {}, async ({ page, site }) => {
    await openMap(page, site);
    await page.evaluate((l) => document.querySelector(`[data-lang="${l}"]`).click(), lang);
    for (const [width, height] of SIZES) {
      await page.setViewportSize({ width, height });
      await settled(page);
      const at = `${width} × ${height}`;
      const boxes = await page.evaluate(() =>
        Object.fromEntries(
          [...document.querySelectorAll('.quick-btn:not([hidden]), #searchbar, .leaflet-control-zoom, #panel')].map((e) => {
            const { left, top, right, bottom } = e.getBoundingClientRect();
            return [e.id || 'zoom', { left, top, right, bottom }];
          })
        )
      );
      const buttons = Object.keys(boxes).filter((id) => id.endsWith('-btn'));
      assert.ok(buttons.includes('route-btn'));
      for (const id of buttons) {
        const b = boxes[id];
        assert.ok(b.left >= 0 && b.right <= width, `${at}: ${id} leaves the screen`);
        assert.ok(await onTop(page, `#${id}`), `${at}: ${id} is covered`);
        for (const [other, o] of Object.entries(boxes)) {
          if (other === id) continue;
          const apart = b.right <= o.left || o.right <= b.left || b.bottom <= o.top || o.bottom <= b.top;
          assert.ok(apart, `${at}: ${id} overlaps ${other}`);
        }
      }
    }
    // Desktop, panel collapsed: one line with "Liste anzeigen".
    await page.click('#panel-collapse');
    await settled(page);
    const [open, quick] = await Promise.all([page.locator('#panel-open').boundingBox(), page.locator('#quick').boundingBox()]);
    assert.ok(open.x + open.width <= quick.x, '"Liste anzeigen" lies under the buttons');
    assert.ok(await onTop(page, '#panel-open'));
  });
}

test('buttons: a full sheet takes them out of the tab order (A-21/E6)', PHONE, async ({ page, site }) => {
  await openMap(page, site);
  const focusable = () => page.$eval('#route-btn', (b) => (b.focus(), document.activeElement === b));
  assert.ok(await focusable());
  await page.tap('#sheet-handle');
  await settled(page);
  await page.tap('#sheet-handle');
  await settled(page);
  assert.equal(await sheetState(page), 'full');
  await page.evaluate(() => document.activeElement.blur());
  assert.ok(!(await focusable()));
});

for (const [device, options] of [['desktop', {}], ['phone', PHONE]]) {
  test(`buttons (${device}): a popup never opens under them (A-21)`, options, async ({ page, site }) => {
    await openMap(page, site);
    // The marker right below the buttons: its popup needs the space they take.
    await page.evaluate((ll) => {
      const map = window.__map;
      const r = document.getElementById('route-btn').getBoundingClientRect();
      const p = map.latLngToContainerPoint(ll);
      map.panBy([p.x - (r.left + r.right) / 2, p.y - r.bottom - 30], { animate: false });
    }, siteOf('F-001').latLon);
    await page.evaluate(() => document.querySelector('#liste li[data-key="id:F-001"] button').click());
    await assertPopupVisible(page, 'F-001');
  });

  test(`route (${device}): the button sets up, manages and brings back, and says so (A-21/E3)`, options, async ({ page, site }) => {
    await openMap(page, site);
    const button = page.locator('#route-btn');
    const dialog = page.locator('#route-dialog');
    const filled = () => button.evaluate((b) => b.classList.contains('is-active'));
    const focused = () => page.evaluate(() => document.activeElement.id);
    assert.equal(await routeName(page), 'Mein Arbeitsweg einrichten');
    assert.ok(!(await filled()));
    assert.equal(await page.locator('#menu .route-section').count(), 0); // one entry, not two

    // Every way out returns focus to the button.
    const outside = { x: 5, y: (page.viewportSize().height * 3) / 4 };
    for (const close of [
      () => page.keyboard.press('Escape'),
      () => dialog.locator('.menu-head button').click(),
      () => page.mouse.click(outside.x, outside.y),
    ]) {
      await button.click();
      assert.equal(await focused(), 'route-start');
      await close();
      await dialog.waitFor({ state: 'hidden' });
      assert.equal(await focused(), 'route-btn');
    }

    // Enter in the field, not a click: that one reports the point 0/0, which
    // must not count as a click beside the dialog.
    await button.click();
    await page.fill('#route-start', 'Startweg 12');
    await page.fill('#route-ziel', 'Zielweg');
    await page.press('#route-ziel', 'Enter');
    await page.locator('#route-row.is-shown').waitFor();
    assert.equal(await routeName(page), 'Mein Arbeitsweg ändern oder ausblenden');
    assert.ok(await filled());

    await button.click();
    await page.click('#route-hide-saved');
    assert.ok(!(await dialog.isVisible()));
    assert.equal(await page.locator('path.m-route').count(), 0);
    assert.equal(await routeName(page), 'Mein Arbeitsweg anzeigen');
    assert.ok(!(await filled()));

    await button.click();
    await page.locator('path.m-route').waitFor();
    assert.ok(!(await dialog.isVisible()), 'bringing the route back asks something');
    await page.evaluate(() => document.querySelector('[data-lang="en"]').click());
    assert.equal(await routeName(page), 'My commute: change or hide');
  });
}

test('route: closing the dialog drops the request (A-21/E7)', {}, async ({ page, site, outside }) => {
  await openMap(page, site);
  let answer;
  outside.holdSearch = new Promise((resolve) => (answer = resolve));
  await page.click('#route-btn');
  await page.fill('#route-start', 'Startweg 12');
  await page.fill('#route-ziel', 'Zielweg');
  const answered = page.waitForResponse(/nominatim/);
  await page.click('#route-submit');
  await page.keyboard.press('Escape');
  answer();
  await (await answered).finished();
  outside.holdSearch = null;
  // Again, now in the second's pause between start and destination.
  await page.click('#route-btn');
  const again = page.waitForResponse(/nominatim/);
  await page.click('#route-submit');
  await (await again).finished();
  await page.keyboard.press('Escape');
  await page.waitForTimeout(1500);
  assert.equal(outside.nominatim.length, 2, 'the destination was still asked for');
  assert.deepEqual(outside.routing, []);
  assert.deepEqual(await storage(page), {});
  assert.deepEqual(await listedIds(page), ALL_IDS);
  // The form is free again.
  await setUpRoute(page);
  assert.deepEqual(await listedIds(page), ON_ROUTE_BY_BIKE);
});

test('start: after a failed load the error stays', { files: { 'data/baustellen.geojson': 503 }, expectsErrors: true }, async ({ page, site }) => {
  await page.goto(site.url);
  await page.locator('#list-status.is-error').waitFor();
  const error = await text(page, '#list-status');
  assert.match(error, /konnten nicht geladen werden/);
  // No number before data: a 0 would read as "none of this kind" (A-12).
  assert.deepEqual(await closureCounts(page), { voll: '', teil: '', gering: '' });
  // #49: neither a filter nor the language may turn it into filter advice.
  await segment(page, 'ampel', 'voll').click();
  assert.equal(await text(page, '#list-status'), error);
  await page.click('#menu-btn');
  await page.click('[data-lang="en"]');
  assert.match(await text(page, '#list-status'), /couldn’t be loaded/);
  assert.equal(await text(page, '#stand'), 'not available');
});

// --- Filters ----------------------------------------------------------------------

test('filters: the Sperrgrad numbers stand still and each delivers its number (A-12/E3)', {}, async ({ page, site }) => {
  await openMap(page, site);
  const all = await closureCounts(page);
  assert.deepEqual(all, { voll: '3', teil: '6', gering: '3' });
  for (const level of ['voll', 'teil', 'gering']) {
    await segment(page, 'ampel', level).click();
    assert.deepEqual(await closureCounts(page), all, `the numbers moved on "${level}"`);
    assert.deepEqual(await listedIds(page), idsWhere((p) => p.ampel === level));
    assert.equal(await markerCount(page), Number(all[level]));
  }
  // The other groups do move them.
  await segment(page, 'verkehrsmittel', 'oepnv').click();
  assert.deepEqual(await closureCounts(page), { voll: '1', teil: '1', gering: '0' });
  // A level at 0 keeps its button — it is the way back.
  assert.ok(await segment(page, 'ampel', 'gering').isVisible());
});

test('filters: remaining duration, and one reset for all groups (A-18)', {}, async ({ page, site }) => {
  await openMap(page, site);
  const reset = page.locator('#filter-reset');
  assert.ok(!(await reset.isVisible()));
  await segment(page, 'restdauer', '7').click();
  assert.deepEqual(await listedIds(page), ['F-001', 'F-004', 'F-008', 'F-010']);
  await segment(page, 'restdauer', '30').click();
  assert.equal((await listedIds(page)).length, 8);
  await segment(page, 'verkehrsmittel', 'rad').click();
  await segment(page, 'ampel', 'voll').click();
  assert.deepEqual(await listedIds(page), ['F-001']);

  await reset.focus();
  await page.keyboard.press('Enter');
  assert.deepEqual(await listedIds(page), ALL_IDS);
  assert.ok(!(await reset.isVisible()));
  assert.equal(await page.locator('.filters button.is-active:not([data-value="alle"])').count(), 0);
  // The button is gone; focus must not fall back to <body> (A-18/E6).
  assert.equal(await page.evaluate(() => document.activeElement.id), 'tab-liste');
});

test('filters: a district delivers its number, is outlined and fitted (A-17)', {}, async ({ page, site }) => {
  await openMap(page, site);
  const { district } = siteOf('F-005');
  const expected = idsWhere((p) => p.district === district);
  const label = await page.locator(`#filter-district option[value="${district}"]`).textContent();
  assert.equal(label, `${district} (${expected.length})`);
  // Districts without a site stay choosable.
  assert.ok((await page.locator('#filter-district option').count()) > 20);

  await page.selectOption('#filter-district', district);
  await settled(page);
  assert.deepEqual(await listedIds(page), expected);
  const outline = page.locator('.leaflet-districts-pane path.m-district');
  assert.equal(await outline.count(), 1);
  const free = await uncoveredMap(page);
  const box = await outline.boundingBox();
  assert.ok(box.x >= free.left && box.x + box.width <= free.right + 2, 'the outline reaches under the panel');
  assert.ok(box.height > (free.bottom - free.top) / 4 || box.width > (free.right - free.left) / 4, 'the outline is not fitted');

  await page.selectOption('#filter-district', 'alle');
  await assertCentred(page, [49.0094, 8.4044], 'the Marktplatz');
  assert.equal(await outline.count(), 0);
  assert.deepEqual(await listedIds(page), ALL_IDS);
});

// --- Selection --------------------------------------------------------------------

test('selection (desktop): never changes the zoom, popup beside the panel (A-11)', {}, async ({ page, site }) => {
  await openMap(page, site);
  // F-006 lies under the panel's edge, F-007 at the top, F-012 at the bottom.
  for (const id of ['F-001', 'F-006', 'F-007', 'F-012']) {
    await page.evaluate(() => window.__map.setView([49.0094, 8.4044], 13, { animate: false }));
    await row(page, id).click();
    await assertPopupVisible(page, id);
    assert.equal((await camera(page)).zoom, 13, `selecting ${id} changed the zoom`);
    assert.equal(await page.locator('#liste li.is-selected').getAttribute('data-key'), `id:${id}`);
  }
  // A site in the middle with room for its popup moves nothing at all.
  await page.evaluate((ll) => window.__map.setView(ll, 15, { animate: false }), [49.0094, 8.388]);
  const before = await camera(page);
  await row(page, 'F-001').click();
  await assertPopupVisible(page, 'F-001');
  assert.deepEqual(await camera(page), before);
});

test('selection: emphasis follows the geometry type (A-9)', {}, async ({ page, site }) => {
  await openMap(page, site);
  const paths = () =>
    page.$$eval('.leaflet-overlay-pane path:not(.m-marker)', (all) =>
      all.map((p) => ({
        type: p.classList.contains('m-line') ? 'line' : 'polygon',
        weight: Number(p.getAttribute('stroke-width')),
        fill: getComputedStyle(p).fill,
        fillOpacity: Number(p.getAttribute('fill-opacity')),
        interactive: p.classList.contains('leaflet-interactive'),
      }))
    );
  const idle = { line: 6, polygon: 2 };
  const raised = async () => (await paths()).filter((p) => p.weight !== idle[p.type]);

  const atRest = await paths();
  assert.equal(atRest.length, 12); // 11 sites with a shape, one of them with two
  assert.deepEqual(await raised(), []);
  assert.ok(atRest.every((p) => !p.interactive), 'an area takes clicks away from the markers (A-7/E3)');
  assert.ok(atRest.filter((p) => p.type === 'line').every((p) => p.fill === 'none'), 'a line is filled');

  await row(page, 'F-006').hover(); // polygon and line in one site
  const hovered = await raised();
  assert.deepEqual(hovered.map((p) => [p.type, p.weight]).sort(), [['line', 7], ['polygon', 3]]);
  assert.equal(hovered.find((p) => p.type === 'polygon').fillOpacity, 0.28);

  await row(page, 'F-006').click();
  await page.mouse.move(1000, 400);
  const selected = await raised();
  assert.deepEqual(selected.map((p) => [p.type, p.weight]).sort(), [['line', 8], ['polygon', 3]]);
  assert.equal(selected.find((p) => p.type === 'polygon').fillOpacity, 0.38);

  await row(page, 'F-003').click();
  await page.mouse.move(1000, 400);
  assert.deepEqual((await raised()).map((p) => [p.type, p.weight]), [['line', 8]], 'the old selection stayed raised');
});

// --- The sheet on a phone ---------------------------------------------------------

test('sheet: the handle cycles, a drag snaps to the nearest height (A-14)', { viewport: PHONE.viewport }, async ({ page, site }) => {
  await openMap(page, site);
  const handle = page.locator('#sheet-handle');
  const states = [await sheetState(page)];
  for (let i = 0; i < 3; i++) {
    await handle.click();
    await settled(page);
    states.push(await sheetState(page));
  }
  assert.deepEqual(states, ['collapsed', 'half', 'full', 'collapsed']);

  // With a mouse on purpose: only touch keeps reporting moves by itself.
  const drag = async (toY) => {
    const box = await handle.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2, toY, { steps: 8 });
    await page.mouse.up();
    await settled(page);
    return sheetState(page);
  };
  assert.equal(await drag(400), 'half');
  assert.equal(await drag(90), 'full');
  assert.equal(await drag(830), 'collapsed');

  // A tab tapped on the collapsed sheet is a request to see it.
  await page.click('#tab-statistik');
  assert.equal(await sheetState(page), 'half');
  assert.ok(await page.locator('#tp-statistik').isVisible());
  assert.ok(!(await page.locator('#tp-liste').isVisible()));
});

test('selection (phone): a full sheet steps down and the popup is free (A-14/E9)', PHONE, async ({ page, site }) => {
  await openMap(page, site);
  await page.tap('#sheet-handle');
  await settled(page);
  await page.tap('#sheet-handle');
  await settled(page);
  assert.equal(await sheetState(page), 'full');
  await row(page, 'F-002').tap();
  await assertPopupVisible(page, 'F-002');
  assert.equal(await sheetState(page), 'half');
  assert.equal((await camera(page)).zoom, 13);

  // A marker near the bottom of the free map, above the collapsed sheet.
  await page.tap('#sheet-handle');
  await settled(page);
  await page.tap('#sheet-handle');
  await settled(page);
  assert.equal(await sheetState(page), 'collapsed');
  const free = await uncoveredMap(page);
  const target = await page.evaluate(
    ([ll, y]) => {
      window.__map.closePopup();
      window.__map.panBy([0, window.__map.latLngToContainerPoint(ll).y - y], { animate: false });
      return { ...window.__map.latLngToContainerPoint(ll) };
    },
    [siteOf('F-004').latLon, free.bottom - 12]
  );
  await page.touchscreen.tap(target.x, target.y);
  await assertPopupVisible(page, 'F-004');
  assert.equal((await camera(page)).zoom, 13);
});

// --- Where: search, district, route, "Neu" ----------------------------------------

const MARKTPLATZ = [PLACES.Marktplatz[1].lat, PLACES.Marktplatz[1].lon];

for (const [device, options] of [['desktop', {}], ['phone', PHONE]]) {
  test(`search (${device}): the radius, nearest first, centred in the free map`, options, async ({ page, site, outside }) => {
    await openMap(page, site);
    await page.evaluate(() => window.__map.setView([49.03, 8.45], 12, { animate: false }));
    await page.fill('#search-input', 'Marktplatz');
    await page.press('#search-input', 'Enter');
    await page.locator('#search-reset').waitFor();
    await assertCentred(page, MARKTPLATZ, 'the searched place');
    assert.equal((await camera(page)).zoom, 14);

    const distance = (id) => haversineKm(MARKTPLATZ, siteOf(id).latLon);
    const near = ALL_IDS.filter((id) => distance(id) <= 1.5).sort((a, b) => distance(a) - distance(b));
    assert.equal(near.length, 5);
    assert.deepEqual(await listedIds(page), near);
    assert.equal(await markerCount(page), near.length);
    assert.equal(await page.locator('path.m-search').count(), 1);
    assert.equal(outside.nominatim.length, 1);

    await page.evaluate(() => document.getElementById('search-reset').click());
    await assertCentred(page, [49.0094, 8.4044], 'the Marktplatz');
    assert.deepEqual(await listedIds(page), ALL_IDS);
    assert.equal(await page.locator('path.m-search').count(), 0);
  });
}

test('search: not found, and a late answer never replaces a district (#51)', {}, async ({ page, site, outside }) => {
  await openMap(page, site);
  await page.fill('#search-input', 'Nirgendwo');
  await page.press('#search-input', 'Enter');
  await page.locator('#search-status.is-error').waitFor();
  assert.match(await text(page, '#search-status'), /nicht gefunden/);
  assert.deepEqual(await listedIds(page), ALL_IDS);

  let answer;
  outside.holdSearch = new Promise((resolve) => (answer = resolve));
  await page.fill('#search-input', 'Marktplatz');
  const answered = page.waitForResponse(/nominatim/);
  await page.press('#search-input', 'Enter');
  const { district } = siteOf('F-005');
  await page.selectOption('#filter-district', district);
  answer();
  await (await answered).finished();
  await settled(page);
  assert.equal(await page.inputValue('#filter-district'), district);
  assert.deepEqual(await listedIds(page), idsWhere((p) => p.district === district));
  assert.equal(await page.locator('path.m-search').count(), 0);
  assert.equal(await text(page, '#search-status'), '');
});

test('search: a house number is named with its street, not alone (#82)', {}, async ({ page, site }) => {
  await openMap(page, site);
  await page.fill('#search-input', 'Startweg 12');
  await page.press('#search-input', 'Enter');
  await page.locator('#search-reset').waitFor();
  assert.equal(await text(page, '#search-status'), 'Umkreis 1,5 km um „Startweg 12".');
  assert.match(await text(page, '#list-status'), / · Umkreis um „Startweg 12"$/);
});

test('search: a place in Karlsruhe, never its namesake or a town next door (#84)', {}, async ({ page, site, outside }) => {
  await openMap(page, site);
  await page.fill('#search-input', 'Marktplatz 1');
  await page.press('#search-input', 'Enter');
  await page.locator('#search-reset').waitFor();
  await assertCentred(page, MARKTPLATZ, 'the square in Karlsruhe');
  assert.equal(await text(page, '#search-status'), 'Umkreis 1,5 km um „Marktplatz".');
  assert.equal(outside.nominatim.length, 1);
  await page.click('#search-reset');
  await settled(page);

  // Only outside the city, and a motorway exit in it that is named after a town.
  const before = await camera(page);
  for (const [n, elsewhere] of ['Rheinstetten', 'Ettlingen'].entries()) {
    await page.fill('#search-input', elsewhere);
    await page.press('#search-input', 'Enter');
    await page.locator('#search-status.is-error').waitFor();
    assert.equal(await text(page, '#search-status'), 'Adresse in Karlsruhe nicht gefunden. Bitte genauer angeben.');
    assert.equal(outside.nominatim.length, n + 2);
    assert.equal(await page.locator('path.m-search').count(), 0);
    assert.deepEqual(await camera(page), before);
    assert.deepEqual(await listedIds(page), ALL_IDS);
    await openMap(page, site);
  }
});

test('route: a destination outside Karlsruhe is not found, and no route is asked for (#84)', {}, async ({ page, site, outside }) => {
  await openMap(page, site);
  await page.click('#route-btn');
  await page.fill('#route-start', 'Marktplatz 1');
  await page.fill('#route-ziel', 'Rheinstetten');
  await page.click('#route-submit');
  await page.locator('#route-ziel[aria-invalid]').waitFor();
  assert.equal(await text(page, '#route-ziel-msg'), 'Nicht gefunden. Nur Adressen in Karlsruhe.');
  assert.equal(await text(page, '#route-start-msg'), '');
  assert.deepEqual(outside.routing, []);
  assert.deepEqual(await storage(page), {});
});

async function setUpRoute(page) {
  await page.click('#route-btn');
  await page.fill('#route-start', 'Startweg 12');
  await page.fill('#route-ziel', 'Zielweg');
  await page.click('#route-submit');
  await page.locator('#route-row.is-shown').waitFor();
  await settled(page);
}

test('route: set up, kept on the device only, hidden and deleted (A-1)', {}, async ({ page, site, outside }) => {
  await openMap(page, site);
  assert.deepEqual(await storage(page), {});
  await setUpRoute(page);
  assert.ok(!(await page.locator('#route-dialog').isVisible()));
  assert.deepEqual(outside.routing.map((p) => p.split('/')[1]), ['routed-bike']);
  assert.deepEqual(await listedIds(page), ON_ROUTE_BY_BIKE); // in travel order
  assert.equal(await text(page, '#route-summary'), 'Auf deinem Weg: 3 Baustellen, davon 1 Vollsperrung');
  assert.equal(await page.locator('.leaflet-districts-pane path.m-route').count(), 1);
  // The head line counts what the Sperrgrad numbers count (A-1/E11).
  await segment(page, 'ampel', 'teil').click();
  assert.equal(await text(page, '#route-summary'), 'Auf deinem Weg: 3 Baustellen, davon 1 Vollsperrung');
  assert.deepEqual(await listedIds(page), ['F-009', 'F-003']);

  // ADR-008: exactly these fields, no timestamp, and a visit asks nobody.
  const saved = await storage(page);
  assert.deepEqual(Object.keys(saved), ['bauwatch.arbeitsweg']);
  const { start, ziel } = JSON.parse(saved['bauwatch.arbeitsweg']);
  assert.deepEqual([start.label, ziel.label], ['Startweg 12', 'Zielweg']);
  assert.deepEqual(sorted(Object.keys(JSON.parse(saved['bauwatch.arbeitsweg']))), ['modus', 'route', 'start', 'version', 'ziel']);
  const asked = outside.nominatim.length + outside.routing.length;
  await openMap(page, site);
  assert.deepEqual(await listedIds(page), ON_ROUTE_BY_BIKE);
  assert.equal(outside.nominatim.length + outside.routing.length, asked);
  const free = await uncoveredMap(page);
  const line = await page.locator('path.m-route').boundingBox();
  assert.ok(line.x >= free.left && line.x + line.width <= free.right, 'the route reaches under the panel');

  // × hides, a district hides, neither deletes.
  await page.click('#route-hide');
  assert.equal(await page.locator('path.m-route').count(), 0);
  assert.deepEqual(await storage(page), saved);
  await page.click('#route-btn'); // brings it back without a dialog (A-21/E3)
  await page.selectOption('#filter-district', siteOf('F-005').district);
  assert.equal(await page.locator('path.m-route').count(), 0);
  assert.deepEqual(await storage(page), saved);

  await page.click('#route-btn');
  await page.locator('path.m-route').waitFor();
  await page.click('#route-btn');
  await page.click('#route-delete');
  assert.deepEqual(await storage(page), {});
  assert.ok(await page.locator('#route-start').isVisible(), 'the dialog does not offer a new route');
});

test('route: without the routing service a straight line that says so', { expectsErrors: true }, async ({ page, site, outside }) => {
  outside.routingStatus = 503;
  await openMap(page, site);
  await setUpRoute(page);
  assert.ok(await page.locator('path.m-route').getAttribute('stroke-dasharray'), 'the guess is drawn like a route');
  assert.equal(JSON.parse((await storage(page))['bauwatch.arbeitsweg']).route.quelle, 'luftlinie');
  assert.match(await text(page, '#route-summary'), /Baustellen?, .+ · ./);
});

for (const [device, options] of [['desktop', {}], ['phone', PHONE]]) {
  test(`"Neu" (${device}): a hidden site opens centred, filters reset (A-19)`, options, async ({ page, site }) => {
    await openMap(page, site);
    // Set by script: on a phone the filters sit in the collapsed sheet.
    await page.evaluate(() => document.querySelector('[data-filter="ampel"] [data-value="gering"]').click());
    assert.ok(!(await listedIds(page)).includes('F-005'));
    await page.click('#tab-neu');
    const links = page.locator('#whats-new-body a[data-site]');
    await links.first().waitFor();
    // Not the ended site, and not the change that says nothing (#28).
    assert.deepEqual(await links.evaluateAll((all) => all.map((a) => a.dataset.site)), ['F-005', 'F-007']);
    if (options === PHONE) {
      await page.tap('#sheet-handle');
      await settled(page);
      assert.equal(await sheetState(page), 'full');
    }
    await links.first().click();
    await assertPopupVisible(page, 'F-005');
    assert.equal((await camera(page)).zoom, 16);
    assert.deepEqual(await listedIds(page), ALL_IDS);
    assert.equal(await page.getAttribute('#tab-neu', 'aria-selected'), 'true');
    if (options === PHONE) assert.equal(await sheetState(page), 'half');
  });
}

// --- Settings ---------------------------------------------------------------------

test('language: English everywhere but in the licence line, and remembered (A-5)', {}, async ({ page, site }) => {
  await openMap(page, site);
  const attribution = await text(page, '#attribution');
  await page.click('#menu-btn');
  await page.click('[data-lang="en"]');
  await page.keyboard.press('Escape');
  const english = async () => {
    assert.equal(await page.getAttribute('html', 'lang'), 'en');
    assert.equal(await text(page, '#list-status'), '12 construction sites');
    assert.equal(await text(page, '#attribution'), attribution);
  };
  await english();
  assert.deepEqual(await storage(page), { 'bauwatch.sprache': 'en' });
  await openMap(page, site);
  await english();
});

test('colour scheme: an explicit choice beats the system, before the first paint (A-8)', { colorScheme: 'dark' }, async ({ page, site }) => {
  await openMap(page, site);
  const colours = () =>
    page.evaluate(() => ({
      page: getComputedStyle(document.body).backgroundColor,
      marker: getComputedStyle(document.querySelector('path.m-marker.m-voll')).fill,
    }));
  const dark = await colours();
  await page.click('#menu-btn');
  await page.click('[data-theme-value="light"]');
  const light = await colours();
  assert.notEqual(light.page, dark.page);
  assert.notEqual(light.marker, dark.marker); // without a render()
  assert.deepEqual(await storage(page), { 'bauwatch.theme': 'light' });

  // The inline script sets it, so it holds even if app.js never arrives.
  site.files['src/app.js'] = '';
  await page.evaluate(() => fetch('src/app.js', { cache: 'reload' }));
  await page.reload();
  assert.equal(await page.getAttribute('html', 'data-theme'), 'light');
  assert.equal(await page.evaluate(() => getComputedStyle(document.body).backgroundColor), light.page);

  delete site.files['src/app.js'];
  await page.evaluate(() => fetch('src/app.js', { cache: 'reload' }));
  await openMap(page, site);
  await page.click('#menu-btn');
  await page.click('[data-theme-value="system"]');
  assert.deepEqual(await colours(), dark);
  assert.deepEqual(await storage(page), {});
});

// --- Installed: the service worker ------------------------------------------------

/** First visit, until the service worker controls the page. */
async function install(page, site) {
  await openMap(page, site);
  await page.waitForFunction(() => navigator.serviceWorker.controller);
}

test('offline: map, list and legal pages work, the data is marked as old (A-3)', { serviceWorker: true, expectsErrors: true }, async ({ page, site }) => {
  await install(page, site);
  assert.ok(!(await page.locator('#stand-offline').isVisible()));

  // #55: an error answer counts as no answer.
  site.files['data/baustellen.geojson'] = 503;
  await openMap(page, site);
  assert.deepEqual(await listedIds(page), ALL_IDS);
  assert.ok(await page.locator('#stand-offline').isVisible());

  site.offline = true;
  await openMap(page, site);
  assert.deepEqual(await listedIds(page), ALL_IDS);
  assert.ok(await page.locator('#stand-offline').isVisible());
  // ADR-002: the page that was asked for, not the map under its address.
  for (const legal of ['impressum.html', 'datenschutz.html']) {
    await page.goto(site.url + legal);
    assert.equal(await page.locator('#map').count(), 0, `${legal} shows the map`);
    assert.ok(await page.locator('h1').isVisible());
  }
  // #54: a page that is not stored leads to one that works.
  await page.goto(`${site.url}feeds/alle.xml`);
  assert.equal(page.url(), site.url);
  await page.waitForSelector('#liste li', { state: 'attached' });
});

test('update: the banner waits for a click, then the new version is complete (A-3)', { serviceWorker: true, httpCache: true, expectsErrors: true }, async ({ page, site }) => {
  await install(page, site);
  const banner = page.locator('#update-banner button');
  assert.equal(await banner.count(), 0); // a first visit is no update

  const shell = readRepo('sw.js').match(/CACHE_SHELL = '([^']+)'/)[1];
  site.files['sw.js'] = readRepo('sw.js').replace(`'${shell}'`, "'bauwatch-shell-test'");
  site.files['src/shell.css'] = `${readRepo('src/shell.css')}\n:root { --release: next; }\n`;
  await page.evaluate(() => caches.open('someone-elses-cache'));
  await page.evaluate(async () => (await navigator.serviceWorker.getRegistration()).update());
  await banner.waitFor();
  const release = () => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--release').trim());
  assert.equal(await release(), '');

  await Promise.all([page.waitForEvent('load'), banner.click()]);
  await page.waitForSelector('#liste li', { state: 'attached' });
  assert.equal(await release(), 'next', 'the new version was stored with an old file (#41)');
  const caches = await page.evaluate(() => window.caches.keys());
  assert.ok(!caches.includes(shell), 'the old version is still stored');
  // #42: the origin is shared with other sites.
  assert.ok(caches.includes('someone-elses-cache'), "another site's cache was deleted");
});
