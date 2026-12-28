import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync, mkdtempSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { createActor, createMachine } from 'xstate'
import { serve, launch, inspect, options } from './browser.mjs'

// This suite uses the published data and the finished UI/files only.
const sample = JSON.parse(readFileSync('docs/assets/that-thing-quest.json'))
const states = new Map(sample.states.map((s) => [s.name, s]))
const paths = new Map([[sample.states[0].name, []]])
const expected = []
for (const [source, path] of paths) {
  for (const [i, [label, dest]] of (states.get(source).transitions ?? []).entries()) {
    expected.push([source, label, dest])
    if (!paths.has(dest)) paths.set(dest, [...path, i])
  }
}
const long = [
  'search for the thing',
  'continue search',
  'continue search',
  'find the thing',
  'lose the thing',
  'search again',
  'find the thing',
  'keep the thing',
  'end',
]
const short = ['read about thing', 'give up']
const cycle = [
  'search for the thing',
  'find the thing',
  'sell the thing',
  'buy the thing back',
  'sell the thing yet again',
]
const output = 'test-results'
mkdirSync(output, { recursive: true })

function verifyMachine(config) {
  const machine = createMachine(config)
  const actual = []
  function run(steps) {
    const actor = createActor(machine).start()
    const current = () => config.states[actor.getSnapshot().value].meta
    for (const choice of steps) {
      const actions = current().actions
      const action = typeof choice === 'number' ? actions[choice] : actions.find((a) => a.label === choice)
      actor.send({ type: action.event })
      assert.equal(actor.getSnapshot().value, action.target)
    }
    const result = { ...current(), status: actor.getSnapshot().status }
    actor.stop()
    return result
  }
  for (const [source, path] of paths) {
    const s = run(path)
    assert.equal(s.name, source)
    assert.equal(s.id, states.get(source).id)
    assert.equal(s.actions.length, states.get(source).transitions?.length ?? 0)
    for (const [i, a] of s.actions.entries()) actual.push([source, a.label, run([...path, i]).name])
  }
  assert.deepEqual(actual, expected)
  for (const [path, name] of [
    [long, 'ended'],
    [short, 'gave-up'],
  ]) {
    const s = run(path)
    assert.equal(s.name, name)
    assert.equal(s.status, 'done')
  }
  assert.equal(run(cycle).name, 'sold')
}

const button = (p, name) => p.getByRole('button', { name, exact: typeof name === 'string' })
const click = (p, name) => button(p, name).click()
const sceneName = (p) => p.locator('#scene-name').inputValue()
const choose = (p, label) => p.locator('.choice').filter({ hasText: label }).click()
const current = (p) => p.locator('.reading h1').innerText()
async function shot(p, name) {
  await p.mouse.move(0, 0)
  await p.evaluate(() => document.fonts.ready)
  if (name.startsWith('phone')) await p.waitForTimeout(350) // let the touch highlight fade
  await p.screenshot({ path: join(output, name + '.png'), animations: 'disabled' })
}
async function download(p, choice, filename) {
  await click(p, 'Export')
  const done = p.waitForEvent('download')
  await click(p, choice)
  const file = await done
  await file.saveAs(join(output, filename))
  return readFileSync(join(output, filename))
}
const json = async (p, choice, name) => JSON.parse(await download(p, choice, name))
async function play(p, steps) {
  let name = await current(p)
  for (const label of steps) {
    const pair = states.get(name).transitions.find((a) => a[0] === label)
    await choose(p, label)
    name = pair[1]
    assert.equal(await current(p), name)
  }
  return name
}

