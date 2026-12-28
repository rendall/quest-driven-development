<script lang="ts">
  import { ArrowLeft, ArrowRight, CircleStop, PenLine, RotateCcw, Route } from '@lucide/svelte'
  import type { Workspace } from './workspace.svelte.ts'
  import { findScene, nameOf } from './model.ts'
  let { w, edit }: { w: Workspace; edit: () => void } = $props()
  const s = $derived(w.here)
  let article: HTMLElement
  $effect(() => {
    if (w.path.length) article.scrollTop = 0
  })
</script>

<article class="playtest" aria-label="Playtest">
  <div class="row play-tools">
    <button disabled={w.path.length === 1} onclick={() => (w.path = w.path.slice(0, -1))}>
      <ArrowLeft /> Step back
    </button>
    <div class="grow"></div>
    <button onclick={() => w.play()}><RotateCcw /> Restart</button>
  </div>
  <div class="reading" bind:this={article}>
    <div class="row">
      <span class="eyebrow">Step {w.path.length}</span>
      <div class="grow"></div>
      <button class="link" onclick={edit}><PenLine size={16} />Edit scene</button>
    </div>
    <div aria-live="polite">
      <h1>{nameOf(s)}</h1>
      <p class="summary">{s.summary}</p>
      <p class="text">{s.description}</p>
    </div>
    {#each s.actions as a, i}
      <button class="choice" disabled={!a.to} onclick={() => w.choose(i)}>
        <span class="ordinal">{i + 1}</span>
        <span>
          {a.label || 'Unnamed action'}
          {#if !a.to}
            · Missing destination
          {:else if s.actions.some((other) => other !== a && other.label === a.label)}
            <small>To {nameOf(findScene(w.story, a.to))}</small>
          {/if}
        </span>
        <ArrowRight />
      </button>
    {:else}
      <div class="ending"><CircleStop size={20} /> End of this path</div>
    {/each}
    <hr />
    <div class="row">
      <Route />
      <h3>Path taken</h3>
    </div>
    <ol class="path">
      {#each w.path as step, i}
        <li class={{ current: i === w.path.length - 1 }}>
          <div class="ordinal">{i + 1}</div>
          <div>
            {#if i}<small>{step.via || 'Unnamed action'}</small>{/if}{nameOf(findScene(w.story, step.id))}
          </div>
        </li>
      {/each}
    </ol>
  </div>
</article>
