import sample from '../../docs/assets/that-thing-quest.json'
import { LocalStore } from './library.ts'
import { readProject } from './files.ts'
import { arrange, gapY, spaceNear } from './layout.ts'
import { action, blank, check, deleteScene, findScene, scene, titleOf, uid } from './model.ts'
import type { Point, Project, Story, View } from './model.ts'

export const example = () => readProject(sample)
type Step = { id: string; via?: string; action?: string }
type Change = { story: Story; selected: string; view?: View | null }

export class Workspace {
  private store = new LocalStore()
  projects = $state.raw<Project[]>([])
  active = $state('')
  current = $derived(this.projects.find((p) => p.id === this.active)!)
  story = $derived(this.current.story)
  selected = $derived(findScene(this.story, this.current.selected))
  report = $derived(check(this.story))
  past = $state.raw<Change[]>([])
  future = $state.raw<Change[]>([])
  path = $state.raw<Step[]>([])
  playing = $derived(this.path.length > 0)
  here = $derived(this.playing ? findScene(this.story, this.path.at(-1)!.id) : this.selected)
  error = $state('')
  private group = ''

  constructor() {
    try {
      const library = this.store.load()
      if (library) {
        this.projects = library.projects
        this.active = library.active
        return
      }
    } catch {
      this.error = 'Could not open local projects. Existing data has been left untouched.'
    }
    const first = example()
    this.projects = [first]
    this.active = first.id
    if (!this.error) this.save()
  }

  save() {
    try {
      this.store.write({ active: this.active, projects: this.projects })
      this.error = ''
    } catch (e) {
      this.error =
        e instanceof Error && !(e instanceof DOMException)
          ? e.message
          : 'Browser storage is full or unavailable. Download a backup before leaving.'
    }
  }

  private update(patch: Partial<Project>) {
    this.projects = this.projects.map((p) => (p.id === this.active ? { ...p, ...patch } : p))
    this.save()
  }

  open(p: Project) {
    this.path = []
    this.group = ''
    this.past = []
    this.future = []
    this.active = p.id
    this.projects = [{ ...p, deleted: false }, ...this.projects.filter((x) => x.id !== p.id)]
    this.save()
  }

  duplicate(p: Project) {
    this.open({ ...p, id: uid(), story: { ...p.story, title: titleOf(p.story) + ' (copy)' } })
  }

  remove(p: Project) {
    this.projects = p.deleted
      ? this.projects.filter((x) => x.id !== p.id)
      : this.projects.map((x) => (x.id === p.id ? { ...x, deleted: true } : x))
    if (p.id === this.active) this.open(this.projects.find((x) => !x.deleted) ?? blank('Untitled quest'))
    else this.save()
  }

  private snapshot(withView = false): Change {
    const { story, selected, view } = this.current
    return withView ? { story, selected, view } : { story, selected }
  }

  endTyping() {
    this.group = ''
  }

  edit(change: (story: Story) => void, group = '', selected = this.selected.id, fit = false) {
    if (this.playing) return
    const story = structuredClone(this.story)
    change(story)
    if (!group || this.group !== group) this.past = [...this.past.slice(-79), this.snapshot(fit)]
    this.group = group
    this.future = []
    this.update({ story, selected, ...(fit && { view: null }) })
  }

  history(redo = false) {
    const from = redo ? 'future' : 'past'
    const to = redo ? 'past' : 'future'
    const next = this[from].at(-1)
    if (!next || this.playing) return
    this.endTyping()
    this[to] = [...this[to], this.snapshot('view' in next)]
    this[from] = this[from].slice(0, -1)
    this.update(next)
  }

  select(id: string) {
    this.endTyping()
    this.update({ selected: id })
  }

  camera(view: View | null) {
    this.update({ view })
  }
  layout() {
    this.edit(arrange, '', this.selected.id, true)
  }

  add(point?: Point, name?: string, link?: string) {
    const source = this.selected
    let n = this.story.scenes.length + 1
    while (this.story.scenes.some((s) => s.name === 'Scene ' + n)) n++
    const loc = spaceNear(this.story, point ?? { x: source.x, y: source.y + gapY })
    const fresh = scene(name || 'Scene ' + n, loc)
    this.edit(
      (story) => {
        story.scenes.push(fresh)
        if (link) {
          const a = findScene(story, source.id).actions.find((a) => a.id === link)!
          a.to = fresh.id
          a.missing = ''
        }
      },
      '',
      link ? source.id : fresh.id
    )
  }

  move(id: string, p: Point, key = '') {
    this.edit(
      (story) => {
        const s = findScene(story, id)
        s.x = p.x
        s.y = p.y
      },
      key,
      id
    )
  }

  connect(from: string, to: string | null) {
    const a = action(to)
    this.edit((story) => findScene(story, from).actions.push(a), '', from)
    return a.id
  }

  deleteCurrent() {
    const id = this.selected.id
    const next =
      this.story.start === id
        ? this.story.scenes.find((s) => s.id !== id)!
        : findScene(this.story, this.story.start)
    this.edit((story) => deleteScene(story, id), '', next.id)
  }

  play(id = this.story.start) {
    this.endTyping()
    this.path = [{ id }]
  }
  choose(index: number) {
    const a = this.here.actions[index]
    if (a.to) this.path = [...this.path, { id: a.to, via: a.label, action: a.id }]
  }
  stop(jump = false) {
    if (jump) this.select(this.here.id)
    this.path = []
  }
}