async function verifyOldEditor(browser, file, expected) {
  const legacy = await serve('docs')
  const p = await browser.newPage({ serviceWorkers: 'block' })
  try {
    await p.route('**/*', (route) =>
      route
        .request()
        .url()
        .startsWith(new URL(legacy.url).origin + '/')
        ? route.continue()
        : route.abort()
    )
    await p.goto(legacy.url)
    await p.locator('input[type=file]').setInputFiles(file)
    await p.locator('.state').nth(9).waitFor()
    const values = await p.locator('.state').evaluateAll((cards) =>
      cards.map((c) => ({
        name: c.querySelector('input').value,
        actions: [...c.querySelectorAll('tr')]
          .filter((row) => row.querySelector('input'))
          .map((row) => [...row.querySelectorAll('input')].map((input) => input.value)),
      }))
    )
    assert.deepEqual(
      values,
      expected.states.map((s) => ({ name: s.name, actions: s.transitions ?? [] }))
    )
    await click(p, 'center')
    await p
      .locator('.state')
      .nth(2)
      .evaluate((s) => s.scrollIntoView({ block: 'center' }))
    await p.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    )
    await shot(p, 'original-import')
  } finally {
    await p.close()
    await legacy.close()
  }
}

test('published example, all relationships, legacy compatibility, actor replay and both endings', async (t) => {
  const server = await serve()
  t.after(() => server.close())
  const browser = await launch()
  t.after(() => browser.close())
  const errors = []
  const p = inspect(await browser.newPage({ viewport: { width: 1440, height: 900 } }), errors)
  await p.goto(server.url)
  await p.getByText('Offline ready', { exact: true }).waitFor()
  assert.equal(paths.size, 10)
  assert.equal(expected.length, 22)
  assert.deepEqual(
    [...states.values()].filter((s) => !s.transitions?.length).map((s) => s.name),
    ['ended', 'gave-up']
  )
  assert.equal(await p.locator('[data-node]').count(), 10)
  assert.equal(await p.locator('[data-link]').count(), 22)
  const actual = []
  const byId = new Map(sample.states.map((s) => [s.id, s.name]))
  const graph = await p
    .locator('[data-link]')
    .evaluateAll((edges) =>
      edges.map((e) => [e.dataset.source, e.getAttribute('aria-label'), e.dataset.target])
    )
  assert.deepEqual(
    graph.map(([from, label, to]) => [byId.get(from), label, byId.get(to)]).sort(),
    [...expected].sort()
  )
  for (const name of paths.keys()) {
    await click(p, 'Map scene ' + name)
    assert.equal(await sceneName(p), name)
    assert.equal(await p.locator('.scene-row[aria-current=true] .truncate').innerText(), name)
    const pairs = await p
      .locator('.action-card')
      .evaluateAll((cards) =>
        cards.map((c) => [c.querySelector('input').value, c.querySelector('.target span').textContent])
      )
    actual.push(...pairs.map((pair) => [name, ...pair]))
  }
  assert.deepEqual(actual, expected)
  const original = await json(p, /Legacy JSON/, 'original.json')
  assert.deepEqual(original, sample)
  const config = await json(p, /XState v5/, 'sample.xstate.json')
  verifyMachine(config)

  const search = p.getByLabel('Search scenes')
  await search.fill('SEAR')
  assert.equal(await p.locator('.scene-row').count(), 1)
  await p.locator('.scene-row').click()
  await search.fill('')
  await search.blur()
  await shot(p, 'editing')
  assert.equal(await p.locator('.incoming button').count(), 4)
  const name = p.locator('#scene-name')
  await name.fill('looked')
  await click(p, 'Undo')
  assert.equal(await sceneName(p), 'searched')
  await click(p, 'Redo')
  assert.equal(await sceneName(p), 'looked')
  const renamed = await json(p, /Legacy JSON/, 'renamed.json')
  const expectedRename = structuredClone(sample)
  for (const s of expectedRename.states) {
    if (s.name === 'searched') s.name = 'looked'
    for (const a of s.transitions ?? []) if (a[1] === 'searched') a[1] = 'looked'
  }
  assert.deepEqual(renamed, expectedRename)
  assert.deepEqual(
    renamed.states.filter((s) => s.transitions?.some((a) => a[1] === 'looked')).map((s) => s.name),
    ['started', 'read', 'looked', 'lost']
  )
  await verifyOldEditor(browser, join(output, 'renamed.json'), expectedRename)

  await click(p, 'Playtest')
  for (const label of long) await choose(p, label)
  assert.equal(await current(p), 'ended')
  assert.deepEqual(
    await p
      .locator('.path li div:last-child')
      .evaluateAll((rows) => rows.map((row) => row.lastChild.textContent.trim())),
    ['started', 'looked', 'looked', 'looked', 'found', 'lost', 'looked', 'found', 'kept', 'ended']
  )
  await click(p, 'Step back')
  assert.equal(await current(p), 'kept')
  await click(p, 'Restart')
  assert.equal(await play(p, short), 'gave-up')
  await click(p, 'Edit scene')
  assert.equal(await sceneName(p), 'gave-up')
  await click(p, 'Undo')
  assert.equal(await sceneName(p), 'searched')
  await click(p, 'Playtest')
  await play(p, long.slice(0, 4))
  await shot(p, 'playtesting')
  await play(p, long.slice(4))
  await click(p, 'Restart')
  assert.equal(await play(p, cycle), 'sold')
  await click(p, 'Step back')
  assert.equal(await play(p, ['end']), 'ended')
  assert.deepEqual(errors, [])
})

