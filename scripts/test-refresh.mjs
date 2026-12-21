// Test script for src/lib/refresh.js — when a resumed page reloads (#50).
// Run: node scripts/test-refresh.mjs (exit 0 = ok, 1 = failure)
//
// Pure, no network, no browser. Times are built in local time on purpose:
// the day rule follows the local calendar, as restdauer() does.

import { needsReload, RELOAD_AFTER_MS } from '../src/lib/refresh.js';

let failed = 0;
function check(name, cond, detail) {
  console.log(`[${cond ? 'PASS' : 'FAIL'}] ${name}${!cond && detail ? ` — ${detail}` : ''}`);
  if (!cond) failed++;
}

const at = (h, m = 0, day = 21) => new Date(2026, 11, day, h, m).getTime();
const MIN = 60 * 1000;

check('threshold is one hour', RELOAD_AFTER_MS === 60 * MIN);
check('no fresh answer yet → reload', needsReload(null, at(12)) === true);
check('garbage timestamp → reload', needsReload(NaN, at(12)) === true);
check('5 minutes later → no reload', needsReload(at(12), at(12, 5)) === false);
check('59 minutes later → no reload', needsReload(at(12), at(12, 59)) === false);
check('exactly 1 hour later → reload', needsReload(at(12), at(13)) === true);
check('hours later → reload', needsReload(at(8), at(17)) === true);
check('days later → reload', needsReload(at(12), at(12, 0, 23)) === true);
check('20 minutes across midnight → reload (day counts turn)', needsReload(at(23, 50), at(0, 10, 22)) === true);
check('custom threshold respected', needsReload(at(12), at(12, 10), 5 * MIN) === true);
check('clock moved backwards, same day → no reload', needsReload(at(12), at(11, 30)) === false);

if (failed) {
  console.error(`\n${failed} check(s) failed.`);
  process.exit(1);
}
console.log('\nAll refresh checks passed.');
