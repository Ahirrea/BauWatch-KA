// route.js — "Mein Arbeitsweg" (A-1): the button on the map and the dialog
// that sets the route up (A-21), the line in the panel head that reports on
// it, the routing request, the map layer and the storage under ADR-008.
//
// The geometry is pure and lives in src/lib/route.js; this module is the
// side that touches the DOM, the network and localStorage. What showing and
// hiding do to the rest of the page (search, district, filters, camera) is
// decided in src/app.js, which hands its two callbacks to wireRoute().

import { state } from './state.js';
import { el, prefersReducedMotion } from './dom.js';
import { str } from './text.js';
import { geocode } from './search.js';
import { wireDialog } from './menu.js';
import { pickPlaceOnMap, placeName } from './pick.js';
import { fitInVisibleArea, getMap } from './map.js';
import { summarize } from '../lib/stats.js';
import {
  BUFFER_METERS,
  MIN_ROUTE_METERS,
  OSRM_PROFILE,
  haversineKm,
  makeArbeitsweg,
  parseArbeitsweg,
  routeBounds,
  straightLine,
} from '../lib/route.js';

/* global L */

// --- Storage (ADR-008) ---------------------------------------------------------
// The second storage category: written only by "Weg anzeigen", removed with
// removeItem by "Weg löschen", read only to draw and filter locally, and
// discarded (key removed) when it does not parse. Hiding the route changes
// nothing here.
const ARBEITSWEG_KEY = 'bauwatch.arbeitsweg';

// false once a write failed (private mode, blocked or full storage): the
// route then lives for the session only, and the dialog says so.
let persisted = false;

/** The saved route, or null; a corrupt or unknown-version entry is removed. */
export function readSavedRoute() {
  let raw;
  try {
    raw = localStorage.getItem(ARBEITSWEG_KEY);
  } catch {
    return null;
  }
  if (raw == null) return null;
  let entry = null;
  try {
    entry = parseArbeitsweg(JSON.parse(raw));
  } catch {
    entry = null;
  }
  if (!entry) {
    forgetSavedRoute();
    return null;
  }
  persisted = true;
  return entry;
}

function saveRoute(entry) {
  try {
    localStorage.setItem(ARBEITSWEG_KEY, JSON.stringify(entry));
    persisted = true;
  } catch {
    persisted = false;
  }
}

function forgetSavedRoute() {
  try {
    localStorage.removeItem(ARBEITSWEG_KEY);
  } catch {
    // Blocked storage held nothing to remove.
  }
  persisted = false;
}

// --- Routing (A-1/E1, E2, E11; step 0) -----------------------------------------
// FOSSGIS's OSRM, keyless, profile by path prefix; the path segment stays
// `driving` for every profile. One request per "Weg anzeigen" and none on a
// visit (E5) — the usage terms allow one per second.
const OSRM_BASE = 'https://routing.openstreetmap.de/';
const ROUTING_TIMEOUT_MS = 8000;

async function fetchRoute(start, ziel, modus) {
  const url =
    `${OSRM_BASE}${OSRM_PROFILE[modus]}/route/v1/driving/` +
    `${start[1]},${start[0]};${ziel[1]},${ziel[0]}?overview=full&geometries=geojson`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ROUTING_TIMEOUT_MS);
  try {
    const res = await fetch(url, { signal: ctrl.signal, headers: { Accept: 'application/json' } });
    if (!res.ok) throw new Error(`Routing-Dienst antwortete mit ${res.status}`);
    const data = await res.json();
    const coordinates = data?.code === 'Ok' ? data.routes?.[0]?.geometry?.coordinates : null;
    if (!Array.isArray(coordinates) || coordinates.length < 2) throw new Error('keine Route');
    return coordinates;
  } finally {
    clearTimeout(timer);
  }
}

