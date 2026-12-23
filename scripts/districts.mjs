// districts.mjs — which district (Stadtteil) a construction site lies in
// (A-17/E2). Build-side only: the browser draws a district's outline from the
// same committed file (data/districts.geojson, ADR-007), but never assigns —
// the answer is the same for every visitor, so the build computes it once.
// The geometry itself is pure and lives in src/lib/boundary.js since A-22,
// which asks it whether the visitor is in the city at all.
//
// A site is assigned by its POINT, the marker (A-7/E1: `geometry` stays the
// point, and everything that asks "where" reads the point). A site whose area
// straddles a boundary therefore counts once, where its marker is.

import { existsSync, readFileSync } from 'node:fs';

export { NEAREST_MAX_M, assignDistrict, containsPoint, distanceToBoundaryM } from '../src/lib/boundary.js';

/**
 * The committed boundaries (data/districts.geojson, ADR-007), or null when the
 * file is missing or unreadable — a fresh fork, say. The build then writes
 * `district: null` everywhere instead of failing: the district is an
 * addition, the snapshot is the product.
 */
export function loadDistrictsFile(path) {
  if (!existsSync(path)) return null;
  try {
    const fc = JSON.parse(readFileSync(path, 'utf8'));
    return Array.isArray(fc?.features) && fc.features.length ? fc : null;
  } catch {
    return null;
  }
}

/**
 * The credit for the boundaries, word for word as it stands statically in
 * index.html's credits footer, where "Stadt Karlsruhe" links the dataset page
 * (A-17/E7, guarded by test-attribution.mjs). It names no licence on purpose:
 * the portal's metadata says CC0 (fetched 2026-10-18), GovData's listing says
 * CC BY 4.0. Under CC0 the credit is a courtesy. Under CC BY, naming the
 * creator and linking a page that states the licence is the "reasonable
 * manner" its section 3(a)(2) allows. Asserting either licence here could be
 * wrong. "Stadtteile", not "Stadtteilgrenzen": the longer word cost the credits
 * strip a fourth line at 320 px (measured, A-17's implementation record).
 */
export const DISTRICTS_ATTRIBUTION = 'Stadtteile: Stadt Karlsruhe';
