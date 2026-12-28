<script lang="ts">
  import {
    Maximize2,
    Minimize2,
    ArrowRight,
    ArrowUpRight,
    ChevronDown,
    CircleStop,
    Ellipsis,
    Flag,
    GitBranch,
    ListEnd,
    PenLine,
    Play,
    Plus,
    RotateCw,
    TriangleAlert,
  } from '@lucide/svelte'
  import { findScene, incoming, nameOf } from './model.ts'
  import type { Workspace } from './workspace.svelte.ts'
  import type { Panel } from './Panels.svelte'

  let {
    w,
    select,
    connect,
    show,
  }: {
    w: Workspace
    select: (id: string, field?: string, action?: string) => void
    connect: (from: string, to: string | null) => void
    show: (name: Panel, action?: string) => void
  } = $props()
  let s = $derived(w.selected)
  const links = $derived(incoming(w.story, s.id))
  const issues = $derived(w.report.issues.filter((i) => i.scene === s.id))
  let wide = $state(false)
  let prose: HTMLTextAreaElement
  let article: HTMLElement
  let nameInput: HTMLInputElement
  let fields: HTMLInputElement[] = []
  let targets: HTMLButtonElement[] = []
  export function focus(key: string, action?: string) {
    const index = s.actions.findIndex((a) => a.id === action)
    const input = key === 'target' ? targets[index] : key === 'label' ? fields[index] : nameInput
    input?.focus()
    if (input instanceof HTMLInputElement) input.select()
  }
  $effect(() => {
    const id = s.id
    if (id) article.scrollTop = 0
  })
  function wordCount(text: string) {
    const n = text.match(/\S+/g)?.length ?? 0
    return n === 1 ? '1 word' : n + ' words'
  }
  function update(key: 'name' | 'summary' | 'description', value: string) {
    w.edit((story) => (findScene(story, s.id)[key] = value), key)
  }
</script>

<article class={['editor', { wide }]} aria-label="Scene editor" bind:this={article}>
  <div class="section-heading row">
    <PenLine size={17} />
    <h2>Scene editor</h2>
    <div class="grow"></div>
    <button class="icon" aria-label="Play from here" title="Play from here" onclick={() => w.play(s.id)}>
      <Play size={16} />
    </button>
    <button class="icon" aria-label="Scene options" title="Scene options" onclick={() => show('scene')}>
      <Ellipsis size={21} />
    </button>
  </div>
  <div class="writing">
    <div class="row">
      <label for="scene-name">Scene name</label>
      {#if s.id === w.story.start}<small class="tag green">
          <Flag size={12} fill="currentColor" />Start
        </small>{/if}
      {#if !s.actions.length}<small class="tag orange"><CircleStop size={13} />End</small>{/if}
    </div>
    <input
      id="scene-name"
      bind:this={nameInput}
      value={s.name}
      placeholder="Name this scene"
      aria-invalid={issues.some((i) => i.kind === 'name' || i.kind === 'duplicate')}
      oninput={(e) => update('name', e.currentTarget.value)}
      onblur={() => w.endTyping()}
    />
    {#each issues.filter((i) => !i.action) as issue}
      <p class={['problem', { bad: issue.level === 'error' }]}>{issue.message}</p>
    {/each}
    <label for="summary">Summary</label>
    <textarea
      id="summary"
      rows="2"
      value={s.summary}
      placeholder="What happens here?"
      oninput={(e) => update('summary', e.currentTarget.value)}
      onblur={() => w.endTyping()}></textarea>
    <div class="row">
      <label for="prose">Scene text</label>
      <span class="words">{wordCount(s.description)}</span>
      <button
        class="icon wide-toggle"
        aria-label={wide ? 'Restore editor' : 'Widen editor'}
        title={wide ? 'Restore editor' : 'Widen editor'}
        onclick={() => {
          wide = !wide
          prose.focus()
        }}
      >
        {#if wide}<Minimize2 size={14} />{:else}<Maximize2 size={14} />{/if}
      </button>
    </div>
    <textarea
      id="prose"
      bind:this={prose}
      rows="4"
      value={s.description}
      placeholder="Write the scene…"
      oninput={(e) => update('description', e.currentTarget.value)}
      onblur={() => w.endTyping()}></textarea>
  </div>
  <section class="actions">
    <div class="row">
      <GitBranch />
      <h3>Actions</h3>
      <span class="count">{s.actions.length}</span>
      <div class="grow"></div>
      <button class="link" onclick={() => connect(s.id, null)} aria-label="Add action">
        <Plus size={16} />Add action
      </button>
    </div>
    {#each s.actions as a, i (a.id)}
      {const target = $derived(a.to && findScene(w.story, a.to))}
      {const destination = $derived(target ? nameOf(target) : a.missing ? 'Missing · ' + a.missing : 'Choose destination')}
      <div class={['action-card', { invalid: !target || !a.label.trim() }]}>
        <div class="row">
          <span class="ordinal">{i + 1}</span>
          <input
            aria-label={'Action ' + (i + 1)}
            value={a.label}
            bind:this={fields[i]}
            placeholder="Describe the action"
            oninput={(e) => {
              const value = e.currentTarget.value
              w.edit((story) => (findScene(story, s.id).actions[i].label = value), 'action-' + a.id)
            }}
            onblur={() => w.endTyping()}
          />
          <button
            class="icon"
            aria-label={'Action ' + (i + 1) + ' options'}
            title="Reorder or remove action"
            onclick={() => show('action', a.id)}
          >
            <Ellipsis />
          </button>
        </div>
        <div class="row destination">
          {#if !target}<TriangleAlert size={16} class="bad" />{:else if target.id === s.id}<RotateCw
              size={16}
            />{:else}<ArrowRight size={17} />{/if}
          <button
            class={['target', { bad: !target }]}
            bind:this={targets[i]}
            aria-label={'Destination ' + (i + 1) + ' · ' + destination}
            onclick={() => show('destination', a.id)}
          >
            <span class="truncate">{destination}</span><ChevronDown size={14} />
          </button>
          {#if target && target.id !== s.id}
            <button
              class="icon"
              title={'Go to ' + nameOf(target)}
              aria-label={'Go to ' + nameOf(target)}
              onclick={() => select(target.id)}
            >
              <ArrowUpRight size={16} />
            </button>
          {/if}
        </div>
      </div>
    {:else}
      <p class="hint">The story ends here. Add an action to continue it.</p>
    {/each}
  </section>
  <section class="incoming">
    <div class="row">
      <ListEnd />
      <h3>Incoming</h3>
      <span class="count">{links.length}</span>
    </div>
    {#each links as { source, action }}
      <button onclick={() => select(source.id, 'label', action.id)}>
        <b>{nameOf(source)}</b>
        <ArrowRight size={14} />
        {action.label || 'Unnamed action'}
      </button>
    {:else}
      <p class="hint">No actions lead here.</p>
    {/each}
  </section>
</article>
