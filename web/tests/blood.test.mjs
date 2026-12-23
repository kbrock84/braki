import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { createRenderer } from '../src/renderer.js'

const binary = await readFile(new URL('../.generated/blood-ui.wasm', import.meta.url))
const { instance } = await WebAssembly.instantiate(binary)
const render = createRenderer(instance)

test('a project with many diagrams keeps file names as text when the view grows', () => {
  const local = Array.from({ length: 120 }, (_, index) => ({
    index, name: 'draft-' + index + '.braki', title: 'Diagram ' + index, current: false, children: [],
  }))
  local.at(-1).title = 'Café & <test> 🧪'
  const html = render('workspace', { view: 'tree', local })
  assert.match(html, /Café &amp; &lt;test&gt; 🧪/)
  assert.doesNotMatch(html, /<test>/)
})

test('a disk file omits the copy and delete commands for browser drafts', () => {
  const menu = disk => render('menu', { view: 'file', connected: true, disk })
  assert.match(menu(false), /Delete draft/)
  assert.match(menu(false), /Save copy to CLI/)
  assert.doesNotMatch(menu(true), /Delete draft|Save copy to CLI/)
})
