// filters.js — the filter groups, the two filtered sets (A-12) and the folded
// groups with their chips (A-25). Split out in A-14/E11.

import { affectsMode } from '../lib/modes.js';
import { countBy, endetInnerhalb, summarize } from '../lib/stats.js';
import { VM_LABEL } from '../lib/i18n.js';
import { state } from './state.js';
import { el, escapeHtml } from './dom.js';
import { str } from './text.js';
import { RADIUS_KM, haversineKm, latLngOf } from './geo.js';
import { BUFFER_METERS, distanceAlongRouteKm, withinCorridor } from '../lib/route.js';

// Restdauer statt Zeitraum (A-12/E1): wann ein Vorgang BEGINNT trennt gegen
// diese Quelle nichts — der WFS liefert ausschließlich laufende Vorgänge, in
// allen 86 bisherigen Snapshots. Wann er ENDET trennt dieselben Daten real.
// Das Prädikat selbst liegt in src/lib/stats.js, damit npm test es sieht.
function matchesRestdauer(props, val, now) {
  if (val === 'alle') return true;
  return endetInnerhalb(props, Number(val), now);
}

function matchesAmpel(props, val) {
  return val === 'alle' || props.ampel === val;
}

// Full closures count unless the city calls the mode free (A-26/E1).
function matchesVerkehrsmittel(props, val) {
  return val === 'alle' || affectsMode(props, val);
}

// A-17/E4: a site without `district` (null, or an older cached snapshot) is
// in no district — "Alle Stadtteile" includes it, no single district does.
function matchesDistrict(props, val) {
  return val === 'alle' || props.district === val;
}

// Alles AUSSER dem Sperrgrad — inklusive Umkreissuche, weil die Zahlen in den
// Sperrgrad-Knöpfen die Alternativen innerhalb des gesuchten Gebiets meinen.
// Diese Menge speist die Zahlen (A-12/E3): jeder Knopf sagt, wie viele Treffer
// SEIN Klick brächte. Zählte man die fertig gefilterte Liste, stünde bei
// aktivem „Voll" ein Knopf mit der Aufschrift „0 Teil", der 118 Treffer liefert.
export function filteredBase() {
  const now = new Date();
  const { restdauer: rd, verkehrsmittel, district } = state.filters;
  // The district belongs to the base since A-17: the Sperrgrad numbers count
  // what their click brings within the chosen district.
  let list = state.features.filter(
    (f) =>
      matchesRestdauer(f.properties, rd, now) &&
      matchesVerkehrsmittel(f.properties, verkehrsmittel) &&
      matchesDistrict(f.properties, district)
  );

  // The corridor (A-1/E9, E11) belongs here like the radius search: the
  // Sperrgrad numbers — and the head line, which counts this same set — mean
  // the sites on the route. The marker point is tested, not the area (E14).
  // The order is the travel order, start → destination.
  if (state.routeShown && state.route) {
    const { coordinates } = state.route.route;
    const buffer = BUFFER_METERS[state.route.modus];
    list = list
      .map((f) => ({ f, p: latLngOf(f) }))
      .filter((x) => withinCorridor(x.p, coordinates, buffer))
      .map((x) => ({ f: x.f, along: distanceAlongRouteKm(x.p, coordinates) }))
      .sort((a, b) => a.along - b.along)
      .map((x) => x.f);
    for (const f of list) delete f._dist;
    return list;
  }

  if (state.search) {
    const c = state.search.center;
    list = list
      .map((f) => ({ f, dist: haversineKm(c, latLngOf(f)) }))
      .filter((x) => x.dist <= RADIUS_KM)
      .sort((a, b) => a.dist - b.dist)
      .map((x) => {
        x.f._dist = x.dist;
        return x.f;
      });
  } else {
    for (const f of list) delete f._dist;
  }
  return list;
}

// The district select's numbers (A-17/E4) — A-12/E3's rule per control: each
// option says how many hits ITS choice would bring. So everything but the
// district counts (Restdauer, Verkehrsmittel, Sperrgrad), and NOT the radius
// search: choosing a district clears the search (E5), so a count within the
// radius would promise a number the click does not deliver. Nor the route
// corridor (A-1/E9), for the same reason: choosing a district hides it.
export function districtCounts() {
  if (!state.geladen) return null; // no numbers before data (A-12)
  const now = new Date();
  const { restdauer: rd, verkehrsmittel, ampel } = state.filters;
  const set = state.features.filter(
    (f) =>
      matchesRestdauer(f.properties, rd, now) &&
      matchesVerkehrsmittel(f.properties, verkehrsmittel) &&
      matchesAmpel(f.properties, ampel)
  );
  return new Map(countBy(set, (f) => f.properties.district));
}

// Die Menge, die Karte, Liste und Statuszeile bekommen. filter() erhält die
// Reihenfolge, die Umkreissuche (oder der Arbeitsweg) oben hergestellt hat.
export function applyAmpel(list) {
  return list.filter((f) => matchesAmpel(f.properties, state.filters.ampel));
}

