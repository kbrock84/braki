import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { compiler, position, samples, add } from '../src/diagram/model.js'
import { annotate, studio, scene, reachable, nearestAnchor, edgeKeys, removeHints, freePosition, remap, wireStyle } from '../src/diagram/studio.js'
import { buildMap, readFolder, parseDiff, impact, example } from '../src/features/review/codebase.js'
import { highlight } from '../src/features/code/highlight.js'
import { artworkFile, wire } from '../src/canvas/drawing.js'
import { fileView, fileSize } from '../src/canvas/file-map.js'

const inspect=await compiler(await readFile(new URL('../dist/braki.wasm',import.meta.url)))
function parse(source){
  const model=inspect('check.braki',source)
  assert.ok(model.valid,JSON.stringify(model.issues))
  return model
}
const patch=`diff --git a/src/convert.ts b/src/convert.ts
--- a/src/convert.ts
+++ b/src/convert.ts
@@ -5,1 +5,2 @@ private function
-SENSITIVE_BEFORE
+SENSITIVE_AFTER
+++this is a line in the patch
diff --git a/src/old file.ts b/src/new file.ts
similarity index 100%
rename from src/old file.ts
rename to src/new file.ts
diff --git a/src/gone.ts b/src/gone.ts
deleted file mode 100644
--- a/src/gone.ts
+++ /dev/null
@@ -1 +0,0 @@
-export default 4
diff --git a/assets/photo.png b/assets/photo.png
new file mode 100644
Binary files /dev/null and b/assets/photo.png differ`

test('change graphs retain path, status, counts and hunk locations without patch or source bodies',()=>{
  const diff=parseDiff(patch.replaceAll('\n','\r\n'))
  assert.equal(diff.size,4)
  assert.equal(diff.get('src/new file.ts').status,'Renamed')
  assert.equal(diff.get('src/gone.ts').status,'Deleted')
  assert.equal(diff.get('assets/photo.png').status,'Added')
  assert.equal(diff.get('assets/photo.png').binary,true)
  assert.equal(diff.get('src/convert.ts').added,2)
  assert.equal(diff.get('src/convert.ts').removed,1)
  assert.deepEqual(diff.get('src/convert.ts').hunks,[[5,5]])
  const text=buildMap(new Map([['src/convert.ts','SECRET_SOURCE']]),diff)
  const data=studio(text)
  assert.doesNotMatch(text,/SENSITIVE|private function|SECRET_SOURCE/)
  assert.equal(impact(parse(text),data).affected.size,4)
  assert.throws(()=>parseDiff('not a patch'),/No Git changes/)
  assert.throws(()=>buildMap(new Map([['../escape.ts','']])),/Unsupported path/)
})

test('impacts follow importers with shortest paths, cycles, renames and deleted targets',()=>{
  const source=buildMap(new Map([
    ['ui/page.ts',"import '../src/client'"],
    ['src/client.ts',"import '../ui/page'; import './convert.js'"],
    ['src/convert.ts',"import './private'"],
    ['src/private.ts',''],
    ['ui/legacy.ts',"require('../src/old file')"],
    ['ui/broken.ts',"import('../src/gone')"],
    ['docs/tool.ts','']
  ]),parseDiff(patch))
  const data=studio(source),model=parse(source),{affected,counts}=impact(model,data)
  const id=path=>Object.keys(data.paths).find(key=>data.paths[key]===path)
  assert.equal(affected.get(id('ui/page.ts')).depth,2)
  assert.equal(affected.get(id('ui/page.ts')).via,id('src/client.ts'))
  assert.equal(affected.get(id('ui/legacy.ts')).depth,1)
  assert.equal(affected.get(id('ui/broken.ts')).depth,1)
  assert.ok(!affected.has(id('src/private.ts')))
  const focused=scene(model,null,source,{include:new Set([...affected.keys(),...counts.keys()])})
  assert.ok(!focused.nodes.some(n=>n.text==='docs'))
  assert.equal(focused.edges.find(e=>e.indices?.length===3).indices.length,3)
  assert.ok(reachable(model,id('src/convert.ts'),true).length>=3)
})

test('a focused review starts inside shared folders even with unrelated top-level code',()=>{
  const sources=new Map([['web/site/view.js',''],['web/tests/view.js',''],['core/lib.rs','']])
  const changes=parseDiff('diff --git a/web/site/view.js b/web/site/view.js\ndiff --git a/web/tests/view.js b/web/tests/view.js')
  const text=buildMap(sources,changes)
  const graph=scene(parse(text),null,text)
  assert.deepEqual(graph.frames.map(n=>n.text),['web'])
  assert.deepEqual(graph.nodes.map(n=>n.text).sort(),['core','site','tests'])
})

