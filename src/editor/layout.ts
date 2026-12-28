import type { Point, Story } from './model.ts'

export const width = 148
export const height = 52
export const gapX = 236
export const gapY = 148

// Shortest distance from the start keeps detours and cycles on one page.
// Let disconnected fragments form additional rows beneath the main story.
export function arrange(story: Story) {
  const nodes = new Map(story.scenes.map(s => [s.id, s]))
  const pending = new Set([story.start, ...nodes.keys()])
  let row = 0
  while (pending.size) {
    let ids = [pending.values().next().value!]
    pending.delete(ids[0])
    while (ids.length) {
      const next: string[] = []
      ids.forEach((id, i) => {
        const s = nodes.get(id)!
        s.x = (i - (ids.length - 1) / 2) * gapX
        s.y = row * gapY
        for (const { to } of s.actions) if (to && pending.delete(to)) next.push(to)
      })
      row++
      ids = next
    }
  }
}

export function spaceNear(story: Story, point: Point) {
  const p = { x: point.x, y: point.y }
  while (story.scenes.some(s => Math.abs(s.x - p.x) < width + 10 && Math.abs(s.y - p.y) < height + 10))
    p.x += gapX
  return p
}
