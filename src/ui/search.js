// search.js — the radius search, around an address (Nominatim) or around the
// device ("In meiner Nähe", A-22). Split out of app.js in A-14/E11.

import { state } from './state.js';
import { el } from './dom.js';
import { placeLabel } from '../lib/format.js';
import { pickPlace, placeQuery } from '../lib/geocode.js';
import { CITY_BOX, judgePosition } from '../lib/boundary.js';
import { DENIED, canLocate, locate } from './locate.js';
import { RADIUS_KM } from './geo.js';
import { formatKm, str } from './text.js';

/**
 * One Nominatim lookup for a place in Karlsruhe. Shared by the radius search
 * and "Mein Arbeitsweg" (A-1/E11), label included. Resolves to null when the
 * city has no such place, also if a neighbouring town has one (#84): the box
 * reaches into those, so pickPlace() decides, and `limit` leaves it a choice.
 * `addressdetails` names the house number (#82) and the city; in German, as
 * the browser's own language could spell the city differently.
 */
export async function geocode(query) {
  const viewbox = [CITY_BOX.left, CITY_BOX.top, CITY_BOX.right, CITY_BOX.bottom].join();
  const url =
    'https://nominatim.openstreetmap.org/search?format=jsonv2&limit=40&addressdetails=1' +
    '&accept-language=de&countrycodes=de&bounded=1&viewbox=' +
    encodeURIComponent(viewbox) +
    '&q=' +
    encodeURIComponent(placeQuery(query));
  // Hinweis: Der Browser sendet automatisch den Referer (unsere Seite) als
  // Identifikation gemäß Nominatim-Nutzungsrichtlinie; ein eigener User-Agent
  // lässt sich per fetch nicht setzen.
  const res = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`Geocoding-Dienst antwortete mit ${res.status}`);
  const hit = pickPlace(await res.json());
  if (!hit) return null;
  return {
    center: [parseFloat(hit.lat), parseFloat(hit.lon)],
    label: placeLabel(hit, query),
  };
}

let searchBusy = false;
// Every search gets a number, for an address or for the device's position;
// clearSearch() moves it on too. An answer whose number is no longer current
// is dropped: a district chosen while Nominatim was still answering would
// otherwise be replaced by the late search (#51).
let searchSeq = 0;
// Whether an answer is still awaited, for an address or a position.
let pending = false;

// The status line's current message, kept as a function so a language switch
// can write it again in the new language (#68) — written once, it stayed
// German after a switch to English. null = empty line.
let currentMessage = null;
// Whether that message is about the device's position. It works offline, so
// the offline hint neither replaces nor takes away such a message (A-22/E8).
let aboutLocation = false;

function showStatus(message, { error = false, location = false } = {}) {
  currentMessage = message;
  aboutLocation = location;
  const status = el('search-status');
  status.classList.toggle('is-error', error);
  status.textContent = message ? message() : '';
}

/** Writes the search line again in the current language (language callback). */
export function refreshSearchStatus() {
  showStatus(currentMessage, {
    error: el('search-status').classList.contains('is-error'),
    location: aboutLocation,
  });
}

const offlineHint = () => str('searchOfflineHint');

/**
 * Offline ist der Suchknopf eine Falle: Nominatim antwortet nur live und nichts
 * davon liegt im Cache (Entscheidung 8 in A-3). Hier ist navigator.onLine das
 * richtige Signal — es geht um das Bedien-Angebot, nicht um die Frische der
 * Daten (dafür: X-Bauwatch-Cache in loadData).
 */
function syncOnline() {
  const offline = !navigator.onLine;
  el('search-input').disabled = offline;
  el('search-btn').disabled = offline || searchBusy;
  // Written again: some location messages suggest an address, but not offline.
  if (aboutLocation) refreshSearchStatus();
  else if (offline) showStatus(offlineHint);
  // Only its own hint is taken back, never a real message.
  else if (currentMessage === offlineHint) showStatus(null);
}

// --- "In meiner Nähe" (A-22) ---------------------------------------------------

/**
 * The button is filled while the radius is around the device; a tap then asks
 * again, and its name says so (E7). Called from render().
 */
export function syncNearButton() {
  const btn = el('near-btn');
  const active = Boolean(state.search?.location);
  btn.classList.toggle('is-active', active);
  if (active) btn.setAttribute('aria-label', str('nearBtnAgain'));
  else btn.removeAttribute('aria-label');
}

/**
 * Asks for the position and searches around it. Until it is accepted nothing
 * but the status line changes (E6), and the button stays usable (E7).
 */
