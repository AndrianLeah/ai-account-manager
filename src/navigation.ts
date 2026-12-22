type Way = [right: number, down: number]
type Box = Pick<DOMRect, 'x' | 'y' | 'width' | 'height'>

/** What each arrow key means. */
export const ARROWS: Partial<Record<string, Way>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
}

const centre = ({ x, y, width, height }: Box): [number, number] => [x + width / 2, y + height / 2]

/**
 * The box to go to from `from` with an arrow, as with a TV remote: the nearest one that way, where
 * being out of line counts three times as much as being far. Null when there is none.
 */
export function nearest<B extends Box>(from: Box, boxes: Iterable<B>, [right, down]: Way): B | null {
  const [fromX, fromY] = centre(from)
  let best: B | null = null
  let shortest = Infinity
  for (const box of boxes) {
    const [x, y] = centre(box)
    const [dx, dy] = [x - fromX, y - fromY]
    const along = dx * right + dy * down
    const far = along + 3 * Math.abs(dx * down + dy * right)
    if (along > 1 && far < shortest) [best, shortest] = [box, far]
  }
  return best
}
