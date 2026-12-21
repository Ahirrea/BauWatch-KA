// Test script for the DE/EN language switch (requirement A-5).
// Run: node scripts/test-i18n.mjs (exit 0 = ok, 1 = failure)
//
// Pure Node, no network, no browser. Covers:
//   1. DE/EN key parity in src/lib/i18n.js — a key on one side missing on
//      the other silently ships an empty string in one language.
//   2. restdauer()/formatRange() produce a non-empty, language-appropriate
//      string for both languages across the same reference cases the
//      existing format tests use.
//   3. Every data-i18n="…" key referenced in index.html exists in the
//      dictionary (static scan, same spirit as the SHELL-import check in
//      scripts/test-pwa.mjs).
//   4. Every key the client looks up in JavaScript — `str('key')`, the one
//      lookup shape since A-14/E11 — exists in both languages, and nothing
//      reaches past str() into the dictionary. Before, a typo in a JS-side
//      key surfaced only as "undefined" on the page.

import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { STRINGS, AMPEL_LABEL, VM_LABEL, LANGS } from '../src/lib/i18n.js';
import { restdauer, formatRange } from '../src/lib/format.js';
import { clientModules, withoutComments } from './client-modules.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

let failed = 0;
function check(name, cond, detail) {
  console.log(`[${cond ? 'PASS' : 'FAIL'}] ${name}${!cond && detail ? ` — ${detail}` : ''}`);
  if (!cond) failed++;
}

// --- 1. DE/EN key parity ----------------------------------------------------

function checkParity(label, dict) {
  const [a, b] = LANGS;
  const keysA = new Set(Object.keys(dict[a]));
  const keysB = new Set(Object.keys(dict[b]));
  const onlyA = [...keysA].filter((k) => !keysB.has(k));
  const onlyB = [...keysB].filter((k) => !keysA.has(k));
  check(`${label}: same keys in ${a} and ${b}`, onlyA.length === 0 && onlyB.length === 0, [...onlyA, ...onlyB].join(', '));
  for (const lang of LANGS) {
    for (const [key, value] of Object.entries(dict[lang])) {
      check(`${label}.${lang}.${key} is non-empty`, typeof value === 'string' ? value.length > 0 : true);
    }
  }
}

checkParity('STRINGS', STRINGS);
checkParity('AMPEL_LABEL', AMPEL_LABEL);
checkParity('VM_LABEL', VM_LABEL);

// --- 2. format.js phrase table, both languages ------------------------------

const now = new Date(2026, 6, 27); // 27 July 2026, mirrors the format-test reference date convention
const RESTDAUER_CASES = [
  ['open-ended', null],
  ['expired', new Date(2026, 6, 20)],
  ['ends today', now],
  ['1 day left', new Date(2026, 6, 28)],
  ['N days left', new Date(2026, 6, 30)],
];

for (const [label, bis] of RESTDAUER_CASES) {
  for (const lang of LANGS) {
    const { text } = restdauer(bis, now, lang);
    check(`restdauer(${label}, ${lang}) is non-empty`, typeof text === 'string' && text.length > 0, text);
  }
}

for (const lang of LANGS) {
  check(
    `formatRange(open-ended, ${lang}) is non-empty`,
    formatRange(null, null, lang).length > 0
  );
  check(
    `formatRange(from-only, ${lang}) is non-empty`,
    formatRange(new Date(2026, 6, 1), null, lang).length > 0
  );
  check(
    `formatRange(until-only, ${lang}) is non-empty`,
    formatRange(null, new Date(2026, 6, 30), lang).length > 0
  );
  check(
    `formatRange(both, ${lang}) is non-empty`,
    formatRange(new Date(2026, 6, 1), new Date(2026, 6, 30), lang).length > 0
  );
}

// restdauer/formatRange must not silently produce the SAME text in both
// languages for the non-neutral cases — that would mean the lang param is
// being ignored.
for (const [label, bis] of RESTDAUER_CASES) {
  const [de, en] = LANGS.map((lang) => restdauer(bis, now, lang).text);
  check(`restdauer(${label}) differs between de/en`, de !== en, `both: "${de}"`);
}
{
  const [de, en] = LANGS.map((lang) => formatRange(new Date(2026, 6, 1), null, lang));
  check('formatRange(from-only) differs between de/en', de !== en, `both: "${de}"`);
}