async function searchNearby(onResult) {
  const seq = ++searchSeq;
  pending = true;
  // An address still being looked up is dropped, and its lock with it.
  searchBusy = false;
  syncOnline();
  const say = (message, error = false) => showStatus(message, { error, location: true });
  say(() => str('nearStatusLocating'));
  let position;
  try {
    position = await locate();
  } catch (err) {
    if (seq !== searchSeq) return;
    pending = false;
    // Offline there is no address search to point to.
    if (err.code === DENIED) say(() => (navigator.onLine ? str('nearStatusDenied') : str('nearStatusDeniedOffline')), true);
    else say(() => (navigator.onLine ? str('nearStatusUnavailable') : str('nearStatusUnavailableOffline')), true);
    return;
  }
  if (seq !== searchSeq) return;
  pending = false;
  const { lat, lon, accuracyM } = position;
  const verdict = judgePosition(position, state.districts);
  if (verdict === 'inaccurate') {
    const km = accuracyM < 10_000 ? Math.round(accuracyM / 100) / 10 : Math.round(accuracyM / 1000);
    say(
      () =>
        navigator.onLine
          ? str('nearStatusInaccurate', { km: formatKm(km) })
          : str('nearStatusInaccurateOffline', { km: formatKm(km) }),
      true
    );
    return;
  }
  if (verdict === 'outside') {
    say(() => str('nearStatusOutside'), true);
    return;
  }
  state.search = { center: [lat, lon], location: true };
  // Rounded up: "about 400 m" must not promise more than the browser does.
  const m = Math.ceil(accuracyM / 50) * 50;
  say(() =>
    verdict === 'ok'
      ? str('nearStatusResult', { km: formatKm(RADIUS_KM) })
      : str('nearStatusResultImprecise', { km: formatKm(RADIUS_KM), m })
  );
  el('search-input').value = '';
  el('search-reset').hidden = false;
  onResult(state.search);
}

/**
 * Wires the search form and "In meiner Nähe". `onResult(hit)` runs after
 * state.search is set, `onReset()` after it is cleared — the entry module
 * moves the map and renders.
 */
export function wireSearch({ onResult, onReset }) {
  const form = el('search-form');
  const input = el('search-input');
  const btn = el('search-btn');
  const resetBtn = el('search-reset');

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const q = input.value.trim();
    if (!q || searchBusy) return;
    const seq = ++searchSeq;
    pending = true;
    searchBusy = true;
    btn.disabled = true;
    showStatus(() => str('searchStatusSearching'));
    try {
      const hit = await geocode(q);
      if (seq !== searchSeq) return;
      if (!hit) {
        showStatus(() => str('searchStatusNotFound'), { error: true });
        return;
      }
      state.search = hit;
      showStatus(() => str('searchStatusResult', { km: formatKm(RADIUS_KM), label: hit.label }));
      resetBtn.hidden = false;
      onResult(hit);
    } catch (err) {
      if (seq !== searchSeq) return;
      showStatus(() => str('searchStatusError'), { error: true });
      console.error(err);
    } finally {
      // A stale search leaves the busy flag alone: clearSearch() released it,
      // and a newer search may hold it by now.
      if (seq === searchSeq) {
        pending = false;
        searchBusy = false;
        syncOnline();
      }
    }
  });

  window.addEventListener('online', syncOnline);
  window.addEventListener('offline', syncOnline);
  syncOnline();

  // Without the API the button would do nothing, so it stays hidden.
  el('near-btn').hidden = !canLocate();
  el('near-btn').addEventListener('click', () => searchNearby(onResult));

  resetBtn.addEventListener('click', () => {
    clearSearch();
    onReset();
  });
}

/**
 * Drops an answer still awaited and leaves a search on screen alone: whoever
 * starts choosing a point on the map (A-23) has moved on.
 */
export function dropPendingSearch() {
  if (!pending) return;
  searchSeq++;
  pending = false;
  searchBusy = false;
  showStatus(null);
  syncOnline();
}

/**
 * Clears the search — state, field, status and reset button — without moving
 * the map. A district choice replaces the search this way (A-17/E5); the
 * reset button adds the camera move on top.
 */
export function clearSearch() {
  // Drops a search still waiting for Nominatim as well (#51), and frees the
  // button it was holding.
  searchSeq++;
  pending = false;
  searchBusy = false;
  state.search = null;
  el('search-reset').hidden = true;
  showStatus(null);
  // The field stays off while offline, and the line says why.
  syncOnline();
  el('search-input').value = '';
}
