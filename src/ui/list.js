// list.js — the synchronized list and its status line, split out of app.js in
// A-14/E11.

import { state } from './state.js';
import { el, hoverFaehig, prefersReducedMotion } from './dom.js';
import { RADIUS_KM } from './geo.js';
import { formatKm, str } from './text.js';
import { listItemHtml } from './feature-html.js';

const listItemById = new Map(); // key -> <li>
let handlers = { onSelect: () => {}, onHover: () => {} };

/** `onSelect(key, opts)` and `onHover(key|null)` come from the entry module. */
export function initList({ onSelect, onHover }) {
  handlers = { onSelect, onHover };
  wireListFocus();
}

export function hasListItem(key) {
  return listItemById.has(key);
}

export function renderList(list) {
  const ul = el('liste');
  ul.innerHTML = '';
  listItemById.clear();
  const mitHover = hoverFaehig();
  for (const f of list) {
    const li = document.createElement('li');
    li.className = `amp-${f.properties.ampel}`;
    li.dataset.key = f._key; // Rückweg DOM → Feature für den Fokus-Pfad (A-9/E8)
    li.innerHTML = listItemHtml(f);
    li.querySelector('.list-item-btn').addEventListener('click', () =>
      handlers.onSelect(f._key, { fromList: true })
    );
    // Zeilen-Hover als Vorschau der Ausdehnung (A-9/E2), nur auf
    // hover-fähigen Geräten (E3).
    if (mitHover) {
      li.addEventListener('mouseenter', () => handlers.onHover(f._key));
      li.addEventListener('mouseleave', () => handlers.onHover(null));
    }
    ul.appendChild(li);
    listItemById.set(f._key, li);
  }
}

// Tastaturfokus spiegelt Hover (A-9/E8): beim Durch-Tabben dieselbe Vorschau
// wie mit der Maus, auf jedem Gerät (deshalb ohne das E3-Gatter). Einmal
// delegiert auf #liste verdrahtet — focusin/focusout steigen auf, anders als
// mouseenter, und überleben so jedes render(). :focus-visible filtert den
// Fokus heraus, den ein Mausklick setzt: dort wirkt die Auswahl des Klicks.
function wireListFocus() {
  const ul = el('liste');
  ul.addEventListener('focusin', (e) => {
    const btn = e.target.closest('.list-item-btn');
    if (!btn || !btn.matches(':focus-visible')) return;
    const key = btn.closest('li')?.dataset.key;
    if (key) handlers.onHover(key);
  });
  ul.addEventListener('focusout', (e) => {
    if (e.target.closest('.list-item-btn')) handlers.onHover(null);
  });
}

export function setRowHovered(key, on) {
  listItemById.get(key)?.classList.toggle('is-hovered', on);
}

export function markSelected(key) {
  for (const [k, li] of listItemById) li.classList.toggle('is-selected', k === key);
}

export function renderStatus(list) {
  const status = el('list-status');
  // The load outcome comes first (#49): an empty list after a failed load, or
  // before the data arrived, is no reason to loosen the filters — and
  // loadData() no longer writes the line itself, so a filter click or the
  // language switch cannot replace the error with the filter advice.
  status.classList.toggle('is-error', state.loadError);
  if (state.loadError) {
    status.textContent = str('listStatusLoadError');
    return;
  }
  if (!state.geladen) {
    status.textContent = str('listStatusLoading');
    return;
  }
  if (state.features.length === 0) {
    status.textContent = str('listStatusNoData');
    return;
  }
  // Search, district and route replace each other (A-17/E5, A-1/E9): at most
  // one "where".
  const district = state.filters.district !== 'alle' ? state.filters.district : null;
  const route = state.routeShown && state.route;
  if (list.length === 0) {
    if (route) {
      status.textContent = str('listStatusEmptyRoute');
    } else if (state.search?.location) {
      status.textContent = str('listStatusEmptyNear', { km: formatKm(RADIUS_KM) });
    } else if (state.search) {
      status.textContent = str('listStatusEmptySearch', { km: formatKm(RADIUS_KM), label: state.search.label });
    } else if (district) {
      status.textContent = str('listStatusEmptyDistrict', { district });
    } else {
      status.textContent = str('listStatusEmptyFilters');
    }
  } else {
    const count = list.length === 1 ? str('listStatusCountOne') : str('listStatusCountMany', { n: list.length });
    let suffix = '';
    if (route) suffix = str('listStatusRouteSuffix');
    else if (state.search?.location) suffix = str('listStatusNearSuffix');
    else if (state.search) suffix = str('listStatusSearchSuffix', { label: state.search.label });
    else if (district) suffix = str('listStatusDistrictSuffix', { district });
    status.textContent = `${count}${suffix}`;
  }
}

/**
 * The sentence above the list that says how it is ordered (A-25/E2); nothing
 * while there is no list. Not a live region: #list-status announces the change.
 */
export function renderListOrder(list) {
  let text = '';
  if (list.length > 0) {
    if (state.routeShown && state.route) text = str('listOrderRoute');
    else if (state.search) text = str('listOrderNearest');
    else if (state.filters.ampel !== 'alle') text = str('listOrderNewest');
    else text = str('listOrderDefault');
  }
  el('list-order').textContent = text;
}

// Bringt <li> im eigenen Scroll-Container in Sicht, ohne die Seite zu scrollen
// — anders als das native scrollIntoView, das alle scrollbaren Vorfahren
// mitverschiebt. Since A-14 that container is the panel body (the list scrolls
// with the filters above it), not #liste itself.
export function scrollListItemIntoView(key) {
  const box = el('panel-body');
  const li = listItemById.get(key);
  if (!box || !li) return;
  const liRect = li.getBoundingClientRect();
  const boxRect = box.getBoundingClientRect();
  let delta = 0;
  if (liRect.top < boxRect.top) {
    delta = liRect.top - boxRect.top - 8;
  } else if (liRect.bottom > boxRect.bottom) {
    // A row taller than the visible box aligns its top, not its bottom. On a
    // collapsed sheet the box is a 32-px sliver, and bottom-aligned, opening
    // the sheet showed 24 of the row's 141 px (#44).
    delta = Math.min(liRect.bottom - boxRect.bottom + 8, liRect.top - boxRect.top - 8);
  } else {
    return; // bereits sichtbar
  }
  box.scrollBy({ top: delta, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
}
