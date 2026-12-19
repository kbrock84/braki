import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { compiler } from '../src/diagram/model.js'
import { annotate, scene, saveLayout, setBend, studio, remap, removeHints } from '../src/diagram/studio.js'
import { artworkFile, wires } from '../src/canvas/drawing.js'
import { turns, slide, nearestSegment, rebase, usable } from '../src/canvas/bends.js'
import { lanes } from '../src/canvas/routing.js'

const straight=[[0,0],[120,0]]
const bent=[[0,0],[22,0],[22,70],[98,70],[98,0],[120,0]]
const from=[0,0,1,0],to=[120,0,-1,0]

test('a drag creates a detour with fixed endpoints and can straighten it again',()=>{
  assert.deepEqual(turns([[0,0],[60,0],[60,0],[120,0]]),straight)
  assert.deepEqual(slide(straight,0,4,70),bent)
  assert.deepEqual(slide(bent,2,5,-70),straight)
  assert.equal(nearestSegment(bent,{x:99,y:33}),3)
  assert.notEqual(nearestSegment([[0,0],[0,50],[1,50],[1,100]],{x:.5,y:50},.7),1)
  assert.deepEqual(slide(bent,3,-15,30),[[0,0],[22,0],[22,70],[83,70],[83,0],[120,0]])
  assert.deepEqual(slide([[2,100],[2,0]],0,-44,70),[[2,100],[2,78],[-42,78],[-42,22],[2,22],[2,0]])
})

test('a dragged run can pass a port by detouring outside the block',()=>{
  const line=[[0,0],[0,-40],[180,-40],[180,0]]
  const a={x:-40,y:0,w:80,h:60},b={...a,x:140}
  const route=slide(line,1,0,160,a,b)
  assert.deepEqual(route,[[0,0],[0,-22],[60,-22],[60,120],[120,120],[120,-22],[180,-22],[180,0]])
  const plan=lanes({nodes:[{id:'a'},{id:'b'},{id:'c'}]},{a,b,c:{x:80,y:20,w:20,h:40}})
  const edge={a:'a',b:'b'}
  assert.ok(!plan.blocked(edge,route,true))
  assert.ok(plan.blocked(edge,slide(line,1,0,80,a,b),true))
})

test('bends follow moves, ignore unsafe metadata and refuse reversed ports',()=>{
  assert.ok(usable(bent,from,to))
  assert.deepEqual(rebase(bent,[10,4,1,0],[130,4,-1,0]),bent.map(([x,y])=>[x+10,y+4]))
  assert.deepEqual(rebase(bent,from,[135,15,-1,0]),[...bent.slice(0,4),[98,15],[135,15]])
  assert.equal(rebase(bent,from,[120,0,1,0]),undefined)
  for(const bad of [null,{},[[1,0]],[[0,0],['10',0]],[[1,1],[Infinity,1]],Array(200).fill([0,0])])
    assert.equal(rebase(bad,from,to),undefined)
})

const inspect=await compiler(await readFile(new URL('../dist/braki.wasm',import.meta.url)))
const source='diagram[Tracks](right)\na = [Start]\nb = [Finish]\n{a} > {b}\n'
const model=inspect('test.braki',source)
function path(g){
  const paths=new Map()
  wires(g,g.points,model.direction,paths)
  return paths.get(0).pairs
}
test('manual detours round trip in source and SVG, and reset independently by expansion',()=>{
  const base=scene(model,null,source),original=path(base)
  const key=base.edges[0].key,view=base.portKey
  const pairs=slide(original,0,0,245)
  const text=annotate(source,d=>{
    setBend(d,view,key,pairs)
    setBend(d,'other',key,bent)
    d.wires[key]={color:'#ab12cd',route:'curve'}
  })
  const g=scene(model,null,text)
  assert.deepEqual(path(g),pairs)
  const svg=artworkFile(g,g.points,model.direction,{getPropertyValue:()=>'#667788'})
  assert.match(svg,/#ab12cd/)
  assert.ok(Number(svg.match(/height="([\d.]+)"/)[1])>245)
  assert.doesNotMatch(svg,/data-segment/)
  const reset=studio(saveLayout(text,model.nodes,g,null))
  assert.deepEqual(reset.bends,{other:{[key]:bent}})
  assert.equal(reset.wires[key].route,'curve')
  assert.equal(studio(annotate(text,d=>remap(d,key,'a>c'))).bends,undefined)
  assert.equal(studio(removeHints(text,model,new Set([0]))).bends,undefined)
})

test('dragging a return through the open part of a header keeps the drop and clears intervening cards',()=>{
  const edge={a:'check',b:'retry'}
  const graph={nodes:[{id:'check'},{id:'review'},{id:'retry'}],frames:[{id:'fix',text:'Corrections'}],edges:[edge]}
  const boxes={
    check:{x:144,y:0,w:178,h:44},
    review:{x:144,y:154,w:178,h:44},
    fix:{x:0,y:307,w:462,h:260},
    retry:{x:144,y:358,w:178,h:44},
  }
  const line={edge,start:[197,43,0,1],end:[195,359,0,-1],segment:2,
    pairs:[[197,43],[197,64],[-17,64],[-17,282],[195,282],[195,359]]}
  const plan=lanes(graph,boxes)
  const path=plan.drag(line,108,0)
  assert.deepEqual(path,[[197,43],[197,64],[91,64],[91,282],[195,282],[195,359]])
  const around=plan.drag(line,210,0)
  assert.ok(usable(around,line.start,line.end))
  assert.ok(!plan.blocked(edge,around,true))
  assert.notDeepEqual(around,line.pairs)

  // When the last turn is below the title, only the span at the title
  // should detour. The rest of the run stays under the pointer.
  const lower={...line,end:[195,423,0,-1],
    pairs:[[197,43],[197,64],[-20,64],[-20,379],[195,379],[195,423]]}
  const inside=lanes(graph,{...boxes,retry:{...boxes.retry,y:422}})
  const shifted=inside.drag(lower,100,0)
  assert.ok(shifted.some(([x,y])=>x===80&&y===64))
  assert.ok(!inside.blocked(edge,shifted,true))
})
