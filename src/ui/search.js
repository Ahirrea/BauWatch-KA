// search.js — address/radius search via Nominatim, split out of app.js in
// A-14/E11.

import { state } from './state.js';
import { el } from './dom.js';
import { placeLabel } from '../lib/format.js';
import { pickPlace, placeQuery } from '../lib/geocode.js';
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
  // The city's extent, rounded outwards.
  const viewbox = '8.27,49.10,8.55,48.94'; // left,top,right,bottom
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
// Every search gets a number; clearSearch() moves it on too. An answer whose
// number is no longer current is dropped: a district chosen while Nominatim
// was still answering would otherwise be replaced by the late search (#51).
let searchSeq = 0;

// The status line's current message, kept as a function so a language switch
// can write it again in the new language (#68) — written once, it stayed
// German after a switch to English. null = empty line.
let currentMessage = null;

function showStatus(message, { error = false } = {}) {
  currentMessage = message;
  const status = el('search-status');
  status.classList.toggle('is-error', error);
  status.textContent = message ? message() : '';
}

/** Writes the search line again in the current language (language callback). */
export function refreshSearchStatus() {
  showStatus(currentMessage, { error: el('search-status').classList.contains('is-error') });
}

/**
 * Wires the search form. `onResult(hit)` runs after state.search is set,
 * `onReset()` after it is cleared — the entry module moves the map and renders.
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
        searchBusy = false;
        netzZustand();
      }
    }
  });

  // Offline ist der Suchknopf eine Falle: Nominatim ist der einzige Live-Aufruf
  // der Seite und nichts davon liegt im Cache (Entscheidung 8 in A-3). Hier ist
  // navigator.onLine das richtige Signal — es geht um das Bedien-Angebot, nicht
  // um die Frische der Daten (dafür: X-Bauwatch-Cache in loadData).
  let offlineHinweis = false;
  function netzZustand() {
    const offline = !navigator.onLine;
    input.disabled = offline;
    btn.disabled = offline || searchBusy;
    if (offline) {
      showStatus(() => str('searchOfflineHint'));
      offlineHinweis = true;
    } else if (offlineHinweis) {
      // Nur den eigenen Hinweis zurücknehmen, keine echte Suchmeldung überschreiben.
      showStatus(null);
      offlineHinweis = false;
    }
  }
  window.addEventListener('online', netzZustand);
  window.addEventListener('offline', netzZustand);
  netzZustand();

  resetBtn.addEventListener('click', () => {
    clearSearch();
    onReset();
  });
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
  searchBusy = false;
  el('search-btn').disabled = !navigator.onLine;
  state.search = null;
  el('search-reset').hidden = true;
  showStatus(null);
  el('search-input').value = '';
}
