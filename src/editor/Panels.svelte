<script module lang="ts">
  export type Panel =
    | 'projects'
    | 'new'
    | 'remove'
    | 'import'
    | 'details'
    | 'checks'
    | 'export'
    | 'scene'
    | 'delete'
    | 'action'
    | 'destination'
    | 'help'
</script>

<script lang="ts">
  import { tick } from 'svelte'
  import {
    ArrowDown,
    ArrowUp,
    Check,
    ChevronRight,
    CircleCheck,
    Code,
    Copy,
    Download,
    FileJson,
    Flag,
    Image,
    Library,
    Plus,
    Search,
    Trash2,
    TriangleAlert,
    Undo2,
    Upload,
    X,
  } from '@lucide/svelte'
  import { example, type Workspace } from './workspace.svelte.ts'
  import { blank, findScene, incoming, nameOf, titleOf, type Project } from './model.ts'
  import { backup, legacy, machine, readProject } from './files.ts'
  import { download } from './download.ts'

  let {
    w,
    select,
    showProject,
    snapshot,
  }: {
    w: Workspace
    select: (id: string, field?: string, action?: string) => void
    showProject: () => void
    snapshot: () => Promise<void>
  } = $props()
  const count = (n: number, noun: string) => n + ' ' + noun + (n === 1 ? '' : 's')
  const titles = {
    projects: 'Local projects',
    new: 'New quest',
    remove: 'Delete project?',
    import: 'Import quest',
    details: 'Quest details',
    checks: 'Story checks',
    export: 'Export quest',
    scene: 'Scene options',
    delete: 'Delete scene?',
    action: 'Action options',
    destination: 'Choose destination',
    help: 'Using Questline',
  }
  let panel = $state<Panel>('projects')
  let dialog: HTMLDialogElement
  let visible = $state(false)
  let error = $state('')
  let query = $state('')
  let targetId = $state('')
  let removing = $state.raw<Project>()
  const s = $derived(w.selected)
  const index = $derived(s.actions.findIndex((a) => a.id === targetId))
  const candidates = $derived(
    w.story.scenes.filter((dest) =>
      (dest.name + ' ' + dest.summary).toLowerCase().includes(query.trim().toLowerCase())
    )
  )
  const errors = $derived(w.report.issues.filter((i) => i.level === 'error'))
  const incomingLinks = $derived(incoming(w.story, s.id).filter((i) => i.source.id !== s.id))
  export async function open(next: Panel, action = '') {
    error = ''
    query = ''
    targetId = action
    panel = next
    visible = true
    await tick()
    dialog.showModal()
    dialog.scrollTop = 0
    dialog.querySelector<HTMLInputElement>('input')?.focus()
  }
  function close() {
    dialog.close()
    visible = false
  }
  function load(p: Project) {
    w.open(p)
    showProject()
    close()
  }
  async function importFile(file?: File) {
    error = ''
    if (!file) return
    try {
      const project = readProject(JSON.parse(await file.text()))
      if (visible && panel === 'import') load(project)
    } catch (e) {
      error =
        'Could not import this file. ' +
        (e instanceof SyntaxError ? 'Check that it is valid JSON.' : e instanceof Error ? e.message : '')
    }
  }
  function pick(id: string) {
    w.edit((story) => {
      const a = findScene(story, s.id).actions[index]
      a.to = id
      a.missing = ''
    })
    close()
  }
  function order(offset: number) {
    w.edit((story) => {
      const actions = findScene(story, s.id).actions
      const [moved] = actions.splice(index, 1)
      if (offset) actions.splice(index + offset, 0, moved)
    })
    close()
  }
  async function save(kind: 'backup' | 'legacy' | 'xstate' | 'png') {
    try {
      if (kind === 'png') await snapshot()
      else {
        const data =
          kind === 'backup' ? backup(w.current) : kind === 'legacy' ? legacy(w.story) : machine(w.story)
        download(
          new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }),
          titleOf(w.story) + '.' + kind + '.json'
        )
      }
      close()
    } catch (e) {
      error = e instanceof Error ? e.message : 'Export failed.'
    }
  }
</script>

