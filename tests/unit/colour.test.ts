import assert from 'node:assert/strict'
import { test } from 'node:test'
import { accountColours, onColour } from '../../design/tokens.ts'
import { fromHsv, isDark, luminance, readCode, toHsv } from '../../src/colour.ts'

test('a colour is read however it is typed', () => {
  for (const typed of ['#12ab9f', '12ab9f', ' #12AB9F ']) assert.equal(readCode(typed), '#12ab9f')
  for (const typed of ['', '#fff', 'red', '#12ab9', '#12ab9f0', '#12ab9g', 'url(x)'])
    assert.equal(readCode(typed), null)
})

test('every colour comes back the same from hue, saturation and value', () => {
  const steps = [0, 1, 51, 127, 128, 200, 254, 255].map((n) => n.toString(16).padStart(2, '0'))
  for (const r of steps)
    for (const g of steps) for (const b of steps) assert.equal(fromHsv(toHsv(`#${r}${g}${b}`)), `#${r}${g}${b}`)
})

test('what is written on a colour can be read', () => {
  const contrast = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
  const greys = Array.from({ length: 256 }, (_, n) => `#${n.toString(16).padStart(2, '0').repeat(3)}`)
  for (const colour of [...Object.values(accountColours), ...greys]) {
    const ink = onColour.ink[isDark(colour) ? 1 : 0]
    assert.ok(contrast(luminance(ink), luminance(colour)) >= 4, `${ink} on ${colour}`)
  }
})