test('local folder import skips generated and secret files before reading, and enforces limits',async()=>{
  const file=(path,size=100)=>({webkitRelativePath:'root/'+path,size,text:async()=>{assert.equal(path,'lib/source.ts');return 'data'}})
  const sources=await readFolder(['lib/source.ts','.git/file.ts','foo/node_modules/build.ts','dist/min.js','.env.js','target/lib.rs','lib/source.d.ts'].map(p=>file(p)))
  assert.deepEqual([...sources.keys()],['lib/source.ts'])
  await assert.rejects(readFolder([file('huge.py',17*1024*1024)]),/smaller folder/)
})

test('folder map supports module resolution, escaped labels and nested drill down',()=>{
  const source=buildMap(new Map([
    ['src/lib.rs','pub mod network;'],['src/network/mod.rs','mod http;'],['src/network/http.rs',''],
    ['py/view.py','from .model import value'],['py/model.py',''],
    ['web/app.ts',"export * from './components'"],['web/components/index.tsx',''],
    ['odd/closing] and "quote".js','']
  ]))
  const model=parse(source),root=scene(model,null,source)
  assert.equal(model.edges.length,4)
  const web=root.nodes.find(n=>n.text==='web')
  const next=scene(model,web.id,source)
  const components=next.nodes.find(n=>n.text==='components')
  assert.equal(next.edges[0].b,components.id)
  const expanded=scene(model,null,source,{open:new Set([web.id,components.id])})
  assert.equal(expanded.frames.length,2)
  assert.equal(expanded.edges[0].b,expanded.nodes.find(n=>n.text==='index.tsx').id)
})

test('damaged metadata blocks changes and wire defaults need no studio hint',()=>{
  for(const broken of ['{bad}', '{"open":', 'null'])assert.throws(()=>annotate('// @studio '+broken,()=>{}),/Fix the JSON/)
  const defaults={start:'auto',end:'auto',route:'elbow',pattern:'solid',tip:'forward',auto:'on'}
  assert.deepEqual(wireStyle(defaults,{}),{})
  assert.deepEqual(wireStyle({...defaults,pattern:'dashed'},{}),{})
  assert.deepEqual(wireStyle({...defaults,pattern:'dots',start:'top'},{start:['top',.2]}),{pattern:'dots',start:['top',.2]})
})

test('a service drag translates children, keeps local coordinates, and persists through reload',()=>{
  const text=samples['photo-studio.braki'],model=parse(text),g=scene(model,null,text)
  const next=position(text,model.nodes,{...g.local,capture:{x:g.local.capture.x+70,y:g.local.capture.y-20}})
  const moved=scene(parse(next),null,next)
  for(const id of ['capture','pick','edit']){
    assert.equal(moved.points[id].x,g.points[id].x+70)
    assert.equal(moved.points[id].y,g.points[id].y-20)
  }
  assert.deepEqual(moved.local.pick,g.local.pick)
  assert.deepEqual(moved.points.stamp,g.points.stamp)
  const pos=freePosition(g,'capture',{x:g.local.edit.x+60,y:g.local.edit.y+25},{w:120,h:50})
  assert.ok(pos.y>=g.local.edit.y+g.points.edit.h)
  const {id,source}=add(next,parse(next),'capture','timer')
  assert.equal(parse(source).nodes.find(n=>n.id===id).group,'capture')
})

