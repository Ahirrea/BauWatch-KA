// run.mjs — runs the browser tests (#78): npm run test:browser
//
//   npm run test:browser              all of them
//   npm run test:browser -- search    only those whose name contains "search"
//
// Not part of `npm test`, which stays plain Node without an install. No
// retries: a test that passes on the second try is a finding, not a pass.

import { mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from '../client-modules.mjs';
import { launchBrowser, visit } from './harness.mjs';
import { TESTS } from './tests.mjs';

const PARALLEL = 4;
const TIMEOUT_MS = 45_000;
const SHOTS = join(ROOT, 'test-results');

const wanted = process.argv.slice(2).join(' ').toLowerCase();
const queue = TESTS.filter((t) => t.name.toLowerCase().includes(wanted));
if (queue.length === 0) {
  console.error(`No browser test matches "${wanted}".`);
  process.exit(1);
}

rmSync(SHOTS, { recursive: true, force: true });
const browser = await launchBrowser();
const failed = [];

async function runOne({ name, options, run, expectsErrors }) {
  const v = await visit(browser, options);
  let timer;
  try {
    const limit = new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(`no result after ${TIMEOUT_MS / 1000} s`)), TIMEOUT_MS);
    });
    await Promise.race([run(v), limit]);
    // True for every test, so checked here and not in each of them.
    if (v.outside.unexpected.length) throw new Error(`unexpected external request: ${v.outside.unexpected.join(', ')}`);
    const errors = expectsErrors ? v.errors.filter((e) => e.startsWith('uncaught')) : v.errors;
    if (errors.length) throw new Error(`errors on the page: ${errors.join(' | ')}`);
    console.log(`[PASS] ${name}`);
  } catch (err) {
    failed.push(name);
    console.log(`[FAIL] ${name}\n       ${String(err.message).replace(/\n/g, '\n       ')}`);
    const frame = String(err.stack).split('\n').find((l) => l.includes('tests.mjs'));
    if (frame) console.log(`       ${frame.trim()}`);
    mkdirSync(SHOTS, { recursive: true });
    const shot = join(SHOTS, `${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 80)}.png`);
    await v.page.screenshot({ path: shot, timeout: 5000 }).catch(() => {});
  } finally {
    clearTimeout(timer);
    await v.close();
  }
}

const total = queue.length;
await Promise.all(
  Array.from({ length: PARALLEL }, async () => {
    while (queue.length) await runOne(queue.shift());
  })
);
await browser.close();

console.log(failed.length ? `\n${failed.length} of ${total} browser tests failed.` : `\nAll ${total} browser tests passed.`);
process.exit(failed.length ? 1 : 0);
