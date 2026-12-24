// cases.mjs — the archive with one line per case (A-24, ADR-010).
//
// Pure helpers, build-side. build-data.mjs calls updateCases() in the same
// "real change" branch that writes the snapshot; backfill-cases.mjs replays
// every committed snapshot through it.
//
// Facts only: when a case appeared, what end was announced, when it vanished.
// What counts as "ended" or "extended" depends on today's date, so it is
// derived in the browser (src/lib/stats.js) and never stored.

import { berlinDate } from '../src/lib/stats.js';

const text = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
// A case can vanish and return twice on one day; the open entry comes last.
const order = (a, b) => text(a.seen, b.seen) || text(a.id, b.id) || text(a.gone ?? '9', b.gone ?? '9');

/**
 * The archive after `collection`. One entry per uninterrupted presence of a
 * case: a listed case updates `bis` of its open entry or opens a new one, and
 * an open entry whose case is missing gets `gone`. A closed entry never
 * changes. Sample data and a snapshot without a valid `stand` change nothing.
 * @param {Array<{id: string, seen: string, von: ?string, bis0: ?string, bis: ?string, gone: ?string}>} entries
 * @param {{sample?: boolean, stand?: string, features?: object[]}} collection
 */
export function updateCases(entries, collection) {
  const day = collection && collection.sample !== true ? berlinDate(collection.stand) : null;
  if (!day) return entries;
  const listed = new Map();
  for (const f of collection.features ?? []) {
    if (f.properties?.id) listed.set(f.properties.id, f.properties);
  }
  const out = entries.map((e) => {
    if (e.gone) return e;
    const now = listed.get(e.id);
    if (!now) return { ...e, gone: day };
    listed.delete(e.id);
    return { ...e, bis: now.bis ?? null };
  });
  for (const [id, { von, bis }] of listed) {
    out.push({ id, seen: day, von: von ?? null, bis0: bis ?? null, bis: bis ?? null, gone: null });
  }
  return out.sort(order);
}

/**
 * A copy of `collection` with every start moved by `days`. Only for snapshots
 * from before the fix of #87, whose starts are one day early.
 */
export function shiftStarts(collection, days) {
  const features = (collection.features ?? []).map((f) => {
    const day = new Date(f.properties?.von ?? NaN); // a plain date is UTC midnight
    if (Number.isNaN(day.getTime())) return f;
    day.setUTCDate(day.getUTCDate() + days);
    return { ...f, properties: { ...f.properties, von: day.toISOString().slice(0, 10) } };
  });
  return { ...collection, features };
}

/** One entry per line: a real change shows up as changed or added lines. */
export function serializeCases(entries) {
  return entries.length ? `[\n${entries.map((e) => JSON.stringify(e)).join(',\n')}\n]\n` : '[]\n';
}