// Nominatim's policy allows one request per second; start and destination
// are two, so the second waits for the rest of that second.
const NOMINATIM_GAP_MS = 1000;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// --- Map layer (E13) ------------------------------------------------------------
// In the district outline's pane, below areas and markers, non-interactive.
// The band is a faint round-capped stroke whose width is the buffer in
// metres at the current zoom, redrawn on zoom; line and band take the search
// colour through CSS classes (src/shell.css). No fill rule: a polyline's
// hull would be painted.
let routeLayer = null;
let band = null;

function metresPerPixel(map, lat) {
  return (40075016.686 * Math.cos((lat * Math.PI) / 180)) / 2 ** (map.getZoom() + 8);
}

function syncBandWidth() {
  const map = getMap();
  if (!band || !state.route) return;
  const lat = map.getCenter().lat;
  band.setStyle({ weight: Math.max(4, (2 * BUFFER_METERS[state.route.modus]) / metresPerPixel(map, lat)) });
}

function drawRoute(entry) {
  const map = getMap();
  clearRouteLayer();
  const latlngs = entry.route.coordinates.map(([lon, lat]) => [lat, lon]);
  routeLayer = L.layerGroup().addTo(map);
  band = L.polyline(latlngs, {
    pane: 'districts',
    interactive: false,
    className: 'm-route-band',
    opacity: 0.16,
    lineCap: 'round',
    lineJoin: 'round',
  }).addTo(routeLayer);
  L.polyline(latlngs, {
    pane: 'districts',
    interactive: false,
    className: 'm-route',
    weight: 4,
    opacity: 1,
    // The straight-line fallback is dashed: a guess must not look like a route.
    dashArray: entry.route.quelle === 'luftlinie' ? '8 8' : null,
  }).addTo(routeLayer);
  for (const p of [entry.start.center, entry.ziel.center]) {
    L.circleMarker(p, {
      pane: 'districts',
      interactive: false,
      className: 'm-route-end',
      radius: 6,
      weight: 2,
      fillOpacity: 1,
    }).addTo(routeLayer);
  }
  syncBandWidth();
  map.on('zoomend', syncBandWidth);
}

function clearRouteLayer() {
  getMap()?.off('zoomend', syncBandWidth);
  routeLayer?.remove();
  routeLayer = null;
  band = null;
}

/**
 * Draws the route and fits it into the uncovered map (E12): the sixth view
 * that moves the camera, zoom 15 at most, no animation under reduced motion.
 */
export function drawRouteLayer({ fit = true } = {}) {
  if (!state.route) return;
  drawRoute(state.route);
  if (fit) {
    const b = routeBounds(state.route.route.coordinates);
    if (b) fitInVisibleArea(L.latLngBounds(b), { animate: !prefersReducedMotion() });
  }
}

export function removeRouteLayer() {
  clearRouteLayer();
}

// --- The head line (E7) ----------------------------------------------------------
// Its own element next to #list-status (which render() overwrites), present
// only while the route is shown, visible in every sheet state. It counts the
// set the Sperrgrad numbers count — everything but the Sperrgrad (E11) — so
// its numbers stand still while the Sperrgrad is toggled. Emphasis in
// --text/--accent, never a traffic-light colour as text (E16).

function modusLabel(modus) {
  if (modus === 'fuss') return str('routeModeFuss');
  if (modus === 'rad') return str('routeModeRad');
  return str('routeModeAuto');
}

function strong(text) {
  const b = document.createElement('strong');
  b.textContent = text;
  return b;
}

/**
 * The button on the map (A-21/E3): it sets a route up, brings a hidden one
 * back, or opens the shown one for changes. Its name says which, as the sheet
 * handle's does; a tap follows the same condition (wireRoute()).
 */
function syncRouteButton() {
  const btn = el('route-btn');
  const shown = Boolean(state.route && state.routeShown);
  btn.classList.toggle('is-active', shown);
  btn.setAttribute(
    'aria-label',
    shown ? str('routeBtnManage') : state.route ? str('routeBtnShow') : str('routeBtnSetup')
  );
  if (state.route && !shown) btn.removeAttribute('aria-haspopup');
  else btn.setAttribute('aria-haspopup', 'dialog');
}