// --- 3. Every data-i18n key in index.html exists in the dictionary --------

const index = readFileSync(join(ROOT, 'index.html'), 'utf8');

const dataI18nKeys = [...index.matchAll(/data-i18n="([^"]+)"/g)].map((m) => m[1]);
check('index.html has data-i18n keys (guard is active)', dataI18nKeys.length > 0);
for (const key of dataI18nKeys) {
  check(`data-i18n="${key}" exists in STRINGS.de/en`, key in STRINGS.de && key in STRINGS.en);
}

const dataI18nAttrKeys = [...index.matchAll(/data-i18n-attr="([^"]+)"/g)]
  .flatMap((m) => m[1].split(','))
  .map((spec) => spec.split(':')[1]);
check('index.html has data-i18n-attr keys (guard is active)', dataI18nAttrKeys.length > 0);
for (const key of dataI18nAttrKeys) {
  check(`data-i18n-attr key "${key}" exists in STRINGS.de/en`, key in STRINGS.de && key in STRINGS.en);
}

// --- 4. Every str('…') key in the client exists in the dictionary --------

const { modules: clientModule } = clientModules();
const strKeys = new Set();
const dynamisch = [];
for (const { path, source } of clientModule) {
  if (path.startsWith('src/lib/')) continue; // the dictionary itself, and pure helpers
  const code = withoutComments(source);
  for (const m of code.matchAll(/\bstr\(\s*(['"`])(\w+)\1/g)) strKeys.add(m[2]);
  // A str() call whose key is not a literal can't be checked here.
  for (const m of code.matchAll(/(?<!function\s+)\bstr\(\s*(?!['"`]\w+['"`])([^)\s,]+)/g)) dynamisch.push(`${path}: str(${m[1]}`);
}
check('the client looks up strings via str() (guard is active)', strKeys.size > 0);
check('every str() call names its key as a literal', dynamisch.length === 0, dynamisch.join('; '));
for (const key of [...strKeys].sort()) {
  check(`str('${key}') exists in STRINGS.de/en`, key in STRINGS.de && key in STRINGS.en);
}
// Only the helper in src/ui/text.js may index the dictionary directly
// (applyI18n() walks the data-i18n attributes, which section 3 covers).
const direkt = clientModule
  .filter((m) => m.path !== 'src/ui/text.js' && !m.path.startsWith('src/lib/'))
  .filter((m) => /STRINGS\s*\[/.test(withoutComments(m.source)))
  .map((m) => m.path);
check('no UI module indexes STRINGS past str()', direkt.length === 0, direkt.join(', '));

// --- 5. Numbers and late data-i18n keys (#68) -------------------------------
// A bare number in a template prints "1.5 km" in German too: every `km:`
// parameter goes through formatKm(). And a data-i18n key set from JavaScript
// (the update banner) must exist, since applyI18n() swaps it on a switch.
const rohKm = [];
const spaetKeys = [];
for (const { path, source } of clientModule) {
  if (path.startsWith('src/lib/')) continue;
  const code = withoutComments(source);
  for (const m of code.matchAll(/\bkm:\s*([^,}]+)/g)) {
    if (!/^formatKm\(/.test(m[1].trim())) rohKm.push(`${path}: km: ${m[1].trim()}`);
  }
  for (const m of code.matchAll(/\.dataset\.i18n\s*=\s*(['"])(\w+)\1/g)) spaetKeys.push(m[2]);
}
check('every km: parameter is formatted with formatKm()', rohKm.length === 0, rohKm.join('; '));
check('the update banner sets its data-i18n keys (guard is active)', spaetKeys.length >= 2);
for (const key of spaetKeys) {
  check(`dataset.i18n '${key}' exists in STRINGS.de/en`, key in STRINGS.de && key in STRINGS.en);
}

if (failed > 0) {
  console.error(`\n${failed} test(s) failed.`);
  process.exit(1);
}
console.log('\nAll i18n tests passed.');
