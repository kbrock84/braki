import test from 'node:test'
import assert from 'node:assert/strict'
import { diagrams, matches } from '../src/features/palette/results.ts'
import { commands } from '../src/features/palette/commands.ts'

test('identical diagram titles can be opened by path or storage location', () => {
  let opened
  const file = name => ({ title: 'Overview', name, open: () => { opened = name } })
  const items = diagrams([file('overview.braki')], [file('api/overview.braki'), file('app/overview.braki')], 'project')
  assert.equal(matches(items, 'overview').length, 3)
  matches(items, '  OVERVIEW   api/  ')[0].choose()
  assert.equal(opened, 'api/overview.braki')
  assert.equal(matches(items, 'Browser overview')[0].path, 'overview.braki')
  assert.equal(matches(items, 'missing').length, 0)
})

test('actions match names and aliases and only offer applicable operations', () => {
  let action
  const items = commands({ valid: true, disk: true, connected: true, rescan: true }, name => { action = name })
  matches(items, 'rescan')[0].choose()
  assert.equal(action, 'rescan')
  assert.equal(matches(items, 'delete').length, 0)
  assert.equal(matches(items, 'undo').length, 0)
  matches(items, 'code')[0].choose()
  assert.equal(action, 'code')
  matches(items, 'node insert')[0].choose()
  assert.equal(action, 'browse')
  matches(items, 'run')[0].choose()
  assert.equal(action, 'run')
})
