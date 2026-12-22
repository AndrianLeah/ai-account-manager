import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { crabForWindow, macIcon, windowsIcon } from '../../design/icon/icon.js'

const read = (name) => readFileSync(new URL(`../../${name}`, import.meta.url))
const linux = (size) => read(`design/icon/linux/hicolor/${size}x${size}/apps/ai-account-manager.png`)
const width = (png) => png.readUInt32BE(16)

/** The pictures inside an ICO, with the size its directory gives for each. */
function insideWindows(ico) {
  return Array.from({ length: ico.readUInt16LE(4) }, (_, i) => {
    const entry = 6 + 16 * i
    const start = ico.readUInt32LE(entry + 12)
    return { size: ico[entry] || 256, png: ico.subarray(start, start + ico.readUInt32LE(entry + 8)) }
  })
}

/** The pictures inside an ICNS, by their tag. */
function insideMac(icns) {
  const found = {}
  for (let at = 8; at < icns.length; at += icns.readUInt32BE(at + 4)) {
    found[icns.toString('ascii', at, at + 4)] = icns.subarray(at + 8, at + icns.readUInt32BE(at + 4))
  }
  return found
}

test('the program uses the icon as it was last drawn', () => {
  const drawn = {
    'icon.ico': read('design/icon/windows/ai-account-manager.ico'),
    'icon.icns': read('design/icon/macos/ai-account-manager.icns'),
    '32x32.png': linux(32),
    '128x128.png': linux(128),
    '128x128@2x.png': linux(256),
    'icon.png': linux(512),
  }
  for (const [name, picture] of Object.entries(drawn)) {
    assert.ok(read(`src-tauri/icons/${name}`).equals(picture), `${name}: run node design/icon/build.mjs`)
  }
})

test('the window shows the crab as it was last drawn', () => {
  const said = 'run node design/icon/build.mjs'
  assert.equal(String(read('ui/icon/crab.svg')), crabForWindow(String(read('design/icon/icon.svg'))), said)
  assert.ok(read('ui/icon/small.svg').equals(read('design/icon/icon-20-24.svg')), said)
})

test('Windows gets every size it shows, each from its own drawing', () => {
  const ico = read('src-tauri/icons/icon.ico')
  const pictures = insideWindows(ico)
  assert.deepEqual(
    pictures.map(({ size }) => size),
    [16, 20, 24, 32, 40, 48, 64, 96, 128, 256],
  )
  for (const { size, png } of pictures) assert.equal(width(png), size)
  assert.ok(windowsIcon(pictures.map(({ png }) => png)).equals(ico))
})

test('macOS gets every size, Retina included', () => {
  const icns = read('src-tauri/icons/icon.icns')
  const pictures = insideMac(icns)
  const bySize = new Map(Object.values(pictures).map((png) => [width(png), png]))
  assert.deepEqual(
    [...bySize.keys()].sort((a, b) => a - b),
    [16, 32, 64, 128, 256, 512, 1024],
  )
  assert.ok(macIcon((size) => bySize.get(size)).equals(icns))
})
