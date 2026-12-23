// menu.js — the ☰ menu (A-14/E6): language, colour scheme, background on the
// data, links. A native <dialog> opened with showModal(): focus trap, top
// layer and Escape come with it. The toggles inside are wired by text.js and
// theme.js; this module only opens and closes the dialog. What every dialog
// of the page needs is in wireDialog(), which "Mein Arbeitsweg" shares (A-21).

import { el } from './dom.js';

/** Closes `dialog` on a backdrop click and returns focus to `trigger` on every close. */
export function wireDialog(dialog, trigger) {
  // ::backdrop can't carry a click handler. A click on it targets the dialog
  // itself, as one on the dialog's padding does, so the point decides. The
  // target matters too: Enter in a field clicks the submit button at 0/0,
  // which is outside every dialog that does not start in that corner.
  dialog.addEventListener('click', (e) => {
    if (e.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    const inside =
      e.clientX >= rect.left && e.clientX <= rect.right && e.clientY >= rect.top && e.clientY <= rect.bottom;
    if (!inside) dialog.close();
  });

  // Fires for every close path (Escape, the ✕ button's form-submit, backdrop
  // click above) — one place to return focus to the trigger.
  dialog.addEventListener('close', () => trigger.focus());
}

export function wireMenu() {
  const btn = el('menu-btn');
  const dialog = el('menu');
  if (!btn || !dialog) return;

  btn.addEventListener('click', () => dialog.showModal());
  wireDialog(dialog, btn);
}
