<script lang="ts">
  import { Camera, Maximize, Minimize, Minus, Plus, Scan, Spline, Tags, Workflow, X } from '@lucide/svelte'
  import type { Workspace } from './workspace.svelte.ts'
  import { findScene, nameOf, type Scene, type View, type Point } from './model.ts'
  import { routes, bounds, shorten, displayWidth, type Route } from './routes.ts'
  import { width, height } from './layout.ts'
  import { exportImage } from './image.ts'

  let {
    w,
    select,
    create,
    connect,
    full = $bindable(false),
  }: {
    w: Workspace
    select: (id: string, field?: string, action?: string) => void
    create: (point?: Point) => void
    connect: (from: string, to: string) => void
    full: boolean
  } = $props()
  let svg: SVGSVGElement
  let W = $state(0),
    H = $state(0)
  let labels = $state(false)
  let linking = $state<string | null>(null)
  let hover = $state('')
  let gesture: { pointer: number; scene?: Scene; start: Point; view: View } | undefined
  let drag = $state.raw<Point & { id: string }>()
  let moving = $state.raw<View>()
  let held = $state.raw<View>()
  let error = $state('')
  const scenes = $derived(
    drag ? w.story.scenes.map((s) => (s.id === drag?.id ? { ...s, ...drag } : s)) : w.story.scenes
  )
  const edges = $derived(routes(scenes))
  const box = $derived(bounds(scenes, edges))
  const fit = $derived({
    x: box.x,
    y: box.y,
    zoom: Math.max(0.01, Math.min(1.15, (W - 68) / box.width, (H - 154) / box.height)),
  })
  const view = $derived(moving ?? held ?? w.current.view ?? fit)
  const current = $derived(w.here.id)
  const passed = $derived(new Set(w.path.map((p) => p.id)))
  const trail = $derived(new Set(w.path.map((p) => p.action)))
  const visible = (e: Route) => labels || tone(e) !== 'plain' || hover === e.action.id
  const colors = { plain: '#99a2b9', selected: '#7252e4', taken: '#168268', invalid: '#c3443b' }
  const tone = (e: Route) =>
    !e.target || !e.action.label.trim()
      ? 'invalid'
      : trail.has(e.action.id)
        ? 'taken'
        : e.source.id === current || (!w.playing && e.target.id === current)
          ? 'selected'
          : 'plain'
  const translate = (x: number, y: number) => 'translate(' + x + ' ' + y + ')'
  const camera = $derived(
    translate(W / 2, H / 2) + ' scale(' + view.zoom + ') ' + translate(-view.x, -view.y)
  )

  export function cancel() {
    linking = null
    gesture = moving = held = drag = undefined
  }
  export function snapshot() {
    return exportImage(svg, w.story, edges)
  }
  export function reveal(id: string) {
    const s = findScene(w.story, id)
    if (!W || !H || !s || !w.current.view) return
    if (
      (Math.abs(s.x - view.x) + width / 2) * view.zoom > W / 2 ||
      (Math.abs(s.y - view.y) + height / 2) * view.zoom > H / 2 - 45
    ) {
      w.camera({ x: s.x, y: s.y, zoom: view.zoom })
    }
  }
  $effect(() => {
    // Project changes and playtest switches invalidate a pending connection.
    void w.active
    void w.playing
    cancel()
  })
  function local(e: MouseEvent): Point {
    const rect = svg.getBoundingClientRect()
    return {
      x: view.x + (e.clientX - rect.left - W / 2) / view.zoom,
      y: view.y + (e.clientY - rect.top - H / 2) / view.zoom,
    }
  }
  function zoom(factor: number, p: Point = view) {
    const z = Math.min(3, Math.max(Math.min(fit.zoom, 0.15), view.zoom * factor))
    const ratio = view.zoom / z
    w.camera({ x: p.x + (view.x - p.x) * ratio, y: p.y + (view.y - p.y) * ratio, zoom: z })
  }
  function down(e: PointerEvent) {
    if (e.button || !e.isPrimary || gesture) return
    const id = (e.target as Element).closest('[data-node]')?.getAttribute('data-node')
    const scene = id && !w.playing ? findScene(w.story, id) : undefined
    svg.setPointerCapture(e.pointerId)
    gesture = { scene, pointer: e.pointerId, start: { x: e.clientX, y: e.clientY }, view }
    held = view
  }
  function move(e: PointerEvent) {
    if (!gesture || e.pointerId !== gesture.pointer) return
    const { start, scene, view: initial } = gesture
    const dx = (e.clientX - start.x) / initial.zoom,
      dy = (e.clientY - start.y) / initial.zoom
    if (Math.hypot(dx, dy) * initial.zoom < 4 && !drag && !moving) return
    if (scene && linking === null) drag = { id: scene.id, x: scene.x + dx, y: scene.y + dy }
    else moving = { ...initial, x: initial.x - dx, y: initial.y - dy }
  }
  function choose(id: string) {
    if (w.playing) return
    if (linking === '') linking = id
    else if (linking) {
      connect(linking, id)
      linking = null
    } else if (!full) select(id)
    else w.select(id)
  }
  function up(e: PointerEvent) {
    if (!gesture || e.pointerId !== gesture.pointer) return
    if (drag) {
      w.camera(gesture.view)
      w.move(drag.id, drag)
    } else if (moving) w.camera(moving)
    else if (gesture.scene) choose(gesture.scene.id)
    gesture = moving = held = drag = undefined
  }
  function key(e: KeyboardEvent, s: Scene) {
    if (w.playing) return
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      choose(s.id)
      return
    }
    const step = e.shiftKey ? 40 : 10
    if (e.key.startsWith('Arrow')) {
      e.preventDefault()
      w.camera(view)
      w.move(
        s.id,
        {
          x: s.x + (e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0),
          y: s.y + (e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0),
        },
        'move-' + s.id
      )
    }
  }
