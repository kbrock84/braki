import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { compiler } from '../site/model.js'
import { architecture, flowScope, roles } from '../site/architecture.js'
import { scene, studio, annotate, removeHints, remap } from '../site/studio.js'
import { artworkFile, size } from '../site/drawing.js'

const inspect=await compiler(await readFile(new URL('../dist/braki.wasm',import.meta.url)))
const sample=JSON.parse(await readFile(new URL('../site/braki-architecture.json',import.meta.url)))
function parse(source){
  const model=inspect('architecture.braki',source)
  assert.ok(model.valid,JSON.stringify(model.issues))
  assert.ok(!model.hasSteps)
  return model
}
const render=g=>artworkFile(g,g.points,'Right',{getPropertyValue:()=>'#777777'})

test('Braki report opens at system level with drillable components, evidence and end-to-end traces',()=>{
  const source=architecture(sample),model=parse(source),data=studio(source)
  const graph=scene(model,null,source,{trace:data.stories[1],size:n=>size(n,data)})
  assert.equal(graph.nodes.length,sample.nodes.length)
  assert.equal(graph.edges.filter(e=>e.hit).length,3)
  assert.match(render(graph),/External system/)
  assert.equal(data.architecture.links['sys2>sys5'].protocol,'HTTP POST /run · loopback')
  assert.equal(flowScope(model,data.stories[1]),null)
  assert.equal(flowScope(model,data.stories[2]),'sys1')
  assert.equal(scene(model,'sys1',source).nodes.length,2)
  const expanded=scene(model,null,annotate(source,d=>d.open.push('sys1','sys6')),{trace:data.stories[1]})
  assert.equal(expanded.edges.filter(e=>e.hit).length,4)
  assert.equal(expanded.frames.length,2)
  assert.match(render(expanded),/Run approval/)
})

test('calls from different components are bundled at system level and separate when expanded',()=>{
  const report=structuredClone(sample)
  report.links.unshift({from:'compiler',to:'bridge',action:'Check status',confidence:'inferred'})
  const source=architecture(report),model=parse(source)
  const graph=scene(model,null,source,{trace:studio(source).stories[1]})
  const bundle=graph.edges.find(e=>e.indices)
  assert.deepEqual(bundle.indices,[0,3])
  assert.ok(bundle.hit&&!bundle.dashed)
  assert.match(render(graph),/2 links/)
  const expanded=scene(model,null,source,{open:new Set(['sys1'])})
  assert.ok(expanded.edges.every(e=>!e.indices))
})

test('all architecture roles are drawing nodes and report strings cannot add workflow steps or SVG elements',()=>{
  const name='x"]\ny = run("no")\n// <script>bad</script>'
  const nodes=Object.keys(roles).map((type,i)=>({type,name,id:'a'+i,description:name,confidence:'inferred'}))
  const report={...sample,title:name,nodes,flows:[],links:[
    {from:'a0',to:'a1',action:name,confidence:'inferred',protocol:'test'}
  ]}
  const source=architecture(report),model=parse(source)
  assert.equal(model.nodes.length,nodes.length)
  assert.equal(model.edges.length,1)
  assert.equal(model.edges[0].dashed,true)
  const svg=render(scene(model,null,source))
  assert.doesNotMatch(svg,/<script>/)
  assert.match(svg,/Inferred/)
})

test('agent labels keep Braki references literal',()=>{
  const report=structuredClone(sample)
  report.title=report.nodes[0].name=report.nodes[1].name=report.links[0].action='Reads ${HOME}/.braki'
  const model=parse(architecture(report))
  assert.equal(model.title,report.title)
  assert.equal(model.nodes.find(n=>n.id==='sys4').text,report.title)
  assert.equal(model.nodes.find(n=>n.id==='sys1').text,report.title)
  assert.equal(model.edges[0].label,report.title)
})

test('reject unknown roles, missing evidence, repeated IDs and disconnected flow steps',()=>{
  for(const type of ['run','prompt','__proto__','constructor']){
    const report=structuredClone(sample)
    report.nodes[0].type=type
    assert.throws(()=>architecture(report),/role/)
  }
  const report=structuredClone(sample)
  report.nodes[1].evidence=[]
  assert.throws(()=>architecture(report),/evidence/)
  report.nodes[1].confidence='inferred'
  assert.ok(architecture(report))
  assert.throws(()=>architecture({...sample,nodes:sample.nodes.concat(sample.nodes)}),/unique/)
  assert.throws(()=>architecture({...sample,flows:[{name:'bad',steps:['drafts','agents']}]}),/Missing connection/)
})

test('delete or redirect a link without retaining misleading evidence',()=>{
  const source=architecture(sample),model=parse(source)
  const next=studio(removeHints(source,model,new Set([1]),['sys4']))
  assert.ok(!next.architecture.nodes.sys4)
  assert.ok(!next.architecture.links['sys2>sys4'])
  assert.equal(next.stories[0].edges.length,0)
  remap(next,'sys2>sys5','sys2>sys9')
  assert.ok(!next.architecture.links['sys2>sys5']&&!next.architecture.links['sys2>sys9'])
  assert.equal(next.stories[1].edges[0],'sys2>sys9')
})
