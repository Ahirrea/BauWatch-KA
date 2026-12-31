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
import { CASES, CLOSURE_SNAPSHOT, ON_ROUTE_BY_BIKE, PLACES, SNAPSHOT, XSS_TITLE, site as siteOf } from './fixtures.mjs';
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
// In the order of the list (A-25/E2). The fixtures all start on the same day,
// so within a Sperrgrad it is the title that decides.
const ALL_IDS = ['F-005', 'F-001', 'F-011', 'F-003', 'F-009', 'F-002', 'F-006', 'F-008', 'F-012', 'F-010', 'F-007', 'F-004'];
const idsWhere = (pred) => ALL_IDS.filter((id) => pred(siteOf(id)));
const sorted = (ids) => [...ids].sort();

const segment = (page, group, value) => page.locator(`.filter-group[data-filter="${group}"] button[data-value="${value}"]`);
/** Unfolds the filters behind the button (A-25); by script, for a collapsed sheet. */
const openFilters = (page) =>
  page.$eval('#filter-toggle', (b) => b.getAttribute('aria-expanded') === 'true' || b.click());
const chooseDistrict = async (page, name) => {
  await openFilters(page);
  await page.selectOption('#filter-district', name);
};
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
  ['data/baustellen.geojson', 'data/changelog.json', 'data/history.json', 'data/cases.json'].map((f) => [f, undefined])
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
  await page.locator('#stats-end .stats-bar').first().waitFor();
  await page.locator('#stats-done .stats-bar').first().waitFor();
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
      assert.deepEqual(buttons, ['near-btn', 'route-btn']);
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

test('route: the dialog says how little to type, and the example holds (#86)', PHONE, async ({ page, site, outside }) => {
  await openMap(page, site);
  await page.click('#route-btn');
  const hint = page.locator('#route-hint');
  assert.ok(await hint.isVisible());
  // Read out with each field, next to a visible label and never instead of it.
  for (const [field, label] of [['start', 'Start'], ['ziel', 'Ziel']]) {
    assert.match(await page.getAttribute(`#route-${field}`, 'aria-describedby'), /^route-hint /);
    assert.equal(await text(page, `label[for="route-${field}"]`), label);
  }
  const example = async () => (await text(page, '#route-hint')).match(/(?:z\. B\.|e\.g\.) (.+)\. O(?:der|r) /)[1];
  const typed = await example();
  await page.fill('#route-start', typed);
  await page.fill('#route-ziel', 'Zielweg');
  assert.ok(await hint.isVisible(), 'the hint goes away while typing');
  await page.click('#route-submit');
  await page.waitForFunction(() => document.getElementById('route-form-status').textContent === '');
  // The hint asks for no city because the page adds it (#84).
  assert.equal(outside.nominatim[0], `${typed} Karlsruhe`);
  await page.keyboard.press('Escape');
  await page.click('#menu-btn');
  await page.click('[data-lang="en"]');
  assert.match(await text(page, '#route-hint'), /^Street and house number/);
  assert.equal(await example(), typed);
});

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
  await openFilters(page);
  await segment(page, 'verkehrsmittel', 'oepnv').click();
  assert.deepEqual(await closureCounts(page), { voll: '1', teil: '1', gering: '0' });
  // A level at 0 keeps its button — it is the way back.
  assert.ok(await segment(page, 'ampel', 'gering').isVisible());
});

test('filters: remaining duration, and one reset for all groups (A-18)', {}, async ({ page, site }) => {
  await openMap(page, site);
  const reset = page.locator('#filter-reset');
  assert.ok(!(await reset.isVisible()));
  await openFilters(page);
  await segment(page, 'restdauer', '7').click();
  assert.deepEqual(await listedIds(page), ['F-001', 'F-008', 'F-010', 'F-004']);
  await segment(page, 'restdauer', '30').click();
  assert.equal((await listedIds(page)).length, 8);
  await segment(page, 'verkehrsmittel', 'rad').click();
  await segment(page, 'ampel', 'voll').click();
  // F-005 is closed without a word on bicycles, so it counts (A-26).
  assert.deepEqual(await listedIds(page), ['F-005', 'F-001']);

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

  await chooseDistrict(page, district);
  await settled(page);
  assert.deepEqual(await listedIds(page), expected);
  const outline = page.locator('.leaflet-districts-pane path.m-district');
  assert.equal(await outline.count(), 1);
  const free = await uncoveredMap(page);
  const box = await outline.boundingBox();
  assert.ok(box.x >= free.left && box.x + box.width <= free.right + 2, 'the outline reaches under the panel');
  assert.ok(box.height > (free.bottom - free.top) / 4 || box.width > (free.right - free.left) / 4, 'the outline is not fitted');

  await chooseDistrict(page, 'alle');
  await assertCentred(page, [49.0094, 8.4044], 'the Marktplatz');
  assert.equal(await outline.count(), 0);
  assert.deepEqual(await listedIds(page), ALL_IDS);
});

// --- Full closures and modes of transport (A-26) --------------------------------------

const closures = { files: { 'data/baustellen.geojson': CLOSURE_SNAPSHOT } };
const unstatedLabels = (page) =>
  page.$$eval('#liste li', (rows) =>
    Object.fromEntries(
      rows
        .map((li) => [li.dataset.key.replace(/^id:/, ''), li.querySelector('.badge-unstated')?.textContent])
        .filter(([, label]) => label)
    )
  );

for (const [device, options] of [['desktop', closures], ['phone', { ...closures, ...PHONE }]]) {
  test(`modes (${device}): a full closure counts unless the city calls the mode free, and says what is unknown (A-26)`, options, async ({ page, site }) => {
    await openMap(page, site);
    assert.deepEqual(await unstatedLabels(page), {}, 'a label without a chosen mode');
    await openFilters(page);
    await segment(page, 'verkehrsmittel', 'rad').click();
    assert.deepEqual(await listedIds(page), ['F-005', 'F-001', 'F-007', 'F-011', 'F-012', 'F-009', 'F-006', 'F-004']);
    assert.deepEqual(await unstatedLabels(page), { 'F-001': 'Rad: keine Angabe', 'F-005': 'Rad: keine Angabe', 'F-007': 'Rad: keine Angabe' });
    assert.equal(await markerCount(page), 8);
    assert.deepEqual(await closureCounts(page), { voll: '5', teil: '2', gering: '1' });
    await segment(page, 'verkehrsmittel', 'fuss').click();
    assert.deepEqual(await listedIds(page), ['F-005', 'F-001', 'F-007', 'F-011']);
    assert.deepEqual(await unstatedLabels(page), {
      'F-001': 'zu Fuß: keine Angabe',
      'F-005': 'zu Fuß: keine Angabe',
      'F-011': 'zu Fuß: keine Angabe',
    });
    // Cars are stopped, and for ÖPNV the text alone decides.
    await segment(page, 'verkehrsmittel', 'auto').click();
    assert.deepEqual(await unstatedLabels(page), {});
    await segment(page, 'verkehrsmittel', 'oepnv').click();
    assert.deepEqual(await listedIds(page), ['F-005', 'F-008']);
    assert.deepEqual(await unstatedLabels(page), {});
  });
}

test('modes: the popup says what the city leaves out, in both languages (A-26/E2)', closures, async ({ page, site }) => {
  await openMap(page, site);
  const says = async (id) => {
    await row(page, id).click();
    const mine = popup(page).filter({ hasText: siteOf(id).titel });
    await mine.waitFor();
    await settled(page);
    return mine.locator('.popup-unstated').allTextContents();
  };
  assert.deepEqual(await says('F-005'), ['Ob zu Fuß oder mit dem Rad ein Durchkommen ist, gibt die Stadt nicht an.']);
  assert.deepEqual(await says('F-007'), ['Ob mit dem Rad ein Durchkommen ist, gibt die Stadt nicht an.']);
  assert.deepEqual(await says('F-011'), ['Ob zu Fuß ein Durchkommen ist, gibt die Stadt nicht an.']);
  for (const id of ['F-003', 'F-012', 'F-006']) assert.deepEqual(await says(id), [], `${id} has nothing unknown`);
  await page.click('#menu-btn');
  await page.click('[data-lang="en"]');
  await page.keyboard.press('Escape');
  assert.deepEqual(await says('F-005'), ['The city does not say whether you can get through on foot or by bike.']);
  await openFilters(page);
  await segment(page, 'verkehrsmittel', 'rad').click();
  assert.deepEqual(await unstatedLabels(page), { 'F-001': 'Bike: not stated', 'F-005': 'Bike: not stated', 'F-007': 'Bike: not stated' });
});

