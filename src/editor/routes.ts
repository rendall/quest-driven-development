import type { Action, Point, Scene } from './model.ts'
import { width, height } from './layout.ts'

const halfW = width / 2
const halfH = height / 2
export type Route = {
  source: Scene
  target: Scene | null
  action: Action
  path: string
  label: string
  box: Point & { width: number }
  leader: Point | null
  points: Point[]
}
const point = (x: number, y: number) => ({ x, y })
const coords = (p: Point) => p.x + ',' + p.y
// Reserve more space for wide glyphs. The full value stays in the editor.
export function displayWidth(value: string) {
  return Array.from(value).reduce((size, c) => size + (/[^\u0000-\u00ff]|[MW@]/.test(c) ? 1.8 : 1), 0)
}
export function shorten(value: string, limit: number) {
  const chars = Array.from(value)
  return chars.length > limit ? chars.slice(0, limit - 1).join('') + '…' : value
}

function cubic(p: Point[], t: number) {
  const u = 1 - t
  const axis = (k: keyof Point) =>
    p[0][k] * u * u * u + 3 * p[1][k] * u * u * t + 3 * p[2][k] * u * t * t + p[3][k] * t * t * t
  return point(axis('x'), axis('y'))
}

// Separate reciprocal and parallel actions. Long skips need a lane outside
// the intermediate scene, while immediate neighbors use short vertical curves.
function curve(from: Scene, to: Scene | null, i: number, parallel: number, reverse: boolean) {
  const { x, y } = from
  if (!to) {
    const next = point(x + (i - (parallel - 1) / 2) * 55, y + 78)
    const start = point(x, y + halfH)
    return [start, start, next, next]
  }
  if (from.id === to.id) {
    const side = x < 0 ? -1 : 1
    const a = x + side * halfW
    const b = a + side * (98 + i * 50)
    return [point(a, y - 14), point(b, y - 65), point(b, y + 65), point(a + 3 * side, y + 14)]
  }
  const dx = to.x - x,
    dy = to.y - y
  const dir = Math.sign(dy) || 1,
    side = Math.sign(dx) || 1
  const lane = reverse ? 28 + i * 40 : (i - (parallel - 1) / 2) * 40
  if (Math.abs(dy) < height + 12 && Math.abs(dx) > width) {
    if (Math.abs(dx) > width * 2 || lane) {
      const up = lane ? Math.sign(lane) * side : 1
      const lift = (84 + Math.abs(lane)) * up
      return [
        point(x + side * 32, y + halfH * up),
        point(x + side * 75, y + lift),
        point(to.x - side * 75, to.y + lift),
        point(to.x - side * 32, to.y + (halfH + 3) * up),
      ]
    }
    const a = x + halfW * side,
      b = to.x - (halfW + 3) * side
    return [point(a, y), point((a + b) / 2, y), point((a + b) / 2, to.y), point(b, to.y)]
  }
  if (Math.abs(dy) > 230) {
    const flank = reverse ? dir : x + to.x >= 0 ? 1 : -1
    const outside = (flank === 1 ? Math.max(x, to.x) : Math.min(x, to.x)) + flank * (170 + lane)
    return [
      point(x + flank * halfW, y),
      point(outside - flank * 40, y),
      point(outside + flank * 110, to.y - dir * 65),
      point(to.x + flank * 44, to.y - dir * (halfH + 3)),
    ]
  }
  const offset = Math.min(53, Math.abs(dx) * 0.18) * side
  const shift = Math.min(19, Math.max(-19, lane * 0.68)) * dir
  const a = x + offset + shift,
    b = to.x - offset + shift
  return [
    point(a, y + halfH * dir),
    point(a + lane * dir, (y + to.y) / 2),
    point(b + lane * dir, (y + to.y) / 2),
    point(b, to.y - (halfH + 3) * dir),
  ]
}

export function routes(scenes: Scene[]): Route[] {
  const byId = new Map(scenes.map((s) => [s.id, s]))
  const occupied = scenes.map((s) => ({ x: s.x, y: s.y, w: width + 6, h: height + 8 }))
  return scenes.flatMap((source) =>
    source.actions.map((action) => {
      const siblings = source.actions.filter((a) => a.to === action.to)
      const target = byId.get(action.to ?? '') ?? null
      const reverse = !!target?.actions.some((a) => a.to === source.id)
      const points = curve(source, target, siblings.indexOf(action), siblings.length, reverse)
      const path = 'M' + coords(points[0]) + ' C' + points.slice(1).map(coords).join(' ')
      const label = shorten((action.label.trim() || 'Unnamed') + (!target ? ' → ?' : ''), 26)
      const w = Math.max(50, Math.min(195, displayWidth(label) * 6.5 + 15))
      const center = cubic(points, 0.5)
      const along = [center, ...[0.3, 0.7, 0.18, 0.82].map((t) => cubic(points, t))]
      const options = [...along]
      // Give labels displaced from short horizontal edges a fine leader.
      for (const distance of [27, 45, 56, 78, 105, 135, 166]) {
        for (const sign of [-1, 1]) {
          options.push(point(center.x, center.y + sign * distance))
          options.push(point(center.x + sign * distance, center.y))
          for (const dir of [-1, 1])
            options.push(point(center.x + dir * distance, center.y + sign * distance))
        }
      }
      const placement =
        options.find(
          (p) =>
            !occupied.some(
              (b) => Math.abs(b.x - p.x) < (b.w + w) / 2 + 3 && Math.abs(b.y - p.y) < (b.h + 24) / 2 + 2
            )
        ) ?? center
      const leader = along.includes(placement) ? null : center
      occupied.push({ ...placement, w, h: 24 })
      return { source, target, action, label, points, path, leader, box: { ...placement, width: w } }
    })
  )
}

export function bounds(scenes: Scene[], edges: Route[], withLabels = false) {
  let left = Infinity,
    right = -Infinity,
    top = Infinity,
    bottom = -Infinity
  function include(p: Point, w = 0, h = 0) {
    left = Math.min(left, p.x - w)
    right = Math.max(right, p.x + w)
    top = Math.min(top, p.y - h)
    bottom = Math.max(bottom, p.y + h)
  }
  for (const s of scenes) include(s, halfW + 6, halfH + 6)
  for (const edge of edges) {
    for (const t of [0, 0.25, 0.5, 0.75, 1]) include(cubic(edge.points, t), 8, 8)
    if (withLabels) include(edge.box, edge.box.width / 2, 15)
  }
  return {
    left,
    top,
    width: right - left,
    height: bottom - top,
    x: (left + right) / 2,
    y: (top + bottom) / 2,
  }
}