test('online navigation refreshes the offline page without losing a saved story', async (t) => {
  const html = readFileSync('dist/tools/index.html', 'utf8')
  // Simulate a host adding and then removing a badge without changing the app build.
  let body = html.replace('</body>', '<aside id="badge">Hosted here</aside></body>')
  let status = 200
  const requests = []
  const server = await serve('dist', (req, res) => {
    requests.push(req.url)
    res.writeHead(status, { 'Content-Type': 'text/html', 'Cache-Control': 'max-age=3600' })
    res.end(body)
  })
  t.after(() => server.close())
  const dir = mkdtempSync(join(output, 'profile-'))
  let context = await chromium.launchPersistentContext(dir, options)
  t.after(() => context.close())
  let page = context.pages()[0]
  const directory = new URL('./', server.url).href
  async function visit(url, badges = 0) {
    const response = await page.goto(url)
    assert.equal(response.status(), 200)
    await page.getByText('Offline ready', { exact: true }).waitFor()
    assert.equal(await page.locator('#badge').count(), badges)
  }

  await visit(directory, 1)
  await page.locator('#scene-name').fill('Before the storm')
  body = html
  requests.length = 0
  await visit(server.url)
  await visit(directory + '?reopen')
  assert.deepEqual(requests, [new URL(server.url).pathname, new URL(directory).pathname + '?reopen'])

  status = 503
  body = 'Temporarily unavailable'
  await visit(server.url)

  // The next build's HTML should not replace the only copy that works offline.
  status = 200
  body = html.replace(/index-[\w-]+\.js/, 'index-next.js')
  await page.goto(server.url)
  assert.equal(await page.locator('script[src$="index-next.js"]').count(), 1)
  await context.close()
  await server.close()
  context = await chromium.launchPersistentContext(dir, { ...options, offline: true })
  page = context.pages()[0]
  await visit(directory)
  assert.equal(await sceneName(page), 'Before the storm')
})

