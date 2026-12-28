export type Point = { x: number; y: number }
export type View = Point & { zoom: number }
export type Action = { id: string; label: string; to: string | null; missing: string }
export type Scene = Point & {
  id: string
  name: string
  summary: string
  description: string
  actions: Action[]
  explicit: boolean
}
export type Story = {
  title: string
  description: string
  start: string
  scenes: Scene[]
}
export type Project = {
  id: string
  story: Story
  selected: string
  view: View | null
  deleted: boolean
}

export const uid = () => crypto.randomUUID()
export const titleOf = (s: Story) => s.title.trim() || 'Untitled quest'
export const nameOf = (s: Scene) => s.name.trim() || 'Unnamed scene'
export const findScene = (story: Story, id: string) => story.scenes.find((s) => s.id === id)!
export const action = (to: string | null, label = '', missing = ''): Action => ({
  id: uid(),
  label,
  to,
  missing,
})
export const scene = (name: string, p: Point): Scene => ({
  id: uid(),
  name,
  summary: '',
  description: '',
  actions: [],
  explicit: false,
  x: p.x,
  y: p.y,
})
export function project(story: Story): Project {
  return { id: uid(), story, selected: story.start, view: null, deleted: false }
}
export function blank(title: string): Project {
  const first = scene('started', { x: 0, y: 0 })
  return project({ title, description: '', start: first.id, scenes: [first] })
}

export function incoming(story: Story, target: string) {
  return story.scenes.flatMap((source) =>
    source.actions.filter((a) => a.to === target).map((action) => ({ source, action }))
  )
}

export function deleteScene(story: Story, id: string) {
  if (story.scenes.length === 1) return
  story.scenes = story.scenes.filter((s) => s.id !== id)
  for (const s of story.scenes) s.actions = s.actions.filter((a) => a.to !== id)
  if (story.start === id) story.start = story.scenes[0].id
}

export type Issue = {
  scene: string
  action?: string
  kind: 'name' | 'duplicate' | 'label' | 'target' | 'unreachable' | 'trapped'
  level: 'error' | 'warning'
  message: string
}

function visit(seeds: string[], links: Map<string, string[]>) {
  const seen = new Set(seeds)
  for (const id of seen) for (const next of links.get(id)!) seen.add(next)
  return seen
}

export function check(story: Story) {
  const issues: Issue[] = []
  const names = new Map<string, number>()
  const forward = new Map<string, string[]>()
  const back = new Map<string, string[]>()
  const endings: Scene[] = []
  for (const s of story.scenes) {
    names.set(s.name.trim(), (names.get(s.name.trim()) ?? 0) + 1)
    if (!s.actions.length) endings.push(s)
    forward.set(s.id, [])
    back.set(s.id, [])
  }
  for (const s of story.scenes) {
    const error = (kind: Issue['kind'], message: string, action?: string) =>
      issues.push({ scene: s.id, level: 'error', kind, message, action })
    if (!s.name.trim()) error('name', 'Give this scene a name.')
    else if (names.get(s.name.trim())! > 1)
      error('duplicate', 'Another scene has this name. Choose a unique name.')
    for (const [i, a] of s.actions.entries()) {
      if (!a.label.trim()) error('label', 'Name action ' + (i + 1) + '.', a.id)
      if (!a.to || !back.has(a.to)) {
        const problem = a.missing ? '“' + a.missing + '” is missing or ambiguous.' : 'Missing destination.'
        error('target', (a.label || 'Action ' + (i + 1)) + ' — ' + problem + ' Choose a scene.', a.id)
      } else {
        forward.get(s.id)!.push(a.to)
        back.get(a.to)!.push(s.id)
      }
    }
  }
  const reachable = visit([story.start], forward)
  const canEnd = visit(
    endings.map((s) => s.id),
    back
  )
  for (const s of story.scenes) {
    if (!reachable.has(s.id))
      issues.push({
        scene: s.id,
        kind: 'unreachable',
        level: 'warning',
        message: 'Unreachable from the start. Add a path here if this scene belongs in the story.',
      })
    else if (!canEnd.has(s.id))
      issues.push({
        scene: s.id,
        kind: 'trapped',
        level: 'warning',
        message: 'No path to an ending. Add a way out if this is unintentional.',
      })
  }
  return { issues, reachable, endings, actions: story.scenes.reduce((n, s) => n + s.actions.length, 0) }
}