/**
 * Writes the head line from `base` (filteredBase(), without the Sperrgrad),
 * and the button with it: both change with every render().
 */
export function renderRouteSummary(base) {
  syncRouteButton();
  const row = el('route-row');
  const summary = el('route-summary');
  const hideBtn = el('route-hide');
  if (!row || !summary) return;
  const shown = state.routeShown && state.route;
  row.classList.toggle('is-shown', Boolean(shown));
  hideBtn.hidden = !shown;
  if (!shown) {
    summary.replaceChildren();
    return;
  }
  const parts = [`${str('routeSummaryLead')} `];
  if (state.loadError) {
    parts.push(str('routeSummaryError'));
  } else if (!state.geladen) {
    parts.push(str('routeSummaryLoading'));
  } else if (base.length === 0) {
    parts.push(strong(str('routeSummaryNone')));
  } else {
    const voll = summarize(base).voll;
    parts.push(strong(base.length === 1 ? str('routeSummaryCountOne') : str('routeSummaryCountMany', { n: base.length })));
    parts.push(', ');
    if (voll === 0) parts.push(str('routeSummaryNoVoll'));
    else {
      parts.push(`${str('routeSummaryOf')} `);
      parts.push(strong(voll === 1 ? str('routeSummaryVollOne') : str('routeSummaryVollMany', { n: voll })));
    }
  }
  if (state.route.route.quelle === 'luftlinie') parts.push(` · ${str('routeRough')}`);
  summary.replaceChildren(...parts);
}

// --- The dialog (A-1/E7, A-21/E2) -------------------------------------------------

let handlers = { onShow: () => {}, onHide: () => {}, onDelete: () => {} };
let busy = false;
let seq = 0;
let modusChoice = 'rad';
let editing = false;
let formMessage = null; // () => string, kept for the language switch (#68)
let formError = false;
const fieldMessage = { start: null, ziel: null };
// The place a field stands for, a tapped point or an end of the saved route,
// until someone types in it (A-23/E7). Only typed text is looked up.
const fieldPlace = { start: null, ziel: null };

function setFieldPlace(field, place) {
  fieldPlace[field] = place;
  el(`route-${field}`).value = place ? placeName(place) : '';
}

function setFormStatus(message, { error = false } = {}) {
  formMessage = message;
  formError = error;
  const p = el('route-form-status');
  p.classList.toggle('is-error', error);
  p.textContent = message ? message() : '';
}

function setFieldMessage(field, message) {
  fieldMessage[field] = message;
  const p = el(`route-${field}-msg`);
  const input = el(`route-${field}`);
  p.textContent = message ? message() : '';
  if (message) input.setAttribute('aria-invalid', 'true');
  else input.removeAttribute('aria-invalid');
}

function syncModusButtons() {
  document.querySelectorAll('#route-modus button').forEach((b) => {
    const active = b.dataset.modus === modusChoice;
    b.classList.toggle('is-active', active);
    b.setAttribute('aria-pressed', String(active));
  });
}

// Offline the form is a trap, as the search is (A-3, decision 8): it needs
// Nominatim and the routing service. A saved route still works (E15).
function syncOnline() {
  const offline = !navigator.onLine;
  for (const id of ['route-start', 'route-ziel', 'route-start-map', 'route-ziel-map']) el(id).disabled = offline;
  el('route-submit').disabled = offline || busy;
  document.querySelectorAll('#route-modus button').forEach((b) => (b.disabled = offline));
  el('route-offline').hidden = !offline;
}

