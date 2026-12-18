import test from 'node:test'
import assert from 'node:assert/strict'
import { editSource, moveHistory } from '../src/diagram/history.ts'
import { draft, receiveDisk } from '../src/storage/storage.js'

test('a typing burst and a canvas edit undo separately, then a new edit replaces redo', () => {
  const file = draft('notes.braki', '')
  editSource(file, '[A]', 'typing', 100)
  editSource(file, '[AB]', 'typing', 200)
  editSource(file, '[AB]\n[Next]')

  moveHistory(file, 'undo')
  assert.equal(file.source, '[AB]')
  moveHistory(file, 'undo')
  assert.equal(file.source, '')
  moveHistory(file, 'redo')
  assert.equal(file.source, '[AB]')
  editSource(file, '[ABC]', 'typing', 300)
  assert.equal(moveHistory(file, 'redo'), false)
  assert.equal(file.source, '[ABC]')
})

test('undo after typing over a fresh agent update restores the agent version first', () => {
  const file = draft('diagram.braki', '[Start]', 'v1', true)
  editSource(file, '[Saved]', 'typing', 100)
  receiveDisk(file, { source: '[Agent]', version: 'v2' })
  editSource(file, '[Agent edit]', 'typing', 200)
  moveHistory(file, 'undo')
  assert.equal(file.source, '[Agent]')
  moveHistory(file, 'undo')
  assert.equal(file.source, '[Saved]')
})