</script>

<section class="map" aria-label="Story map" bind:clientWidth={W} bind:clientHeight={H}>
  <div class="map-top tools">
    {#if !w.playing}
      <button
        onclick={() => {
          cancel()
          w.layout()
        }}
        title="Arrange scenes automatically"
        aria-label="Auto layout"
      >
        <Workflow /><span>Auto layout</span>
      </button>
      <i class="divider"></i>
      <button
        aria-pressed={linking !== null}
        aria-label="Connect scenes"
        title="Connect scenes"
        onclick={() => (linking = linking === null ? '' : null)}
      >
        <Spline /><span>Connect</span>
      </button>
      <i class="divider"></i>
    {/if}
    <button
      aria-label="Show all action labels"
      title="Show all action labels"
      aria-pressed={labels}
      onclick={() => (labels = !labels)}
    >
      <Tags />
    </button>
  </div>
  {#if !w.playing}
    <button
      class="tools map-add"
      title="Add scene to map"
      aria-label="Add scene to map"
      onclick={() => create({ x: view.x, y: view.y })}
    >
      <Plus /><span>Scene</span>
    </button>
  {/if}
  {#if linking !== null}
    <button class="map-tip" onclick={cancel}>
      {linking ? 'Choose where the action leads' : 'Choose the scene to start from'}<X size={15} />
    </button>
  {/if}
  {#if error}<button class="map-tip bad" onclick={() => (error = '')}>{error}<X /></button>{/if}
  <svg
    class={['canvas', { dragging: drag || moving, linking: linking !== null }]}
    bind:this={svg}
    role="group"
    aria-label="Scenes and actions"
    font-family="DM Sans, sans-serif"
    onpointerdown={down}
    onpointermove={move}
    onpointerup={up}
    onpointercancel={cancel}
    onwheel={(e) => {
      if (!gesture) zoom(Math.exp(-e.deltaY * 0.002), local(e))
    }}
    ondblclick={(e) => {
      if (!w.playing && !(e.target as Element).closest('[data-node]')) create(local(e))
    }}
  >
    <defs>
      {#each Object.entries(colors) as [key, color]}
        <marker
          id={key}
          viewBox="0 0 10 10"
          refX="8"
          refY="5"
          markerWidth="10"
          markerHeight="10"
          markerUnits="userSpaceOnUse"
          orient="auto-start-reverse"
        >
          <path d="M0 0 10 5 0 10 2 5Z" fill={color} />
        </marker>
      {/each}
    </defs>
    <g data-camera transform={camera}>
      {#each edges as edge (edge.action.id)}
        {const shade = $derived(tone(edge))}
        <g
          data-link={edge.action.id}
          data-source={edge.source.id}
          data-target={edge.action.to}
          role="img"
          aria-label={edge.action.label}
          onpointerenter={() => (hover = edge.action.id)}
          onpointerleave={() => (hover = '')}
        >
          <title>
            {nameOf(edge.source)} → {edge.action.label || 'Unnamed'} → {edge.target
              ? nameOf(edge.target)
              : 'Missing destination'}
          </title>
          <path d={edge.path} fill="none" stroke="transparent" stroke-width="14" />
          <path
            d={edge.path}
            fill="none"
            stroke={colors[shade]}
            stroke-width={shade === 'plain' ? 1.8 : 2.7}
            stroke-dasharray={shade === 'invalid' ? '5 4' : undefined}
            marker-end={'url(#' + shade + ')'}
          />
        </g>
      {/each}
      {#each edges as edge (edge.action.id)}
        {const shade = $derived(tone(edge))}
        {#if edge.leader}
          <g data-edge-label pointer-events="none" display={visible(edge) ? undefined : 'none'}>
            <line
              x1={edge.leader.x}
              y1={edge.leader.y}
              x2={edge.box.x}
              y2={edge.box.y}
              stroke={colors[shade]}
              stroke-dasharray="3 2"
            />
            <circle cx={edge.leader.x} cy={edge.leader.y} r="2.8" fill={colors[shade]} />
          </g>
        {/if}
      {/each}
      {#each edges as edge (edge.action.id)}
        {const shade = $derived(tone(edge))}
        {const b = $derived(edge.box)}
        <g
          data-edge-label
          transform={translate(b.x, b.y)}
          pointer-events="none"
          display={visible(edge) ? undefined : 'none'}
        >
          <rect
            x={-b.width / 2}
            y="-12"
            width={b.width}
            height="24"
            rx="6"
            fill="white"
            stroke={shade === 'plain' ? '#d3d8e6' : colors[shade]}
            stroke-opacity=".55"
          />
          <text
            text-anchor="middle"
            y="4.3"
            font-size="12.5"
            textLength={displayWidth(edge.label) > 26 ? b.width - 12 : undefined}
            lengthAdjust="spacingAndGlyphs"
            font-weight="570"
            fill={shade === 'plain' ? '#47536c' : shade === 'selected' ? '#5237b5' : colors[shade]}
          >
            {edge.label}
          </text>
        </g>
      {/each}
      {#each scenes as s (s.id)}
        {const start = $derived(s.id === w.story.start)}
        {const end = $derived(!s.actions.length)}
        {const active = $derived(s.id === current || s.id === linking)}
        {const ink = $derived(start ? '#0d896b' : end ? '#c56531' : active ? '#6244d5' : '#68728b')}
        {const label = $derived(nameOf(s))}
        <g
          role="button"
          aria-label={'Map scene ' + label}
          tabindex={w.playing ? -1 : 0}
          aria-pressed={active}
          data-node={s.id}
          transform={translate(s.x, s.y)}
          onkeydown={(e) => key(e, s)}
          onblur={() => w.endTyping()}
        >
          <title>{label}{start ? ' · Start' : ''}{end ? ' · End' : ''} — {s.summary}</title>
          {#if active}
            <rect x="-79" y="-31" width="158" height="62" rx="15" fill="#e2dbfc" />
          {/if}
          <rect
            class="node-bg"
            x="-74"
            y="-26"
            {width}
            {height}
            rx="11"
            stroke={active
              ? '#694ada'
              : passed.has(s.id)
                ? '#1e9d82'
                : start
                  ? '#6cbfaa'
                  : end
                    ? '#e5ac8e'
                    : '#bcc3d4'}
            stroke-width={active ? 2.6 : 1.5}
            fill={active ? '#f5f2ff' : '#fff'}
          />
          <g transform="translate(-59 -13)">
            <rect
              width="26"
              height="26"
              rx="7"
              fill={start ? '#daf5eb' : end ? '#ffebdf' : active ? '#e5dffd' : '#f0f2f7'}
            />
            {#if start}
              <path d="M7.5 21V5" stroke={ink} stroke-width="1.8" /><path
                d="M8 6q3-2 6 0t5 0v9q-2 2-5 0t-6 0Z"
                fill={ink}
              />
            {:else if end}
              <circle cx="13" cy="13" r="7.5" fill="none" stroke={ink} stroke-width="1.7" /><rect
                x="10"
                y="10"
                width="6"
                height="6"
                rx="1"
                fill={ink}
              />
            {:else}
              <path
                d="M7 6q0-1 1-1h7l4 4v11q0 1-1 1H8q-1 0-1-1ZM14 5v5h5m-9 4h6m-6 3.5h4"
                fill="none"
                stroke={ink}
                stroke-width="1.55"
                stroke-linejoin="round"
                stroke-linecap="round"
              />
            {/if}
          </g>
          <text
            x="-23"
            y="5.6"
            font-weight="670"
            font-size={label.length > 9 ? 13 : 16.5}
            textLength={displayWidth(label) > 10 ? 84 : undefined}
            lengthAdjust="spacingAndGlyphs"
            fill={active ? '#5233ba' : '#252c43'}
          >
            {shorten(label, 11)}
          </text>
        </g>
      {/each}
    </g>
  </svg>
  <div class="tools zoom">
    <button aria-label="Zoom out" title="Zoom out" onclick={() => zoom(0.82)}><Minus /></button>
    <button class="percent" title="Actual size" onclick={() => zoom(1 / view.zoom)}>
      {Math.round(view.zoom * 100)}%
    </button>
    <button aria-label="Zoom in" title="Zoom in" onclick={() => zoom(1 / 0.82)}><Plus /></button>
    <i class="divider"></i>
    <button aria-label="Fit map" title="Fit map" onclick={() => w.camera(null)}><Scan /></button>
  </div>
  <div class="tools map-bottom">
    <button
      aria-label="Save map as PNG"
      title="Save map as PNG"
      onclick={() => snapshot().catch(() => (error = 'Could not save image'))}
    >
      <Camera />
    </button>
    {#if !w.playing}
      <i class="divider"></i>
      <button
        aria-label={full ? 'Restore panels' : 'Expand map'}
        title={full ? 'Restore panels' : 'Expand map'}
        onclick={() => (full = !full)}
      >
        {#if full}<Minimize />{:else}<Maximize />{/if}
      </button>
    {/if}
  </div>
</section>
