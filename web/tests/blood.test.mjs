import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { agents, agentOptions, agentSettingsError, steps } from '../src/diagram/model.js'
import { createRenderer, loadRenderer } from '../src/renderer.js'

const binary = await readFile(new URL('../.generated/blood-ui.wasm', import.meta.url))
const { instance } = await WebAssembly.instantiate(binary)
const render = createRenderer(instance)

test('clearing the model while effort is set requires a choice before saving', () => {
  assert.match(agentSettingsError('', 'high'), /model/)
  assert.equal(agentSettingsError('localdev/tiny', 'high'), '')
  assert.equal(agentSettingsError('', ''), '')
  assert.match(agentSettingsError('test', 'very high'), /effort/)
})

test('agent controls preserve the model and edit scope for every provider', () => {
  const panel = (kind, words) => {
    const { model, effort, writable, looks } = agentOptions(words)
    return render('inspector', {
      view:'node', title:kind, kind, id:'step', linked:false, step:true, agent:agents.includes(kind),
      model, effort, writable, expanded:'', label:'Step', looks:looks.join(' '), work:'Read', details:'',
      chips:[], shapes:[], shape:'', kinds:[], roles:[], role:'', description:'',
      width:'', height:'', minWidth:'', minHeight:'', maxSize:''
    })
  }
  assert.ok(steps.includes('opencode'))
  assert.ok(steps.includes('agy'))
  for (const kind of steps) {
    if (['input','ask','run'].includes(kind)) {
      assert.match(panel(kind, []), /class='agentOptions' hidden/)
      continue
    }
    const html = panel(kind, ['can','edit','model','localdev/tiny','effort','high','up','to','4'])
    assert.doesNotMatch(html, /class='agentOptions' hidden/, kind)
    assert.match(html, /name='model' value='localdev\/tiny'/, kind)
    assert.match(html, /name='effort' value='high'/, kind)
    assert.match(html, /name='looks' value='up to 4'/, kind)
    assert.match(html, /name='write' checked/, kind)
    assert.doesNotMatch(panel(kind, ['model','blue']), /name='write' checked/, kind)
  }
})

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

test('an invalid payload cannot be mistaken for a valid empty view', () => {
  const empty = { view: 'tree', local: [] }
  assert.equal(render('workspace', empty), '')
  assert.throws(() => render('workspace', { ...empty, local: 'private data' }), {
    message: 'Invalid workspace view data',
  })
  assert.throws(() => render('menu', { view: 'file', disk: true }), /Invalid menu view data/)
  assert.throws(() => render('header', { section: 'missing' }), /Invalid header view data/)
  assert.match(render('menu', { view: 'export' }), /Canvas SVG/)
})

test('a different WebAssembly module cannot start the editor UI', () => {
  assert.throws(() => createRenderer({ exports: {} }), /Incompatible editor UI module/)
})

test('static hosting can serve WASM as binary but an HTTP error stops startup', async () => {
  const headers = { 'Content-Type': 'application/octet-stream' }
  const paint = await loadRenderer(new Response(binary, { headers }))
  assert.match(paint('menu', { view: 'export' }), /Canvas SVG/)
  await assert.rejects(loadRenderer(new Response(null, { status: 503 })), /HTTP 503/)
})
