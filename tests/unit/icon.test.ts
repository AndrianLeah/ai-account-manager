import assert from 'node:assert/strict'
import { test } from 'node:test'
import { crabForWindow, macIcon, windowsIcon } from '../../design/icon/icon.ts'
import { bytes, read } from '../files.ts'

const DRAW = 'run node design/icon/build.ts'
const linux = (size: number) => bytes(`design/icon/linux/hicolor/${size}x${size}/apps/ai-account-manager.png`)
const width = (png: Buffer) => png.readUInt32BE(16)

/** The pictures inside an ICO, with the size its directory gives for each. */
function insideWindows(ico: Buffer) {
  return Array.from({ length: ico.readUInt16LE(4) }, (_, i) => {
    const entry = 6 + 16 * i
    const start = ico.readUInt32LE(entry + 12)
    return { size: ico.readUInt8(entry) || 256, png: ico.subarray(start, start + ico.readUInt32LE(entry + 8)) }
  })
}

/** The pictures inside an ICNS. */
function insideMac(icns: Buffer) {
  const found: Buffer[] = []
  for (let at = 8; at < icns.length; at += icns.readUInt32BE(at + 4)) {
    found.push(icns.subarray(at + 8, at + icns.readUInt32BE(at + 4)))
  }
  return found
}

test('the program uses the icon as it was last drawn', () => {
  const drawn = {
    'icon.ico': bytes('design/icon/windows/ai-account-manager.ico'),
    'icon.icns': bytes('design/icon/macos/ai-account-manager.icns'),
    '32x32.png': linux(32),
    '128x128.png': linux(128),
    '128x128@2x.png': linux(256),
    'icon.png': linux(512),
  }
  for (const [name, picture] of Object.entries(drawn)) {
    assert.ok(bytes(`src-tauri/icons/${name}`).equals(picture), `${name}: ${DRAW}`)
  }
})

test('the window shows the crab as it was last drawn', () => {
  assert.equal(read('ui/icon/crab.svg'), crabForWindow(read('design/icon/icon.svg')), DRAW)
  assert.equal(read('ui/icon/small.svg'), read('design/icon/icon-20-24.svg'), DRAW)
})

test('Windows gets every size it shows, each from its own drawing', () => {
  const ico = bytes('src-tauri/icons/icon.ico')
  const pictures = insideWindows(ico)
  assert.deepEqual(
    pictures.map(({ size }) => size),
    [16, 20, 24, 32, 40, 48, 64, 96, 128, 256],
  )
  for (const { size, png } of pictures) assert.equal(width(png), size)
  assert.ok(windowsIcon(pictures.map(({ png }) => png)).equals(ico))
})

test('macOS gets every size, Retina included', () => {
  const icns = bytes('src-tauri/icons/icon.icns')
  const pictures = insideMac(icns)
  const bySize = new Map(pictures.map((png) => [width(png), png]))
  assert.deepEqual(
    [...bySize.keys()].sort((a, b) => a - b),
    [16, 32, 64, 128, 256, 512, 1024],
  )
  const again = macIcon((size) => bySize.get(size) ?? Buffer.alloc(0))
  assert.ok(again.equals(icns))
})
