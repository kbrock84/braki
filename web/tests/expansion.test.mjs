import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { compiler, expression, position, replace, samples } from '../src/diagram/model.js'
import { annotate, connectionTarget, dropPoint, scene, setBend, setExpansion, saveLayout, studio, switchLayout } from '../src/diagram/studio.js'
import { artworkFile, linkedPreview, miniWindow, block, size, tabPosition, wires } from '../src/canvas/drawing.js'
import { crossings, lanes, slots } from '../src/canvas/routing.js'
import { themes } from '../src/canvas/art/themes.js'
import { taskColor } from '../src/canvas/art/color.js'

const inspect=await compiler(await readFile(new URL('../dist/braki.wasm',import.meta.url)))
const css={getPropertyValue:()=>'#667788'}
function parse(text,files={}){
  const model=inspect('test.braki',text,files)
  assert.ok(model.valid,JSON.stringify(model.issues))
  return model
}

test('Auto layout preserves loose notes and arranges connected ones around them',()=>{
  let text='diagram[Sketch](right)\na = [Start]\nb = note[Attached]\n{a} > {b}\nloose = note[Ideas]\nnote[Another]\n'
  const model=parse(text)
  const draw=()=>scene(model,null,text)
  const initial=draw()
  const fixed={loose:initial.local.a,'#1':{x:540,y:320}}
  text=saveLayout(text,model.nodes,initial,{...initial.local,...fixed,b:{x:800,y:900}})
  text=saveLayout(text,model.nodes,draw(),null)
  for(const method of ['grid','compact','layered','auto']){
    const g=draw()
    assert.deepEqual(g.local.loose,fixed.loose)
    assert.deepEqual(g.local['#1'],fixed['#1'])
    assert.notEqual(g.local.b.y,900)
    const {a,loose}=g.points
    assert.ok(a.y>=loose.y+loose.h||a.x>=loose.x+loose.w||a.x+a.w<=loose.x||a.y+a.h<=loose.y)
    text=switchLayout(text,model.nodes,g,{method,direction:'Down'})
    text=saveLayout(text,model.nodes,draw(),null)
  }
})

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

test('tabs use the open side above a card and leave room for arrowheads and labels',()=>{
  const box={x:100,y:65,w:226,h:82}
  const left=tabPosition(box,[],46)
  assert.equal(left.left,12)
  const wire={pairs:[[132,0],[132,65]]}
  const label={pairs:[],labelBox:{cx:171,cy:42,width:56}}
  const shifted=tabPosition(box,[wire,label],46)
  assert.ok(shifted.left>=103)
  assert.ok(shifted.left+46*shifted.maxScale<226)
  const view=scene(parse(nested),null,annotate(nested,d=>setExpansion(d,['first'],true)))
  assert.ok(view.points.part.y-38>=view.points.first.y+36)
})

test('a nested badge expands just its branch without changing the parent sub-diagram',()=>{
  const model=parse(nested)
  let text=annotate(nested,d=>setExpansion(d,['first'],true))
  const read=()=>scene(model,null,text)
  const toggle=(ids,on)=>{const g=read();text=annotate(text,d=>setExpansion(d,ids,on,g))}
  const before=read()
  assert.ok(before.toggles.has('part'))
  assert.ok(!before.toggles.has('plain'))
  assert.equal(before.nodes.find(n=>n.id==='part').count,1)
  text=saveLayout(text,model.nodes,before,{...before.local,first:{x:-170,y:55}})
  const saved=read()
  toggle(['part'],true)
  const after=read()
  assert.notEqual(after.layoutKey,before.layoutKey)
  assert.deepEqual(after.frames.map(n=>n.id),['first','part'])
  assert.ok(after.points.hidden)
  assert.ok(after.points.second&&!after.points.final)
  assert.equal(after.edges.find(e=>e.b==='second').a,'hidden')
  assert.equal(scene(model,'first',text).points.hidden,undefined)
  const {part,first,hidden}=after.points
  assert.ok(hidden.y>=part.y+after.inset.y&&part.y>=first.y+after.inset.y)
  assert.equal(connectionTarget(after,{x:part.x+8,y:part.y+5},.4),'part')
  toggle(['part'],false)
  assert.deepEqual(read().points,saved.points)
  toggle(['part'],true)
  toggle(read().expandable,true)
  assert.ok(read().points.hidden&&read().points.final)
  toggle(read().expandable,false)
  assert.equal(studio(text).nested,undefined)
  toggle(read().expandable,true)
  assert.equal(read().points.hidden,undefined)
})

