export interface LabelCircle {
  id: string
  x: number
  y: number
  radius: number
  width: number
  height: number
}

export interface LabelPlacement {
  direction: 'top' | 'bottom' | 'left' | 'right'
  offset: [number, number]
}

interface Rect { left: number; top: number; right: number; bottom: number }

function overlaps(a: Rect, b: Rect) {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top
}

/** Layout changes labels only: the catalog's centers and radii are never altered. */
export function placeZoneLabels(circles: LabelCircle[], width: number, height: number) {
  const placements = new Map<string, LabelPlacement>()
  const occupied: Rect[] = [
    // Keep the bottom-right zoom controls and bottom attribution readable.
    { left: width - 64, right: width, top: height - 126, bottom: height },
    { left: 0, right: width, top: height - 20, bottom: height },
    ...circles.map(({ x, y, radius }) => ({
      left: x - radius - 3, right: x + radius + 3,
      top: y - radius - 3, bottom: y + radius + 3,
    })),
  ]

  for (const circle of circles) {
    const { id, x, y, radius, width: labelWidth, height: labelHeight } = circle
    const distance = radius + 10
    const candidates: (LabelPlacement & { rect: Rect })[] = [
      { direction: 'top', offset: [0, -distance], rect: {
        left: x - labelWidth / 2, right: x + labelWidth / 2,
        top: y - distance - labelHeight, bottom: y - distance,
      } },
      { direction: 'bottom', offset: [0, distance], rect: {
        left: x - labelWidth / 2, right: x + labelWidth / 2,
        top: y + distance, bottom: y + distance + labelHeight,
      } },
      { direction: 'left', offset: [-distance, 0], rect: {
        left: x - distance - labelWidth, right: x - distance,
        top: y - labelHeight / 2, bottom: y + labelHeight / 2,
      } },
      { direction: 'right', offset: [distance, 0], rect: {
        left: x + distance, right: x + distance + labelWidth,
        top: y - labelHeight / 2, bottom: y + labelHeight / 2,
      } },
    ]
    // Diagonal alternatives help nearby zones share a narrow mobile viewport.
    const alternatives = candidates.flatMap((candidate) => [-1, 1].map((sign) => {
      const horizontal = candidate.direction === 'top' || candidate.direction === 'bottom'
      const dx = horizontal ? sign * labelWidth / 2 : 0
      const dy = horizontal ? 0 : sign * labelHeight / 2
      return { ...candidate,
        offset: [candidate.offset[0] + dx, candidate.offset[1] + dy] as [number, number],
        rect: { left: candidate.rect.left + dx, right: candidate.rect.right + dx,
          top: candidate.rect.top + dy, bottom: candidate.rect.bottom + dy },
      }
    }))
    const candidate = [...candidates, ...alternatives].find(({ rect }) => rect.left >= 8 && rect.right <= width - 8
      && rect.top >= 8 && rect.bottom <= height - 8 && !occupied.some((other) => overlaps(rect, other)))
    if (candidate) {
      placements.set(id, { direction: candidate.direction, offset: candidate.offset })
      occupied.push(candidate.rect)
    }
    // When zoomed far out, omit a label rather than cover another zone.
    // The circle's popup and the external accessible selector keep its name available.
  }
  return placements
}
