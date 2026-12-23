// route.js — the geometry of "Mein Arbeitsweg" (A-1), and the stored entry's
// schema check (ADR-008).
//
// Pure, DOM-free, network-free, dependency-free — the same constraint as the
// rest of src/lib/. Imported by the browser only (src/ui/geo.js re-exports
// haversineKm from here, src/ui/route.js does the fetching and drawing).
//
// Points are [lat, lon] like Leaflet's; a route is GeoJSON's [lon, lat]
// vertex list as OSRM answers it (A-1, "Routing"). The functions take the
// route as it is stored and turn it around themselves, so no caller has to
// remember which order which side speaks.

const R_KM = 6371;
const toRad = (d) => (d * Math.PI) / 180;

/** Great-circle distance in km between two [lat, lon] points. */
export function haversineKm(a, b) {
  const dLat = toRad(b[0] - a[0]);
  const dLon = toRad(b[1] - a[1]);
  const lat1 = toRad(a[0]);
  const lat2 = toRad(b[0]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 2 * R_KM * Math.asin(Math.sqrt(h));
}

// A local equirectangular projection around `origin` ([lat, lon]) to plane
// km. Over a city (a few km) the error is far below a metre, and it makes
// point-to-segment distance plain vector algebra.
function projector(origin) {
  const kx = R_KM * toRad(1) * Math.cos(toRad(origin[0]));
  const ky = R_KM * toRad(1);
  return ([lat, lon]) => [(lon - origin[1]) * kx, (lat - origin[0]) * ky];
}

// [lon, lat] vertices → [lat, lon] points, dropping anything that is not a
// finite pair (a stored route is read defensively).
function toLatLon(coordinates) {
  return (coordinates || [])
    .filter((c) => Array.isArray(c) && Number.isFinite(c[0]) && Number.isFinite(c[1]))
    .map(([lon, lat]) => [lat, lon]);
}

// Nearest point on the polyline to `point`: its distance in km and its
// distance along the line from the first vertex in km. One pass serves both
// the corridor test and the travel-order sort.
function nearestOnLine(point, coordinates) {
  const pts = toLatLon(coordinates);
  if (pts.length === 0) return { distKm: Infinity, alongKm: 0 };
  if (pts.length === 1) return { distKm: haversineKm(point, pts[0]), alongKm: 0 };
  const project = projector(point);
  const p = [0, 0]; // the point itself is the projection origin
  let best = { distKm: Infinity, alongKm: 0 };
  let walked = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = project(pts[i]);
    const b = project(pts[i + 1]);
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len2 = dx * dx + dy * dy;
    const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2));
    const qx = a[0] + t * dx;
    const qy = a[1] + t * dy;
    const d = Math.hypot(p[0] - qx, p[1] - qy);
    const segKm = Math.sqrt(len2);
    if (d < best.distKm) best = { distKm: d, alongKm: walked + t * segKm };
    walked += segKm;
  }
  return best;
}

/** Shortest distance in km from a [lat, lon] point to a [lon, lat] polyline. */
export function pointToPolylineDistanceKm(point, coordinates) {
  return nearestOnLine(point, coordinates).distKm;
}

/** Whether the point lies within `bufferMeters` of the polyline (edge included). */
export function withinCorridor(point, coordinates, bufferMeters) {
  return pointToPolylineDistanceKm(point, coordinates) * 1000 <= bufferMeters;
}

/**
 * How far along the route (km from the start) the point's nearest spot on
 * the line lies — the sort key for "in travel order" (A-1).
 */
export function distanceAlongRouteKm(point, coordinates) {
  return nearestOnLine(point, coordinates).alongKm;
}

/** Length of a [lon, lat] polyline in km. */
export function routeLengthKm(coordinates) {
  const pts = toLatLon(coordinates);
  let km = 0;
  for (let i = 0; i < pts.length - 1; i++) km += haversineKm(pts[i], pts[i + 1]);
  return km;
}

/**
 * Bounds of a [lon, lat] polyline as [[south, west], [north, east]] — the
 * shape Leaflet's fitBounds accepts; null for an empty line.
 */
export function routeBounds(coordinates) {
  const pts = toLatLon(coordinates);
  if (pts.length === 0) return null;
  let s = Infinity;
  let w = Infinity;
  let n = -Infinity;
  let e = -Infinity;
  for (const [lat, lon] of pts) {
    s = Math.min(s, lat);
    n = Math.max(n, lat);
    w = Math.min(w, lon);
    e = Math.max(e, lon);
  }
  return [
    [s, w],
    [n, e],
  ];
}

// --- Profiles and the stored entry (ADR-008) ---------------------------------

/** The three profiles (E3) with their buffer widths in metres (E4). */
export const BUFFER_METERS = { fuss: 150, rad: 200, auto: 300 };
export const MODI = Object.keys(BUFFER_METERS);

/** FOSSGIS selects the graph by path prefix (A-1/E11, verified in step 0). */
export const OSRM_PROFILE = { fuss: 'routed-foot', rad: 'routed-bike', auto: 'routed-car' };

/** Start and destination closer than this are no route (edge-case table). */
export const MIN_ROUTE_METERS = 150;

/** The straight-line fallback (E1): start and destination as a two-point line. */
export function straightLine(start, ziel) {
  return [
    [start[1], start[0]],
    [ziel[1], ziel[0]],
  ];
}

export const ARBEITSWEG_VERSION = 1;

const isLatLon = (c) =>
  Array.isArray(c) && c.length === 2 && c.every(Number.isFinite) && Math.abs(c[0]) <= 90 && Math.abs(c[1]) <= 180;
const isPlace = (p) => p && typeof p === 'object' && typeof p.label === 'string' && isLatLon(p.center);

// A point tapped on the map carries `punkt: true` and its district as label
// (A-23/E8). The version stays 1: without the field an entry reads as before.
const placeOf = ({ label, center, punkt }) => ({
  label,
  center: [center[0], center[1]],
  ...(punkt === true ? { punkt } : {}),
});

/**
 * The entry as ADR-008 allows it: exactly the fields needed to draw the route
 * again (no timestamp, no counter). Anything else — a missing field, an
 * unknown version, a route with fewer than two vertices — is null, and the
 * caller removes the key.
 */
export function parseArbeitsweg(value) {
  if (!value || typeof value !== 'object' || value.version !== ARBEITSWEG_VERSION) return null;
  const { start, ziel, modus, route } = value;
  if (!isPlace(start) || !isPlace(ziel) || !MODI.includes(modus)) return null;
  if (!route || (route.quelle !== 'osrm' && route.quelle !== 'luftlinie')) return null;
  const coordinates = toLatLon(route.coordinates).map(([lat, lon]) => [lon, lat]);
  if (coordinates.length < 2 || coordinates.length !== route.coordinates.length) return null;
  return {
    version: ARBEITSWEG_VERSION,
    start: placeOf(start),
    ziel: placeOf(ziel),
    modus,
    route: { coordinates, quelle: route.quelle },
  };
}

/** Builds the stored entry from the pieces "Weg anzeigen" produced. */
export function makeArbeitsweg({ start, ziel, modus, coordinates, quelle }) {
  return parseArbeitsweg({ version: ARBEITSWEG_VERSION, start, ziel, modus, route: { coordinates, quelle } });
}
