// pick.js — a point chosen by a tap on the map (A-23): the card that stands on
// the map meanwhile, and what a tap means.
//
// It hands back a place or nothing and knows neither the route nor the
// storage; src/ui/route.js decides what the place is for. Nothing is preset:
// after "In meiner Nähe" the middle of the map is the device's position, and
// that must not become a start by one tap on "Übernehmen" (ADR-009).

import { state } from './state.js';
import { el, prefersReducedMotion } from './dom.js';
import { str } from './text.js';
import { startPicking } from './map.js';
import { syncChrome } from './panel.js';
import { dropPendingSearch } from './search.js';
import { cityDistrict } from '../lib/boundary.js';

/** From here on a finger is accurate enough: about 34 m instead of 276 (A-23/E3). */
const PICK_ZOOM = 16;

/**
 * What a place is called. A tapped point is stored with its district's name
 * alone (A-23/E8); the words around it follow the language.
 */
export function placeName(place) {
  if (!place.punkt) return place.label;
  return place.label ? str('pickPointIn', { district: place.label }) : str('pickPoint');
}

/**
 * Lets the visitor tap `field` ('start' or 'ziel') on the map. `place` is what
 * the field holds, `other` the other end; either may be null. Resolves with
 * the new place, or with null after "Zurück" or Escape. The dialog has to be
 * closed already: an open modal would keep the card from taking focus.
 */
export function pickPlaceOnMap({ field, place, other }) {
  // A position or an address still on its way would move the map meanwhile.
  dropPendingSearch();
  const card = el('pick-card');
  const title = el('pick-title');
  const line = el('pick-line');
  const ok = el('pick-ok');
  const isStart = field === 'start';
  let picked = place;

  const show = ({ outside = false } = {}) => {
    if (picked) {
      const name = placeName(picked);
      title.textContent = isStart ? str('pickedStart', { name }) : str('pickedZiel', { name });
    } else {
      title.textContent = isStart ? str('pickTitleStart') : str('pickTitleZiel');
    }
    line.classList.toggle('is-error', outside);
    line.textContent = outside ? str('pickOutside') : picked ? str('pickAgain') : str('pickHint');
    ok.disabled = !picked;
  };

  show();
  card.hidden = false;
  // One class takes everything else off the map, for the eye, the finger and
  // the keyboard (src/shell.css), and survives a render() meanwhile.
  document.body.classList.add('is-picking');
  syncChrome();

  return new Promise((resolve) => {
    const picking = startPicking({
      pin: picked?.center,
      other: other?.center,
      onTap(center) {
        const hit = cityDistrict([center[1], center[0]], state.districts);
        if (hit) {
          picked = { label: hit.district ?? '', center, punkt: true };
          picking.setPin(center, { zoom: PICK_ZOOM, animate: !prefersReducedMotion() });
        }
        show({ outside: !hit });
      },
    });

    const finish = (result) => {
      ok.removeEventListener('click', accept);
      el('pick-back').removeEventListener('click', back);
      window.removeEventListener('keydown', onKey);
      picking.stop();
      document.body.classList.remove('is-picking');
      card.hidden = true;
      syncChrome();
      resolve(result);
    };
    const accept = () => finish(picked);
    const back = () => finish(null);
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      // The dialog is open again before this key press is over, and the
      // browser would close it with the same Escape.
      e.preventDefault();
      back();
    };
    ok.addEventListener('click', accept);
    el('pick-back').addEventListener('click', back);
    window.addEventListener('keydown', onKey);
    title.focus({ preventScroll: true });
  });
}
