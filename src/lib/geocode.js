// geocode.js — what to ask Nominatim and which of its answers counts (#84).
// Pure: the request itself stays in src/ui/search.js.

const CITY = 'Karlsruhe';

/**
 * The query as Nominatim gets it: the visitor's words plus the city, unless
 * they named it themselves. No comma before the city: "Schloss, Karlsruhe"
 * finds the offices around the palace, "Schloss Karlsruhe" the palace.
 * @param {string} query what the visitor typed
 */
export function placeQuery(query) {
  const q = query.trim();
  return new RegExp(`\\b${CITY}\\b`, 'i').test(q) ? q : `${q} ${CITY}`;
}

/**
 * Whether a hit (jsonv2 with addressdetails, in German) lies in the city.
 * The suffix alone does not say so: "Karlsruhe" also matches the Landkreis
 * around it, whose towns carry it as `county`, never as `city`.
 */
const inCity = (hit) => hit.address?.city === CITY;

/**
 * A sign that names a place is not the place: the motorway exit "Ettlingen"
 * and the board "Schloss Ettlingen" beside the A 5 both stand in Karlsruhe.
 */
function isSign({ category, type }) {
  if (category === 'information') return type !== 'office' && type !== 'visitor_centre';
  return category === 'highway' && type === 'motorway_junction';
}

/**
 * The first hit that is a place in Karlsruhe, in Nominatim's order; null if
 * there is none.
 * @param {object[]} hits
 */
export function pickPlace(hits) {
  return (Array.isArray(hits) ? hits : []).find((hit) => inCity(hit) && !isSign(hit)) ?? null;
}
