// The design system is only worth something if nothing goes around it.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { files } from '../../design/build.ts'
import { list, read, said } from '../files.ts'

const page = read('ui/index.html')
const styles = list('ui/styles/', '.css')
const scripts = list('src/', '.ts')
const written = styles.filter((name) => !name.endsWith('/tokens.css'))
/** What a pattern finds, by its first group. */
const found = (text: string, pattern: RegExp) => [...text.matchAll(pattern)].map(([, name = '']) => name)
const withoutComments = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, '')

/** [file, property, value] of every line in the styles written by hand. */
const declarations = written.flatMap((name) =>
  [...withoutComments(read(name)).matchAll(/([\w-]+):\s*([^;{}]+);/g)].map(
    ([, property = '', value = '']): [string, string, string] => [name, property, value],
  ),
)

test('what the design system makes is up to date', () => {
  for (const [name, text] of Object.entries(files)) assert.equal(read(name), text, `run \`npm run design\` for ${name}`)
})

test('colours come from the design system', () => {
  const byHand = /#[0-9a-f]{3,8}\b|\b(rgb|hsl|oklch|lab)a?\(|\b(white|black|red|gray|grey)\b/i
  for (const [name, property, value] of declarations) {
    if (name.endsWith('/colour-picker.css')) continue // it is what colours are picked from
    assert.doesNotMatch(value, byHand, `${name}: ${property}: ${value}`)
  }
})

test('type, distances, corners, shadows and layers come from the design system', () => {
  const rules =
    /^(font-size|font-weight|line-height|padding|margin|gap|row-gap|column-gap|border(-\w+)*-radius|box-shadow|z-index)(-\w+)*$/
  // Fine by hand: a number without a unit, a line under a shadow, a pixel to sit on the baseline.
  const local = /^(-?[\d.]+|0|auto|none|inherit|inset 0 0 0 1px var\(--line\)|0 0 0 1px #0006|2[02]px)$/
  for (const [name, property, value] of declarations) {
    if (!rules.test(property) || local.test(value)) continue
    if (property === 'z-index' || property === 'font-weight')
      assert.match(value, /^var\(/, `${name}: ${property}: ${value}`)
    assert.doesNotMatch(value.replace(/var\([^)]*\)/g, ''), /\d(px|rem|em)\b/, `${name}: ${property}: ${value}`)
  }
})

test('every value that is used exists, and every one that exists is used', () => {
  const css = styles.map(read).join('\n')
  const code = scripts.map(read).join('\n')
  const defined = new Set([...found(css, /(--[\w-]+):/g), ...found(code, /setProperty\('(--[\w-]+)'/g)])
  const used = new Set(found(css, /var\((--[\w-]+)/g))
  assert.deepEqual(
    [...used].filter((name) => !defined.has(name)),
    [],
  )
  assert.deepEqual(
    [...defined].filter((name) => !used.has(name)),
    [],
  )
})

test('every class in the styles is on something, and every file is loaded', () => {
  const source = page + scripts.map(read).join('\n')
  const classes = new Set(written.flatMap((name) => found(withoutComments(read(name)), /\.([a-z][\w-]*)/g)))
  // Made of two parts in the code, or of a value that Rust gives.
  const made = ['account-card', 'account-line', 'small', 'medium', 'large']
  assert.deepEqual(
    [...classes].filter((name) => !made.includes(name) && !new RegExp(`\\b${name}\\b`).test(source)),
    [],
  )
  for (const name of styles) assert.ok(page.includes(`href="${name.replace('ui/', '')}"`), name)
})

test('every icon that is used is in the page', () => {
  const drawn = new Set(found(page, /<symbol id="([\w-]+)"/g))
  const code = scripts.map(read).join('\n')
  const inPage = found(page, /<use href="#([\w-]+)"/g)
  const inCode = found(code, /\b(?:icon|item)\('([\w-]+)'/g)
  const used = new Set([...inPage, ...inCode])
  // Some are chosen in the code, between two of them or by the name of a layout.
  for (const id of drawn) if (code.includes(`'${id}'`)) used.add(id)
  // Every app has its own, with the app's id for a name.
  for (const { id } of said().apps) used.add(id)
  assert.deepEqual(
    [...used].filter((id) => !drawn.has(id)),
    [],
  )
  assert.deepEqual(
    [...drawn].filter((id) => !used.has(id)),
    [],
  )
})

test('the window has nothing from outside, and no code in the page', () => {
  for (const name of ['ui/index.html', ...styles, ...scripts]) {
    const text = read(name).replaceAll('http://www.w3.org/2000/svg', '')
    assert.doesNotMatch(text, /https?:|\/\/cdn|@import/, name)
  }
  assert.doesNotMatch(page, /<style|\sstyle=|\son\w+=|<script(?![^>]*\ssrc=)/)
})
