// geo.js — map constants and the little geometry the client needs (A-14/E11).

export const KA_CENTER = [49.0094, 8.4044]; // Marktplatz
export const RADIUS_KM = 1.5;

// Eindeutiger Schlüssel je Feature (id kann fehlen -> Index-Fallback).
export function featureKey(f, i) {
  return f.properties.id != null ? `id:${f.properties.id}` : `idx:${i}`;
}

// One copy, shared build-free with the corridor geometry (A-1/E11).
export { haversineKm } from '../lib/route.js';

// GeoJSON-Koordinaten sind [lon, lat]; Leaflet erwartet [lat, lon].
export function latLngOf(f) {
  const [lon, lat] = f.geometry.coordinates;
  return [lat, lon];
}
