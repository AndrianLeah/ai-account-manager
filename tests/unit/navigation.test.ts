import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ARROWS, nearest } from '../../src/navigation.ts'

const box = (column: number, row: number, width = 100) => ({ x: column * 120, y: row * 120, width, height: 100 })
type Box = ReturnType<typeof box>

function go(from: Box, boxes: Box[], key: string) {
  const way = ARROWS[key]
  assert.ok(way, key)
  const to = nearest(from, boxes, way)
  return to && boxes.indexOf(to)
}

test('the arrows go to the nearest box that way', () => {
  const boxes = [box(0, 0), box(1, 0), box(2, 0), box(0, 1), box(1, 1)]
  assert.equal(go(box(0, 0), boxes, 'ArrowRight'), 1)
  assert.equal(go(box(1, 0), boxes, 'ArrowDown'), 4)
  assert.equal(go(box(1, 1), boxes, 'ArrowUp'), 1)
  assert.equal(go(box(1, 1), boxes, 'ArrowLeft'), 3)
})

test('at the edge there is nowhere to go', () => {
  const boxes = [box(0, 0), box(1, 0)]
  for (const key of ['ArrowLeft', 'ArrowUp', 'ArrowDown']) assert.equal(go(box(0, 0), boxes, key), null, key)
})

test('a last row that is centred can be reached from every column', () => {
  const boxes = [box(0, 0), box(1, 0), box(2, 0), box(1, 1)]
  for (const from of boxes.slice(0, 3)) assert.equal(go(from, boxes, 'ArrowDown'), 3)
})
