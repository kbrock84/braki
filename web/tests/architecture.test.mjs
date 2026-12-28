import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { append, compiler } from '../src/diagram/model.js'
import { architecture, flowScope, nameSystems, roles } from '../src/features/architecture/architecture.js'
import { scene, studio, annotate, removeHints, remap } from '../src/diagram/studio.js'
import { artworkFile, size } from '../src/canvas/drawing.js'

const inspect=await compiler(await readFile(new URL('../dist/braki.wasm',import.meta.url)))
const sample=JSON.parse(await readFile(new URL('../public/braki-architecture.json',import.meta.url)))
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
  assert.equal(data.architecture.links['canvas>bridge'].protocol,'HTTP POST /run · loopback')
  assert.equal(flowScope(model,data.stories[1]),null)
  assert.equal(flowScope(model,data.stories[2]),'editor')
  assert.equal(scene(model,'editor',source).nodes.length,2)
  const expanded=scene(model,null,annotate(source,d=>d.open.push('editor','run')),{trace:data.stories[1]})
  assert.equal(expanded.edges.filter(e=>e.hit).length,4)
  assert.equal(expanded.frames.length,2)
  assert.match(render(expanded),/Run approval/)
})

test('the public example traces browser checks and native runs to Blood sources',()=>{
  const {architecture:{nodes},stories}=studio(architecture(sample))
  assert.ok(nodes.compiler.evidence.some(ref=>ref.startsWith('blood/wasm/')))
  assert.ok(nodes.scheduler.evidence.some(ref=>ref.startsWith('blood/cli/')))
  assert.ok(stories.some(story=>story.edges.at(-1)==='scheduler>scripts'))
})

test('calls from different components are bundled at system level and separate when expanded',()=>{
  const report=structuredClone(sample)
  report.links.unshift({from:'compiler',to:'bridge',action:'Check status',confidence:'inferred'})
  const source=architecture(report),model=parse(source)
  const graph=scene(model,null,source,{trace:studio(source).stories[1]})
  const bundle=graph.edges.find(e=>e.indices)
  assert.deepEqual(bundle.indices,[2,4])
  assert.ok(bundle.hit&&!bundle.dashed)
  assert.match(render(graph),/2 links/)
  const expanded=scene(model,null,source,{open:new Set(['editor'])})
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
  assert.equal(model.nodes.find(n=>n.id==='drafts').text,report.title)
  assert.equal(model.nodes.find(n=>n.id==='editor').text,report.title)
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
  const next=studio(removeHints(source,model,new Set([2]),['drafts']))
  assert.ok(!next.architecture.nodes.drafts)
  assert.ok(!next.architecture.links['canvas>drafts'])
  assert.equal(next.stories[0].edges.length,0)
  remap(next,'canvas>bridge','canvas>agents')
  assert.ok(!next.architecture.links['canvas>bridge']&&!next.architecture.links['canvas>agents'])
  assert.equal(next.stories[1].edges[0],'canvas>agents')
})

test('new blocks and arrows remain above the editor metadata',()=>{
  const source=architecture(sample)
  const next=append(source,parse(source),null,'{editor} > {agents}')
  assert.ok(next.indexOf('{editor} > {agents}')<next.indexOf('// @studio'))
  assert.equal(parse(next).edges.length,sample.links.length+1)
  assert.deepEqual(studio(next),studio(source))
})

test('the importer preserves useful IDs, reserves collisions and keeps internal arrows with their owners',()=>{
  const node=(id,name,components)=>({id,name,components,type:'service',description:'Design',confidence:'inferred'})
  const source=architecture({...sample,nodes:[
    node('workflow-sdk','Workflow SDK',[
      node('runtime','Runtime',[node('sys1','Task poller'),node('task_poller','Existing')]),
      node('constructor','Task poller')
    ]),node('api','API')
  ],links:[{from:'sys1',to:'task_poller',action:'Notify',confidence:'inferred'},
    {from:'constructor',to:'api',action:'Commit',confidence:'inferred'}],
    flows:[{name:'Poll',steps:['sys1','task_poller']}]})
  const model=parse(source)
  assert.match(source,/workflow_sdk = group/)
  assert.match(source,/^    \{task_poller_2\} ~"Notify"~> \{task_poller\}/m)
  assert.match(source,/^\{task_poller_3\} ~"Commit"~> \{api\}/m)
  assert.equal(flowScope(model,studio(source).stories[0]),'runtime')
  const portable=parse(source.split('// @studio')[0])
  assert.deepEqual(portable.nodes,model.nodes)
  assert.deepEqual(portable.edges,model.edges)
})

test('legacy IDs change in source and view settings without touching user prose or type names',()=>{
  const source=annotate(`diagram[sys1 🚚]
sys1 = group[Worker pools] {
  sys2 = worker[Worker]
  sys3 = worker[Worker]
  { sys2 } -"sys2 > {sys3}"> {sys3}
}
worker = [Existing]
// sys2 must stay in this comment
// @position sys1 18 24
`,d=>{
    d.architecture={nodes:{sys1:{type:'service'},sys2:{type:'worker'},sys3:{type:'worker'}},
      links:{'sys2>sys3':{evidence:['sys1']}}}
    d.open=['sys1']
    d.nested={'[null]':['sys2']}
    const view='[null,"sys1","sys2"]'
    d.layouts={[view]:{sys1:{x:10,y:9}}}
    d.wires={'sys2>sys3:1':{color:'#223344'}}
    d.bends={[view]:{'sys2>sys3':[[10,40],[100,40]]}}
    d.docks={[view]:{'sys2>sys3':{start:['right',.5]}}}
    d.stories=[{name:'sys1',edges:['sys2>sys3'],color:'#112233'}]
  })
  const result=nameSystems(source,parse(source)),g=parse(result),d=studio(result)
  assert.equal(g.title,'sys1 🚚')
  assert.equal(g.edges[0].label,'sys2 > {sys3}')
  assert.match(result,/\/\/ sys2 must stay/)
  assert.match(result,/\/\/ @position worker_pools 18 24/)
  assert.deepEqual(d.open,['worker_pools'])
  assert.deepEqual(d.nested['[null]'],['worker_2'])
  assert.equal(g.nodes.find(n=>n.id==='worker_2').kind,'worker')
  const key='worker_2>worker_3',view='[null,"worker_2","worker_pools"]'
  assert.deepEqual(d.architecture.links[key].evidence,['sys1'])
  assert.equal(d.architecture.nodes.worker_3.type,'worker')
  assert.equal(d.wires[key+':1'].color,'#223344')
  assert.equal(d.layouts[view].worker_pools.y,9)
  assert.deepEqual(d.bends[view][key][0],[10,40])
  assert.deepEqual(d.docks[view][key].start,['right',.5])
  assert.deepEqual(d.stories[0].edges,[key])
  assert.equal(nameSystems(result,g),result)
})
