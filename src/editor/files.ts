import { arrange } from './layout.ts'
import { action, check, project } from './model.ts'
import type { Project, Scene, Story } from './model.ts'

function requireValue(test: unknown, what: string): asserts test {
  if (!test) throw new Error('Invalid ' + what + '.')
}
function object(item: unknown): asserts item is Record<string, unknown> {
  requireValue(item && typeof item === 'object' && !Array.isArray(item), 'quest data')
}
function text(value: unknown, field: string) {
  requireValue(typeof value === 'string', field)
  return value
}
function coordinate(value: unknown) {
  requireValue(typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= 1e7, 'map position')
  return value
}
function unique(value: unknown, ids: Set<string>) {
  const id = text(value, 'ID')
  requireValue(id.trim() && !ids.has(id), 'or repeated ID')
  ids.add(id)
  return id
}

function readStory(data: unknown, native: boolean): Story {
  object(data)
  requireValue(Array.isArray(data.states) && data.states.length, 'scene list')
  const ids = new Set<string>()
  const byName = new Map<string, string | null>()
  const actionIds = new Set<string>()
  const scenes: Scene[] = data.states.map((s: unknown) => {
    object(s)
    const id = unique(s.id, ids)
    const name = text(s.name, 'scene name')
    byName.set(name, byName.has(name) || !name.trim() ? null : id)
    if (native) requireValue(typeof s.explicit === 'boolean', 'transition flag')
    return {
      id,
      name,
      summary: text(s.summary, 'summary'),
      description: text(s.description, 'scene text'),
      x: native ? coordinate(s.x) : 0,
      y: native ? coordinate(s.y) : 0,
      explicit: native ? !!s.explicit : s.transitions !== undefined,
      actions: [],
    }
  })
  for (const [i, raw] of data.states.entries()) {
    const list = native ? raw.actions : raw.transitions
    if (!native && list === undefined) continue
    requireValue(Array.isArray(list), 'action list')
    scenes[i].actions = list.map((a: unknown) => {
      if (native) {
        object(a)
        requireValue(a.to === null || (typeof a.to === 'string' && ids.has(a.to)), 'backup destination')
        return {
          id: unique(a.id, actionIds),
          label: text(a.label, 'action name'),
          to: a.to,
          missing: text(a.missing, 'unresolved destination'),
        }
      }
      requireValue(Array.isArray(a) && a.length === 2, 'action pair')
      const target = text(a[1], 'destination')
      const to = byName.get(target) ?? null
      return action(to, text(a[0], 'action name'), to ? '' : target)
    })
  }
  const start = native ? text(data.start, 'start') : scenes[0].id
  requireValue(ids.has(start), 'starting scene')
  const result = {
    title: text(data.title, 'title'),
    description: text(data.description, 'description'),
    scenes,
    start,
  }
  if (!native) arrange(result)
  return result
}

export function backup(p: Project) {
  return { format: 'questline/1', story: p.story, selected: p.selected, view: p.view }
}

export function readProject(value: unknown): Project {
  object(value)
  if (!('format' in value)) return project(readStory(value, false))
  requireValue(value.format === 'questline/1', 'backup version')
  const raw = value.story
  object(raw)
  const p = project(readStory({ ...raw, states: raw.scenes }, true))
  const selected = text(value.selected, 'selection')
  requireValue(
    p.story.scenes.some((s) => s.id === selected),
    'selected scene'
  )
  p.selected = selected
  if (value.view !== null) {
    object(value.view)
    const { x, y, zoom } = value.view
    const scale = coordinate(zoom)
    requireValue(scale > 0 && scale <= 4, 'map zoom')
    p.view = { x: coordinate(x), y: coordinate(y), zoom: scale }
  }
  return p
}

export function legacy(story: Story) {
  const { scenes, start, title, description } = story
  const byId = new Map(scenes.map((s) => [s.id, s.name]))
  const ordered = [scenes.find((s) => s.id === start)!, ...scenes.filter((s) => s.id !== start)]
  return {
    title,
    description,
    states: ordered.map((s) => {
      const fields = { id: s.id, name: s.name, summary: s.summary, description: s.description }
      if (!s.actions.length && !s.explicit) return fields
      return { ...fields, transitions: s.actions.map((a) => [a.label, a.to ? byId.get(a.to)! : a.missing]) }
    }),
  }
}

export function machine(story: Story) {
  if (check(story).issues.some((i) => i.level === 'error'))
    throw new Error('Fix the errors in Story checks before exporting a machine.')
  const keys = new Map(story.scenes.map((s, i) => [s.id, 's' + i]))
  const states = Object.fromEntries(
    story.scenes.map((s) => {
      const actions = s.actions.map((a, i) => ({
        id: a.id,
        event: 'CHOOSE_' + keys.get(s.id) + '_' + i,
        label: a.label,
        target: keys.get(a.to!)!,
      }))
      const meta = { id: s.id, name: s.name, summary: s.summary, description: s.description, actions }
      const routing = actions.length
        ? { on: Object.fromEntries(actions.map((a) => [a.event, a.target])) }
        : { type: 'final' }
      return [keys.get(s.id), { meta, ...routing }]
    })
  )
  return {
    id: 'quest',
    initial: keys.get(story.start)!,
    meta: { title: story.title, description: story.description },
    states,
  }
}
