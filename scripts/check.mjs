// check.mjs — the assertion the test scripts share (#81). Each test-*.mjs is
// its own process, so the count below belongs to one script.

let failed = 0;

/** Prints one PASS/FAIL line; `detail` appears only on a failure. */
export function check(name, cond, detail) {
  console.log(`[${cond ? 'PASS' : 'FAIL'}] ${name}${!cond && detail ? ` — ${detail}` : ''}`);
  if (cond) return;
  failed++;
  // Set here and not in finish(): a script that ends without calling finish()
  // must still fail.
  process.exitCode = 1;
}

/** Last line of a test script: the failure count, or `passedMessage`. */
export function finish(passedMessage) {
  if (failed > 0) console.error(`\n${failed} test(s) failed.`);
  else console.log(`\n${passedMessage}`);
}
