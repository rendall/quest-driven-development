<script lang="ts">
  import { tick, onMount } from 'svelte'
  import {
    BookOpen,
    Check,
    ChevronDown,
    CircleCheck,
    CircleHelp,
    Download,
    FileText,
    Flag,
    FolderOpen,
    List,
    Map as MapIcon,
    PenLine,
    Play,
    Plus,
    Redo2,
    Search,
    Undo2,
    Upload,
    X,
    CircleStop,
    TriangleAlert,
    WifiOff,
  } from '@lucide/svelte'
  import { Workspace } from './workspace.svelte.ts'
  import { nameOf, titleOf, type Point } from './model.ts'
  import { offlineReady } from './offline.ts'
  import Editor from './Editor.svelte'
  import MapView from './MapView.svelte'
  import Panels from './Panels.svelte'
  import Playtest from './Playtest.svelte'

  const w = new Workspace()
  let panels: Panels
  let map: MapView
  let editor: Editor | undefined = $state()
  let sidebar: HTMLElement
  let search: HTMLInputElement
  let filter = $state('')
  let tab = $state('edit')
  let full = $state(false)
  let offline = $state('Checking offline access')
  const problems = $derived(w.report.issues)
  const matches = $derived(
    w.story.scenes.filter((s) =>
      (s.name + ' ' + s.summary).toLowerCase().includes(filter.trim().toLowerCase())
    )
  )
  const focused = $derived(w.here.id)

  onMount(() => {
    const refresh = async () => {
      offline = (await Promise.race([
        offlineReady(),
        new Promise((resolve) => setTimeout(() => resolve(false), 8000)),
      ]))
        ? 'Offline ready'
        : 'Offline unavailable'
    }
    refresh()
    window.addEventListener('online', refresh)
    return () => window.removeEventListener('online', refresh)
  })

  function select(id: string, field?: string, action?: string) {
    if (!matches.some((s) => s.id === id)) filter = ''
    w.select(id)
    full = false
    tab = 'edit'
    tick().then(() => {
      map?.reveal(id)
      if (field) editor?.focus(field, action)
    })
  }
  function create(p?: Point) {
    filter = ''
    map.cancel()
    w.add(p)
    select(w.selected.id, 'name')
  }
  function connect(from: string, to: string | null) {
    const id = w.connect(from, to)
    select(from, 'label', id)
  }
  function showProject() {
    filter = ''
    full = false
    tab = 'edit'
  }
  function keyboard(e: KeyboardEvent) {
    if (document.querySelector('dialog[open]') || e.isComposing) return
    if (e.key === 'Escape') {
      full = false
      map.cancel()
      return
    }
    if (w.playing || e.target === search) return
    if ((e.ctrlKey || e.metaKey) && ['z', 'y'].includes(e.key.toLowerCase())) {
      e.preventDefault()
      w.history(e.key.toLowerCase() === 'y' || e.shiftKey)
    }
    if (e.key === '/' && !e.ctrlKey && !e.metaKey && !(e.target as Element).matches('input,textarea')) {
      e.preventDefault()
      tab = 'list'
      full = false
      tick().then(() => search.focus())
    }
  }
  $effect(() => {
    document.title = titleOf(w.story) + ' · Questline'
  })
  let shownProject = ''
  $effect(() => {
    const id = focused
    const follow = shownProject === w.active
    shownProject = w.active
    tick().then(() => {
      sidebar?.querySelector('[aria-current=true]')?.scrollIntoView({ block: 'nearest' })
      if (follow) map?.reveal(id)
    })
  })
</script>

<svelte:window
  onkeydown={keyboard}
  onbeforeunload={(e) => {
    if (w.error) {
      e.preventDefault()
      e.returnValue = true
    }
  }}