/** Shows the form or the saved route, as the state says; called on every opening. */
function syncRouteSection() {
  const hasRoute = Boolean(state.route);
  const showForm = !hasRoute || editing;
  el('route-form').hidden = !showForm;
  el('route-saved').hidden = showForm;
  el('route-cancel').hidden = !(hasRoute && editing);
  if (hasRoute) {
    el('route-saved-start').textContent = placeName(state.route.start);
    el('route-saved-ziel').textContent = placeName(state.route.ziel);
    el('route-saved-modus').textContent = modusLabel(state.route.modus);
    el('route-hide-saved').hidden = !state.routeShown;
    const notes = [];
    if (state.route.route.quelle === 'luftlinie') notes.push(str('routeRough'));
    if (!persisted) notes.push(str('routeSessionOnly'));
    el('route-saved-note').textContent = notes.join(' · ');
    el('route-saved-note').hidden = notes.length === 0;
  }
  syncModusButtons();
  syncOnline();
}

/** Writes the section's messages again in the current language (#68). */
export function refreshRouteTexts() {
  setFormStatus(formMessage, { error: formError });
  for (const field of ['start', 'ziel']) {
    setFieldMessage(field, fieldMessage[field]);
    if (fieldPlace[field]) setFieldPlace(field, fieldPlace[field]);
  }
  if (el('route-form')) syncRouteSection();
}

async function submit(e) {
  e.preventDefault();
  if (busy || !navigator.onLine) return;
  const startQ = el('route-start').value.trim();
  const zielQ = el('route-ziel').value.trim();
  setFieldMessage('start', startQ ? null : () => str('routeFieldEmptyStart'));
  setFieldMessage('ziel', zielQ ? null : () => str('routeFieldEmptyZiel'));
  if (!startQ || !zielQ) {
    el(startQ ? 'route-ziel' : 'route-start').focus();
    return;
  }
  const mySeq = ++seq;
  const modus = modusChoice;
  busy = true;
  syncOnline();
  setFormStatus(() => str('routeStatusSearching'));
  try {
    const t0 = Date.now();
    const startHit = fieldPlace.start ?? (await geocode(startQ));
    if (mySeq !== seq) return;
    if (!startHit) {
      setFieldMessage('start', () => str('routeFieldNotFound'));
      setFormStatus(null);
      el('route-start').focus();
      return;
    }
    if (!fieldPlace.start && !fieldPlace.ziel) await sleep(Math.max(0, NOMINATIM_GAP_MS - (Date.now() - t0)));
    // Closed meanwhile: the destination is not even asked for (A-21/E7).
    if (mySeq !== seq) return;
    const zielHit = fieldPlace.ziel ?? (await geocode(zielQ));
    if (mySeq !== seq) return;
    if (!zielHit) {
      setFieldMessage('ziel', () => str('routeFieldNotFound'));
      setFormStatus(null);
      el('route-ziel').focus();
      return;
    }
    if (haversineKm(startHit.center, zielHit.center) * 1000 < MIN_ROUTE_METERS) {
      setFormStatus(() => str('routeStatusTooClose'), { error: true });
      return;
    }
    let coordinates;
    let quelle = 'osrm';
    try {
      coordinates = await fetchRoute(startHit.center, zielHit.center, modus);
    } catch (err) {
      // Timeout, error or no route: the straight line, with a notice that
      // stays on every visit (E1, edge-case table).
      console.error(err);
      coordinates = straightLine(startHit.center, zielHit.center);
      quelle = 'luftlinie';
    }
    if (mySeq !== seq) return;
    const entry = makeArbeitsweg({
      start: startHit,
      ziel: zielHit,
      modus,
      coordinates,
      quelle,
    });
    if (!entry) throw new Error('Route nicht speicherbar');
    saveRoute(entry);
    state.route = entry;
    editing = false;
    setFormStatus(null);
    el('route-dialog').close();
    handlers.onShow();
  } catch (err) {
    if (mySeq !== seq) return;
    console.error(err);
    setFormStatus(() => str('routeStatusError'), { error: true });
  } finally {
    if (mySeq === seq) {
      busy = false;
      syncOnline();
    }
  }
}

