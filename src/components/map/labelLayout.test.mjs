import assert from 'node:assert/strict'
import test from 'node:test'
import { placeZoneLabels } from './labelLayout.ts'

function rect(circle, placement) {
  const [dx, dy] = placement.offset
  let x = circle.x + dx
  let y = circle.y + dy
  if (placement.direction === 'top') { x -= circle.width / 2; y -= circle.height }
  if (placement.direction === 'bottom') x -= circle.width / 2
  if (placement.direction === 'left') { x -= circle.width; y -= circle.height / 2 }
  if (placement.direction === 'right') y -= circle.height / 2
  return { left: x, top: y, right: x + circle.width, bottom: y + circle.height }
}

function overlaps(a, b) {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top
}

test('dense zone labels avoid every circle, each other, attribution and viewport edges', () => {
  const circles = [
    { id: 'horizonte', x: 175, y: 208, radius: 25, width: 86, height: 30 },
    { id: 'alameda', x: 114, y: 174, radius: 23, width: 78, height: 30 },
    { id: 'mirador', x: 224, y: 140, radius: 28, width: 76, height: 30 },
    { id: 'arboleda', x: 96, y: 265, radius: 25, width: 82, height: 30 },
    { id: 'valle-norte', x: 157, y: 66, radius: 31, width: 92, height: 30 },
  ]
  const before = structuredClone(circles)
  const placements = placeZoneLabels(circles, 324, 340)
  assert.equal(placements.size, 5, 'all five names fit at the mobile overview')
  const placed = []
  for (const circle of circles) {
    const box = rect(circle, placements.get(circle.id))
    assert.ok(box.left >= 8 && box.right <= 316 && box.top >= 8 && box.bottom <= 320)
    for (const other of circles) {
      assert.equal(overlaps(box, { left: other.x - other.radius, right: other.x + other.radius,
        top: other.y - other.radius, bottom: other.y + other.radius }), false)
    }
    for (const other of placed) assert.equal(overlaps(box, other), false)
    placed.push(box)
  }
  assert.deepEqual(circles, before, 'layout must not move centers or change radii')
})

test('zoomed-out dense zones hide labels instead of covering circles', () => {
  const circles = Array.from({ length: 5 }, (_, index) => ({
    id: String(index), x: 80, y: 80, radius: 3, width: 96, height: 30,
  }))
  const placements = placeZoneLabels(circles, 160, 160)
  assert.ok(placements.size < circles.length)
  const boxes = circles.filter(({ id }) => placements.has(id)).map((circle) => rect(circle, placements.get(circle.id)))
  for (let a = 0; a < boxes.length; a++) {
    for (let b = a + 1; b < boxes.length; b++) assert.equal(overlaps(boxes[a], boxes[b]), false)
  }
})
