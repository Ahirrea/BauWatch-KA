// app.js — entry module. Lädt den statischen Daten-Snapshot
// data/baustellen.geojson (siehe ADR-001) und macht daraus Karte + Liste.
//
// Since A-14/E11 the work lives in feature modules under src/ui/; this file
// owns what ties them together: the render pipeline, selection and hover
// (they touch map, list and panel at once), the data load and the boot order.
// The page is a map app shell since A-14: the map fills the viewport, the
// panel (bottom sheet / side panel) floats above it.

import { state } from './ui/state.js';
import { el, prefersReducedMotion } from './ui/dom.js';
import { KA_CENTER, featureKey } from './ui/geo.js';
import { STAND_LOCALE, liesGespeicherteSprache, str, wireLanguageToggle } from './ui/text.js';
import { liesGespeichertesFarbschema, wireThemeToggle } from './ui/theme.js';
import {
  applyAmpel,
  filteredBase,
  renderFilterCounts,
  renderFilterChips,
  renderFilterReset,
  resetFilters,
  setFilter,
  wireFilters,
  wireFoldedFilters,
} from './ui/filters.js';
import {
  applyAreaTier,
  bringAreaToFront,
  clearDistrictOutline,
  clearSearchCircle,
  drawSearchCircle,
  fitInVisibleArea,
  getMap,
  initMap,
  isPopupOpen,
  openPopup,
  renderAreas,
  renderMarkers,
  setChromeInsets,
  setViewInVisibleArea,
  showDistrictOutline,
} from './ui/map.js';
import {
  hasListItem,
  initList,
  markSelected,
  renderList,
  renderListOrder,
  renderStatus,
  scrollListItemIntoView,
  setRowHovered,
} from './ui/list.js';
import { clearSearch, refreshSearchStatus, syncNearButton, wireSearch } from './ui/search.js';
import { districtFeature, loadDistricts, renderDistrictOptions, wireDistrictFilter } from './ui/districts.js';
import { initFeed, loadChangelog, renderChangelogBody } from './ui/feed.js';
import { initPanel, isDesktop, setSheet, sheetState, syncHandleLabel, whenSheetSettled } from './ui/panel.js';
import { wireMenu } from './ui/menu.js';
import { refreshStats, showStats } from './ui/stats.js';
import { initServiceWorker } from './ui/pwa.js';
import { byRelevance } from './lib/order.js';
import { needsReload } from './lib/refresh.js';
import { BUFFER_METERS, withinCorridor } from './lib/route.js';
import {
  drawRouteLayer,
  readSavedRoute,
  refreshRouteTexts,
  removeRouteLayer,
  renderRouteSummary,
  wireRoute,
} from './ui/route.js';

const DATA_URL = 'data/baustellen.geojson';

// --- Hervorhebung und Auswahl (A-9, A-11) -----------------------------------

// Hover/Fokus-Ziel wechseln: Fläche umstufen, Gegenstück-Zeile tönen (E2/E7).
// Endet ein Hover, kommt die gewählte Fläche wieder nach ganz vorn (E10).
// Bewegt hier NIE die Karte oder die Liste (E9).
function setHoverKey(key) {
  if (key === state.hoverKey) return;
  const vorher = state.hoverKey;
  state.hoverKey = key;
  if (vorher) {
    applyAreaTier(vorher);
    setRowHovered(vorher, false);
  }
  if (key) {
    applyAreaTier(key);
    setRowHovered(key, true);
  }
  if (!key && state.selectedId) bringAreaToFront(state.selectedId);
}