for (const [device, options] of [['desktop', closures], ['phone', { ...closures, ...PHONE }]]) {
  test(`modes (${device}): the commute by bicycle shows a closure without a word on bicycles (A-26)`, options, async ({ page, site }) => {
    await openMap(page, site);
    await setUpRoute(page);
    // F-003 is closed too, but free for bicycles.
    assert.deepEqual(await listedIds(page), ON_ROUTE_BY_BIKE.filter((id) => id !== 'F-003'));
    assert.equal(await text(page, '#route-summary'), 'Auf deinem Weg: 2 Baustellen, davon 1 Vollsperrung');
    assert.deepEqual(await unstatedLabels(page), { 'F-001': 'Rad: keine Angabe' });
  });
}

test('modes: "Betroffen" and the filter give the same numbers (A-26/E7)', closures, async ({ page, site }) => {
  await openMap(page, site);
  const filtered = {};
  await openFilters(page);
  for (const mode of ['fuss', 'rad', 'auto', 'oepnv']) {
    await segment(page, 'verkehrsmittel', mode).click();
    filtered[await text(page, '.filter-group[data-filter="verkehrsmittel"] button.is-active')] = (await listedIds(page)).length;
  }
  await page.click('#tab-statistik');
  const section = page.locator('.stats-section').filter({ hasText: 'Betroffen' });
  const labels = await section.locator('.stats-bar-label').allTextContents();
  const values = await section.locator('.stats-bar-value').allTextContents();
  const bars = Object.fromEntries(labels.map((label, i) => [label.trim(), Number(values[i])]));
  assert.deepEqual(bars, filtered);
});

test('modes: the label is legible in both schemes (A-26/E2)', { ...closures, ...PHONE }, async ({ page, site }) => {
  await openMap(page, site);
  await segment(page, 'verkehrsmittel', 'rad').evaluate((b) => b.click());
  for (const scheme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme: scheme });
    const ratios = await page.locator('.badge-unstated').first().evaluate((label) => {
      const rgb = (c) => c.match(/[\d.]+/g).map(Number);
      const lum = (c) => {
        const [r, g, b] = rgb(c).map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      const contrast = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
      const style = getComputedStyle(label);
      const card = label.closest('li');
      const grounds = [getComputedStyle(card).backgroundColor];
      card.classList.add('is-hovered');
      grounds.push(getComputedStyle(card).backgroundColor);
      card.classList.remove('is-hovered');
      return {
        text: Math.min(...grounds.map((g) => contrast(style.color, g))),
        outline: style.borderTopStyle === 'dashed' ? Math.min(...grounds.map((g) => contrast(style.borderTopColor, g))) : 0,
      };
    });
    assert.ok(ratios.text >= 4.5, `${scheme}: text ${ratios.text}`);
    assert.ok(ratios.outline >= 3, `${scheme}: outline ${ratios.outline}`);
  }
});

for (const lang of ['de', 'en']) {
  test(`modes (${lang}): the label widens no card at 320 px (A-26/E2)`, { ...closures, ...PHONE, viewport: { width: 320, height: 568 } }, async ({ page, site }) => {
    await page.addInitScript((l) => localStorage.setItem('bauwatch.sprache', l), lang);
    await openMap(page, site);
    for (const mode of ['rad', 'fuss']) {
      await segment(page, 'verkehrsmittel', mode).evaluate((b) => b.click());
      await page.locator('.badge-unstated').first().waitFor();
      const out = await page.$$eval('#liste li *', (all) => {
        const right = document.getElementById('liste').getBoundingClientRect().right;
        return all.filter((e) => e.getBoundingClientRect().right > right + 0.5).map((e) => e.className || e.tagName);
      });
      assert.deepEqual(out, []);
    }
  });
}

// --- The folded filters and the order of the list (A-25) ------------------------------

// The start decides within a Sperrgrad, a missing one comes last, and the title
// only breaks a tie. An order of its own, unlike the snapshot's or the title's.
const ordered = structuredClone(SNAPSHOT);
const STARTS = {
  'F-001': '2026-03-02', 'F-005': '2025-01-10', 'F-011': '2026-03-01',
  'F-012': '2026-05-01', 'F-002': '2026-02-01', 'F-009': '2026-02-01', 'F-003': '2024-06-01', 'F-006': '2023-06-01', 'F-008': '',
  'F-004': '2026-06-01', 'F-007': '2026-01-01', 'F-010': '2020-01-01',
};
for (const { properties: p } of ordered.features) p.von = STARTS[p.id];
const IN_ORDER = {
  voll: ['F-001', 'F-011', 'F-005'],
  teil: ['F-012', 'F-009', 'F-002', 'F-003', 'F-006', 'F-008'],
  gering: ['F-004', 'F-007', 'F-010'],
};
const orderSentence = (page) => text(page, '#list-order');
const chips = (page) => page.$$eval('.filter-chip', (all) => all.map((c) => c.textContent));
const focusedOn = (page) => page.evaluate(() => document.activeElement.dataset.dim ?? document.activeElement.id);
/** Lifts a phone's sheet, so that list and filters can be tapped. */
const liftSheet = async (page, options) => {
  if (!options.isMobile) return;
  await page.tap('#sheet-handle');
  await settled(page);
};