/>
<div class={['app', { full, playing: w.playing }]} data-tab={tab}>
  <header class="top">
    <button
      class="brand"
      onclick={() => panels.open('projects')}
      disabled={w.playing}
      aria-label="Questline projects"
      title="Projects"
    >
      <svg width="35" height="35" viewBox="0 0 36 36" fill="none" aria-hidden="true">
        <rect width="36" height="36" rx="10" fill="#6545D8" />
        <path d="M7 10.5q6-1 11 3 5-4 11-3v15q-6-1-11 2.5-5-3.5-11-2.5Z" fill="white" />
        <path d="M18 29V17l5-4M18 21l-5-4" stroke="#6545D8" stroke-width="2" />
        <circle cx="23" cy="12" r="2" fill="#6545D8" /><circle cx="13" cy="17" r="2" fill="#6545D8" />
      </svg>
      <span>Questline</span>
    </button>
    <i class="divider"></i>
    <button
      class="project-name"
      onclick={() => panels.open('details')}
      disabled={w.playing}
      title="Quest details"
    >
      <span class="truncate">{titleOf(w.story)}</span><ChevronDown size={16} />
    </button>
    <span class={['saved', { bad: w.error }]} role="status">
      {#if w.error}<TriangleAlert /> Unsaved{:else}<Check /> Saved locally{/if}
    </span>
    <div class="grow"></div>
    {#if w.playing}
      <span class="play-label"><Play size={15} fill="currentColor" /> Playtest</span>
      <button class="outline" onclick={() => w.stop()}><X /> Exit playtest</button>
    {:else}
      <button
        class="icon history"
        aria-label="Undo"
        title="Undo (Ctrl/⌘ Z)"
        disabled={!w.past.length}
        onclick={() => w.history()}
      >
        <Undo2 />
      </button>
      <button
        class="icon history"
        aria-label="Redo"
        title="Redo (Ctrl/⌘ Shift Z)"
        disabled={!w.future.length}
        onclick={() => w.history(true)}
      >
        <Redo2 />
      </button>
      <i class="divider history"></i>
      <button
        class={['checks', { bad: problems.length }]}
        aria-label="Story checks"
        title="Story checks"
        onclick={() => panels.open('checks')}
      >
        {#if problems.length}<TriangleAlert /> <strong>{problems.length}</strong>{:else}<CircleCheck
            color="#168268"
          />{/if}
        <span>Checks</span>
      </button>
      <button class="outline export" aria-label="Export" onclick={() => panels.open('export')}>
        <Download /><span>Export</span>
      </button>
      <button
        class="primary play"
        onclick={() => {
          full = false
          w.play()
        }}
      >
        <Play fill="currentColor" size={16} />Playtest
      </button>
    {/if}
  </header>
  {#if w.error}
    <div class="alert" role="alert">
      {w.error}
      <button onclick={() => panels.open('export')}>Export unsaved work</button>
      <button onclick={() => w.save()}>Retry save</button>
    </div>
  {/if}
  <main>
    <aside class="sidebar" aria-label="Scene list" bind:this={sidebar}>
      <div class="list-tools">
        <div class="row">
          <h2>Scenes</h2>
          <span class="count">{w.story.scenes.length}</span>
          <div class="grow"></div>
          {#if !w.playing}<button
              class="icon tint"
              title="Add scene"
              aria-label="Add scene"
              onclick={() => create()}
            >
              <Plus />
            </button>{/if}
        </div>
        <div class="search">
          <Search size={16} /><input
            aria-label="Search scenes"
            placeholder="Search scenes"
            bind:this={search}
            bind:value={filter}
            onkeydown={(e) => {
              if (e.key === 'Escape') filter = ''
              if (e.key === 'Enter' && matches.length && !w.playing) select(matches[0].id)
            }}
          />
          {#if filter}<button aria-label="Clear search" onclick={() => (filter = '')}>
              <X size={15} />
            </button>{:else}<kbd>/</kbd>{/if}
        </div>
      </div>
      <div class="scene-list">
        {#each matches as s (s.id)}
          {const start = $derived(s.id === w.story.start)}
          {const end = $derived(!s.actions.length)}
          <button
            class="scene-row"
            aria-current={focused === s.id}
            onclick={() => select(s.id)}
            disabled={w.playing}
            title={nameOf(s)}
          >
            {#if start}<Flag class="green" fill="currentColor" />{:else if end}<CircleStop
                class="orange"
              />{:else}<FileText />{/if}
            <span class="truncate">{nameOf(s)}</span>
            {#if problems.some((i) => i.scene === s.id)}<TriangleAlert class="bad" size={14} />{/if}
            {#if start}<small class="tag green">Start</small>{:else if end}<small class="tag orange">
                End
              </small>{/if}
          </button>
        {:else}
          <p class="hint">No matching scenes</p>
        {/each}
      </div>
      <footer>
        {#if !w.playing}
          <button onclick={() => panels.open('projects')}><FolderOpen /> Projects</button>
          <button onclick={() => panels.open('details')}><BookOpen /> Quest details</button>
          <button onclick={() => panels.open('import')}><Upload /> Import</button>
        {/if}
        <div class="offline" role="status">
          {#if offline === 'Offline ready'}<span class="dot"></span>{:else}<WifiOff size={15} />{/if}
          <span>{offline}</span>
          {#if !w.error}<span class="mobile-save">· Saved locally</span>{/if}
          <button class="icon" aria-label="Help" onclick={() => panels.open('help')}><CircleHelp /></button>
        </div>
      </footer>
    </aside>
    <MapView {w} {select} {create} {connect} bind:this={map} bind:full />
    {#if w.playing}
      <Playtest
        {w}
        edit={() => {
          w.stop(true)
          showProject()
        }}
      />
    {:else}
      <Editor {w} {select} {connect} bind:this={editor} show={(name, action) => panels.open(name, action)} />
    {/if}
  </main>
  {#if !w.playing && !full}
    <nav aria-label="Workspace">
      <button aria-pressed={tab === 'list'} onclick={() => (tab = 'list')}><List />Scenes</button>
      <button aria-pressed={tab === 'map'} onclick={() => (tab = 'map')}><MapIcon />Map</button>
      <button aria-pressed={tab === 'edit'} onclick={() => (tab = 'edit')}><PenLine />Edit</button>
      <button aria-label="Undo" disabled={!w.past.length} onclick={() => w.history()}><Undo2 /></button>
      <button aria-label="Redo" disabled={!w.future.length} onclick={() => w.history(true)}><Redo2 /></button>
    </nav>
  {/if}
</div>
<Panels {w} {select} {showProject} snapshot={() => map.snapshot()} bind:this={panels} />
