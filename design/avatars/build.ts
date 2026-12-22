// Draws the avatars and lists them for the program: node design/avatars/build.ts
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { colours, draw, root } from '../draw.ts'

const script = 'design/avatars/avatars.js'
const calls = readFileSync(join(root, script), 'utf8').matchAll(/^(character|abstract)\('(\w+)', (\w+)/gm)
const avatars = [...calls].map(([, kind = '', id = '', name = '']) => {
  const colour = colours[name]
  if (!colour) throw new Error(`${id} is in ${name}, which is not a colour of the design system`)
  return { id, kind, colour }
})

const folder = 'ui/avatars'
rmSync(join(root, folder), { recursive: true, force: true })
mkdirSync(join(root, folder))
draw({
  script,
  drawing: 'design/avatars/avatars.vectorcraft',
  size: 100,
  artboards: avatars.map(({ id }) => `${folder}/${id}.svg`),
})
const lines = avatars.map((avatar) => `  ${JSON.stringify(avatar)}`)
writeFileSync(join(root, 'ui/avatars.json'), `[\n${lines.join(',\n')}\n]\n`)
console.log(`${avatars.length} avatars`)