for (const [device, options] of [['desktop', {}], ['phone', PHONE]]) {
  test(`order (${device}): full closures first, newest on top, and the sentence says so (A-25/E2)`, { ...options, files: { 'data/baustellen.geojson': ordered } }, async ({ page, site }) => {
    await openMap(page, site);
    assert.deepEqual(await listedIds(page), Object.values(IN_ORDER).flat());
    assert.equal(await orderSentence(page), 'Vollsperrungen zuerst, neueste oben');
    // Only the rows: drawn in this order, the red ones would lie below (A-25/E6).
    const levels = (selector) => page.$$eval(selector, (all) => all.map((p) => p.getAttribute('class').match(/m-(voll|teil|gering)/)[1]));
    const drawn = (list) => list.map((f) => f.properties.ampel);
    assert.deepEqual(await levels('path.m-marker'), drawn(ordered.features));
    // An area of two shapes is two paths.
    const once = (list) => list.filter((level, i) => level !== list[i - 1]);
    assert.deepEqual(once(await levels('path.m-poly, path.m-line')), once(drawn(ordered.features.filter((f) => f.properties.area))));

    await liftSheet(page, options);
    for (const [level, ids] of Object.entries(IN_ORDER)) {
      await segment(page, 'ampel', level).click();
      assert.deepEqual(await listedIds(page), ids);
      assert.equal(await orderSentence(page), 'Neueste zuerst');
    }
    // Nothing listed, nothing ordered.
    await openFilters(page);
    await segment(page, 'verkehrsmittel', 'oepnv').click();
    assert.deepEqual(await listedIds(page), []);
    assert.equal(await orderSentence(page), '');
    await segment(page, 'verkehrsmittel', 'alle').click();
    await segment(page, 'ampel', 'alle').click();

    await page.fill('#search-input', 'Marktplatz');
    await page.press('#search-input', 'Enter');
    await page.locator('#search-reset').waitFor();
    assert.deepEqual(await listedIds(page), idsAround(MARKTPLATZ));
    assert.equal(await orderSentence(page), 'Nächste zuerst');
    await setUpRoute(page);
    assert.deepEqual(await listedIds(page), ON_ROUTE_BY_BIKE);
    assert.equal(await orderSentence(page), 'In der Reihenfolge deines Wegs');
    await page.evaluate(() => document.querySelector('[data-lang="en"]').click());
    assert.equal(await orderSentence(page), 'In the order of your route');
  });

  test(`filters (${device}): folded at the start, with a number and a chip for each that is on (A-25/E1, E4, E5)`, options, async ({ page, site }) => {
    await openMap(page, site);
    await liftSheet(page, options);
    const toggle = page.locator('#filter-toggle');
    const more = page.locator('#filter-more');
    const folded = async () => {
      assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
      assert.ok(!(await more.isVisible()));
    };
    await folded();
    assert.ok(await segment(page, 'ampel', 'voll').isVisible());
    assert.ok(!(await page.locator('#filter-count').isVisible()));
    // Folded means out of the tab order: from the button straight to the list.
    await toggle.focus();
    await page.keyboard.press('Tab');
    assert.ok(await page.evaluate(() => document.activeElement.closest('#liste') !== null), 'Tab reaches a folded filter');

    await toggle.focus();
    await page.keyboard.press('Enter');
    assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
    await segment(page, 'restdauer', '30').click();
    await segment(page, 'verkehrsmittel', 'auto').click();
    await chooseDistrict(page, siteOf('F-005').district);
    // Sperrgrad is in sight: it neither counts nor gets a chip.
    await segment(page, 'ampel', 'voll').click();
    assert.equal(await text(page, '#filter-count'), '3');
    assert.equal(await toggle.getAttribute('aria-label'), 'Filter, 3 aktiv');
    assert.deepEqual(await chips(page), [], 'a chip next to the filter it stands for');
    await toggle.click();
    await folded();
    assert.deepEqual(await chips(page), ['Endet in 30 Tagen', 'Auto', siteOf('F-005').district]);
    assert.equal(await page.locator('.filter-chip').nth(1).getAttribute('aria-label'), 'Filter „Auto“ entfernen');
    await page.evaluate(() => document.querySelector('[data-lang="en"]').click());
    assert.deepEqual(await chips(page), ['Ends within 30 days', 'Car', siteOf('F-005').district]);
    assert.equal(await toggle.getAttribute('aria-label'), 'Filters, 3 active');
    await page.click('#filter-reset');
    assert.deepEqual(await chips(page), []);
    assert.equal(await toggle.getAttribute('aria-label'), null);

    // Nothing of it is remembered.
    await toggle.click();
    assert.deepEqual(Object.keys(await storage(page)), ['bauwatch.sprache']);
    await openMap(page, site);
    await folded();
  });

  test(`filters (${device}): a chip clears its own filter, and focus moves on (A-25/E4)`, options, async ({ page, site }) => {
    await openMap(page, site);
    await liftSheet(page, options);
    await openFilters(page);
    await segment(page, 'restdauer', '30').click();
    await segment(page, 'verkehrsmittel', 'auto').click();
    await chooseDistrict(page, siteOf('F-005').district);
    await page.click('#filter-toggle');
    await settled(page);
    const chip = (dim) => page.locator(`.filter-chip[data-dim="${dim}"]`);

    await chip('verkehrsmittel').focus();
    await page.keyboard.press('Enter');
    assert.deepEqual(await chips(page), ['Endet in 30 Tagen', siteOf('F-005').district]);
    assert.equal(await focusedOn(page), 'district', 'the chip in its place');
    assert.equal(await page.locator('path.m-district').count(), 1);

    await page.keyboard.press('Enter');
    await assertCentred(page, [49.0094, 8.4044], 'the Marktplatz');
    assert.equal(await page.locator('path.m-district').count(), 0);
    assert.equal(await page.inputValue('#filter-district'), 'alle');
    assert.deepEqual(await chips(page), ['Endet in 30 Tagen']);
    assert.equal((await listedIds(page)).length, 8);
    assert.equal(await focusedOn(page), 'restdauer', 'the last chip left');

    await page.keyboard.press('Enter');
    assert.equal(await focusedOn(page), 'filter-toggle');
    assert.deepEqual(await listedIds(page), ALL_IDS);
    assert.equal(await markerCount(page), ALL_IDS.length);
  });
}

test('filters: the mode the commute presets is a chip (A-25/E4)', {}, async ({ page, site }) => {
  await openMap(page, site);
  await setUpRoute(page);
  assert.deepEqual(await chips(page), ['Rad']);
  await page.click('.filter-chip');
  assert.deepEqual(await chips(page), []);
  assert.equal(await segment(page, 'verkehrsmittel', 'alle').getAttribute('aria-pressed'), 'true');
  const all = await listedIds(page);
  assert.ok(all.length > ON_ROUTE_BY_BIKE.length && all.includes('F-002'), 'the commute with every mode');
  assert.ok(await page.locator('#route-row').isVisible());
});

for (const lang of ['de', 'en']) {
  test(`filters (${lang}): full touch targets and no sideways scrolling from 320 px up (A-25)`, { ...PHONE, files: committed }, async ({ page, site }) => {
    await page.addInitScript((l) => localStorage.setItem('bauwatch.sprache', l), lang);
    await openMap(page, site);
    await liftSheet(page, PHONE);
    // The longest state: three chips, the longest name among them.
    await openFilters(page);
    await segment(page, 'restdauer', '30').click();
    await segment(page, 'verkehrsmittel', 'oepnv').click();
    const longest = await page.$$eval('#filter-district option', (all) => all.map((o) => o.value).sort((a, b) => b.length - a.length)[0]);
    await page.selectOption('#filter-district', longest);
    // The highest number of each level so far.
    const fill = () =>
      page.$$eval('.seg-count', (all) => all.forEach((c, i) => (c.textContent = ['57', '139', '17'][i])));
    // The page takes the device's own font, so a width that fits here proves
    // nothing about the next phone: every width again with much wider text.
    for (const spacing of ['normal', '0.05em', '0.15em']) {
      await page.addStyleTag({ content: `.filters * { letter-spacing: ${spacing} !important; }` });
      for (const width of [320, 360, 380, 400, 414]) {
        await page.setViewportSize({ width, height: 740 });
        await settled(page);
        for (const open of [true, false]) {
          await page.$eval('#filter-toggle', (b, want) => (b.getAttribute('aria-expanded') === 'true') === want || b.click(), open);
          await fill();
          const look = await page.evaluate(() => {
            const seen = [...document.querySelectorAll('.filters button, .filters select')].filter((e) => e.offsetParent);
            const body = document.getElementById('panel-body');
            const box = (e) => e.getBoundingClientRect();
            const right = box(document.querySelector('.filters')).right;
            const levels = [...document.querySelectorAll('[data-filter="ampel"] button')];
            return {
              count: seen.length,
              small: seen.filter((e) => Math.min(e.offsetHeight, e.offsetWidth) < 44).map((e) => e.textContent),
              out: [...document.querySelectorAll('.filters *')].filter((e) => box(e).right > right + 0.5).map((e) => e.className),
              // `overflow: hidden` on the row would cut such a word off unseen.
              cut: levels.filter((b) => [...b.children].some((e) => box(e).left < box(b).left || box(e).right > box(b).right)).map((b) => b.textContent),
              scrolls: body.scrollWidth > body.clientWidth,
              rows: new Set(levels.map((b) => b.offsetTop)).size,
            };
          });
          const at = `${width} px, ${open ? 'unfolded' : 'folded'}, letter-spacing ${spacing}`;
          assert.equal(look.count, open ? 14 : 8, at);
          assert.deepEqual({ small: look.small, out: look.out, cut: look.cut, scrolls: look.scrolls }, { small: [], out: [], cut: [], scrolls: false }, at);
          assert.equal(look.rows, 1, `Sperrgrad breaks at ${at}`);
        }
      }
    }
  });
}