test('persistent Chromium relaunch after server shutdown, offline edit, play, export and import', async (t) => {
  const dir = mkdtempSync(join(output, 'profile-'))
  const server = await serve()
  const profile = (offline = false) => chromium.launchPersistentContext(dir, { ...options, offline })
  let context = await profile()
  const errors = []
  t.after(async () => {
    await context.close()
    await server.close()
  })
  let p = inspect(context.pages()[0], errors)
  await p.goto(server.url)
  await p.getByText('Offline ready', { exact: true }).waitFor()
  await click(p, 'Map scene searched')
  await p.locator('#scene-name').fill('looked')
  await p.locator('#summary').fill('Offline test — 雪')
  await click(p, 'Zoom in')
  const camera = await p.locator('[data-camera]').getAttribute('transform')
  await context.close()
  await server.close()
  context = await profile(true)
  p = inspect(context.pages()[0], errors)
  const response = await p.goto(server.url)
  assert.ok(response.fromServiceWorker())
  assert.equal(await p.evaluate(() => navigator.onLine), false)
  await p.getByText('Offline ready', { exact: true }).waitFor()
  assert.equal(await sceneName(p), 'looked')
  assert.equal(await p.locator('#summary').inputValue(), 'Offline test — 雪')
  assert.equal(await p.locator('[data-camera]').getAttribute('transform'), camera)
  await p.locator('#prose').fill('Written off the network.')
  await click(p, 'Playtest')
  await choose(p, 'search for the thing')
  assert.equal(await current(p), 'looked')
  assert.equal(await p.locator('.reading .text').innerText(), 'Written off the network.')
  await click(p, 'Edit scene')
  const copy = await json(p, /Full backup/, 'offline.backup.json')
  assert.equal(copy.story.scenes[2].description, 'Written off the network.')
  await click(p, 'Import')
  await p.locator('input[type=file]').setInputFiles(join(output, 'offline.backup.json'))
  await p.locator('dialog').waitFor({ state: 'hidden' })
  assert.equal(await sceneName(p), 'looked')
  await p.locator('#scene-name').fill('other project')
  await click(p, 'Projects')
  assert.equal(await p.locator('.project').count(), 2)
  await p.locator('.project:enabled').click()
  assert.equal(await sceneName(p), 'looked')
  assert.deepEqual(errors, [])
})

async function editor(t, options = {}) {
  const server = await serve()
  t.after(() => server.close())
  const b = await launch()
  const errors = []
  t.after(async () => {
    await b.close()
    assert.deepEqual(errors, [])
  })
  const context = await b.newContext(options)
  const p = inspect(await context.newPage(), errors)
  await p.goto(server.url)
  await p.locator('#scene-name').waitFor()
  return p
}
async function createQuest(p, title) {
  await click(p, 'Projects')
  await click(p, 'New quest')
  await p.getByLabel('Quest title').fill(title)
  await click(p, 'Create quest')
}
async function importJSON(p, data) {
  await p.getByLabel('Import JSON').setInputFiles({
    name: 'draft.json',
    mimeType: 'application/json',
    buffer: Buffer.from(typeof data === 'string' ? data : JSON.stringify(data)),
  })
}
async function connect(p, from, to, label) {
  await click(p, 'Connect scenes')
  await click(p, 'Map scene ' + from)
  await click(p, 'Map scene ' + to)
  await p.locator('.action-card input').last().fill(label)
}
async function pick(p, i, needle) {
  await click(p, new RegExp('^Destination ' + i + ' · '))
  await p.getByLabel('Find a scene').fill(needle)
  await p.locator('dialog .option').first().click()
}