// Zahlen in den Sperrgrad-Knöpfen (A-12/E2, ersetzt A-10s Kennzahlen-Streifen).
//
// Gezählt wird `base`, also die Menge OHNE den Sperrgradfilter (E3) — die Zahlen
// bleiben deshalb stehen, während man zwischen den drei Stufen umschaltet, und
// bewegen sich nur bei Restdauer, Verkehrsmittel oder Umkreissuche. Genau das
// macht sie als Bedienelement brauchbar.
//
// Die Ampelfarbe steckt weiterhin im Punkt, nie im Text (A-10/E2): --amber
// erreicht als Text auf --surface im hellen Schema nur ~3,4:1 (AA-Text braucht
// 4,5:1), eine orange „118" wäre ein WCAG-Verstoß, der beim Prüfen im dunklen
// Schema (dort ~8,6:1) unsichtbar bleibt.
//
// Eine 0 blendet ihren Knopf NICHT aus (A-10/E6 abgelöst): ein Bedienelement,
// das bei 0 verschwindet, fehlt genau dann, wenn man damit zurückwollte.
export function renderFilterCounts(base) {
  // Vor dem ersten Ladeversuch bleiben die Knöpfe unbeziffert: eine 0 wäre von
  // einer echten 0 nicht zu unterscheiden.
  const k = state.geladen ? summarize(base) : null;
  for (const stufe of ['voll', 'teil', 'gering']) {
    const span = document.querySelector(`.seg-count[data-count="${stufe}"]`);
    if (span) span.textContent = k ? String(k[stufe]) : '';
  }
}

/** Whether any filter group is off "Alle"; the reset shows only then (A-18/E3). */
export function filtersActive() {
  return Object.values(state.filters).some((v) => v !== 'alle');
}

/**
 * Every group back to "Alle" (A-18): what each group's own "Alle" does
 * (A-12/E4), at once, in the state and in the segment buttons. The district
 * select follows in the next render(), which rebuilds it from the state.
 */
export function resetFilters() {
  for (const dim of Object.keys(state.filters)) state.filters[dim] = 'alle';
  document.querySelectorAll('.filter-group .segments button').forEach((b) => {
    const active = b.dataset.value === 'alle';
    b.classList.toggle('is-active', active);
    b.setAttribute('aria-pressed', String(active));
  });
}

/**
 * Sets one segmented group to `value`, in the state and in its buttons — the
 * same as a click on that button, without the render. "Mein Arbeitsweg"
 * presets the Verkehrsmittel filter this way, once per showing (A-1/E10).
 */
export function setFilter(dim, value) {
  state.filters[dim] = value;
  document.querySelectorAll(`.filter-group[data-filter="${dim}"] .segments button`).forEach((b) => {
    const active = b.dataset.value === value;
    b.classList.toggle('is-active', active);
    b.setAttribute('aria-pressed', String(active));
  });
}

/** Shows the reset while a filter is active (A-18/E3); called from render(). */
export function renderFilterReset() {
  const btn = document.getElementById('filter-reset');
  if (btn) btn.hidden = !filtersActive();
}

// --- The folded filters (A-25) ---------------------------------------------------

// Everything but Sperrgrad, whose state is in sight.
const FOLDED = ['restdauer', 'verkehrsmittel', 'district'];

function chipText(dim) {
  const value = state.filters[dim];
  if (dim === 'verkehrsmittel') return VM_LABEL[state.lang][value];
  if (dim === 'restdauer') return value === '7' ? str('filterChipEndsIn7') : str('filterChipEndsIn30');
  return value;
}

let removeFilter = () => {};

/**
 * The number on the button and, while the groups are folded, one chip per
 * filter behind it that is on (A-25/E4). Called from render(), so every way a
 * filter changes ends here: a chip, the reset, the commute's preset, a jump
 * from "Neu". A focused chip that is gone hands focus to its neighbour, else to
 * the button, never to <body>.
 */
export function renderFilterChips() {
  const toggle = el('filter-toggle');
  const box = el('filter-chips');
  const on = FOLDED.filter((dim) => state.filters[dim] !== 'alle');
  const count = el('filter-count');
  count.textContent = on.length;
  count.hidden = on.length === 0;
  if (on.length) toggle.setAttribute('aria-label', str('filterToggleActive', { n: on.length }));
  else toggle.removeAttribute('aria-label');

  const before = [...box.children];
  const at = before.indexOf(document.activeElement);
  const focused = before[at]?.dataset.dim;
  const chips = toggle.getAttribute('aria-expanded') === 'true' ? [] : on;
  box.hidden = chips.length === 0;
  box.replaceChildren(
    ...chips.map((dim) => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'filter-chip';
      chip.dataset.dim = dim;
      const name = chipText(dim);
      chip.innerHTML = `<span>${escapeHtml(name)}</span><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M6 6l12 12M18 6 6 18" /></svg>`;
      chip.setAttribute('aria-label', str('filterChipRemove', { name }));
      chip.addEventListener('click', () => removeFilter(dim));
      return chip;
    })
  );
  if (at < 0) return;
  const next = [...box.children].find((c) => c.dataset.dim === focused) ?? box.children[Math.min(at, chips.length - 1)];
  (next ?? toggle).focus({ preventScroll: true });
}

/** Wires the button; `onRemove(dim)` sets one filter back and renders. */
export function wireFoldedFilters(onRemove) {
  removeFilter = onRemove;
  const toggle = el('filter-toggle');
  toggle.addEventListener('click', () => {
    const open = toggle.getAttribute('aria-expanded') !== 'true';
    toggle.setAttribute('aria-expanded', String(open));
    el('filter-more').hidden = !open;
    renderFilterChips();
  });
}

/** Wires the segmented buttons; `onChange` re-renders after every click. */
export function wireFilters(onChange) {
  document.querySelectorAll('.filter-group').forEach((group) => {
    const dim = group.dataset.filter;
    group.querySelectorAll('.segments button').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.filters[dim] = btn.dataset.value;
        group.querySelectorAll('.segments button').forEach((b) => {
          const active = b === btn;
          b.classList.toggle('is-active', active);
          b.setAttribute('aria-pressed', String(active));
        });
        onChange();
      });
    });
  });
}
