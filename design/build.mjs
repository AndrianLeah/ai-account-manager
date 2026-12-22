// Writes what the design system is used as, from design/tokens.js: `npm run design`.
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import * as tokens from './tokens.js'

const FIGCRAFT = 'ai.storyteller.figcraft'
const px = (values, prefix) => Object.entries(values).map(([name, value]) => [`${prefix}-${name}`, `${value}px`])
const pick = (values, index) => Object.entries(values).map(([name, value]) => [name, value[index]])
const shadows = (index) => pick(tokens.shadow, index).map(([name, value]) => [`shadow-${name}`, value])

function css() {
  const rule = (selector, values, indent = '') =>
    `${indent}${selector} {\n${values.map(([name, value]) => `${indent}  --${name}: ${value};\n`).join('')}${indent}}\n`
  const fixed = [
    ...px(tokens.space, 'space'),
    ...px(tokens.radius, 'radius'),
    ...px(tokens.font, 'font'),
    ...Object.entries(tokens.weight).map(([name, value]) => [`weight-${name}`, value]),
    ...px(tokens.size, 'size'),
    ...Object.entries(tokens.icon).map(([name, value]) => [`icon-${name}`, value]),
    ...Object.entries(tokens.other),
  ]
  const dark = rule(':root', [...pick(tokens.theme, 1), ...shadows(1)], '  ')
  return [
    '/* Made from design/tokens.js by `npm run design`. */\n',
    rule(':root', [...fixed, ...pick(tokens.theme, 0), ...shadows(0)]),
    `@media (prefers-color-scheme: dark) {\n${dark}}\n`,
    rule('.on-light', pick(tokens.onColour, 0)),
    rule('.on-dark', pick(tokens.onColour, 1)),
  ].join('\n')
}

function dtcg() {
  const colour = (hex) => {
    const [r, g, b, a = 1] = hex.match(/\w\w/g).map((part) => Number((parseInt(part, 16) / 255).toFixed(4)))
    return { colorSpace: 'srgb', components: [r, g, b], ...(a < 1 && { alpha: a }), hex: hex.slice(0, 7) }
  }
  const token = ($type, $value, more) => ({ $type, $value, ...more })
  const each = (values, make) => Object.fromEntries(Object.entries(values).map(([name, value]) => [name, make(value)]))
  const inModes = (values, modes) => ({
    $extensions: { [FIGCRAFT]: { modes } },
    ...each(values, (pair) =>
      token('color', colour(pair[0]), {
        $extensions: { [FIGCRAFT]: { modes: Object.fromEntries(modes.map((mode, i) => [mode, colour(pair[i])])) } },
      }),
    ),
  })
  const pixels = (values) => each(values, (value) => token('dimension', { value, unit: 'px' }))
  const groups = {
    Theme: inModes(tokens.theme, ['Light', 'Dark']),
    'On colour': inModes(tokens.onColour, ['On light', 'On dark']),
    'Account colours': each(tokens.accountColours, (hex) => token('color', colour(hex))),
    Artwork: each(tokens.artwork, (hex) => token('color', colour(hex))),
    Icon: each(tokens.icon, (hex) => token('color', colour(hex))),
    Space: pixels(tokens.space),
    Radius: pixels(tokens.radius),
    Font: pixels(tokens.font),
    Weight: each(tokens.weight, (value) => token('fontWeight', value)),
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