<dialog bind:this={dialog} aria-labelledby="modal-title" oncancel={() => (visible = false)}>
  {#if visible}
    <div class="row modal-title">
      <h2 id="modal-title">{titles[panel]}</h2>
      <div class="grow"></div>
      <button class="icon" aria-label="Close" onclick={close}><X /></button>
    </div>
    {#if error}<p class="bad" role="alert">{error}</p>{/if}
    {#if panel === 'projects'}
      <div class="row">
        <button class="primary" onclick={() => open('new')}><Plus />New quest</button>
        <button class="outline" onclick={() => open('import')}><Upload />Import</button>
      </div>
      <p class="hint">Stored in this browser. Export a backup before clearing site data.</p>
      {#each [false, true] as deleted}
        {#if deleted && w.projects.some((p) => p.deleted)}<h3>Trash</h3>{/if}
        {#each w.projects.filter((p) => p.deleted === deleted) as p (p.id)}
          <div class="project-row row">
            <button class="project" disabled={!deleted && p.id === w.active} onclick={() => load(p)}>
              {#if p.id === w.active}<Check />{:else if deleted}<Undo2 />{:else}<Library />{/if}
              <span>
                {titleOf(p.story)}<small>
                  {deleted
                    ? 'Restore'
                    : count(p.story.scenes.length, 'scene') + (p.id === w.active ? ' · Current' : '')}
                </small>
              </span>
            </button>
            {#if !deleted}
              <button
                class="icon"
                title="Duplicate"
                aria-label={'Duplicate ' + titleOf(p.story)}
                onclick={() => {
                  w.duplicate(p)
                  showProject()
                  close()
                }}
              >
                <Copy />
              </button>
            {/if}
            <button
              class="icon"
              aria-label={(deleted ? 'Erase ' : 'Delete ') + titleOf(p.story)}
              title={deleted ? 'Erase permanently' : 'Delete'}
              onclick={() => {
                removing = p
                open('remove')
              }}
            >
              <Trash2 />
            </button>
          </div>
        {/each}
      {/each}
      <hr />
      <button class="link" onclick={() => load(example())}>
        <Plus />Open example · {titleOf(example().story)}
      </button>
    {:else if panel === 'new'}
      <form
        onsubmit={(e) => {
          e.preventDefault()
          load(blank(query.trim() || 'Untitled quest'))
        }}
      >
        <label>Quest title<input placeholder="Untitled quest" bind:value={query} /></label>
        <button class="primary">Create quest</button>
      </form>
    {:else if panel === 'remove' && removing}
      <p>
        {removing.deleted ? 'Permanently erase' : 'Move'} “{titleOf(removing.story)}” {removing.deleted
          ? 'from this browser? This cannot be undone.'
          : 'to Trash? You can restore it in Projects.'}
      </p>
      <button
        class="danger"
        onclick={() => {
          w.remove(removing!)
          showProject()
          open('projects')
        }}
      >
        {removing.deleted ? 'Erase permanently' : 'Move to Trash'}
      </button>
    {:else if panel === 'import'}
      <p>Open a legacy quest or a full Questline backup as a separate project.</p>
      <input
        type="file"
        aria-label="Import JSON"
        accept=".json,application/json"
        onchange={(e) => {
          importFile(e.currentTarget.files?.[0])
          e.currentTarget.value = ''
        }}
      />
      <hr />
      <button class="link" onclick={() => load(example())}>
        <Library />Open example · {titleOf(example().story)}
      </button>
    {:else if panel === 'details'}
      <label>
        Quest title<input
          value={w.story.title}
          oninput={(e) => {
            const value = e.currentTarget.value
            w.edit((draft) => (draft.title = value), 'title')
          }}
          onblur={() => w.endTyping()}
        />
      </label>
      <label>
        Quest description<textarea
          rows="5"
          value={w.story.description}
          placeholder="What is this quest about?"
          oninput={(e) => {
            const value = e.currentTarget.value
            w.edit((draft) => (draft.description = value), 'overview')
          }}
          onblur={() => w.endTyping()}></textarea>
      </label>
      <div class="row">
        <button class="primary" onclick={close}>Done</button>
        <button onclick={() => open('projects')}>All projects <ChevronRight /></button>
      </div>
    {:else if panel === 'checks'}
      <p>
        {w.report.reachable.size} of {count(w.story.scenes.length, 'scene')} reachable · {count(
          w.report.actions,
          'action'
        )} · {count(w.report.endings.length, 'ending')}
      </p>
      {#if !w.report.issues.length}
        <div class="row green"><CircleCheck />No issues found</div>
      {/if}
      {#each ['error', 'warning'] as level}
        {const list = $derived(w.report.issues.filter((i) => i.level === level))}
        {#if list.length}
          <h3>{level === 'error' ? 'Errors' : 'Warnings'} · {list.length}</h3>
          {#each list as issue}
            <button
              class="option"
              onclick={() => {
                close()
                select(issue.scene, issue.action ? issue.kind : 'name', issue.action)
              }}
            >
              <TriangleAlert class={level === 'error' ? 'bad' : 'orange'} />
              <span>
                {nameOf(findScene(w.story, issue.scene))}<small>{issue.message}</small>
              </span><ChevronRight />
            </button>
          {/each}
        {/if}
      {/each}
    {:else if panel === 'export'}
      <button class="option" onclick={() => save('backup')}>
        <Download /><span>
          Full backup<small>All story and map details, including unfinished links</small>
        </span>
      </button>
      <button class="option" onclick={() => save('legacy')}>
        <FileJson /><span>
          Legacy JSON<small>For the original editor. The starting scene comes first.</small>
        </span>
      </button>
      {#if errors.length}
        <p class="problem">
          Legacy files use names. Blank, duplicate or missing names can change links. Keep a full backup.
        </p>
      {/if}
      <button class="option" disabled={!!errors.length} onclick={() => save('xstate')}>
        <Code /><span>
          XState v5<small>
            {errors.length
              ? 'Fix errors in Story checks to enable this export.'
              : 'Executable machine configuration in JSON'}
          </small>
        </span>
      </button>
      <button class="option" onclick={() => save('png')}>
        <Image /><span>Map image<small>Full map with actions as a PNG</small></span>
      </button>
    {:else if panel === 'scene'}
      <button
        class="option"
        disabled={w.story.start === s.id}
        onclick={() => {
          w.edit((story) => (story.start = s.id))
          close()
        }}
      >
        <Flag />Set as start
      </button>
      <button class="option bad" disabled={w.story.scenes.length === 1} onclick={() => open('delete')}>
        <Trash2 />Delete scene
      </button>
      {#if w.story.scenes.length === 1}<p class="hint">A quest needs at least one scene.</p>{/if}
    {:else if panel === 'delete'}
      <p>
        Deleting “{nameOf(s)}” removes {count(s.actions.length, 'action')} here and {count(
          incomingLinks.length,
          'link'
        )} from other scenes.
      </p>
      {#each incomingLinks as { source, action }}<div>
          {nameOf(source)} → {action.label || 'Unnamed action'}
        </div>{/each}
      {#if w.story.start === s.id}<p>
          “{nameOf(w.story.scenes.find((i) => i.id !== s.id)!)}” will become the start.
        </p>{/if}
      <p>You can undo this change.</p>
      <button
        class="danger"
        onclick={() => {
          w.deleteCurrent()
          close()
        }}
      >
        Delete scene
      </button>
    {:else if panel === 'action'}
      <p>{s.actions[index]?.label || 'Unnamed action'}</p>
      <button class="option" disabled={!index} onclick={() => order(-1)}><ArrowUp />Move up</button>
      <button class="option" disabled={index === s.actions.length - 1} onclick={() => order(1)}>
        <ArrowDown />Move down
      </button>
      <button class="option bad" onclick={() => order(0)}><Trash2 />Remove action</button>
    {:else if panel === 'destination'}
      <div class="search">
        <Search /><input
          placeholder="Find a scene"
          aria-label="Find a scene"
          bind:value={query}
          onkeydown={(e) => {
            if (e.key === 'Enter' && candidates.length) pick(candidates[0].id)
          }}
        />
      </div>
      <button
        class="link"
        onclick={() => {
          w.add(undefined, query.trim(), targetId)
          close()
        }}
      >
        <Plus />Create and link {query.trim() ? '“' + query.trim() + '”' : 'a new scene'}
      </button>
      {#each candidates as item}
        <button class="option" onclick={() => pick(item.id)}>
          <span>{nameOf(item)}{item.id === s.id ? ' · This scene' : ''}<small>{item.summary}</small></span>
          {#if item.id === s.actions[index]?.to}<Check />{/if}
        </button>
      {/each}
    {:else if panel === 'help'}
      <h3>Write a scene</h3>
      <p>
        Describe what happened and add actions for what can happen next. A scene without actions is an ending.
        Use Scene options to change the start.
      </p>
      <h3>Shape the map</h3>
      <p>
        Double-click empty space to add a scene. Drag a scene to move it, or focus it and use the arrow keys.
        Drag the background to pan. Select Connect, then two scenes to link them.
      </p>
      <h3>Try a path</h3>
      <p>
        Playtest begins at the start. Use the triangle in Scene editor to try this scene first. Step back to
        try a different path.
      </p>
      <p>
        Use / to search, Ctrl or ⌘ Z to undo and Shift with that shortcut to redo. Switching projects clears
        undo history.
      </p>
    {/if}
  {/if}
</dialog>