test('a linked diagram inside a frame can be previewed explicitly',()=>{
  const text='diagram[Parent]\nref = open("./child.braki")\nouter = group[Outer] {\n  item = ref[Other]\n}\n'
  const model=parse(text,{'child.braki':nested})
  const embed=()=>linkedPreview({model:parse(nested),source:nested},css)
  const open=annotate(text,d=>setExpansion(d,['outer'],true))
  const g=scene(model,null,open,{embed})
  assert.ok(g.toggles.has('item'))
  assert.deepEqual(g.expandable,['outer'])
  const next=annotate(open,d=>setExpansion(d,['item'],true,g))
  const preview=scene(model,null,next,{embed})
  assert.equal(preview.frames.find(n=>n.id==='item').count,2)
  assert.ok(!preview.points.first)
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

test('single-card file links survive label edits, reference links and previewing a child workflow',()=>{
  const files={'child.braki':'run("Test", "never run this")\n'}
  const text='sdk = open("./child.braki")[SDK](blue)\n{sdk} > [Caller]\n'
  const model=parse(text,files)
  assert.equal(model.hasSteps,false)
  const sdk=model.nodes.find(n=>n.id==='sdk')
  assert.equal(sdk.file,'child.braki')
  const renamed=replace(text,sdk.source.range,expression(sdk.kind,'Worker SDK','',['teal'],false))
  assert.match(renamed,/^sdk = open\("\.\/child\.braki"\)\[Worker SDK\]\(teal\)/)
  const next=parse(renamed,files)
  assert.equal(next.nodes.find(n=>n.id==='sdk').file,'child.braki')
  assert.equal(next.edges[0].from,'sdk')
  const source=annotate(renamed,d=>setExpansion(d,['sdk'],true))
  const g=scene(next,null,source,{embed:n=>linkedPreview({model:parse(files[n.file]),source:files[n.file]},css)})
  assert.equal(g.frames[0].count,1)
  assert.equal(inspect('test.braki',text).valid,false)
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
  const styleSheet=await readFile(new URL('../src/ui/style.css',import.meta.url),'utf8')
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

test('frame border and header beat a nearby child snap area even when zoomed out',()=>{
  const g=scene(parse(nested),null,annotate(nested,d=>setExpansion(d,['first'],true)))
  const frame=g.points.first,part=g.points.part
  const y=part.y+part.h/2
  assert.equal(connectionTarget(g,{x:frame.x,y},.25),'first')
  assert.equal(connectionTarget(g,{x:frame.x-3,y},.25),'first')
  assert.equal(connectionTarget(g,{x:part.x,y:frame.y+22},.25),'first')
  assert.equal(connectionTarget(g,{x:part.x+6,y},.25),'part')
  assert.equal(connectionTarget(g,{x:frame.x-90,y},.25),undefined)
})

test('manual positions belong to a scope and an unordered set of expanded groups',()=>{
  const model=parse(nested)
  let text=position(nested,model.nodes,{first:{x:123,y:-77}})
  const toggle=(ids,on)=>{text=annotate(text,d=>setExpansion(d,ids,on))}
  const read=()=>scene(parse(text),null,text)
  toggle(['first'],true)
  const single=read()
  text=saveLayout(text,model.nodes,single,{...single.local,first:{x:-400,y:-70}})
  toggle(['second'],true)
  const both=read()
  text=saveLayout(text,model.nodes,both,{...both.local,first:{x:998,y:351},plain:{x:20,y:740}})
  toggle(['first','second'],false)
  assert.deepEqual(read().local.first,{x:123,y:-77})
  toggle(['second','first'],true)
  assert.deepEqual(read().local.first,{x:998,y:351})
  assert.deepEqual(read().local.plain,{x:20,y:740})
  text=saveLayout(text,model.nodes,read(),null)
  assert.notEqual(read().local.first.x,998)
  toggle(['second'],false)
  assert.deepEqual(read().local.first,{x:-400,y:-70})
  toggle(['first'],false)
  assert.equal(read().local.first.x,123)
})

test('auto layout releases old pins for this view and takes the near side of a frame',()=>{
  const text=annotate('diagram[Frame](right)\njob = [Job]\nservice = group[Service] {\n  item = [Item]\n}\n{job} > {service}\n',d=>{
    d.open=['service']
    d.wires['job>service']={start:['top',.5],end:['bottom',.5],color:'#abcd12'}
  })
  const model=parse(text)
  const before=scene(model,null,text)
  const reset=saveLayout(text,model.nodes,before,null)
  const after=scene(model,null,reset)
  assert.deepEqual(after.ports.get(after.edges[0]),['right','left'])
  assert.equal(after.edges[0].look.color,'#abcd12')
  const closed=scene(model,null,annotate(reset,d=>setExpansion(d,['service'],false)))
  assert.deepEqual(closed.edges[0].look.end,['bottom',.5])
})

test('busy nodes grow with visible ports and keep a manually chosen midpoint free',()=>{
  const text='diagram[Fan](right)\nstore = db[Storage]\n'+
    Array.from({length:5},(_,i)=>'job'+i+' = [Job '+i+']\n{job'+i+'} > {store}\n').join('')
  const g=scene(parse(text),null,text)
  assert.ok(g.points.store.h>120)
  g.edges[0].look.end=['left',.5]
  const offsets=slots(g,g.points,'Right')
  const ends=g.edges.map(e=>offsets.get(e)[1]).sort((a,b)=>a-b)
  for(let i=1;i<ends.length;i++)assert.ok(ends[i]-ends[i-1]>=20)
  assert.match(block(g.byId.get('store'),g),/scale\(/)
  assert.doesNotMatch(wires(g,g.points,'Right'),/NaN|undefined/)
})

test('a redundant elbow midpoint does not suppress a real crossing',()=>{
  const jump=crossings()
  jump([[50,-60],[50,0],[50,0],[50,60]])
  assert.match(jump([[0,0],[50,0],[50,0],[100,0]]).path,/C.*50 -5/)
})

test('crossings have one arc with clearance from endpoints and never jump at a junction',()=>{
  const jump=crossings()
  jump([[50,-80],[50,80]])
  assert.match(jump([[0,0],[100,0]]).path,/C.*50 -5/)
  assert.doesNotMatch(jump([[50,40],[100,40]]).path,/C/)
  assert.doesNotMatch(jump([[0,80],[100,80]]).path,/C/)
})

test('one smooth bridge keeps both close wires continuous in either paint order',()=>{
  const jump=crossings()
  const left=jump([[50,-80],[50,80]])
  const bridge=jump([[100,0],[0,0]])
  const right=jump([[54,80],[54,-80]])
  assert.equal(bridge.path.match(/C/g).length,2)
  assert.match(bridge.path,/54 -5H50C/)
  assert.equal(left.path,'M50 -80L50 80')
  assert.equal(right.path,'M54 80L54 -80')
})

test('the inspector can add or remove both arrowheads regardless of source direction',()=>{
  const text='diagram[Arrows](right)\n[A] > [B]\n'
  const g=scene(parse(text),null,text)
  const edge=g.edges[0]
  Object.assign(edge,{arrow:false,back:false,look:{tip:'both'}})
  const svg=wires(g,g.points,'Right')
  assert.match(svg,/marker-start=/)
  assert.match(svg,/marker-end=/)
  Object.assign(edge,{arrow:true,back:true,look:{tip:'none'}})
  assert.doesNotMatch(wires(g,g.points,'Right'),/marker-(start|end)=/)
})

test('blocked curves, straight lines and pinned elbows detour on the canvas and in export',()=>{
  const text='diagram[Cross](right)\na = [A]\nb = [B]\nc = [C]\n{a} > {c}\n'
  const g=scene(parse(text),null,text,{hints:{a:{x:0,y:0},b:{x:310,y:0},c:{x:620,y:0}}})
  for(const route of ['straight','curve','elbow']){
    g.edges[0].look={route}
    const svg=wires(g,g.points,'Right')
    assert.doesNotMatch(svg,/M225 41[CL]621 41|M225 41C/)
    assert.match(svg,/-21|103/)
  }
  const plan=lanes(g,g.points)
  const pinned=plan(g.edges[0],225,41,730,1,1,0,0,-1)
  assert.ok(pinned.pairs.some(([,y])=>y<0))
})

test('parallel workflow steps use the middle of a frame and fold by outcome',()=>{
  const ids=['lint','types','unit','smoke']
  const src=[
    'diagram[Checks](down)',
    'build = run("Build", "echo build")',
    'checks = group[Checks] {',
    ...ids.map(id=>`  ${id} = run("${id}", "echo ${id}")`),
    '}',
    'finish = run("Finish", "echo finish")',
    ...ids.map(id=>`{build:ok} > {${id}} > {finish}`),
  ].join('\n')+'\n'
  const model=parse(src)
  const closed=scene(model,null,src,{trace:{edges:['build>smoke'],color:'#00eebb'}})
  assert.deepEqual(closed.edges.map(e=>e.indices.length),[4,4])
  assert.ok(closed.edges[0].hit)
  assert.match(wires(closed,closed.points,'Down'),/ok ×4/i)
  const docked=annotate(src,d=>{d.wires['build>unit']={start:['left',.5]}})
  assert.equal(scene(model,null,docked).edges.length,3)
  const moved=annotate(src,d=>setBend(d,closed.portKey,'build>unit',[[0,0],[0,40]]))
  assert.equal(scene(model,null,moved).edges.length,3)
  const split=src.replace('build:ok','build:failed')
  const different=scene(parse(split),null,split)
  assert.equal(different.edges.length,3)

  const g=scene(model,null,src,{open:new Set(['checks'])})
  const paths=new Map(),frame=g.points.checks
  wires(g,g.points,g.direction,paths)
  assert.equal(paths.size,8)
  for(const {start,end,pairs} of paths.values()){
    assert.equal(start[3],1)
    assert.equal(end[3],-1)
    assert.ok(pairs.every(([x])=>x>frame.x&&x<frame.x+frame.w))
  }
  const drop={x:frame.x+frame.w/2,y:frame.y+51}
  assert.equal(connectionTarget(g,drop,1),undefined)
  assert.deepEqual(dropPoint(g,drop),{group:'checks',x:frame.w/2-g.inset.x,y:51-frame.insetY})
})
