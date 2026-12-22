import js from '@eslint/js'
import globals from 'globals'

export default [
  { ignores: ['**/target/', 'src-tauri/gen/', 'design/avatars/avatars.js', 'test-results/'] },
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
    files: ['ui/**/*.js'],
    languageOptions: { globals: globals.browser },
    rules: {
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
      // Only backend.js reaches outside of the page.
      'no-restricted-globals': ['error', 'fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource', 'localStorage'],
    },
  },
  {
    files: ['ui/**/*.js'],
    ignores: ['ui/js/backend.js'],
    rules: {
      'no-restricted-syntax': [
        'error',
        { selector: 'Identifier[name="__TAURI__"]', message: 'Only backend.js talks to the program.' },
      ],
    },
  },
  { files: ['**/*.mjs', '*.js', 'design/*.js', 'tests/**/*.js'], languageOptions: { globals: globals.node } },
  {
    files: ['tests/{ui,window}/**', 'design/pictures/**'],
    languageOptions: { globals: { ...globals.node, ...globals.browser } },
  },
]
