// Colours as numbers. They are always written `#rrggbb`, in small letters.

/** Hue in degrees, then saturation and value from 0 to 1. */
export type Hsv = [hue: number, saturation: number, value: number]

/** Red, green and blue, from 0 to 1. */
function channels(colour: string): [number, number, number] {
  const channel = (at: number) => parseInt(colour.slice(at, at + 2), 16) / 255
  return [channel(1), channel(3), channel(5)]
}

/** What someone typed, as a colour: with or without `#`, in any case. Null when it isn't one. */
export function readCode(text: string): string | null {
  const digits = /^#?([0-9a-f]{6})$/.exec(text.trim().toLowerCase())?.[1]
  return digits ? `#${digits}` : null
}

/** How bright it looks, from 0 to 1 (WCAG's relative luminance). */
export function luminance(colour: string): number {
  const light = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
  const [r, g, b] = channels(colour)
  return 0.2126 * light(r) + 0.7152 * light(g) + 0.0722 * light(b)
}

/** Whether white is easier to read on it than the dark ink. */
export const isDark = (colour: string) => luminance(colour) < 0.198

export function toHsv(colour: string): Hsv {
  const [r, g, b] = channels(colour)
  const value = Math.max(r, g, b)
  const range = value - Math.min(r, g, b)
  if (!range) return [0, 0, value]
  const sector = value === r ? ((g - b) / range + 6) % 6 : value === g ? (b - r) / range + 2 : (r - g) / range + 4
  return [sector * 60, range / value, value]
}

export function fromHsv([hue, saturation, value]: Hsv): string {
  const channel = (offset: number) => {
    const k = (offset + hue / 60) % 6
    const c = value - value * saturation * Math.max(0, Math.min(k, 4 - k, 1))
    return Math.round(c * 255)
      .toString(16)
      .padStart(2, '0')
  }
  return `#${channel(5)}${channel(3)}${channel(1)}`
}
