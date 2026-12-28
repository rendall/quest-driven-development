import { readFileSync } from 'node:fs'
import { createMachine, createActor } from 'xstate'

const [, , file, ...choices] = process.argv
const config = JSON.parse(readFileSync(file, 'utf8'))
const actor = createActor(createMachine(config)).start()

function current() {
  const { name, description, actions } = config.states[actor.getSnapshot().value].meta
  console.log(name, description)
  for (const [i, a] of actions.entries()) console.log(i + 1, a.label, a.event)
  return actions
}

let actions = current()
for (const choice of choices) {
  const action = actions[Number(choice) - 1]
  if (!action) throw Error('Unavailable choice ' + choice)
  actor.send({ type: action.event })
  actions = current()
}
console.log(actor.getSnapshot().status)
actor.stop()
