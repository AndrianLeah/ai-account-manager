/** What each arrow key means, as [right, down]. */
export const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }

const centre = ({ x, y, width, height }) => [x + width / 2, y + height / 2]

/**
 * The box to go to from `from` with an arrow, as with a TV remote: the nearest one that way, where
 * being out of line counts three times as much as being far. Null when there is none.
 */
export function nearest(from, boxes, [right, down]) {
  const [x, y] = centre(from)
  let best = null
  for (const box of boxes) {
    const [dx, dy] = [centre(box)[0] - x, centre(box)[1] - y]
    const along = dx * right + dy * down
    const far = along + 3 * Math.abs(dx * down + dy * right)
    if (along > 1 && (!best || far < best.far)) best = { box, far }
  }
  return best?.box ?? null
}
