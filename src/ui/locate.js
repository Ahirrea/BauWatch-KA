// locate.js — the device's position, asked for once (A-22, ADR-009).
//
// The only file that may name the browser's location API, and all it does is
// ask. Who calls it, and only on a tap, is src/ui/search.js; the position
// stays in memory and goes into no request and no storage.
// scripts/test-rechtstexte.mjs checks both.

/** Whether the browser can be asked at all (it refuses without HTTPS). */
export const canLocate = () => window.isSecureContext && 'geolocation' in navigator;

/** The error code of a refusal, as opposed to "unavailable" and "timed out". */
export const DENIED = 1;

/**
 * One request. The browser asks for permission if it has to; the timeout runs
 * only after that. Some browsers never answer when the visitor dismisses the
 * prompt, so nobody may block anything on this promise.
 * @returns {Promise<{lat: number, lon: number, accuracyM: number}>}
 */
export function locate() {
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve({ lat: coords.latitude, lon: coords.longitude, accuracyM: coords.accuracy }),
      reject,
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 60_000 }
    );
  });
}