test('card: no builder, and the distance whole at the right edge (A-25/E3, E7, #85)', { ...closures, ...PHONE, viewport: { width: 320, height: 740 } }, async ({ page, site }) => {
  await openMap(page, site);
  assert.doesNotMatch(await text(page, '#liste'), /Testamt/);
  assert.equal(await page.locator('.item-dist').count(), 0);
  await page.fill('#search-input', 'Marktplatz');
  await page.press('#search-input', 'Enter');
  await page.locator('#search-reset').waitFor();
  await liftSheet(page, PHONE);
  await openFilters(page);
  await segment(page, 'verkehrsmittel', 'rad').click();
  for (const [lang, pattern, unstated] of [['de', /^\d,\d km$/, 'Rad: keine Angabe'], ['en', /^\d\.\d km$/, 'Bike: not stated']]) {
    await page.evaluate((l) => document.querySelector(`[data-lang="${l}"]`).click(), lang);
    for (const said of await page.locator('.item-dist').allTextContents()) assert.match(said, pattern);
    assert.equal(await row(page, 'F-001').locator('.badge-unstated').textContent(), unstated);
    const cards = await page.$$eval('#liste li', (all) =>
      all.map((li) => {
        const dist = li.querySelector('.item-dist');
        const range = document.createRange();
        range.selectNodeContents(dist);
        const badges = li.querySelector('.item-badges').getBoundingClientRect();
        return {
          lines: range.getClientRects().length,
          fromEdge: Math.round(badges.right - dist.getBoundingClientRect().right),
          wide: li.scrollWidth > li.clientWidth,
        };
      })
    );
    assert.ok(cards.length > 1);
    for (const card of cards) assert.deepEqual(card, { lines: 1, fromEdge: 0, wide: false });
  }
  await row(page, 'F-001').click();
  await popup(page).waitFor();
  assert.match(await popup(page).textContent(), /Testamt/);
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

// --- "In meiner Nähe" (A-22) --------------------------------------------------------

/** The sites within the radius, nearest first. */
const idsAround = (centre) => {
  const distance = (id) => haversineKm(centre, siteOf(id).latLon);
  return ALL_IDS.filter((id) => distance(id) <= 1.5).sort((a, b) => distance(a) - distance(b));
};
const nearFilled = (page) => page.$eval('#near-btn', (b) => b.classList.contains('is-active'));
const status = (page) => text(page, '#search-status');

/** A location API that answers when the test says so; `asked` counts the requests. */
const holdLocation = (page) =>
  page.addInitScript(() => {
    const asked = (window.__asked = []);
    const geolocation = {
      getCurrentPosition: (ok, fail, options) => asked.push({ ok, fail, options }),
      watchPosition: () => asked.push('watch'),
    };
    Object.defineProperty(navigator, 'geolocation', { configurable: true, value: geolocation });
  });
const asked = (page) => page.evaluate(() => window.__asked.length);
/** Answers request `n`: with a position, or with an error code. */
const answerLocation = (page, n, answer) =>
  page.evaluate(
    ([i, a]) => {
      const { ok, fail } = window.__asked[i];
      if (typeof a === 'number') fail({ code: a, message: 'test' });
      else ok({ coords: { latitude: a[0], longitude: a[1], accuracy: a[2] ?? 20 } });
      // The promise behind it settles before the next look at the page.
      return new Promise((resolve) => setTimeout(resolve));
    },
    [n, answer]
  );

for (const [device, options] of [['desktop', {}], ['phone', PHONE]]) {
  const here = { geolocation: { latitude: MARKTPLATZ[0], longitude: MARKTPLATZ[1], accuracy: 20 }, permissions: ['geolocation'] };
  test(`near me (${device}): the address search without the address, and nothing leaves (A-22)`, { ...options, ...here }, async ({ page, site, outside }) => {
    const urls = [];
    page.on('request', (r) => urls.push(`${r.url()} ${r.postData() ?? ''}`));
    await openMap(page, site);
    await page.evaluate(() => window.__map.setView([49.03, 8.45], 12, { animate: false }));
    await page.fill('#search-input', 'halb getippt');
    const sheet = await sheetState(page);
    await page.click('#near-btn');
    await page.locator('#search-reset').waitFor();
    await assertCentred(page, MARKTPLATZ, 'the location');
    assert.equal((await camera(page)).zoom, 14);
    assert.deepEqual(await listedIds(page), idsAround(MARKTPLATZ));
    assert.equal(await markerCount(page), 5);
    assert.equal(await page.locator('path.m-search').count(), 1);
    assert.equal(await status(page), 'Umkreis 1,5 km um deinen Standort.');
    assert.equal(await text(page, '#list-status'), '5 Baustellen · Umkreis um deinen Standort');
    assert.equal(await page.inputValue('#search-input'), '');
    assert.equal(await sheetState(page), sheet);
    assert.ok(await nearFilled(page));
    assert.equal(await page.getAttribute('#near-btn', 'aria-label'), 'In meiner Nähe, Standort neu bestimmen');
    assert.ok(await onTop(page, '#near-btn'), 'the status line covers the button');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'near-btn');

    // ADR-009: in no request, no storage, no URL.
    assert.deepEqual(outside.nominatim, []);
    assert.deepEqual(outside.routing, []);
    assert.deepEqual(urls.filter((u) => /49\.009|8\.404/.test(u)), []);
    assert.deepEqual(
      await page.evaluate(async () => [
        { ...localStorage }, { ...sessionStorage }, document.cookie, await indexedDB.databases(), await caches.keys(), location.search + location.hash, history.state,
      ]),
      [{}, {}, '', [], [], '', null]
    );

    await page.click('#search-reset');
    await assertCentred(page, [49.0094, 8.4044], 'the Marktplatz');
    assert.equal((await camera(page)).zoom, 13);
    assert.deepEqual(await listedIds(page), ALL_IDS);
    assert.equal(await status(page), '');
    assert.ok(!(await nearFilled(page)));
    assert.equal(await page.getAttribute('#near-btn', 'aria-label'), null);
  });
}

test('near me: asked on a tap only, once per tap, and the last tap counts (A-22/E1, E7)', {}, async ({ page, site }) => {
  await holdLocation(page);
  await openMap(page, site);
  await page.fill('#search-input', 'Marktplatz');
  await page.press('#search-input', 'Enter');
  await page.locator('#search-reset').waitFor();
  await chooseDistrict(page, siteOf('F-005').district);
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await settled(page);
  assert.equal(await asked(page), 0);

  await page.click('#near-btn');
  assert.equal(await asked(page), 1);
  assert.deepEqual(await page.evaluate(() => window.__asked[0].options), { enableHighAccuracy: true, timeout: 10_000, maximumAge: 60_000 });
  assert.equal(await status(page), 'Standort wird bestimmt …');
  // No answer yet, and the button still works.
  await page.click('#near-btn');
  assert.equal(await asked(page), 2);
  await answerLocation(page, 0, [48.9993, 8.4727]);
  assert.ok(!(await nearFilled(page)), 'the answer to the first tap counted');
  await answerLocation(page, 1, MARKTPLATZ);
  await assertCentred(page, MARKTPLATZ, 'the location');
  // The district is gone, with its outline.
  assert.equal(await page.inputValue('#filter-district'), 'alle');
  assert.equal(await page.locator('path.m-district').count(), 0);
  assert.deepEqual(await listedIds(page), idsAround(MARKTPLATZ));

  // Filled: a tap asks again and follows.
  await page.click('#near-btn');
  await answerLocation(page, 2, [48.9993, 8.4727]);
  await assertCentred(page, [48.9993, 8.4727], 'the new location');
  assert.deepEqual(await listedIds(page), idsAround([48.9993, 8.4727]));
  assert.equal(await page.locator('path.m-search').count(), 1);
  assert.equal(await asked(page), 3);
});

test('near me: a failure says why and changes nothing else (A-22/E4–E6)', {}, async ({ page, site }) => {
  await holdLocation(page);
  await openMap(page, site);
  const { district } = siteOf('F-005');
  const look = async () => ({
    ids: await listedIds(page),
    camera: await camera(page),
    district: await page.inputValue('#filter-district'),
    paths: await page.evaluate(() => ['m-district', 'm-route', 'm-search'].map((c) => document.querySelectorAll(`path.${c}`).length)),
    route: await page.locator('#route-row').isVisible(),
    filled: await nearFilled(page),
    list: await text(page, '#list-status'),
  });
  const failures = [
    [1, 'Standort nicht freigegeben. Erlaube ihn in den Browser-Einstellungen oder gib eine Adresse ein.'],
    [2, 'Standort gerade nicht bestimmbar. Bitte eine Adresse eingeben.'],
    [3, 'Standort gerade nicht bestimmbar. Bitte eine Adresse eingeben.'],
    [[...MARKTPLATZ, 5030], 'Standort zu ungenau (etwa 5 km). Bitte eine Adresse eingeben.'],
    [[...MARKTPLATZ, 1249], 'Standort zu ungenau (etwa 1,2 km). Bitte eine Adresse eingeben.'],
    // Inside the box an address is searched in, outside the city.
    [[48.9685, 8.3097], 'Dein Standort liegt außerhalb von Karlsruhe. Hier sind nur Baustellen im Stadtgebiet verzeichnet.'],
  ];
  let n = 0;
  for (const prepare of [() => chooseDistrict(page, district), () => setUpRoute(page)]) {
    await prepare();
    await settled(page);
    const before = await look();
    for (const [answer, message] of failures) {
      await page.click('#near-btn');
      assert.ok(!(await page.$eval('#search-status', (e) => e.classList.contains('is-error'))));
      await answerLocation(page, n++, answer);
      assert.equal(await status(page), message);
      assert.ok(await page.$eval('#search-status', (e) => e.classList.contains('is-error')));
      // Drawn anew, or a state set too early would not show.
      for (const l of ['en', 'de']) await page.evaluate((x) => document.querySelector(`[data-lang="${x}"]`).click(), l);
      await settled(page);
      assert.deepEqual(await look(), before, message);
      assert.equal(await status(page), message);
    }
  }
});

test('near me: a late position never replaces a newer choice, nor a late address a position (A-22/E7)', {}, async ({ page, site, outside }) => {
  await holdLocation(page);
  await openMap(page, site);
  const { district } = siteOf('F-005');
  await page.click('#near-btn');
  await chooseDistrict(page, district);
  await answerLocation(page, 0, MARKTPLATZ);
  assert.deepEqual(await listedIds(page), idsWhere((p) => p.district === district));
  assert.equal(await status(page), '');

  await setUpRoute(page);
  await page.click('#route-hide');
  await page.click('#near-btn');
  await page.click('#route-btn');
  await answerLocation(page, 1, MARKTPLATZ);
  assert.deepEqual(await listedIds(page), ON_ROUTE_BY_BIKE);

  // A failure is as late as a position.
  await page.click('#near-btn');
  await page.fill('#search-input', 'Zielweg');
  await page.press('#search-input', 'Enter');
  await page.locator('#search-reset').waitFor();
  await answerLocation(page, 2, 1);
  assert.match(await status(page), /um „Zielweg/);

  // The route preset the filter to its mode of transport.
  await openFilters(page);
  await segment(page, 'verkehrsmittel', 'alle').click();
  // The other way round, and the search is not left locked.
  let answer;
  outside.holdSearch = new Promise((resolve) => (answer = resolve));
  await page.fill('#search-input', 'Startweg 12');
  const answered = page.waitForResponse(/nominatim/);
  await page.press('#search-input', 'Enter');
  await page.click('#near-btn');
  assert.ok(await page.locator('#search-btn').isEnabled());
  await answerLocation(page, 3, MARKTPLATZ);
  answer();
  await (await answered).finished();
  await settled(page);
  assert.equal(await status(page), 'Umkreis 1,5 km um deinen Standort.');
  assert.deepEqual(await listedIds(page), idsAround(MARKTPLATZ));

  // And district, route and address replace a shown location.
  for (const choose of [
    () => chooseDistrict(page, district),
    () => page.click('#route-btn'),
    async () => {
      outside.holdSearch = null;
      await page.fill('#search-input', 'Marktplatz');
      await page.press('#search-input', 'Enter');
      await page.waitForFunction(() => /„Marktplatz/.test(document.getElementById('list-status').textContent));
    },
  ]) {
    if (!(await nearFilled(page))) {
      await page.click('#near-btn');
      await answerLocation(page, (await asked(page)) - 1, MARKTPLATZ);
    }
    assert.ok(await nearFilled(page));
    await choose();
    assert.ok(!(await nearFilled(page)));
    assert.doesNotMatch(await text(page, '#list-status'), /Standort/);
  }
});

test('near me: an imprecise position says so, in the current language (A-22/E4)', {}, async ({ page, site }) => {
  await holdLocation(page);
  await openMap(page, site);
  await page.click('#near-btn');
  await answerLocation(page, 0, [...MARKTPLATZ, 380]);
  assert.equal(await status(page), 'Umkreis 1,5 km um deinen Standort (auf etwa 400 m genau).');
  assert.deepEqual(await listedIds(page), idsAround(MARKTPLATZ));
  await page.evaluate(() => document.querySelector('[data-lang="en"]').click());
  assert.equal(await status(page), '1.5 km radius around your location (accurate to about 400 m).');
  assert.equal(await text(page, '#list-status'), '5 construction sites · around your location');
  assert.equal(await text(page, '#near-btn'), 'Near me');
  assert.equal(await page.getAttribute('#near-btn', 'aria-label'), 'Near me, find my location again');
  // In the city, but no site near: the empty list says around what.
  await page.click('#near-btn');
  await answerLocation(page, 1, [49.055, 8.35]);
  assert.equal(await text(page, '#list-status'), 'No construction sites within 1.5 km of your location with these filters.');
});

test('near me: works offline, and its message outlives the connection (A-22/E8)', {}, async ({ page, site, context }) => {
  await holdLocation(page);
  await openMap(page, site);
  await context.setOffline(true);
  await page.waitForFunction(() => document.getElementById('search-input').disabled);
  assert.equal(await status(page), 'Adresssuche braucht Internet.');
  await page.click('#near-btn');
  await answerLocation(page, 0, 1);
  assert.equal(await status(page), 'Standort nicht freigegeben. Erlaube ihn in den Browser-Einstellungen.');
  await page.click('#near-btn');
  await answerLocation(page, 1, 3);
  assert.equal(await status(page), 'Standort gerade nicht bestimmbar.');
  await page.click('#near-btn');
  await answerLocation(page, 2, [...MARKTPLATZ, 5000]);
  assert.equal(await status(page), 'Standort zu ungenau (etwa 5 km).');
  await page.click('#near-btn');
  await answerLocation(page, 3, MARKTPLATZ);
  assert.equal(await status(page), 'Umkreis 1,5 km um deinen Standort.');
  assert.deepEqual(await listedIds(page), idsAround(MARKTPLATZ));
  await context.setOffline(false);
  await page.waitForFunction(() => !document.getElementById('search-input').disabled);
  assert.equal(await status(page), 'Umkreis 1,5 km um deinen Standort.');
  await context.setOffline(true);
  await page.waitForFunction(() => document.getElementById('search-input').disabled);
  assert.equal(await status(page), 'Umkreis 1,5 km um deinen Standort.');
  // Reset: the field is off, so the line says why again.
  await page.click('#search-reset');
  assert.equal(await status(page), 'Adresssuche braucht Internet.');
});

test('near me: no button where the browser cannot be asked (A-22)', {}, async ({ page, site }) => {
  await page.addInitScript(() => delete Navigator.prototype.geolocation);
  await openMap(page, site);
  assert.ok(!(await page.locator('#near-btn').isVisible()));
  assert.ok(await page.locator('#route-btn').isVisible());
});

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
  await chooseDistrict(page, district);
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
  await chooseDistrict(page, siteOf('F-005').district);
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

// --- Start and destination on the map (A-23) ------------------------------------------

/** Clicks or taps the map at a [lat, lon], where the page draws it now. */
async function tapMap(page, latLon) {
  await settled(page);
  const p = await page.evaluate((ll) => ({ ...window.__map.latLngToContainerPoint(ll) }), latLon);
  await page.mouse.click(p.x, p.y);
  await settled(page);
}
const pinAt = (page) =>
  page.evaluate(() => {
    let at = null;
    window.__map.eachLayer((l) => {
      if (l.options.icon?.options.className === 'm-pin') at = { ...l.getLatLng() };
    });
    return at;
  });
const focusedId = (page) => page.evaluate(() => document.activeElement.id);
const pickCard = (page) => page.locator('#pick-card');
async function choose(page, field, latLon) {
  await page.click(`#route-${field}-map`);
  await tapMap(page, latLon);
  await page.click('#pick-ok');
}
const near = (got, want, metres) => assert.ok(haversineKm(got, want) * 1000 <= metres, `${got} is not ${want}`);
// Both visible in the initial view of a phone.
const START = [49.0095, 8.38];
const ZIEL = [49.0093, 8.435];

for (const [device, options] of [['desktop', {}], ['phone', PHONE]]) {
  test(`pick (${device}): two taps make a route, and nobody looks them up (A-23)`, options, async ({ page, site, outside }) => {
    await openMap(page, site);
    await page.click('#route-btn');
    const before = await camera(page);
    await page.click('#route-start-map');
    assert.ok(!(await page.locator('#route-dialog').isVisible()));
    assert.equal(await focusedId(page), 'pick-title');
    assert.equal(await text(page, '#pick-title'), 'Start auf der Karte antippen');
    assert.ok(await page.locator('#pick-ok').isDisabled());
    assert.deepEqual(await camera(page), before);

    // The first tap brings the map closer, the pin in the middle of what is free.
    await tapMap(page, START);
    const closer = await camera(page);
    assert.equal(closer.zoom, 16);
    await assertCentred(page, Object.values(await pinAt(page)), 'the pin');
    assert.match(await text(page, '#pick-title'), /^Start: Punkt in \S/);
    // The second one corrects it, and the map stands still.
    await tapMap(page, START);
    assert.deepEqual(await camera(page), closer);
    near(Object.values(await pinAt(page)), START, 3);
    assert.deepEqual(await storage(page), {});

    await page.click('#pick-ok');
    assert.equal(await focusedId(page), 'route-ziel-map');
    assert.match(await page.inputValue('#route-start'), /^Punkt in \S/);
    const after = await camera(page);
    assert.equal(after.zoom, before.zoom);
    near([after.lat, after.lng], [before.lat, before.lng], 1);

    await choose(page, 'ziel', ZIEL);
    assert.equal(await focusedId(page), 'route-submit');
    assert.deepEqual([outside.nominatim, outside.routing, await storage(page)], [[], [], {}]);
    await page.click('#route-submit');
    await page.locator('#route-row.is-shown').waitFor();
    assert.deepEqual(outside.nominatim, []);
    assert.equal(outside.routing.length, 1);
    const [from, to] = outside.routing[0].split('/').at(-1).split(';').map((p) => p.split(',').map(Number).reverse());
    near(from, START, 3);
    near(to, ZIEL, 40);
    const saved = JSON.parse((await storage(page))['bauwatch.arbeitsweg']);
    assert.ok(!/Punkt/.test(saved.start.label + saved.ziel.label), 'the finished sentence is stored');
    assert.deepEqual([saved.start.punkt, saved.ziel.punkt], [true, true]);

    // Read back after a reload, and the name follows the language.
    await openMap(page, site);
    await page.click('#route-btn');
    assert.equal(await text(page, '#route-saved-start'), `Punkt in ${saved.start.label}`);
    await page.click('#route-change');
    await page.evaluate(() => document.querySelector('[data-lang="en"]').click());
    assert.equal(await page.inputValue('#route-start'), `Point in ${saved.start.label}`);
  });

  test(`pick (${device}): a tap on a marker means the place, and only while choosing (A-23)`, options, async ({ page, site }) => {
    await openMap(page, site);
    const target = siteOf('F-001').latLon;
    await page.evaluate((ll) => window.__map.setView(ll, 16, { animate: false }), target);
    // A popup open from before goes.
    await page.evaluate(() => document.querySelector('#liste li[data-key="id:F-001"] button').click());
    await popup(page).waitFor();
    await settled(page);
    await page.evaluate(() => document.getElementById('route-btn').click());
    await page.click('#route-start-map');
    await settled(page);
    assert.equal(await popup(page).count(), 0);
    // A render() meanwhile rebuilds the layers and must not wake them up.
    await page.evaluate(() => document.querySelector('[data-value="voll"]').click());
    const before = await camera(page);
    await tapMap(page, target);
    near(Object.values(await pinAt(page)), target, 3);
    assert.equal(await popup(page).count(), 0);
    assert.deepEqual(await camera(page), before);
    await page.click('#pick-back');
    assert.equal(await pinAt(page), null);
    await page.keyboard.press('Escape');
    if (device === 'phone') await page.evaluate((ll) => window.__map.setView([ll[0] - 0.002, ll[1]], 16, { animate: false }), target);
    await tapMap(page, target);
    await popup(page).filter({ hasText: siteOf('F-001').titel }).waitFor();
  });
}

test('pick: a point and an address mix, and an unchanged end is not looked up (A-23/E7)', PHONE, async ({ page, site, outside }) => {
  await openMap(page, site);
  await page.click('#route-btn');
  await choose(page, 'start', START);
  await page.fill('#route-ziel', 'Zielweg');
  await page.click('#route-submit');
  await page.locator('#route-row.is-shown').waitFor();
  assert.deepEqual(outside.nominatim, ['Zielweg Karlsruhe']);

  // Typing into a point's field drops the point; the other end stays a place.
  await page.click('#route-btn');
  await page.click('#route-change');
  assert.deepEqual(
    await page.$eval('#route-start', (i) => [i.selectionStart, i.selectionEnd === i.value.length]),
    [0, true]
  );
  await page.keyboard.type('Startweg 12');
  assert.equal(await page.inputValue('#route-start'), 'Startweg 12');
  await page.click('#route-submit');
  await page.locator('#route-dialog').waitFor({ state: 'hidden' });
  assert.deepEqual(outside.nominatim, ['Zielweg Karlsruhe', 'Startweg 12 Karlsruhe']);
  const { start, ziel } = JSON.parse((await storage(page))['bauwatch.arbeitsweg']);
  assert.deepEqual([start.label, start.punkt, ziel.label], ['Startweg 12', undefined, 'Zielweg']);

  // "Weg löschen" forgets the places with the text.
  await page.click('#route-btn');
  await page.click('#route-delete');
  assert.deepEqual(await page.$$eval('#route-start, #route-ziel', (f) => f.map((i) => i.value)), ['', '']);
  await page.fill('#route-start', 'Startweg 12');
  await page.fill('#route-ziel', 'Zielweg');
  await page.click('#route-submit');
  await page.locator('#route-row.is-shown').waitFor();
  assert.equal(outside.nominatim.length, 4);
});

test('pick: outside Karlsruhe changes nothing but the message (A-23)', {}, async ({ page, site }) => {
  await openMap(page, site);
  await page.evaluate(() => window.__map.setView([48.99, 8.36], 12, { animate: false }));
  await page.click('#route-btn');
  await page.click('#route-ziel-map');
  const before = await camera(page);
  await tapMap(page, [48.9685, 8.3097]); // Rheinstetten
  assert.match(await text(page, '#pick-line'), /^Das liegt außerhalb von Karlsruhe\./);
  assert.ok(await page.locator('#pick-ok').isDisabled());
  assert.equal(await pinAt(page), null);
  assert.deepEqual(await camera(page), before);
  await tapMap(page, ZIEL);
  const [title, pin, closer] = [await text(page, '#pick-title'), await pinAt(page), await camera(page)];
  assert.match(title, /^Ziel: Punkt in /);
  await page.evaluate(() => window.__map.setView([48.9685, 8.3097], 16, { animate: false }));
  await tapMap(page, [48.9685, 8.3097]);
  assert.match(await text(page, '#pick-line'), /^Das liegt außerhalb/);
  assert.equal(await text(page, '#pick-title'), title);
  assert.deepEqual(await pinAt(page), pin);
  assert.ok(await page.locator('#pick-ok').isEnabled());
  assert.equal(closer.zoom, 16);
});

test('pick: without the boundaries the box decides and the name is plain (A-23)', { files: { 'data/districts.geojson': 404 }, expectsErrors: true }, async ({ page, site }) => {
  await openMap(page, site);
  await page.click('#route-btn');
  await choose(page, 'start', START);
  assert.equal(await page.inputValue('#route-start'), 'Punkt auf der Karte');
});

test('pick: "Zurück" and Escape leave form, storage and view alone (A-23/E6)', {}, async ({ page, site }) => {
  await openMap(page, site);
  await page.click('#panel-collapse');
  await page.click('#route-btn');
  await page.fill('#route-start', 'halb getippt');
  const before = await camera(page);
  assert.equal(before.zoom, 13);
  await choose(page, 'ziel', ZIEL);
  const ziel = await page.inputValue('#route-ziel');
  for (const back of [() => page.click('#pick-back'), () => page.keyboard.press('Escape')]) {
    await page.click('#route-ziel-map');
    near(Object.values(await pinAt(page)), ZIEL, 40); // the field's place is there from the start
    assert.ok(await page.locator('#pick-ok').isEnabled());
    await tapMap(page, START);
    assert.equal((await camera(page)).zoom, 16);
    await back();
    await page.locator('#route-dialog').waitFor();
    await settled(page);
    assert.equal(await focusedId(page), 'route-ziel-map');
    assert.deepEqual(await page.$$eval('#route-start, #route-ziel', (f) => f.map((i) => i.value)), ['halb getippt', ziel]);
    const after = await camera(page);
    assert.equal(after.zoom, before.zoom);
    near([after.lat, after.lng], [before.lat, before.lng], 1);
    assert.deepEqual(await storage(page), {});
    assert.ok(!(await pickCard(page).isVisible()));
  }
  // Leaving in the middle of the zoom ends at the same view.
  await page.click('#route-ziel-map');
  await settled(page);
  // In one go: Leaflet starts the animation a frame after the tap.
  await page.evaluate(() => {
    window.__map.fire('click', { latlng: window.L.latLng(49.0095, 8.38) });
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
  });
  await page.waitForTimeout(600);
  await settled(page);
  assert.equal((await camera(page)).zoom, before.zoom);
  await page.keyboard.press('Escape');
  assert.ok(await page.$eval('#panel', (p) => p.inert), 'the collapsed panel came back');
});

const locatedAt = { geolocation: { latitude: MARKTPLATZ[0], longitude: MARKTPLATZ[1], accuracy: 20 }, permissions: ['geolocation'] };
test('pick: the device position is neither offered nor shown (A-23/E1, ADR-009)', { ...PHONE, ...locatedAt }, async ({ page, site, outside }) => {
  await openMap(page, site);
  await page.click('#near-btn');
  await page.locator('#search-reset').waitFor();
  await settled(page);
  await page.click('#route-btn');
  await page.click('#route-start-map');
  assert.equal(await page.locator('path.m-search').count(), 0);
  assert.equal(await pinAt(page), null);
  assert.ok(await page.locator('#pick-ok').isDisabled());
  await page.click('#pick-back');
  assert.equal(await page.locator('path.m-search').count(), 1);
  await choose(page, 'start', [49.0085, 8.392]);
  await choose(page, 'ziel', [49.0085, 8.416]);
  await page.click('#route-submit');
  await page.locator('#route-row.is-shown').waitFor();
  // The line itself is the stand-in's and passes the Marktplatz.
  const { start, ziel } = JSON.parse((await storage(page))['bauwatch.arbeitsweg']);
  assert.ok(!/49\.0094|8\.4044/.test(outside.routing.join() + JSON.stringify([start, ziel])));
});

test('pick: a position still awaited does not move the map (A-23)', {}, async ({ page, site }) => {
  await holdLocation(page);
  await openMap(page, site);
  await page.click('#near-btn');
  await page.click('#route-btn');
  await page.click('#route-start-map');
  const before = await camera(page);
  await answerLocation(page, 0, [49.0, 8.47]);
  await settled(page);
  assert.deepEqual(await camera(page), before);
  assert.equal(await status(page), '');
});

test('pick: offline the way to the map is closed with the form (A-23)', {}, async ({ page, site, context }) => {
  await openMap(page, site);
  await page.click('#route-btn');
  await page.click('#route-start-map');
  await tapMap(page, START);
  await context.setOffline(true);
  await page.click('#pick-ok');
  assert.match(await page.inputValue('#route-start'), /^Punkt in /);
  for (const id of ['route-start-map', 'route-ziel-map', 'route-submit']) assert.ok(await page.locator(`#${id}`).isDisabled(), id);
  assert.ok(await page.locator('#route-offline').isVisible());
});

for (const lang of ['de', 'en']) {
  test(`pick (${lang}): the card stands alone and leaves room on every layout (A-23/E5)`, {}, async ({ page, site }) => {
    await openMap(page, site);
    await page.evaluate((l) => document.querySelector(`[data-lang="${l}"]`).click(), lang);
    await page.click('#route-btn');
    await page.click('#route-ziel-map');
    await tapMap(page, ZIEL);
    for (const outsideCity of [false, true]) {
      // The longest line the card can show.
      if (outsideCity) {
        await page.evaluate(() => window.__map.setView([48.9685, 8.3097], 16, { animate: false }));
        await tapMap(page, [48.9685, 8.3097]);
      }
      for (const [width, height] of SIZES) {
        await page.setViewportSize({ width, height });
        await settled(page);
        const at = `${width} × ${height}${outsideCity ? ', message' : ''}`;
        const boxes = await page.evaluate(() =>
          ['#pick-card', '#map-credits', '.leaflet-control-zoom'].map((s) => {
            const { left, top, right, bottom } = document.querySelector(s).getBoundingClientRect();
            return { left, top, right, bottom };
          })
        );
        const [card, ...others] = boxes;
        for (const o of others) {
          const apart = card.right <= o.left || o.right <= card.left || card.bottom <= o.top + 1 || o.bottom <= card.top + 1;
          assert.ok(apart, `${at}: the card covers ${JSON.stringify(o)}, card ${JSON.stringify(card)}`);
        }
        if (width < 900) assert.ok(others[0].top >= height / 2, `${at}: only ${others[0].top} px of map left`);
        for (const id of ['pick-ok', 'pick-back']) {
          assert.ok(await onTop(page, `#${id}`), `${at}: ${id} is covered`);
          assert.ok((await page.locator(`#${id}`).boundingBox()).height >= 44, `${at}: ${id} is too small`);
        }
      }
    }
  });
}

// settled() waits for the page to follow a new size (#89), so it would forgive
// a page that follows late. This one counts frames, not time.
test('pick: turning the phone, the credits are on the card with the next picture (A-23/E5)', PHONE, async ({ page, site }) => {
  await openMap(page, site);
  await page.click('#route-btn');
  await page.click('#route-start-map');
  await settled(page);
  const upright = PHONE.viewport;
  for (const size of [{ width: upright.height, height: upright.width }, upright]) {
    await page.evaluate((width) => {
      window.__turned = new Promise((resolve) => {
        const heard = () => {
          if (window.innerWidth !== width) return;
          window.removeEventListener('resize', heard);
          // The second frame callback comes after the first picture.
          requestAnimationFrame(() => requestAnimationFrame(() => {
            const box = (id) => document.getElementById(id).getBoundingClientRect();
            resolve({ credits: box('map-credits').bottom, card: box('pick-card').top });
          }));
        };
        window.addEventListener('resize', heard);
      });
    }, size.width);
    await page.setViewportSize(size);
    const { credits, card } = await page.evaluate(() => window.__turned);
    assert.ok(Math.abs(credits - card) <= 1, `${size.width} × ${size.height}: credits end at ${credits}, card starts at ${card}`);
  }
});

test('pick: Tab reaches the map, its zoom, the credits and the card only (A-23)', {}, async ({ page, site }) => {
  await openMap(page, site);
  await page.click('#route-btn');
  await page.click('#route-start-map');
  await tapMap(page, START);
  const reached = new Set();
  for (let i = 0; i < 25; i++) {
    await page.keyboard.press('Tab');
    reached.add(
      await page.evaluate(() => {
        const e = document.activeElement;
        return e === document.body ? 'end' : e.closest('#pick-card, #map-credits, #map')?.id ?? `${e.id || e.className}`;
      })
    );
  }
  reached.delete('end');
  assert.deepEqual(sorted(reached), ['map', 'map-credits', 'pick-card']);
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

// --- Statistics ---------------------------------------------------------------------

const openStats = async (page, site) => {
  await openMap(page, site);
  await page.click('#tab-statistik');
  await page.locator('#stats-done h3').waitFor();
};
const barsOf = (page, section) =>
  page.$$eval(`${section} .stats-bar-track`, (tracks) =>
    tracks.map((t) => ({
      label: t.previousElementSibling.textContent,
      value: t.querySelector('.stats-bar-value').textContent.replace(/\s/g, ' '),
      width: t.querySelector('.stats-bar').getBoundingClientRect().width,
      room: t.clientWidth,
    }))
  );

for (const [device, options] of [['desktop', {}], ['phone', PHONE]]) {
  test(`statistics (${device}): how the end dates held and how long sites took (A-24)`, options, async ({ page, site }) => {
    await openStats(page, site);
    await page.locator('#stats-end .stats-bar').first().waitFor();
    assert.equal(
      await text(page, '#stats-end .stats-text'),
      'Von 80 Baustellen endeten 80 % am angekündigten Tag, 13 % später und 8 % früher. ' +
        'Bei den späteren lag das Ende im Mittel (Median) 10 Tage nach dem angekündigten.'
    );
    // Ten long ones ended too, but ten are too few for a row.
    const kept = await barsOf(page, '#stats-end');
    assert.deepEqual(kept.map((b) => [b.label, b.value]), [['bis 1 Woche', '90 %'], ['1–4 Wochen', '60 %']]);
    assert.match(await text(page, '#stats-done .stats-text'), /^Die Hälfte ist nach 16 Tagen vorbei\./);
    assert.match(await text(page, '#stats-done'), /80 beendete Baustellen seit \d\d\.\d\d\.\d{4}, laut Angaben der Stadt\./);
    assert.deepEqual((await barsOf(page, '#stats-done')).map((b) => b.value), ['36', '34', '10', '0', '0']);
    assert.equal(await text(page, '#stats-kpi-done'), '16 Tage');
  });

  test(`statistics (${device}): a bar is as long as its number says (#88)`, options, async ({ page, site }) => {
    await openStats(page, site);
    await page.locator('#stats-end .stats-bar').first().waitFor();
    // 90 % against 60 % of a whole, 36 against 34 against 10 of the largest.
    const [week, month] = await barsOf(page, '#stats-end');
    assert.ok(Math.abs(month.width / week.width - 60 / 90) < 0.02, `60 % is ${month.width} px, 90 % is ${week.width} px`);
    const [a, b, c] = await barsOf(page, '#stats-done');
    assert.ok(Math.abs(b.width / a.width - 34 / 36) < 0.02, `34 is ${b.width} px, 36 is ${a.width} px`);
    assert.ok(Math.abs(c.width / a.width - 10 / 36) < 0.02, `10 is ${c.width} px, 36 is ${a.width} px`);
    // Shares are drawn against 100 %, not against the largest one.
    assert.ok(week.width / a.width > 0.87 && week.width / a.width < 0.93, `90 % fills ${week.width} of ${a.width} px`);
    assert.ok(a.width > a.room * 0.6, 'the longest bar uses the room it has');
  });
}

for (const lang of ['de', 'en']) {
  test(`statistics (${lang}): nothing sticks out at 320 px (A-24)`, { ...PHONE, viewport: { width: 320, height: 640 } }, async ({ page, site }) => {
    await page.addInitScript((l) => localStorage.setItem('bauwatch.sprache', l), lang);
    await openStats(page, site);
    await page.locator('#stats-end .stats-bar').first().waitFor();
    const out = await page.$$eval('#stats *', (all) => {
      const right = document.getElementById('stats').getBoundingClientRect().right;
      return all.filter((e) => e.getBoundingClientRect().right > right + 0.5).map((e) => e.className || e.tagName);
    });
    assert.deepEqual(out, []);
    assert.match(await text(page, '#stats-end h3'), lang === 'de' ? /^Wie verlässlich/ : /^How reliable/);
    assert.match(await text(page, '#stats-end .stats-text'), lang === 'de' ? /80 % am/ : /80% ended/);
  });
}

test('statistics: without the archive the rest stands, and the tile claims nothing (A-24/E3)', { files: { 'data/cases.json': 503 }, expectsErrors: true }, async ({ page, site }) => {
  await openStats(page, site);
  await page.waitForFunction(() => /nicht verfügbar/.test(document.getElementById('stats-end').textContent));
  assert.match(await text(page, '#stats-done'), /nicht verfügbar/);
  // Not the median of the open sites under the label of the finished ones.
  assert.equal(await text(page, '#stats-kpi-done'), '–');
  assert.equal(await page.locator('.stats-kpi-value').first().textContent(), '12');
  await page.locator('#stats-history .hist-svg').first().waitFor();
  // The next opening tries again.
  site.files['data/cases.json'] = CASES;
  await page.click('#tab-liste');
  await page.click('#tab-statistik');
  await page.locator('#stats-end .stats-bar').first().waitFor();
  assert.equal(await text(page, '#stats-kpi-done'), '16 Tage');
});

test('statistics: a page resumed after hours reads the archive again (A-24)', {}, async ({ page, site }) => {
  await openStats(page, site);
  await page.locator('#stats-end .stats-bar').first().waitFor();
  site.files['data/cases.json'] = CASES.filter((e) => !e.id.startsWith('C-long'));
  await page.evaluate(() => {
    const now = Date.now;
    Date.now = () => now() + 2 * 3_600_000;
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.waitForFunction(() => /Von 70 Baustellen/.test(document.getElementById('stats-end').textContent));
  assert.match(await text(page, '#stats-done'), /70 beendete/);
});

test('statistics: too few finished sites give no figure (A-24/E9)', { files: { 'data/cases.json': CASES.slice(0, 30) } }, async ({ page, site }) => {
  await openStats(page, site);
  await page.waitForFunction(() => /zu wenige/.test(document.getElementById('stats-end').textContent));
  assert.match(await text(page, '#stats-done'), /Noch zu wenige beendete Baustellen/);
  assert.equal(await text(page, '#stats-kpi-done'), '–');
  assert.equal(await page.locator('#stats-end .stats-bar, #stats-done .stats-bar').count(), 0);
});

test('statistics: offline the archive comes from the device and says so (A-24)', { serviceWorker: true, expectsErrors: true }, async ({ page, site }) => {
  await openStats(page, site);
  await page.waitForFunction(() => navigator.serviceWorker.controller);
  await openStats(page, site);
  await page.locator('#stats-end .stats-bar').first().waitFor();
  assert.ok(!/Gerätespeicher/.test(await text(page, '#stats-end')));
  site.offline = true;
  await openStats(page, site);
  await page.locator('#stats-end .stats-bar').first().waitFor();
  assert.match(await text(page, '#stats-end'), /Aus dem Gerätespeicher\./);
  assert.match(await text(page, '#stats-done'), /Aus dem Gerätespeicher\./);
});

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
