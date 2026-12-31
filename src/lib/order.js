// order.js — the order of the list (A-25/E2). Pure, browser only.
//
// The snapshot is sorted by geometry (#40), which says nothing to a reader.
// What is closed and new comes first: that is what people do not know yet. The
// announced end is no key, because it moves too often (A-24).

const RANK = { voll: 0, teil: 1, gering: 2 };
const rank = (props) => RANK[props?.ampel] ?? 3;
const desc = (a, b) => (a < b ? 1 : a > b ? -1 : 0);

/**
 * Full closures, then partial ones, then minor obstructions; within each the
 * latest start first. Title and case number break ties, so the same sites are
 * always in the same order. Returns a new array.
 * @param {Array<{properties?: object}>} features
 */
export function byRelevance(features) {
  return [...features].sort(({ properties: a }, { properties: b }) =>
    rank(a) - rank(b) ||
    // ISO days compare as text; '' for a missing start sorts last.
    desc(a?.von ?? '', b?.von ?? '') ||
    String(a?.titel ?? '').localeCompare(String(b?.titel ?? ''), 'de') ||
    String(a?.id ?? '').localeCompare(String(b?.id ?? ''), 'de')
  );
}
