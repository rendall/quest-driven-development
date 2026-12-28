import { backup, readProject } from './files.ts'
import type { Project } from './model.ts'

const key = 'questline.library.v1'
export type Library = { active: string; projects: Project[] }

// One atomic write keeps the active project, contents, layout and trash in sync.
// Never replace a damaged library or overwrite another tab's newer revision.
export class LocalStore {
  private last: string | null | undefined

  load(): Library | undefined {
    const raw = localStorage.getItem(key)
    if (raw === null) {
      this.last = null
      return
    }
    const data = JSON.parse(raw)
    const ids = new Set<string>()
    const projects: Project[] = data.projects.map((p: Project & { format: string }) => {
      if (
        !p ||
        p.format !== 'questline/1' ||
        typeof p.id !== 'string' ||
        !p.id ||
        ids.has(p.id) ||
        typeof p.deleted !== 'boolean'
      )
        throw Error('Unreadable project')
      ids.add(p.id)
      return { ...readProject(p), id: p.id, deleted: p.deleted }
    })
    if (!projects.some((p) => p.id === data.active && !p.deleted)) throw Error('Missing active project')
    this.last = raw
    return { active: data.active, projects }
  }

  write(library: Library) {
    if (this.last === undefined)
      throw Error('Could not read the previous library. It has been left untouched.')
    if (this.last !== localStorage.getItem(key))
      throw Error('Local projects changed in another tab. Back up your work before reloading.')
    const raw = JSON.stringify({
      active: library.active,
      projects: library.projects.map((p) => ({ ...backup(p), id: p.id, deleted: p.deleted })),
    })
    localStorage.setItem(key, raw)
    this.last = raw
  }
}
