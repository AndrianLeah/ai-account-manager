import { Buffer } from 'node:buffer'

/** The crab without its tile. The coral path has to be there: it says that this is the right drawing. */
export function crabAlone(svg: string) {
  const tile = /<path id="Coral" [^>]+\/>/
  if (!tile.test(svg)) throw new Error('Missing Coral path on the detailed artboard')
  return svg.replace(tile, '')
}

/** The same without the empty space around it, for the window to place. */
export const crabForWindow = (svg: string) =>
  crabAlone(svg).replace(/ width="512" height="512" viewBox="[^"]+"/, ' viewBox="36 80 458 352"')

/** One 32-bit PNG per size. In an ICO directory, zero stands for 256 px. */
export function windowsIcon(images: Buffer[]) {
  const header = Buffer.alloc(6 + images.length * 16)
  header.writeUInt16LE(1, 2)
  header.writeUInt16LE(images.length, 4)
  let offset = header.length
  for (const [i, png] of images.entries()) {
    const entry = 6 + 16 * i
    header[entry] = header[entry + 1] = png.readUInt32BE(16) % 256
    header.writeUInt16LE(1, entry + 4)
    header.writeUInt16LE(32, entry + 6)
    header.writeUInt32LE(png.length, entry + 8)
    header.writeUInt32LE(offset, entry + 12)
    offset += png.length
  }
  return Buffer.concat([header, ...images])
}

function chunk(type: string, data: Buffer) {
  const header = Buffer.alloc(8)
  header.write(type, 'ascii')
  header.writeUInt32BE(8 + data.length, 4)
  return Buffer.concat([header, data])
}

/** Retina representations have their own tags even where the pixel sizes coincide. */
export function macIcon(image: (size: number) => Buffer) {
  const sizes = {
    icp4: 16,
    icp5: 32,
    icp6: 64,
    ic07: 128,
    ic08: 256,
    ic09: 512,
    ic10: 1024,
    ic11: 32,
    ic12: 64,
    ic13: 256,
    ic14: 512,
  }
  const frames = Object.entries(sizes).map(([type, size]) => chunk(type, image(size)))
  return chunk('icns', Buffer.concat(frames))
}
