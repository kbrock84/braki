import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cases, draw, metrics } from '../bench/layout.mjs'
import { saveLayout, annotate, setBend, setExpansion } from '../src/diagram/studio.js'
import { slide } from '../src/canvas/bends.js'

test('automatic layers give a shared destination separate, ordered ports',()=>{
  const stats=metrics(draw(cases.hub()))
  assert.equal(stats.edges,20)
  assert.equal(stats.cross,0)
  assert.equal(stats.ports,0)
  assert.equal(stats.same,0)
})

test('interleaved layers, feedback and service frames keep their wires clear of cards',()=>{
  for(const key of ['braid','down','return','services','partial','overview']){
    const {g,paths}=draw(cases[key]())
    assert.equal(paths.size,g.edges.length,key)
    const stats=metrics({g,paths})
    assert.equal(stats.blocked,0,key)
    assert.equal(stats.same,0,key)
    assert.ok(stats.near<6,key)
  }
})

test('incoming and outgoing lines stay separate around a busy block',()=>{
  // One close branch and two long routes turn into the same narrow aisle.
  // Mirror it to exercise both left and right ports without changing flow.
  for(const sign of [-1,1])for(const compact of [false,true]){
    const cards=[[0,0],[298,0],[298,-165],[0,-165],[798,-123],[798,-221],[830,112]]
    const links=[[2,0],[0,4],[0,5],[0,6],[3,5],[2,1],[3,0]]
    const chart=['diagram[Fan](right)',
      ...cards.map((_,i)=>'n'+i+' = [Block '+i+'](box)'),
      ...links.map(([a,b])=>'{n'+a+'} > {n'+b+'}'),
      ...cards.map(([x,y],i)=>'// @position n'+i+' '+sign*x+' '+y)
    ].join('\n')+'\n'
    const source=compact?annotate(chart,d=>{d.map=true}):chart
    const drawing=draw(source)
    const {paths,g}=drawing
    const fan=new Map([...paths].filter(([index])=>index<4))
    const local=metrics({...drawing,paths:fan})
    assert.equal(local.cross,0)
    assert.equal(local.same,0)
    assert.equal(local.blocked,0)
    assert.equal(local.near,0)
    const detour=paths.get(2)
    assert.equal(detour.start[2],sign)
    const pinned=annotate(source,d=>{
      d.wires[detour.edge.key]={start:[sign===1?'right':'left',.5]}
    })
    const moved=draw(pinned)
    assert.equal(moved.paths.get(2).start[1],g.points.n0.y+g.points.n0.h/2)
  }
})

test('collapsed package labels stay clear of unrelated wires, cards and each other',()=>{
  const m=draw(cases.bundles(),{all:false})
  const labels=[...m.paths.values()].filter(p=>p.labelBox&&!p.labelBox.detail)
  assert.ok(labels.length>=8)
  assert.equal(metrics(m).covered,0)
})

test('file import and change maps keep all dependencies, with bounded congestion',()=>{
  for(const key of ['review','files','grouped','large','limit']){
    const m=draw(cases[key]())
    const stats=metrics(m)
    assert.equal(stats.edges,m.model.edges.length,key)
    assert.equal(m.paths.size,stats.edges,key)
    assert.equal(stats.blocked,0,key)
    assert.equal(stats.ports,0,key)
    assert.equal(stats.same,0,key+' '+JSON.stringify(stats))
    for(const {pairs} of m.paths.values()){
      assert.ok(pairs?.length>=2,key)
      for(let i=1;i<pairs.length;i++){
        const [x,y]=pairs[i-1],[u,v]=pairs[i]
        assert.ok(x===u||y===v,key)
      }
    }
  }
})

test('moving packages and files survives review, collapse and reopen until Auto layout',()=>{
  const text=cases.grouped()
  const {g,model}=draw(text)
  const frame=g.frames[0].id
  const id=g.nodes.find(n=>g.parents.get(n.id)===frame).id
  const local={...g.local,[frame]:{x:-1800,y:20},[id]:{x:200,y:100}}
  const moved=saveLayout(text,model.nodes,g,local)
  const closed=annotate(moved,d=>setExpansion(d,[frame],false))
  assert.ok(!draw(closed).g.points[id])
  const opened=annotate(closed,d=>setExpansion(d,[frame],true))
  const restored=draw(opened)
  assert.deepEqual(restored.g.local[frame],local[frame])
  assert.deepEqual(restored.g.local[id],local[id])
  assert.deepEqual(restored.g.data.diff,g.data.diff)
  const reset=saveLayout(opened,restored.model.nodes,restored.g,null)
  assert.deepEqual(draw(reset).g.local,g.local)
})

test('a graph edit retains a manual route across Overview and All links',()=>{
  const text=cases.review()
  const {g,paths}=draw(text)
  const {edge,pairs}=Array.from(paths.values()).find(p=>p.pairs.length===2)
  const detour=slide(pairs,0,14,14)
  const changed=annotate(text,d=>setBend(d,g.portKey,edge.key,detour))
  const overview=draw(changed,{all:false})
  assert.ok(overview.g.columns.length)
  assert.equal(overview.g.edges.length,0)
  const reopened=draw(changed)
  assert.deepEqual(reopened.paths.get(edge.index).pairs,detour)
  assert.deepEqual(reopened.g.data.diff,g.data.diff)
})