test('write a second quest, connect, edit, reorder, change start, delete and undo', async (t) => {
  const p = await editor(t)
  const title = 'Harbor — 霧、港'
  await createQuest(p, title)
  assert.equal(await sceneName(p), 'started')
  assert.equal(await p.locator('[data-node]').count(), 1)
  await click(p, 'Quest details')
  await p.getByLabel('Quest description').fill('A bell rings under the sea.')
  await click(p, 'Done')
  const name = p.locator('#scene-name')
  await name.fill('Pier. #1')
  await p.locator('#summary').fill('Tide turning')
  const width = (await p.locator('#prose').boundingBox()).width
  await click(p, 'Widen editor')
  assert.ok((await p.locator('#prose').boundingBox()).width > width)
  await p.locator('#prose').fill('You hear a bell beneath the keel.\n“Ready?”')
  await click(p, 'Restore editor')
  await click(p, 'Add scene to map')
  await name.fill('Bell?')
  await click(p, 'Add scene')
  await name.fill('Dawn!')
  await click(p, 'Auto layout')
  await connect(p, 'Pier. #1', 'Bell?', 'Dive…')
  await connect(p, 'Pier. #1', 'Dawn!', 'Wait')
  await click(p, 'Action 2 options')
  await click(p, 'Move up')
  assert.deepEqual(await p.locator('.action-card input').evaluateAll((nodes) => nodes.map((n) => n.value)), [
    'Wait',
    'Dive…',
  ])
  await click(p, 'Action 1 options')
  await click(p, 'Move down')
  await p.getByLabel('Action 2', { exact: true }).fill('Dive…')
  await connect(p, 'Bell?', 'Dawn!', 'Surface')
  await click(p, 'Story checks')
  await p.getByText('No issues found').waitFor()
  await click(p, 'Close')
  const config = await json(p, /XState v5/, 'harbor.xstate.json')
  const acts = config.states[config.initial].meta.actions
  assert.deepEqual(
    acts.map((a) => a.label),
    ['Dive…', 'Dive…']
  )
  assert.notEqual(acts[0].event, acts[1].event)
  for (const a of acts) {
    const actor = createActor(createMachine(config)).start()
    actor.send({ type: a.event })
    assert.equal(actor.getSnapshot().value, a.target)
    actor.stop()
  }
  await click(p, 'Add action')
  await p.getByLabel('Action 2', { exact: true }).fill('Hold your breath')
  await pick(p, 2, 'Bell')
  await click(p, 'Action 2 options')
  await click(p, 'Remove action')
  await click(p, 'Scene options')
  await click(p, 'Set as start')
  const legacy = await json(p, /Legacy JSON/, 'changed-start.json')
  assert.equal(legacy.states[0].name, 'Bell?')
  assert.equal(legacy.title, title)
  assert.equal(legacy.description, 'A bell rings under the sea.')
  assert.deepEqual(legacy.states[1].transitions, [
    ['Dive…', 'Bell?'],
    ['Dive…', 'Dawn!'],
  ])
  await click(p, 'Scene options')
  await click(p, 'Delete scene')
  assert.match(await p.locator('dialog').innerText(), /Pier. #1 → Dive…/)
  await click(p, 'Delete scene')
  assert.equal(await p.locator('[data-link]').count(), 1)
  await click(p, 'Undo')
  assert.deepEqual(await json(p, /Legacy JSON/, 'restored.json'), legacy)
  await click(p, 'Redo')
  assert.equal(await p.locator('[data-node]').count(), 2)
  await click(p, 'Undo')
  await click(p, 'Undo')
  const harbor = await json(p, /Legacy JSON/, 'harbor.json')
  assert.equal(harbor.states[0].name, 'Pier. #1')
  await click(p, 'Playtest')
  assert.equal(await current(p), 'Pier. #1')
  await p.locator('.choice').nth(1).click()
  assert.equal(await current(p), 'Dawn!')
})

test('invalid imports are isolated, broken paths stay visible, diagnostics navigate and clear after repair', async (t) => {
  const p = await editor(t)
  const draft = {
    title: 'Broken & unfinished',
    description: '',
    states: [
      {
        id: '__proto__',
        name: 'Gate',
        summary: '',
        description: '<img src=x onerror=alert(1)>',
        transitions: [
          ['Try', 'Fog'],
          ['Broken', 'Unknown'],
        ],
      },
      { id: '2', name: 'Fog', summary: '', description: '', transitions: [['Return', 'Gate']] },
      { id: '3', name: 'Exit', summary: '', description: '' },
    ],
  }
  const saved = () => p.evaluate(() => localStorage.getItem('questline.library.v1'))
  const before = await saved()
  await click(p, 'Import')
  for (const data of [
    '{',
    { states: [] },
    { ...draft, states: [{ ...draft.states[0], transitions: [['a', null]] }] },
  ]) {
    await importJSON(p, data)
    await p.locator('dialog [role=alert]').waitFor()
    assert.equal(await saved(), before)
  }
  await importJSON(p, draft)
  await p.locator('dialog').waitFor({ state: 'hidden' })
  assert.equal(await p.locator('[data-link]').count(), 3)
  await click(p, 'Playtest')
  assert.equal(await p.locator('.choice:disabled').count(), 1)
  assert.equal(await p.locator('.ending,img').count(), 0)
  assert.equal(await p.locator('.reading .text').innerText(), draft.states[0].description)
  await click(p, 'Exit playtest')
  assert.deepEqual(await json(p, /Legacy JSON/, 'draft.json'), draft)
  await click(p, 'Export')
  assert.ok(await button(p, /XState v5/).isDisabled())
  await click(p, 'Close')
  await click(p, 'Story checks')
  assert.equal(await p.locator('dialog .option').count(), 4)
  assert.equal(await p.locator('dialog .option').filter({ hasText: 'No path to an ending' }).count(), 2)
  await p.locator('dialog .option').filter({ hasText: 'Unreachable' }).click()
  assert.equal(await sceneName(p), 'Exit')
  await click(p, 'Story checks')
  await p.locator('dialog .option').filter({ hasText: 'Unknown' }).click()
  assert.equal(await sceneName(p), 'Gate')
  await p.locator('.target:focus').waitFor()
  await pick(p, 2, 'xit')
  await click(p, 'Story checks')
  await p.getByText('No issues found').waitFor()
  await click(p, 'Close')
  await p.locator('#scene-name').fill('Fog')
  await click(p, 'Story checks')
  assert.equal(await p.locator('dialog .option').filter({ hasText: 'unique' }).count(), 2)
  await click(p, 'Close')
  await p.locator('#scene-name').fill('')
  await p.getByText('Give this scene a name.').waitFor()
  await p.locator('#scene-name').fill('Gate')
  await click(p, 'Playtest')
  await choose(p, 'Try')
  await choose(p, 'Return')
  await choose(p, 'Broken')
  assert.equal(await current(p), 'Exit')
})

test('drag, keyboard nudge, pan, zoom, snapshot, autosave, backup restore and isolated project recovery', async (t) => {
  const p = await editor(t)
  const node = button(p, 'Map scene read')
  const pos = () => node.getAttribute('transform')
  const view = () => p.locator('[data-camera]').getAttribute('transform')
  const before = await pos()
  const move = async (x, y, dx, dy) => {
    await p.mouse.move(x, y)
    await p.mouse.down()
    await p.mouse.move(x + dx, y + dy, { steps: 5 })
    await p.mouse.up()
  }
  const rect = await node.boundingBox()
  await move(rect.x + 15, rect.y + 10, -60, 10)
  const dragged = await pos()
  assert.notEqual(dragged, before)
  await node.press('ArrowDown')
  assert.notEqual(await pos(), dragged)
  const keyboard = await pos()
  const canvas = await p.locator('.canvas').boundingBox()
  const original = await view()
  await move(canvas.x + 15, canvas.y + 140, 18, 26)
  assert.notEqual(await view(), original)
  await click(p, 'Zoom in')
  const camera = await view()
  await p.locator('#summary').pressSequentially('a story')
  assert.equal(await view(), camera)
  assert.equal(await pos(), keyboard)
  await p.reload()
  assert.equal(await pos(), keyboard)
  assert.equal(await view(), camera)
  const native = await json(p, /Full backup/, 'layout.json')
  await click(p, 'Projects')
  await click(p, 'Duplicate ' + sample.title)
  await p.locator('#scene-name').fill('A separate copy')
  await click(p, 'Auto layout')
  assert.notEqual(await view(), camera)
  await click(p, 'Projects')
  await click(p, 'Delete ' + sample.title + ' (copy)')
  await click(p, 'Move to Trash')
  await click(p, 'Close')
  assert.equal(await sceneName(p), 'read')
  assert.equal(await view(), camera)
  await click(p, 'Projects')
  await p.locator('dialog .project').filter({ hasText: 'Restore' }).click()
  assert.equal(await sceneName(p), 'A separate copy')
  await click(p, 'Import')
  await importJSON(p, native)
  await p.locator('dialog').waitFor({ state: 'hidden' })
  assert.equal(await view(), camera)
  assert.deepEqual(await json(p, /Full backup/, 'layout-again.json'), native)
  await click(p, 'Zoom in')
  await click(p, 'Zoom in')
  const png = await download(p, /Map image/, 'map.png')
  assert.equal(png.subarray(1, 4).toString(), 'PNG')
  assert.ok(png.readUInt32BE(16) > 1100 && png.readUInt32BE(20) > 1200)
  await click(p, 'Fit map')
  await click(p, 'Show all action labels')
  await shot(p, 'labels')
  await click(p, 'Expand map')
  await click(p, 'Restore panels')
})

test('failed save keeps last good bytes and allows backup and retry', async (t) => {
  const p = await editor(t)
  const previous = await p.evaluate(() => {
    window.store = Storage.prototype.setItem
    Storage.prototype.setItem = () => {
      throw new DOMException('Full', 'QuotaExceededError')
    }
    return localStorage.getItem('questline.library.v1')
  })
  await p.locator('#scene-name').fill('A change worth keeping')
  await p.locator('.alert').waitFor()
  assert.equal(await p.evaluate(() => localStorage.getItem('questline.library.v1')), previous)
  const unsaved = await json(p, /Full backup/, 'rescue.json')
  assert.equal(unsaved.story.scenes[0].name, 'A change worth keeping')
  await p.evaluate(() => {
    Storage.prototype.setItem = window.store
  })
  await click(p, 'Retry save')
  await p.reload()
  assert.equal(await sceneName(p), 'A change worth keeping')
  await p.evaluate(() => localStorage.setItem('questline.library.v1', 'damaged'))
  await p.reload()
  await p.locator('.alert').waitFor()
  await p.locator('#scene-name').fill('Untouched storage')
  assert.equal(await p.evaluate(() => localStorage.getItem('questline.library.v1')), 'damaged')
})

test('phone touch workflow, list, map, rename, undo, both endings and jump to edit', async (t) => {
  const p = await editor(t, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
  const tap = (name) => button(p, name).tap()
  await tap('Scenes')
  await p.getByLabel('Search scenes').fill('earc')
  await p.locator('.scene-row').tap()
  assert.equal(await sceneName(p), 'searched')
  await tap('Map')
  await tap('Map scene found')
  assert.equal(await sceneName(p), 'found')
  await tap('Map')
  await tap('Map scene searched')
  await p.locator('#scene-name').fill('looked')
  await tap('Undo')
  assert.equal(await sceneName(p), 'searched')
  await shot(p, 'phone-editing')
  await tap('Redo')
  await tap('Playtest')
  for (const label of long) await choose(p, label)
  assert.equal(await current(p), 'ended')
  await tap('Restart')
  await choose(p, short[0])
  await shot(p, 'phone-playtesting')
  await choose(p, short[1])
  assert.equal(await current(p), 'gave-up')
  await tap('Edit scene')
  assert.equal(await sceneName(p), 'gave-up')
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
})

test('new actions can create scenes, links can loop, old tabs cannot overwrite newer projects', async (t) => {
  const p = await editor(t)
  await createQuest(p, 'A corridor')
  await click(p, 'Add action')
  await p.getByLabel('Action 1', { exact: true }).fill('Through the window')
  await click(p, /^Destination 1 · /)
  await p.getByLabel('Find a scene').fill('Sunlight')
  await click(p, /Create and link/)
  await connect(p, 'started', 'started', 'Stay')
  await connect(p, 'started', 'Sunlight', 'Through the door')
  assert.equal(
    new Set(
      await p
        .locator('[data-link] path:first-of-type')
        .evaluateAll((nodes) => nodes.map((n) => n.getAttribute('d')))
    ).size,
    3
  )
  await click(p, 'Playtest')
  await choose(p, 'Stay')
  await choose(p, 'Through the door')
  assert.equal(await current(p), 'Sunlight')
  await click(p, 'Edit scene')
  await click(p, 'Play from here')
  assert.equal(await current(p), 'Sunlight')
  await click(p, 'Exit playtest')
  const other = await p.context().newPage()
  await other.goto(p.url())
  await other.locator('#summary').fill('Newer version')
  await p.locator('#summary').fill('Stale change')
  await p.locator('.alert').filter({ hasText: 'another tab' }).waitFor()
  await other.reload()
  assert.equal(await other.locator('#summary').inputValue(), 'Newer version')
})
