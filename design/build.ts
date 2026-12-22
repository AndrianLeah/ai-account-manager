// Writes what the design system is used as, from design/tokens.ts: `npm run design`.
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import * as tokens from './tokens.ts'

type Values<Value> = Record<string, Value>
/** A value for each of two modes, such as light and dark. */
type Two = [string, string]
type Line = [name: string, value: string | number]

const FIGCRAFT = 'ai.storyteller.figcraft'
const px = (values: Values<number>, prefix: string) =>
  Object.entries(values).map(([name, value]): Line => [`${prefix}-${name}`, `${value}px`])
const pick = (values: Values<Two>, mode: 0 | 1) => Object.entries(values).map(([name, two]): Line => [name, two[mode]])
const named = (prefix: string, lines: Line[]) => lines.map(([name, value]): Line => [`${prefix}-${name}`, value])
const shadows = (mode: 0 | 1) => named('shadow', pick(tokens.shadow, mode))

function css() {
  const rule = (selector: string, lines: Line[], indent = '') =>
    `${indent}${selector} {\n${lines.map(([name, value]) => `${indent}  --${name}: ${value};\n`).join('')}${indent}}\n`
  const fixed = [
    ...px(tokens.space, 'space'),
    ...px(tokens.radius, 'radius'),
    ...px(tokens.font, 'font'),
    ...named('weight', Object.entries(tokens.weight)),
    ...px(tokens.size, 'size'),
    ...named('icon', Object.entries(tokens.icon)),
    ...Object.entries(tokens.other),
  ]
  const dark = rule(':root', [...pick(tokens.theme, 1), ...shadows(1)], '  ')
  return [
    '/* Made from design/tokens.ts by `npm run design`. */\n',
    rule(':root', [...fixed, ...pick(tokens.theme, 0), ...shadows(0)]),
    `@media (prefers-color-scheme: dark) {\n${dark}}\n`,
    rule('.on-light', pick(tokens.onColour, 0)),
    rule('.on-dark', pick(tokens.onColour, 1)),
  ].join('\n')
}

function dtcg() {
  const colour = (hex: string) => {
    const part = (at: number) => Number((parseInt(hex.slice(at, at + 2), 16) / 255).toFixed(4))
    const alpha = hex.length > 7 ? part(7) : 1
    const components = [part(1), part(3), part(5)]
    return { colorSpace: 'srgb', components, ...(alpha < 1 && { alpha }), hex: hex.slice(0, 7) }
  }
  const each = <Value, Made>(values: Values<Value>, make: (value: Value) => Made) =>
    Object.fromEntries(Object.entries(values).map(([name, value]) => [name, make(value)]))
  const inModes = (values: Values<Two>, [first, second]: Two) => ({
    $extensions: { [FIGCRAFT]: { modes: [first, second] } },
    ...each(values, ([one, other]) => ({
      ...colourToken(one),
      $extensions: { [FIGCRAFT]: { modes: { [first]: colour(one), [second]: colour(other) } } },
    })),
  })
  const colourToken = (hex: string) => ({ $type: 'color', $value: colour(hex) })
  const pixels = (values: Values<number>) =>
    each(values, (value) => ({ $type: 'dimension', $value: { value, unit: 'px' } }))
  const groups = {
    Theme: inModes(tokens.theme, ['Light', 'Dark']),
    'On colour': inModes(tokens.onColour, ['On light', 'On dark']),
    'Account colours': each(tokens.accountColours, colourToken),
    Artwork: each(tokens.artwork, colourToken),
    Icon: each(tokens.icon, colourToken),
    Space: pixels(tokens.space),
    Radius: pixels(tokens.radius),
    Font: pixels(tokens.font),
    Weight: each(tokens.weight, (value) => ({ $type: 'fontWeight', $value: value })),
    Size: pixels(tokens.size),
  }
  return `${JSON.stringify(groups, null, 2)}\n`
}

function colours() {
  const lines = Object.entries(tokens.accountColours).map(([name, value]) => `  ${JSON.stringify({ name, value })}`)
  return `[\n${lines.join(',\n')}\n]\n`
}

/** Each file, from the project's folder, and what it holds. */
export const files = {
  'design/tokens.json': dtcg(),
  'ui/styles/tokens.css': css(),
  'ui/colours.json': colours(),
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const [name, text] of Object.entries(files)) writeFileSync(new URL(`../${name}`, import.meta.url), text)
  console.log(`Written: ${Object.keys(files).join(', ')}`)
}
