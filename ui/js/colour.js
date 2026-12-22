// Colours as numbers. They are always written `#rrggbb`, in small letters.

/** Red, green and blue, from 0 to 1. */
const channels = (colour) => [1, 3, 5].map((i) => parseInt(colour.slice(i, i + 2), 16) / 255)

/** What someone typed, as a colour: with or without `#`, in any case. Null when it isn't one. */
export function readCode(text) {
  const [, digits] =
    text
      .trim()
      .toLowerCase()
      .match(/^#?([0-9a-f]{6})$/) ?? []
  return digits ? `#${digits}` : null
}

/** How bright it looks, from 0 to 1 (WCAG's relative luminance). */
export function luminance(colour) {
  const [r, g, b] = channels(colour).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** Whether white is easier to read on it than the dark ink. */
export const isDark = (colour) => luminance(colour) < 0.198

/** Hue in degrees, then saturation and value from 0 to 1. */
export function toHsv(colour) {
  const [r, g, b] = channels(colour)
  const value = Math.max(r, g, b)
  const range = value - Math.min(r, g, b)
  if (!range) return [0, 0, value]
  const sector = value === r ? ((g - b) / range + 6) % 6 : value === g ? (b - r) / range + 2 : (r - g) / range + 4
  return [sector * 60, range / value, value]
}

export function fromHsv([hue, saturation, value]) {
  const channel = (offset) => {
    const k = (offset + hue / 60) % 6
    const c = value - value * saturation * Math.max(0, Math.min(k, 4 - k, 1))
    return Math.round(c * 255)
      .toString(16)
      .padStart(2, '0')
  }
  return `#${channel(5)}${channel(3)}${channel(1)}`
}