function selectFeature(key, { fromList, fromMarker } = {}) {
  const vorher = state.selectedId;
  state.selectedId = key;
  markSelected(key);
  // Flächen-Stufen nachziehen (A-9): die alte Auswahl fällt zurück (auf idle
  // oder hover, je nach Zeiger), die neue bekommt die stärkste Stufe und
  // kommt nach vorn (E4, E10).
  if (vorher && vorher !== key) applyAreaTier(vorher);
  applyAreaTier(key);
  // A full sheet hides the map: a selection from the list steps it down to
  // half so the popup has room (A-14/E9). The sheet moves — the camera does
  // not (A-11): setSheet() reports the target geometry before the popup
  // opens, so autoPan already pads for the lowered sheet.
  if (fromList && !isDesktop() && sheetState() === 'full') {
    setSheet('half');
    // The lowered sheet hides the lower rows — and with them, after a keyboard
    // selection, the focused one (WCAG 2.4.11, #69). Bring it back into view
    // once the sheet has settled.
    whenSheetSettled(() => scrollListItemIntoView(key));
  }
  openPopup(key);
  if (fromMarker) {
    // Nur den Scroll-Container der Liste bewegen, nie die Seite (A-14: die
    // Seite scrollt ohnehin nicht mehr; der Container ist der Panel-Body).
    scrollListItemIntoView(key);
  }
}

// --- Rendering ---------------------------------------------------------------

function render() {
  // Hover-Zustand VOR dem Neuaufbau räumen (A-9): Zeile und Fläche darunter
  // werden gleich zerstört, ihr mouseleave feuert nie — ohne diesen Schritt
  // bliebe nach einem Filterwechsel unter ruhendem Zeiger eine
  // Geist-Hervorhebung stehen. Der nächste Zeiger-/Fokuswechsel baut den
  // Zustand von selbst wieder auf.
  setHoverKey(null);
  // Einmal pro render() gefiltert: base speist die Zahlen (A-12/E3), list alles
  // Sichtbare. Zwei Ableitungen einer Quelle statt zweier Filterläufe — dieselbe
  // Eigenschaft, auf die sich A-7 verlässt: was die Karte zeigt und was die
  // Liste zeigt, kann per Konstruktion nicht auseinanderlaufen.
  const base = filteredBase();
  const list = applyAmpel(base);
  // Flächen vor den Markern: dieselbe gefilterte Liste, beide Ebenen bleiben
  // dadurch von sich aus synchron (A-7) — die Fläche ist kein eigener Zustand.
  renderAreas(list);
  renderMarkers(list);
  // Around a place the order is the distance, on the commute the travel order.
  // Only the rows are sorted (A-25/E6): areas are drawn in the order of `list`,
  // and the full closures' would end up below the others.
  const placed = state.search || (state.routeShown && state.route);
  renderList(placed ? list : byRelevance(list));
  renderListOrder(list);
  renderStatus(list);
  renderFilterCounts(base);
  // The head line counts the same set as the Sperrgrad numbers (A-1/E11).
  renderRouteSummary(base);
  syncNearButton();
  renderDistrictOptions();
  renderFilterReset();
  renderFilterChips();
  // Auswahl beibehalten, falls noch sichtbar
  if (state.selectedId && hasListItem(state.selectedId)) {
    markSelected(state.selectedId);
    // Die frisch aufgebauten Flächen stehen alle auf idle — die gewählte
    // wieder auf ihre Stufe heben (A-9/E4) und nach vorn bringen (E10).
    applyAreaTier(state.selectedId);
  } else {
    state.selectedId = null;
  }
}

// --- Daten -------------------------------------------------------------------

function setFooter(collection, { ausCache = false } = {}) {
  const stand = collection.stand ? new Date(collection.stand) : null;
  el('stand').textContent = stand
    ? stand.toLocaleString(STAND_LOCALE[state.lang], { dateStyle: 'medium', timeStyle: 'short' })
    : str('standUnknown');
  // Die Namensnennung selbst wird hier NICHT geschrieben: sie steht statisch in
  // index.html (Lizenzbedingung — sie darf nicht am Datenabruf hängen). Hier
  // kommt nur der Zusatz für den Beispieldaten-Startwert dazu, damit niemand
  // Platzhalter für amtliche Daten hält.
  const hinweis = el('attribution-hinweis');
  hinweis.textContent = collection.sample ? str('sampleDataHint') : '';
  hinweis.hidden = !collection.sample;
  // Offline-Kennzeichnung: der Stand ist echt, aber möglicherweise überholt.
  el('stand-offline').hidden = !ausCache;
  el('stand-zeile').classList.toggle('is-stale', ausCache);
}

let letzteCollection = null;
let letzterAusCache = false;
// Time of the last answer from the network, not from the service worker's
// cache (#50): an offline answer must not hold off the next try for an hour.
let letzterFrischerAbruf = null;
// The load in flight, so a resume during the boot load (or two quick resumes)
// never starts a second fetch (#50).
let laufenderAbruf = null;