// Drops a request that is still running: its answer finds a newer number.
function cancelRequest() {
  seq++;
  busy = false;
  setFormStatus(null);
  syncOnline();
}

function openRouteDialog() {
  // Every opening starts from the saved state, not a half-edited form.
  editing = false;
  syncRouteSection();
  el('route-dialog').showModal();
  // showModal() puts focus on the ✕; the first thing to do is further down.
  const first = state.route ? el('route-change') : el('route-start');
  if (!first.disabled) first.focus();
}

/** "Auf der Karte" at a field: off to the map, and back with the form as it was. */
async function chooseOnMap(field) {
  const dialog = el('route-dialog');
  const other = field === 'start' ? 'ziel' : 'start';
  dialog.close();
  const place = await pickPlaceOnMap({ field, place: fieldPlace[field], other: fieldPlace[other] });
  if (place) {
    setFieldPlace(field, place);
    setFieldMessage(field, null);
  }
  syncOnline();
  dialog.showModal();
  // Never into a text field: that would open the phone's keyboard.
  const next = !place ? `route-${field}-map` : el(`route-${other}`).value.trim() ? 'route-submit' : `route-${other}-map`;
  el(next).focus();
}

/**
 * Wires the button, the dialog and the head line's ×. `onShow()` runs after a
 * route was set up or the button brought it back, `onHide()` after the × or
 * "Weg ausblenden", `onDelete()` after "Weg löschen" — the entry module does
 * the rest.
 */
export function wireRoute({ onShow, onHide, onDelete }) {
  handlers = { onShow, onHide, onDelete };
  el('route-form').addEventListener('submit', submit);
  document.querySelectorAll('#route-modus button').forEach((b) =>
    b.addEventListener('click', () => {
      modusChoice = b.dataset.modus;
      syncModusButtons();
    })
  );
  for (const field of ['start', 'ziel']) {
    const input = el(`route-${field}`);
    // A point's name is no address to edit: the first letter replaces it.
    input.addEventListener('focus', () => {
      if (fieldPlace[field]?.punkt) input.select();
    });
    el(`route-${field}-map`).addEventListener('click', () => chooseOnMap(field));
    input.addEventListener('input', () => {
      fieldPlace[field] = null;
      if (fieldMessage[field]) setFieldMessage(field, null);
    });
  }
  el('route-btn').addEventListener('click', () => {
    if (state.route && !state.routeShown) handlers.onShow();
    else openRouteDialog();
  });
  const dialog = el('route-dialog');
  wireDialog(dialog, el('route-btn'));
  // Whoever closes the dialog has moved on: a route arriving late must not
  // replace what they asked for since (A-21/E7, #51).
  dialog.addEventListener('close', () => {
    if (busy) cancelRequest();
  });
  el('route-hide-saved').addEventListener('click', () => {
    dialog.close();
    handlers.onHide();
  });
  el('route-change').addEventListener('click', () => {
    editing = true;
    setFieldPlace('start', state.route?.start ?? null);
    setFieldPlace('ziel', state.route?.ziel ?? null);
    modusChoice = state.route?.modus ?? modusChoice;
    syncRouteSection();
    el('route-start').focus();
  });
  el('route-cancel').addEventListener('click', () => {
    cancelRequest();
    editing = false;
    syncRouteSection();
    el('route-change').focus();
  });
  el('route-delete').addEventListener('click', () => {
    forgetSavedRoute();
    state.route = null;
    editing = false;
    setFieldPlace('start', null);
    setFieldPlace('ziel', null);
    handlers.onDelete();
    syncRouteSection();
    el('route-start').focus();
  });
  el('route-hide').addEventListener('click', () => handlers.onHide());
  window.addEventListener('online', syncOnline);
  window.addEventListener('offline', syncOnline);
  syncRouteSection();
}
