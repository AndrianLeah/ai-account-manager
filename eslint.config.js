import js from '@eslint/js'
import { defineConfig } from 'eslint/config'
import globals from 'globals'
import ts from 'typescript-eslint'

export default defineConfig(
  { ignores: ['**/target/', 'src-tauri/gen/', 'design/avatars/avatars.js', 'test-results/', 'ui/js/'] },
  js.configs.recommended,
  {
    rules: {
      eqeqeq: ['error', 'always', { null: 'ignore' }],
      'no-var': 'error',
      'prefer-const': 'error',
      'object-shorthand': 'error',
    },
  },
  {
    files: ['src/**/*.ts'],
    extends: [ts.configs.strictTypeChecked, ts.configs.stylisticTypeChecked],
    languageOptions: { parserOptions: { projectService: true } },
    rules: {
      // What something is gets found out, not claimed.
      '@typescript-eslint/consistent-type-assertions': ['error', { assertionStyle: 'never' }],
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
      // `() => close()` is fine for a handler, and a handler may take its time.
      '@typescript-eslint/no-confusing-void-expression': [
        'error',
        { ignoreArrowShorthand: true, ignoreVoidReturningFunctions: true },
      ],
      '@typescript-eslint/no-misused-promises': ['error', { checksVoidReturn: false }],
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
  { files: ['**/*.mjs', '*.js', 'design/*.js', 'tests/**/*.js'], languageOptions: { globals: globals.node } },
  {
    files: ['tests/{ui,window}/**', 'design/pictures/**'],
    languageOptions: { globals: { ...globals.node, ...globals.browser } },
  },
)
