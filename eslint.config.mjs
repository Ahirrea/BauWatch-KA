// ESLint (#81): correctness only, no style rules. `npm run lint`, and a CI job
// of its own. Each part of the repo gets exactly the globals it really has.
import js from '@eslint/js';
import globals from 'globals';

export default [
  { ignores: ['vendor/'] },
  js.configs.recommended,
  // Reports a harmless `let x = null` before a try block, never a bug here.
  { rules: { 'no-useless-assignment': 'off' } },
  { files: ['src/**/*.js'], ignores: ['src/lib/**'], languageOptions: { globals: globals.browser } },
  {
    // Shared by the Node build and the browser: no globals of either side, so
    // `document`, `window` or `fetch` is an undefined name here.
    files: ['src/lib/**/*.js'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [{ regex: '^[^.]', message: 'src/lib/ imports nothing from npm or Node.' }] }],
    },
  },
  { files: ['sw.js'], languageOptions: { sourceType: 'script', globals: globals.serviceworker } },
  { files: ['scripts/**/*.mjs', 'eslint.config.mjs'], languageOptions: { globals: globals.node } },
  // Playwright runs some of these functions inside the page.
  { files: ['scripts/browser/*.mjs', 'scripts/render-icons.mjs'], languageOptions: { globals: { ...globals.browser, ...globals.node } } },
];
