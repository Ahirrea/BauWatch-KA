// refresh.js — when a resumed page fetches the snapshot again (#50).
//
// Pure and DOM-free like the rest of src/lib/, but imported by the client
// only: the build has no page to resume. src/app.js asks it on every
// visibilitychange to "visible".

/** The threshold decided for #50 (2026-12-21): one hour. */
export const RELOAD_AFTER_MS = 60 * 60 * 1000;

function localDay(ms) {
  const d = new Date(ms);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

/**
 * Should a page becoming visible again fetch the snapshot anew?
 *
 * Yes when no fresh answer arrived yet (first load failed, or only the
 * service worker's cached copy answered — offline), when the last fresh one
 * is at least `threshold` old, or when the calendar day changed since: the
 * day counts ("noch 1 Tag" → "endet heute") turn at local midnight, which
 * the one-hour rule alone misses after a short break across midnight.
 *
 * @param {number|null} lastFresh time (ms) of the last answer from the network
 * @param {number} now current time (ms)
 * @param {number} [threshold=RELOAD_AFTER_MS]
 */
export function needsReload(lastFresh, now, threshold = RELOAD_AFTER_MS) {
  if (lastFresh == null || !Number.isFinite(lastFresh)) return true;
  if (now - lastFresh >= threshold) return true;
  return localDay(lastFresh) !== localDay(now);
}
