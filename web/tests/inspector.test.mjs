import test from 'node:test'
import assert from 'node:assert/strict'
import { inspectorDelay } from '../src/ui/ui.js'

function fixture(t) {
  t.mock.timers.enable({apis:['setTimeout']})
  const events=new EventTarget()
  const classes=new Set()
  const panel={classList:{
    toggle:(name,on)=>on?classes.add(name):classes.delete(name),
    remove:name=>classes.delete(name),
    contains:name=>classes.has(name)
  }}
  const defer=inspectorDelay(panel,events)
  const pointer=(type,pointerId=1)=>events.dispatchEvent(Object.assign(new Event(type),{pointerId}))
  return { defer, pointer, waiting:()=>classes.has('opening'), tick:ms=>t.mock.timers.tick(ms) }
}

test('a slower second click still hits the block before the dock moves it', t=>{
  const {defer,pointer,waiting,tick}=fixture(t)
  defer(true)
  tick(300)
  assert.ok(waiting())
  pointer('pointerdown')
  tick(300)
  assert.ok(waiting())
  pointer('pointerup')
  assert.ok(waiting())
  defer(false) // Double-click opened the group instead.
  assert.ok(!waiting())
  tick(1000)
  assert.ok(!waiting())
})

test('starting a block or connection drag suspends docking until the last release', t=>{
  const {defer,pointer,waiting,tick}=fixture(t)
  defer(true)
  tick(120)
  pointer('pointerdown')
  tick(1000)
  assert.ok(waiting())
  pointer('pointerdown',2)
  pointer('pointerup')
  tick(1000)
  assert.ok(waiting())
  pointer('pointercancel',2)
  tick(499)
  assert.ok(waiting())
  tick(1)
  assert.ok(!waiting())
})
