// The six artboards in icon.vectorcraft are the editable originals.
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { CLI, root, withFolder } from '../draw.mjs'
import { crabAlone, crabForWindow, macIcon, windowsIcon } from './icon.js'

const tauri = join(root, 'node_modules/@tauri-apps/cli/tauri.js')
const directory = join(root, 'design/icon')
const name = 'ai-account-manager'
const linux = [16, 22, 24, 32, 48, 64, 96, 128, 256, 512, 1024]
const windows = [16, 20, 24, 32, 40, 48, 64, 96, 128, 256]
const mac = [16, 32, 64, 128, 256, 512, 1024]
const app = '../../src-tauri/icons'
const inWindow = '../../ui/icon'
const boards = [
  ['icon', [128, 256, 512, 1024]],
  ['icon-64-96', [64, 96]],
  ['icon-48', [48]],
  ['icon-small', [32, 40]],
  ['icon-20-24', [20, 22, 24]],
  ['icon-16', [16]],
]

function save(file, data) {
  const path = join(directory, file)
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, data)
}

function inset(svg, fraction) {
  const margin = 256 * (1 - fraction)
  return svg.replace('<g ', '<g transform="translate(' + margin + ' ' + margin + ') scale(' + fraction + ')" ')
}

function render(folder, stem, source, sizes) {
  const file = join(folder, stem + '.svg')
  const output = join(folder, stem)
  writeFileSync(file, source)
  execFileSync(
    process.execPath,
    [tauri, 'icon', file, '--output', output, ...sizes.flatMap((n) => ['--png', String(n)])],
    { cwd: root, stdio: ['ignore', 'ignore', 'inherit'] },
  )
  return sizes.map((n) => {
    const png = readFileSync(join(output, n + 'x' + n + '.png'))
    if (png.readUInt32BE(16) !== n || png.readUInt32BE(20) !== n || png[25] !== 6) {
      throw new Error('Expected an RGBA PNG at ' + n + ' px')
    }
    return [n, png]
  })
}

withFolder((folder) => {
  const steps = boards.map(([stem], artboard) => ({
    command: 'document.export',
    params: { artboard, path: join(folder, stem + '.svg'), includeArtboardFill: false },
  }))
  const batch = join(folder, 'export.json')
  writeFileSync(batch, JSON.stringify(steps))
  execFileSync(CLI, ['run', '--in', join(directory, 'icon.vectorcraft'), '--commands', batch])
  const desktop = new Map()
  const dock = new Map()
  for (const [stem, sizes] of boards) {
    const svg = readFileSync(join(folder, stem + '.svg'), 'utf8')
    save(stem + '.svg', svg)
    for (const [n, png] of render(folder, stem, svg, sizes)) desktop.set(n, png)
    // Keep the 16 px pixel grid intact. At 32 px the inset is three pixels per side.
    const macSizes = sizes.filter((n) => mac.includes(n))
    if (macSizes.length) {
      const macSvg = inset(svg, sizes[0] === 16 ? 1 : sizes[0] === 32 ? 26 / 32 : 824 / 1024)
      if (stem === 'icon') save('icon-mac.svg', macSvg)
      for (const [n, png] of render(folder, stem + '-mac', macSvg, macSizes)) dock.set(n, png)
    }
  }

  const ico = windowsIcon(windows.map((n) => desktop.get(n)))
  const icns = macIcon((n) => dock.get(n))
  save('windows/' + name + '.ico', ico)
  save('macos/' + name + '.icns', icns)
  for (const n of [512, 1024]) save('macos/' + name + '-' + n + '.png', dock.get(n))
  for (const n of linux) save('linux/hicolor/' + n + 'x' + n + '/apps/' + name + '.png', desktop.get(n))
  const detailed = readFileSync(join(folder, 'icon.svg'), 'utf8')
  save('linux/hicolor/scalable/apps/' + name + '.svg', detailed)

  const background = /<path id="Coral" [^>]+\/>/
  const colour = detailed.match(background)?.[0].match(/fill="([^"]+)"/)?.[1]
  if (!colour) throw new Error('Missing Coral path on the detailed artboard')
  const variants = {
    flat: inset(detailed, 896 / 1024),
    fullbleed: detailed.replace(background, '<rect width="512" height="512" fill="' + colour + '"/>'),
    'hermit-crab': crabAlone(detailed),
  }
  for (const [key, svg] of Object.entries(variants)) {
    const stem = name + '-' + key
    save('source/' + stem + '.svg', svg)
    save('source/' + stem + '.png', render(folder, stem, svg, [1024])[0][1])
  }

  save(app + '/icon.ico', ico)
  save(app + '/icon.icns', icns)
  save(app + '/32x32.png', desktop.get(32))
  save(app + '/128x128.png', desktop.get(128))
  save(app + '/128x128@2x.png', desktop.get(256))
  save(app + '/icon.png', desktop.get(512))

  save(inWindow + '/crab.svg', crabForWindow(detailed))
  save(inWindow + '/small.svg', readFileSync(join(folder, 'icon-20-24.svg')))
})
