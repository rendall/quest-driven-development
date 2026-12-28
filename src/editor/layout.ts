import type { Point, Story } from './model.ts'

export const width = 148
export const height = 52
export const gapX = 236
export const gapY = 148

// Shortest distance from the start keeps detours and cycles on one page.
// Let disconnected fragments form additional rows beneath the main story.
export function arrange(story: Story) {
  const nodes = new Map(story.scenes.map((s) => [s.id, s]))
  const pending = new Set([story.start, ...nodes.keys()])
  const rows: string[][] = []
  const depth = new Map<string, number>()
  while (pending.size) {
    let ids = [pending.values().next().value!]
    pending.delete(ids[0])
    while (ids.length) {
      const next: string[] = []
      ids.forEach((id) => {
        const s = nodes.get(id)!
        depth.set(id, rows.length)
        for (const { to } of s.actions) if (to && pending.delete(to)) next.push(to)
      })
      rows.push(ids)
      ids = next
    }
  }
  // Bring detours with long return paths one row closer to their destinations.
  rows.forEach((row, i) => {
    if (i < 2) return
    const above = rows[i - 1]
    for (const id of [...row]) {
      const links = nodes.get(id)!.actions
      if (!links.some((a) => a.to && depth.get(a.to)! < i - 1)) continue
      const parent = above.findIndex((other) => nodes.get(other)!.actions.some((a) => a.to === id))
      if (parent < 0 || above.length > row.length + 1) continue
      above.splice(parent, 0, id)
      row.splice(row.indexOf(id), 1)
    }
  })
  rows
    .filter((row) => row.length)
    .forEach((row, y) =>
      row.forEach((id, x) => {
        const s = nodes.get(id)!
        s.x = (x - (row.length - 1) / 2) * gapX
        s.y = y * gapY
      })
    )
}

export function spaceNear(story: Story, point: Point) {
  const p = { x: point.x, y: point.y }
  while (story.scenes.some((s) => Math.abs(s.x - p.x) < width + 10 && Math.abs(s.y - p.y) < height + 10))
    p.x += gapX
  return p
}
