import test from 'node:test'
import assert from 'node:assert/strict'
import { createMachine, createActor } from 'xstate'
import sample from '../docs/assets/that-thing-quest.json' with { type: 'json' }
import { check, incoming, deleteScene } from '../src/editor/model.ts'
import { readProject, backup, legacy, machine } from '../src/editor/files.ts'

test('legacy round-trip preserves omitted and empty arrays and all text and IDs', () => {
  for (const file of [
    sample,
    {
      ...sample,
      states: [
        ...sample.states,
        {
          id: 'toString',
          name: '__proto__',
          summary: '🎭',
          description: '<b>never markup</b>',
          transitions: [],
        },
      ],
    },
  ]) {
    const p = readProject(file)
    assert.deepEqual(legacy(readProject(backup(p)).story), file)
    assert.deepEqual(legacy(p.story), file)
  }
})

test('links follow identities through rename, change of start and deletion', () => {
  const { story } = readProject(sample)
  const target = story.scenes.find((s) => s.name === 'searched')!
  target.name = 'looked'
  assert.deepEqual(
    incoming(story, target.id).map((i) => i.source.name),
    ['started', 'read', 'looked', 'lost']
  )
  assert.equal(
    legacy(story)
      .states.flatMap((s) => s.transitions ?? [])
      .filter((a) => a[1] === 'looked').length,
    4
  )
  story.start = target.id
  assert.equal(legacy(story).states[0].name, 'looked')
  deleteScene(story, target.id)
  assert.equal(story.start, sample.states[0].id)
  assert.equal(incoming(story, target.id).length, 0)
})

test('forward and reverse reachability account for missing links, self-loops and exits', () => {
  const { story } = readProject(sample)
  const { reachable, issues, endings, actions } = check(story)
  assert.equal(reachable.size, 10)
  assert.equal(actions, 22)
  assert.deepEqual(
    endings.map((s) => s.name),
    ['ended', 'gave-up']
  )
  assert.deepEqual(issues, [])
  const s = story.scenes[0]
  s.actions[0].to = null
  s.actions[1].to = s.id
  assert.deepEqual(
    check(story)
      .issues.filter((i) => i.scene === s.id)
      .map((i) => i.kind),
    ['target', 'trapped']
  )
  assert.ok(!check(story).endings.includes(s))
  assert.throws(() => machine(story))
  s.actions[0].to = endings[1].id
  assert.equal(check(story).issues.filter((i) => i.kind === 'trapped').length, 0)
  assert.equal(check(story).issues.filter((i) => i.kind === 'unreachable').length, 8)
})

test('ambiguous legacy names stay unresolved until a writer chooses a destination', () => {
  const file = structuredClone(sample)
  file.states[2].name = 'read'
  const { story } = readProject(file)
  assert.equal(story.scenes[0].actions[0].to, null)
  assert.deepEqual(legacy(story), file)
  assert.equal(check(story).issues.filter((i) => i.kind === 'duplicate').length, 2)
  story.scenes[2].name = ' '
  assert.ok(check(story).issues.some((i) => i.kind === 'name'))
})

test('malformed files and dangling native references are rejected', () => {
  for (const bad of [
    null,
    {},
    { ...sample, states: [] },
    { ...sample, states: [sample.states[0], sample.states[0]] },
    { ...sample, states: [{ ...sample.states[0], transitions: [[1, 'read']] }] },
  ])
    assert.throws(() => readProject(bad))
  const file = backup(readProject(sample))
  file.story.scenes[0].actions[0].to = 'gone'
  assert.throws(() => readProject(file))
})

test('XState accepts punctuation and keeps both choices with the same label', () => {
  const { story } = readProject(sample)
  story.scenes[1].name = 'A.#雪'
  story.scenes[0].actions.forEach((a) => (a.label = 'Ø?'))
  const config = machine(story)
  const choices = config.states[config.initial].meta.actions
  assert.notEqual(choices[0].event, choices[1].event)
  for (const a of choices) {
    const actor = createActor(createMachine(config)).start()
    actor.send({ type: a.event })
    assert.equal(actor.getSnapshot().value, a.target)
    actor.stop()
  }
})

test('parallel and reciprocal paths remain distinct alongside multiple self-loops', async () => {
  const { routes } = await import('../src/editor/routes.ts')
  const { story } = readProject({
    title: 'paths',
    description: '',
    states: [
      {
        id: '1',
        name: 'a',
        summary: '',
        description: '',
        transitions: [
          ['Try', 'a'],
          ['Try', 'a'],
          ['Go', 'b'],
          ['Go', 'b'],
        ],
      },
      {
        id: '2',
        name: 'b',
        summary: '',
        description: '',
        transitions: [
          ['Back', 'a'],
          ['Back', 'a'],
        ],
      },
    ],
  })
  const paths = routes(story.scenes)
  assert.equal(new Set(paths.map((p) => p.path)).size, 6)
  assert.equal(new Set(paths.map((p) => p.action.id)).size, 6)
})