function loadData({ refresh = false } = {}) {
  if (!laufenderAbruf) {
    laufenderAbruf = ladeSnapshot({ refresh }).finally(() => {
      laufenderAbruf = null;
    });
  }
  return laufenderAbruf;
}

async function ladeSnapshot({ refresh }) {
  // A refresh keeps the list on screen while it fetches; only the first load
  // (or a retry after a failed one) says "wird geladen …" — and the status
  // line is renderStatus()'s alone (#49).
  if (!refresh || !state.geladen) renderStatus([]);
  try {
    const res = await fetch(DATA_URL, { cache: 'no-cache' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    // Der Service Worker setzt diesen Header, wenn er die Daten aus dem
    // Gerätespeicher beantworten musste. Bewusst NICHT navigator.onLine —
    // das liefert in Captive Portals fälschlich true.
    const ausCache = res.headers.get('X-Bauwatch-Cache') === 'hit';
    const collection = await res.json();
    letzteCollection = collection;
    letzterAusCache = ausCache;
    if (!ausCache) letzterFrischerAbruf = Date.now();
    // render() rebuilds the markers and with them the open popup; a refresh
    // reopens it on the same site, so a resumed page keeps its selection.
    const popupKey = state.selectedId && isPopupOpen(state.selectedId) ? state.selectedId : null;
    state.features = (collection.features || []).map((f, i) => {
      f._key = featureKey(f, i);
      return f;
    });
    setFooter(collection, { ausCache });
    // Erst jetzt dürfen Zahlen in den Sperrgrad-Knöpfen stehen (A-12): eine 0
    // vor diesem Punkt hieße „noch nichts geladen", sähe aber aus wie „keine
    // Baustelle dieser Stufe". Im catch-Zweig bleibt es deshalb bei false.
    state.geladen = true;
    // A retry after a failed load that now succeeds clears the error (#49).
    state.loadError = false;
    render();
    if (popupKey && state.selectedId === popupKey) openPopup(popupKey);
    refreshStats({ newData: true });
    // The "Neu" tab links only sites in the snapshot (A-19/E4); if it was
    // rendered before the data arrived, its links appear now.
    renderChangelogBody();
  } catch (err) {
    console.error(err);
    // A failed refresh keeps the snapshot already on screen: the status line
    // stays a count, not an error for data that is in fact shown.
    if (refresh && state.geladen) return;
    state.loadError = true;
    renderStatus([]);
    el('stand').textContent = str('standUnavailable');
    refreshStats();
  }
}

// --- Start -------------------------------------------------------------------

state.lang = liesGespeicherteSprache();
state.theme = liesGespeichertesFarbschema();

// wireThemeToggle() zuerst: das Attribut hat das Inline-Skript in index.html
// schon vor dem ersten Aufbau gesetzt, hier kommen die Meta-Angaben und der
// Zustand der Knöpfe dazu — vor allem anderen, damit nichts kurz falsch
// eingefärbt dasteht.
wireThemeToggle();
// The buttons on the map do nothing without this script, so it shows them
// (A-21) — before the panel measures what the chrome covers.
el('quick').hidden = false;
// The panel first: it measures the chrome and reports what it covers, which
// the map needs before its first view (A-14/E9, E13).
initPanel({
  onChromeChange: setChromeInsets,
  onTabChange(tab) {
    if (tab === 'neu') loadChangelog();
    if (tab === 'statistik') showStats();
  },
});
initMap({ onSelect: selectFeature, onHover: setHoverKey });
// Same centre and zoom as ever (Marktplatz, 13) — centred in the part of the
// map the panel leaves uncovered (A-14/E13).
setViewInVisibleArea(KA_CENTER, 13);
wireFilters(render);
wireLanguageToggle(() => {
  // Footer text (Stand/sample-data hint) depends on the last-loaded
  // collection, not just on filters — re-apply it in the new language.
  if (letzteCollection) setFooter(letzteCollection, { ausCache: letzterAusCache });
  // applyI18n() has just put #stand back to its data-i18n text, "wird geladen
  // …" — after a failed load that would stay for good (#49).
  else if (state.loadError) el('stand').textContent = str('standUnavailable');
  syncHandleLabel();
  refreshSearchStatus();
  refreshRouteTexts();
  render();
  refreshStats();
  // "Was ist neu?" chrome (loading/empty/error/labels) re-renders too;
  // quoted raw content inside entries is unaffected either way (A-6/E6).
  renderChangelogBody();
});
// District and radius search replace each other (A-17/E5): both answer
// "where", and combined they mostly produce empty sets.
function resetDistrict() {
  state.filters.district = 'alle';
  clearDistrictOutline();
}

// "Mein Arbeitsweg" (A-1) is the third answer to "where" (E9): showing the
// route clears the search and the district, and a search or a district hides
// the route again — the saved route stays, its button brings it back (A-21).
function hideRoute() {
  state.routeShown = false;
  removeRouteLayer();
}

function showRoute({ fit = true } = {}) {
  if (!state.route) return;
  clearSearch();
  clearSearchCircle();
  resetDistrict();
  // The profile presets the Verkehrsmittel filter once per showing (E10);
  // after that it is an ordinary filter.
  setFilter('verkehrsmittel', state.route.modus);
  state.routeShown = true;
  // The sixth view that moves the camera (E12): the route's bounds in the
  // uncovered map, zoom 15 at most.
  drawRouteLayer({ fit });
  render();
}

// Choosing a district: outline it and fit it into the uncovered map (A-17/E6)
// — the fourth view that moves the camera; "Alle Stadtteile" returns to the
// initial view, as the search reset does.
function applyDistrict(name) {
  const animate = !prefersReducedMotion();
  if (name === 'alle') {
    clearDistrictOutline();
    setViewInVisibleArea(KA_CENTER, 13, { animate });
  } else {
    // Always, not only with a result on screen: a search still waiting for
    // its answer would otherwise replace the district when it lands (#51).
    clearSearch();
    clearSearchCircle();
    hideRoute();
    const bounds = showDistrictOutline(districtFeature(name));
    if (bounds) fitInVisibleArea(bounds, { animate });
  }
  render();
}
wireDistrictFilter(applyDistrict);

// A chip's × sets one folded filter back (A-25/E4). The district goes the same
// way as "Alle Stadtteile" in its select, with outline and camera.
wireFoldedFilters((dim) => {
  setFilter(dim, 'alle');
  if (dim === 'district') applyDistrict('alle');
  else render();
});

// One reset for all four filter groups (A-18): what each group's "Alle" does,
// at once. A chosen district takes its outline and camera with it, as "Alle
// Stadtteile" does (E4); a radius search keeps its own × (E2).
el('filter-reset').addEventListener('click', (e) => {
  const btn = e.currentTarget;
  // The button vanishes once used; focus it held goes to the selected tab,
  // the nearest control that stays, rather than to <body> (E6).
  const hadFocus = document.activeElement === btn;
  const hadDistrict = state.filters.district !== 'alle';
  resetFilters();
  if (hadDistrict) {
    clearDistrictOutline();
    setViewInVisibleArea(KA_CENTER, 13, { animate: !prefersReducedMotion() });
  }
  render();
  if (hadFocus) document.querySelector('.tabs [aria-selected="true"]')?.focus({ preventScroll: true });
});

// The radius search and its reset keep their views (A-11/E5) — centred in the
// uncovered map since A-14, or on a phone the searched place would sit under
// the half-open sheet. "In meiner Nähe" (A-22) is the same search around
// another point, so everything below holds for it too.
wireSearch({
  onResult(hit) {
    resetDistrict();
    hideRoute();
    drawSearchCircle(hit.center);
    setViewInVisibleArea(hit.center, 14, { animate: !prefersReducedMotion() });
    render();
  },
  onReset() {
    clearSearchCircle();
    setViewInVisibleArea(KA_CENTER, 13, { animate: !prefersReducedMotion() });
    render();
  },
});
wireMenu();
wireRoute({
  onShow: () => showRoute(),
  // The × in the head line: the route goes, the saved route stays, and the
  // camera returns to the initial view, as the search reset does (E12).
  // Focus the × held goes to the selected tab, as A-18's reset does.
  onHide() {
    const hadFocus = document.activeElement === el('route-hide');
    hideRoute();
    setViewInVisibleArea(KA_CENTER, 13, { animate: !prefersReducedMotion() });
    render();
    if (hadFocus) document.querySelector('.tabs [aria-selected="true"]')?.focus({ preventScroll: true });
  },
  onDelete() {
    if (state.routeShown) {
      hideRoute();
      setViewInVisibleArea(KA_CENTER, 13, { animate: !prefersReducedMotion() });
    }
    render();
  },
});
// A "Neu" entry shows its site (A-19): the fifth view that moves the camera —
// an entry can be anywhere in Karlsruhe, so A-11's "selection never moves
// the camera" (which stays for list and marker) cannot hold here (E2).
const SITE_ZOOM = 16; // E5 — never zooms out if the user is closer already
initFeed({
  onShowSite(id) {
    const key = featureKey({ properties: { id } });
    const feature = state.features.find((f) => f._key === key);
    if (!feature) return;
    // Hidden by a filter or outside the radius search: everything back to
    // "Alle" first, as A-18's reset does, plus the search (E3). Only then —
    // a visible site leaves the filters alone.
    if (!hasListItem(key)) {
      // A site outside the route's corridor hides the route (A-1/E9); one
      // inside it keeps the route, and only the filters go back to "Alle".
      if (state.routeShown && state.route) {
        const [lon, lat] = feature.geometry.coordinates;
        const { coordinates } = state.route.route;
        if (!withinCorridor([lat, lon], coordinates, BUFFER_METERS[state.route.modus])) hideRoute();
      }
      if (state.filters.district !== 'alle') clearDistrictOutline();
      resetFilters();
      if (state.search) {
        clearSearch();
        clearSearchCircle();
      }
      render();
    }
    // The sheet first: setSheet() reports its target geometry at once, so
    // the centring below already aims at the map the half sheet leaves (#43).
    if (!isDesktop() && sheetState() === 'full') setSheet('half');
    const [lon, lat] = feature.geometry.coordinates;
    const map = getMap();
    // No animation: the popup opens right after, and its autoPan must start
    // from the final view — opening it during a flight is the fit-then-open
    // trap from A-7/A-11 in another form.
    const go = () => {
      setViewInVisibleArea([lat, lon], Math.max(map.getZoom(), SITE_ZOOM), { animate: false });
      selectFeature(key);
    };
    // A zoom animation still in flight (a district fit, a search) ends by
    // moving to its own target — after our setView, which it then overwrites
    // (measured: zoom 14, the site 800 px off screen). setView() stops a pan
    // animation but not a zoom one, and Leaflet has no public flag for it;
    // the vendored copy is pinned (vendor/leaflet/), so the private one holds.
    if (map._animatingZoom) map.once('zoomend', go);
    else go();
  },
});
initList({ onSelect: selectFeature, onHover: setHoverKey });
// A saved route loads at start without routing (E5) and without network
// (E15): its fit replaces the initial view (E12), the filter is preset (E10).
state.route = readSavedRoute();
if (state.route) showRoute();
// The boundaries (precached shell file) fill the district select; the select
// is rebuilt on every render, so whichever of the two loads lands last wins.
loadDistricts().then(() => renderDistrictOptions());
loadData();
// A page left open — an installed app resumed after hours — fetches the
// snapshot again when it becomes visible and the last fresh answer is an hour
// old or from another day (#50). render() keeps filters, search, district and
// selection; the sheet is not touched. The "Neu" tab, if it is the one shown,
// fetches its feed again too (it does so on every opening anyway).
function beimWiederaufnehmen() {
  if (document.visibilityState !== 'visible') return;
  if (!needsReload(letzterFrischerAbruf, Date.now())) return;
  loadData({ refresh: true });
  if (document.getElementById('tab-neu')?.getAttribute('aria-selected') === 'true') loadChangelog();
}
document.addEventListener('visibilitychange', beimWiederaufnehmen);
// A page restored from the back/forward cache is resumed too, and may not
// see a visibilitychange.
window.addEventListener('pageshow', (e) => {
  if (e.persisted) beimWiederaufnehmen();
});
initServiceWorker();
