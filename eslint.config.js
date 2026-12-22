// JavaScript, because ESLint reads a configuration in TypeScript only with one more library.
import js from '@eslint/js'
import { defineConfig } from 'eslint/config'
import globals from 'globals'
import ts from 'typescript-eslint'

/** No text can become code or markup. */
const TEXT_STAYS_TEXT = {
  // A name typed by someone must never become part of the page's own code.
  'no-restricted-properties': [
    'error',
    ...['innerHTML', 'outerHTML', 'insertAdjacentHTML', 'write'].map((property) => ({
      property,
      message: 'Text goes in as text: use make() or textContent.',
    })),
  ],
  'no-eval': 'error',
  'no-implied-eval': 'error',
  'no-new-func': 'error',
}

export default defineConfig(
  // The avatars are drawn inside VectorCraft, with its own functions.
  { ignores: ['**/target/', 'src-tauri/gen/', 'design/avatars/avatars.js', 'test-results/', 'ui/js/'] },
  js.configs.recommended,
  { files: ['*.js'], languageOptions: { globals: globals.node } },
  {
    files: ['**/*.ts'],
    extends: [ts.configs.strictTypeChecked, ts.configs.stylisticTypeChecked],
    languageOptions: { parserOptions: { projectService: true } },
    rules: {
      eqeqeq: ['error', 'always', { null: 'ignore' }],
      'object-shorthand': 'error',
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
      // `() => close()` is fine for a handler, and a handler may take its time.
      '@typescript-eslint/no-confusing-void-expression': [
        'error',
        { ignoreArrowShorthand: true, ignoreVoidReturningFunctions: true },
      ],
      '@typescript-eslint/no-misused-promises': ['error', { checksVoidReturn: false }],
      // Node waits for its tests by itself.
      '@typescript-eslint/no-floating-promises': [
        'error',
        { allowForKnownSafeCalls: [{ from: 'package', name: 'test', package: 'node:test' }] },
      ],
    },
  },
  {
    files: ['src/**/*.ts'],
    rules: {
      ...TEXT_STAYS_TEXT,
      // What something is gets found out, not claimed.
      '@typescript-eslint/consistent-type-assertions': ['error', { assertionStyle: 'never' }],
      // Only backend.ts reaches outside of the page.
      'no-restricted-globals': ['error', 'fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource', 'localStorage'],
    },
  },
  {
    files: ['src/**/*.ts'],
    ignores: ['src/backend.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        { selector: 'Identifier[name="__TAURI__"]', message: 'Only backend.ts talks to the program.' },
      ],
    },
  },
)