test('edge docking, trace membership and colors survive SVG export and endpoint changes',()=>{
  const at=nearestAnchor({x:10,y:60},{x:10,y:0,w:140,h:80})
  assert.deepEqual(at,['left',.75])
  const text=annotate(samples['photo-studio.braki'],d=>{d.wires['pick>edit']={end:at,route:'curve',color:'#ff5555'}})
  const model=parse(text),g=scene(model,null,text,{trace:studio(text).stories[0]})
  const svg=artworkFile(g,g.points,model.direction,{getPropertyValue:()=>'#cccccc'})
  assert.match(svg,/#078caf/)
  assert.match(svg,/Capture/)
  assert.doesNotMatch(svg,/undefined|NaN/)
  assert.equal(g.edges.find(e=>e.to==='store').muted,true)
  const moved=annotate(text,d=>remap(d,'pick>edit','pick>resize'))
  assert.deepEqual(studio(moved).wires['pick>resize'].end,at)
  assert.ok(studio(moved).stories[0].edges.includes('pick>resize'))
  const removed=removeHints(text,model,new Set([edgeKeys(model).indexOf('pick>edit')]))
  assert.ok(!studio(removed).stories[0].edges.includes('pick>edit'))
  assert.deepEqual(studio(removed).wires,{})
})

test('elbows detour around a file between the endpoints while a straight route stays direct',()=>{
  const text='diagram[Across](right)\na = [A]\nb = [B]\nc = [C]\n{a} > {c}\n'
  const g=scene(parse(text),null,text,{hints:{a:{x:0,y:0},b:{x:310,y:0},c:{x:620,y:0}}})
  assert.match(wire(g.edges[0],g.points,g,'Right'),/V-21H/)
  g.edges[0].look.route='straight'
  assert.match(wire(g.edges[0],g.points,g,'Right'),/M225 41L621 41/)
})

test('annotations round-trip through the compiler and stay separate from executable text',()=>{
  const text=annotate(example(true),d=>{
    d.notes.f4='Inspect "value"\n</textarea>\nwhen the width changes.'
    d.reviewed={f4:true}
  })
  assert.equal(parse(text).hasSteps,false)
  assert.equal(studio(text).reviewed.f4,true)
  assert.match(studio(text).notes.f4,/width changes/)
  assert.equal(impact(parse(text),studio(text)).affected.size,5)
  const model=parse(text),graph=scene(model,null,text,{open:new Set(model.nodes.map(n=>n.id))})
  graph.impact=impact(model,graph.data)
  const svg=artworkFile(graph,graph.points,model.direction,{getPropertyValue:()=>'#cccccc'})
  assert.match(svg,/Modified/)
  assert.match(svg,/M194 37l4 4 8-9/)
  assert.match(svg,/Potential impact · 1 hop/)
  assert.match(svg,/Potential impact · 2 hops/)
  assert.match(svg,/&lt;\/textarea&gt;/)
  assert.doesNotMatch(svg,/<\/textarea>|undefined|NaN/)
  const html=highlight('{"<img>"} {approve:yes} // <script>')
  assert.match(html,/class="string"/)
  assert.match(html,/class="ref">approve:<\/span><span class="outcome">yes/)
  assert.match(html,/class="bracket0"/)
  assert.doesNotMatch(html,/<img>|<script>/)
})

test('busy maps start in a compact overview and keep every link available on demand',()=>{
  const files=new Map(Array.from({length:18},(_,i)=>['part'+i+'.ts',i?"import './part0'":'']))
  const source=buildMap(files)
  const model=parse(source)
  const graph=scene(model,null,source,{size:()=>fileSize})
  graph.impact=impact(model,graph.data)
  fileView(graph,model)
  assert.equal(graph.edges.length,0)
  assert.equal(graph.linkCount,17)
  assert.equal(graph.columns.reduce((sum,c)=>sum+c.count,0),18)
  const svg=artworkFile(graph,graph.points,model.direction,{getPropertyValue:()=>'#646464'})
  assert.match(svg,/Entry points/)
  assert.doesNotMatch(svg,/Step|undefined|NaN|data-edge=/)
  const all=scene(model,null,source,{size:()=>fileSize})
  all.impact=graph.impact
  fileView(all,model,{all:true})
  assert.equal(all.edges.length,17)
  assert.equal(model.edges.length,17)
})

test('file focus includes direct neighbors from sibling packages with the original edge indices',()=>{
  const source=example(true),model=parse(source)
  const graph=scene(model,model.nodes.find(n=>n.text==='render').id,source,{size:()=>fileSize})
  graph.impact=impact(model,graph.data)
  const id=model.nodes.find(n=>n.text==='thumb.ts').id
  const local=JSON.stringify(graph.local)
  fileView(graph,model,{focus:id})
  assert.equal(graph.pivot,id)
  assert.equal(graph.frames.length,0)
  assert.deepEqual(graph.columns.map(c=>c.count),[3,1,1])
  assert.equal(graph.nodes.length,5)
  assert.ok(graph.nodes.some(n=>n.text==='thumb.test.ts'))
  for(const e of graph.edges){
    assert.ok(e.a===id||e.b===id)
    assert.equal(model.edges[e.index].from,e.a)
    assert.ok(graph.points[e.a].x<graph.points[e.b].x)
  }
  assert.equal(JSON.stringify(graph.local),local)
  const svg=artworkFile(graph,graph.points,model.direction,{getPropertyValue:()=>'#646464'})
  assert.match(svg,/Imported by/)
  assert.doesNotMatch(svg,/undefined|NaN/)
})
