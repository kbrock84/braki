import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { compiler, position, samples } from '../site/model.js'
import { annotate, scene, setExpansion, studio } from '../site/studio.js'
import { artworkFile, linkedPreview, miniWindow, block, size, wires } from '../site/drawing.js'
import { lanes, slots } from '../site/routing.js'
import { themes } from '../site/themes.js'
import { taskColor } from '../site/color.js'

const inspect=await compiler(await readFile(new URL('../dist/braki.wasm',import.meta.url)))
const css={getPropertyValue:()=>'#667788'}
function parse(text,files={}){
  const model=inspect('test.braki',text,files)
  assert.ok(model.valid,JSON.stringify(model.issues))
  return model
}

const nested=`diagram[Modules](right)
first = group[First] {
  part = group[Part] {
    hidden = [Leaf]
  }
  plain = [Plain]
  {hidden} > {plain}
}
second = group[Second] {
  final = [Final]
}
{hidden} > {final}
`

test('expand all is scoped to one level and reveals the right endpoints without losing the trace',()=>{
  const model=parse(nested)
  const text=annotate(nested,d=>setExpansion(d,['part'],true))
  const root=scene(model,null,text)
  assert.deepEqual(root.expandable,['first','second'])
  const expanded=annotate(text,d=>setExpansion(d,root.expandable,true))
  const graph=scene(model,null,expanded,{trace:{edges:['hidden>final'],color:'#aabbcc'}})
  assert.deepEqual(graph.frames.map(n=>n.id),['first','second'])
  assert.ok(graph.points.part)
  assert.ok(!graph.points.hidden)
  const link=graph.edges.find(e=>e.hit)
  assert.deepEqual([link.a,link.b],['part','final'])
  assert.match(wires(graph,graph.points,'Right'),/#aabbcc/)
  const collapsed=annotate(expanded,d=>setExpansion(d,graph.expandable,false))
  assert.deepEqual(studio(collapsed).open,['part'])
  const inner=scene(model,'first',collapsed)
  assert.deepEqual(inner.expandable,['part'])
  assert.ok(inner.points.hidden)
  assert.deepEqual(scene(model,null,collapsed).points,root.points)
})

test('reflow protects saved layouts in both axes and collapse restores the original positions',()=>{
  const sample=samples['photo-studio.braki'],model=parse(sample)
  for(const vertical of [true,false]){
    const points=Object.fromEntries(['capture','process','store','queue'].map((id,i)=>
      [id,vertical?{x:0,y:i*100}:{x:i*260,y:0}]))
    const saved=position(sample,model.nodes,points)
    const open=scene(model,null,saved)
    const axis=vertical?'y':'x',span=vertical?'h':'w'
    const boxes=Object.keys(points).map(id=>open.points[id])
    for(let i=1;i<boxes.length;i++)assert.ok(boxes[i][axis]>=boxes[i-1][axis]+boxes[i-1][span])
    const closed=annotate(saved,d=>setExpansion(d,open.expandable,false))
    assert.deepEqual({...scene(model,null,closed).local},points)
  }
})

test('linked files expand into isolated one-level previews that also export at their frame origin',()=>{
  const child=annotate(nested,d=>setExpansion(d,['first','part'],true))
  const text=`diagram[Consumer]
ref = open("./child.braki")
first = ref[Other]
`
  const model=parse(text,{'child.braki':child})
  let calls=0
  function embed(n){
    calls++
    assert.equal(n.file,'child.braki')
    return linkedPreview({model:parse(child),source:child},css)
  }
  const g=scene(model,null,text,{embed})
  assert.equal(calls,0)
  assert.deepEqual(g.expandable,['first'])
  const next=annotate(text,d=>setExpansion(d,g.expandable,true))
  const graph=scene(model,null,next,{embed,hints:{first:{x:73,y:99}}})
  assert.equal(calls,1)
  assert.equal(graph.frames[0].count,2)
  assert.deepEqual(Object.keys(graph.points),['first'])
  const svg=artworkFile(graph,graph.points,'Right',css)
  assert.match(svg,/translate\(73 99\)"><image/)
  assert.match(svg,/data:image\/svg\+xml,/)
  const preview=decodeURIComponent(svg.match(/href="data:image\/svg\+xml,([^"]+)"/)[1])
  assert.match(preview,/First/)
  assert.doesNotMatch(preview,/Leaf/)
})

test('reciprocal links dock separately and parallel elbows reserve different lanes',()=>{
  const edges=[{a:'a',b:'b'},{a:'b',b:'a'}]
  const points={a:{x:0,y:0,w:200,h:80},b:{x:400,y:100,w:200,h:80}}
  const offsets=slots({edges},points,'Right')
  assert.notEqual(offsets.get(edges[0])[0],offsets.get(edges[1])[1])
  const plan=lanes({nodes:[]},points)
  const left=plan(edges[0],200,30,400,130,1,0)
  const right=plan(edges[1],400,150,200,50,-1,0)
  assert.ok(Math.abs(left.offset-right.offset)>=8)
})

test('a fan of long links detours in separate lanes around the same obstacle',()=>{
  const points={blocker:{x:268,y:-60,w:200,h:200}}
  const plan=lanes({nodes:[{id:'blocker'}]},points)
  const runs=[12,26,40,54].map(y=>{
    const {pairs}=plan({a:'a',b:'b'},200,y,600,y,1,0)
    assert.equal(pairs.length,6)
    const [left,height]=pairs[2],right=pairs[3][0]
    assert.ok(left<268&&right>468)
    assert.ok(height< -60||height>140)
    return height
  })
  assert.equal(new Set(runs).size,4)
})

test('flowcharts show icons and task colors in every theme while explicit colors and traces take priority',async()=>{
  const styleSheet=await readFile(new URL('../site/style.css',import.meta.url),'utf8')
  const text=`diagram[Paint]
source = input("Value", "1")
next = run("Check", "echo hi")(red)
other = [Other](#123abc)
{source} > {next}
{next} > {other}
`
  const model=parse(text)
  try {
    for(const style of Object.keys(themes))for(const theme of ['dark','light']){
      globalThis.document={documentElement:{dataset:{style,theme,geometry:'flow'}}}
      const colors=styleSheet.split(`:root[data-style=${style}][data-theme=${theme}] {`).slice(1).map(s=>s.split('}')[0]).join('')
      const g=scene(model,null,text)
      for(const n of g.nodes){
        assert.match(block(n,g),/class="flowIcon"[^>]*><svg/)
        const variable=taskColor(n).match(/var\((--task\w+)\)/)
        if(variable)assert.ok(colors.includes(variable[1]+':#'))
      }
      assert.equal(taskColor(g.nodes[2]),'#123abc')
      const svg=wires(g,g.points,'Down')
      assert.match(svg,/stroke="var\(--taskOrange\)"/)
      assert.match(svg,/stroke="var\(--taskRed\)"/)
      g.edges[0].look.color='#1263ab'
      assert.match(wires(g,g.points,'Down'),/stroke="#1263ab"/)
      g.edges[0].trace='#a124c2'
      assert.match(wires(g,g.points,'Down'),/stroke="#a124c2"/)
    }
  }finally{delete globalThis.document}
})

test('architecture children stack inside their service and stay within its frame',()=>{
  const text=annotate(samples['photo-studio.braki'],d=>{
    d.architecture={nodes:{pick:{type:'module'},edit:{type:'module'}}}
  })
  const data=studio(text),g=scene(parse(text),null,text,{data,size:(n,inside)=>size(n,data,inside)})
  const {capture,pick,edit}=g.points
  assert.equal(pick.x,edit.x)
  assert.ok(pick.y+pick.h<edit.y)
  assert.ok(edit.y+edit.h<capture.y+capture.h)
  assert.match(block(g.byId.get('pick'),g),/Choose photo/)
})

test('a pan changes just the minimap viewport position at constant scale',()=>{
  const bounds={x:-200,y:-100,w:600,h:300}
  const a=miniWindow(bounds,{x:0,y:0,w:240,h:120})
  const b=miniWindow(bounds,{x:10,y:20,w:240,h:120})
  assert.equal(a.width,b.width)
  assert.equal(a.height,b.height)
  assert.ok(b.x>a.x&&b.y>a.y)
})
