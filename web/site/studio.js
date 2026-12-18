import { view, positions, W, H } from './model.js'

// A drawing hint, ignored by the workflow engine. Do not interpolate unchecked
// source into CSS or SVG. Unknown fields are left alone on disk.
const line = /^\/\/ @studio\b([^\r\n]*)\r?$/m
export const hex = value => typeof value==='string' && /^#[0-9a-f]{6}$/i.test(value)
export const sides = ['top','right','bottom','left']
export const anchor = v => Array.isArray(v) && sides.includes(v[0]) && Number.isFinite(v[1]) && v[1]>=0 && v[1]<=1
export function studio(text) {
  let data={}
  const match=text.match(line)
  if(match) {
    try {
      const value=JSON.parse(match[1])
      data=value&&typeof value==='object'&&!Array.isArray(value)?value:{broken:true}
    } catch {data.broken=true}
  }
  const strings=a=>Array.isArray(a)?a.filter(v=>typeof v==='string'):[]
  if(data.architecture&&(!data.architecture.nodes||typeof data.architecture.nodes!=='object'||Array.isArray(data.architecture.nodes)))
    delete data.architecture
  data.open=strings(data.open)
  data.wires=Object.fromEntries(Object.entries(data.wires||{}).filter(([,v])=>v && typeof v==='object'&&!Array.isArray(v)))
  data.stories=(Array.isArray(data.stories)?data.stories:[]).filter(s=>typeof s?.name==='string'&&hex(s.color))
    .map(s=>({...s,edges:strings(s.edges)}))
  return data
}
export function annotate(text,edit) {
  const data=studio(text)
  if(data.broken) throw Error('Fix the JSON in the @studio comment before changing the canvas settings.')
  edit(data)
  if(!data.open.length)delete data.open
  if(!data.stories.length)delete data.stories
  if(!Object.keys(data.wires).length)delete data.wires
  const hint=Object.keys(data).length?'// @studio '+JSON.stringify(data):''
  if(line.test(text))return text.replace(line,()=>hint)
  return hint?text.trimEnd()+'\n'+hint+'\n':text
}

// Appending unrelated statements or moving them in Code must not detach
// stories. Only parallel wires with identical endpoints use an ordinal.
export function edgeKeys(model) {
  const seen=new Map()
  return model.edges.map(({from,to})=>{
    const key=from+'>'+to
    const index=seen.get(key)||0
    seen.set(key,index+1)
    return index?key+':'+index:key
  })
}
export function removeHints(text,model,deleted,ids=[]) {
  if(!line.test(text))return text
  const before=edgeKeys(model),after=edgeKeys({edges:model.edges.filter((_,i)=>!deleted.has(i))})
  const keys=new Map()
  let j=0
  before.forEach((k,i)=>{if(!deleted.has(i))keys.set(k,after[j++])})
  return annotate(text,data=>{
    for(const field of ['paths','notes','reviewed','diff'])if(data[field]&&typeof data[field]==='object'){
      for(const id of ids)delete data[field][id]
    }
    const architecture=data.architecture
    if(architecture?.nodes)for(const id of ids)delete architecture.nodes[id]
    if(architecture?.links)architecture.links=Object.fromEntries(Object.entries(architecture.links)
      .filter(([k])=>keys.has(k)).map(([k,v])=>[keys.get(k),v]))
    data.open=data.open.filter(id=>!ids.includes(id))
    data.wires=Object.fromEntries(Object.entries(data.wires).filter(([k])=>keys.has(k)).map(([k,v])=>[keys.get(k),v]))
    for(const s of data.stories)s.edges=s.edges.map(k=>keys.get(k)).filter(Boolean)
  })
}
// Dashed lines already live in the source. Only persist non-default canvas options.
export function wireStyle(data,look){
  const style={}
  if(data.route!=='elbow')style.route=data.route
  if(data.pattern==='dots')style.pattern='dots'
  if(data.tip!=='forward')style.tip=data.tip
  if(!data.auto)style.color=data.color
  for(const k of ['start','end'])if(data[k]!=='auto')
    style[k]=anchor(look[k])&&look[k][0]===data[k]?look[k]:[data[k],.5]
  return style
}

export function remap(data,oldKey,newKey) {
  // Evidence for the previous call does not establish the new relationship.
  if(data.architecture?.links)delete data.architecture.links[oldKey]
  if(data.wires[oldKey]){
    data.wires[newKey]=data.wires[oldKey]
    delete data.wires[oldKey]
  }
  for(const story of data.stories)story.edges=story.edges.map(k=>k===oldKey?newKey:k)
}

export function reachable(model,id,incoming=false) {
  const adj=new Map(),found=new Set(),queue=[id],seen=new Set(queue)
  const keys=edgeKeys(model)
  model.edges.forEach(({from,to},i)=>{
    const a=incoming?to:from,b=incoming?from:to
    if(!adj.has(a))adj.set(a,[])
    adj.get(a).push([b,keys[i]])
  })
  for(const v of queue)for(const [next,key] of adj.get(v)||[]){
    found.add(key)
    if(!seen.has(next)){queue.push(next);seen.add(next)}
  }
  return [...found]
}

export function nearestAnchor(p,r) {
  const x=(p.x-r.x)/r.w,y=(p.y-r.y)/r.h
  const d=[Math.abs(y)*r.h,Math.abs(1-x)*r.w,Math.abs(1-y)*r.h,Math.abs(x)*r.w]
  const side=d.indexOf(Math.min(...d))
  const at=Math.round((side%2?y:x)*20)/20
  return [sides[side],Math.min(.95,Math.max(.05,at))]
}
// Keep a new branch clear of existing siblings, even after manual positioning.
export function freePosition(graph,group,at,size){
  const x=Math.round(at.x-size.w/2)
  let y=Math.round(at.y-size.h/2)
  const obstacles=Object.entries(graph.local).filter(([id])=>graph.parents.get(id)===group)
    .map(([id,pos])=>({...graph.points[id],...pos})).sort((a,b)=>a.y-b.y)
  for(const p of obstacles){
    if(x+size.w+12>p.x&&x<p.x+p.w+12&&y+size.h+12>p.y&&y<p.y+p.h+12)y=p.y+p.h+30
  }
  return {x,y}
}

export function extent(points) {
  const boxes=Object.values(points)
  if(!boxes.length)return {x:0,y:0,w:W,h:H}
  const x=Math.min(...boxes.map(p=>p.x)),y=Math.min(...boxes.map(p=>p.y))
  return {x,y,w:Math.max(...boxes.map(p=>p.x+p.w))-x,h:Math.max(...boxes.map(p=>p.y+p.h))-y}
}

// Lay out one scope at a time. A group's position is the origin of its local
// coordinate space, so a frame drag edits one point, even for nested services.
function arrange({nodes,edges},sizes,direction,isMap,architecture,compact) {
  const horizontal=['Left','Right'].includes(direction)
  const reverse=['Up','Left'].includes(direction)
  const main=horizontal?'w':'h',cross=horizontal?'h':'w'
  const rank=new Map(),out=new Map(),degree=new Map(nodes.map(n=>[n.id,0]))
  for(const {a,b} of edges){
    if(a===b)continue
    if(!out.has(a))out.set(a,[])
    out.get(a).push(b);degree.set(b,degree.get(b)+1)
  }
  const ready=nodes.map(n=>n.id).filter(id=>!degree.get(id))
  const pending=new Set(degree.keys())
  let next=0
  while(pending.size){
    const id=ready[next]??pending.values().next().value
    if(next<ready.length)next++
    pending.delete(id)
    for(const b of out.get(id)||[])if(pending.has(b)){
      rank.set(b,Math.max(rank.get(b)||0,(rank.get(id)||0)+1))
      degree.set(b,degree.get(b)-1)
      if(!degree.get(b))ready.push(b)
    }
  }
  const bands=new Map()
  const rows=isMap?Math.max(3,Math.ceil(Math.sqrt(nodes.length*1.7))):Infinity
  const ordered=[...nodes].sort((a,b)=>(rank.get(a.id)||0)-(rank.get(b.id)||0))
  ordered.forEach(({id},i)=>{
    const r=isMap&&(!edges.length||nodes.length>16)?Math.floor(i/rows):rank.get(id)||0
    if(!bands.has(r))bands.set(r,[])
    bands.get(r).push(id)
  })
  const result=Object.create(null)
  const clearance=architecture?edges.reduce((gap,e)=>Math.max(gap,Math.min(22,e.label?.length||0)*7+48),90):106
  let start=0
  for(const ids of bands.values()){
    const depth=Math.max(...ids.map(id=>sizes[id][main]))
    const gap=isMap?24:compact?66:54
    let across=-ids.reduce((sum,id)=>sum+sizes[id][cross]+gap,-gap)/2
    for(const id of ids){
      const size=sizes[id],along=(reverse?-start-depth:start)+(depth-size[main])/2
      result[id]=horizontal?{x:along,y:across}:{x:across,y:along}
      across+=size[cross]+gap
    }
    start+=depth+(horizontal?clearance:compact?56:80)
  }
  return result
}

// Saved positions describe the user's collapsed layout. Reflow only when a
// growing frame runs into a sibling, without rewriting the saved coordinates.
function makeRoom(boxes,frames){
  const ids=Object.keys(boxes)
  const overlaps=(a,b)=>a.x<b.x+b.w+16&&b.x<a.x+a.w+16&&a.y<b.y+b.h+16&&b.y<a.y+a.h+16
  if(!frames.some(id=>ids.some(other=>id!==other&&overlaps(boxes[id],boxes[other]))))return
  const base=Object.fromEntries(ids.map(id=>[id,{...boxes[id]}]))
  // Each pair gets a separation constraint on its dominant axis. Processing
  // in coordinate order also propagates displacement through a row of cards.
  for(const [axis,span,gap] of [['x','w',122],['y','h',68]]){
    const order=ids.slice().sort((a,b)=>base[a][axis]-base[b][axis])
    for(const [i,id] of order.entries()){
      const a=base[id]
      for(let j=0;j<i;j++){
        const other=order[j],b=base[other]
        const horizontal=Math.abs(a.x-b.x)>=Math.abs(a.y-b.y)
        if(horizontal!==(axis==='x'))continue
        boxes[id][axis]=Math.max(boxes[id][axis],boxes[other][axis]+boxes[other][span]+gap)
      }
    }
  }
}

// Keep expansion preferences from other scopes intact. Direct children
// become frames, grandchildren remain cards until their parent is opened.
export function setExpansion(data,ids,expanded){
  const next=new Set(data.open)
  for(const id of ids)if(expanded)next.add(id);else next.delete(id)
  data.open=[...next]
}

export function scene(model,scope,text,options={}) {
  const data=options.data||studio(text),open=options.open||new Set(data.open)
  const hints=options.hints||positions(text),expandable=[]
  const local=Object.create(null),points=Object.create(null),parents=new Map(),frames=[],nodes=[]
  const keys=edgeKeys(model)
  const byId=new Map(model.nodes.map(n=>[n.id,n]))
  const children=new Map()
  for(const node of model.nodes)if(node.group)children.set(node.group,(children.get(node.group)||0)+1)
  function collect(group){
    const graph=view(model,group)
    if(options.include){
      graph.nodes=graph.nodes.filter(n=>options.include.has(n.id))
      graph.edges=graph.edges.filter(e=>options.include.has(e.from)&&options.include.has(e.to))
    }
    const sizes=Object.create(null),sub=new Map(),grown=[]
    for(const n of graph.nodes){
      const groupCard=n.kind==='group',expandableHere=group===scope&&(groupCard||n.file&&options.embed)
      if(expandableHere)expandable.push(n.id)
      const expanded=open.has(n.id)&&(expandableHere||options.open&&groupCard)
      if(expanded&&groupCard){
        grown.push(n.id)
        const content=collect(n.id)
        sub.set(n.id,content)
        const bounds=extent(content.boxes)
        sizes[n.id]={w:Math.max(245,bounds.x+bounds.w+44),h:Math.max(128,bounds.y+bounds.h+74)}
      }else if(expanded&&n.file){
        const preview=options.embed(n)
        sizes[n.id]={w:preview.w,h:preview.h}
        sub.set(n.id,{preview})
        grown.push(n.id)
      }else sizes[n.id]=options.size?.(n,group!==scope)||{w:W,h:H}
    }
    // Stack the internals of a system vertically so opening several adjacent
    // systems does not multiply the width of the overview by their depth.
    const compact=group!==scope&&!!data.architecture
    const direction=compact&&['Left','Right'].includes(model.direction)?'Down':model.direction
    const initial=arrange(graph,sizes,direction,!!data.map,!!data.architecture&&!grown.length,compact)
    // Within an expanded frame, reserve empty space left by an intentional drag.
    if(group!==scope&&graph.nodes.length){
      const x=Math.min(...Object.values(initial).map(p=>p.x))
      const y=Math.min(...Object.values(initial).map(p=>p.y))
      for(const p of Object.values(initial)){p.x-=x;p.y-=y}
    }
    const boxes=Object.create(null)
    for(const n of graph.nodes){
      const id=n.id,at=Object.hasOwn(hints,id)?hints[id]:initial[id]
      parents.set(id,group)
      boxes[id]={x:Math.round(at.x),y:Math.round(at.y),...sizes[id]}
    }
    if(grown.length&&graph.nodes.some(n=>Object.hasOwn(hints,n.id)))makeRoom(boxes,grown)
    for(const [id,p] of Object.entries(boxes))local[id]={x:p.x,y:p.y}
    if(group!==scope){
      const b=extent(boxes)
      for(const [id,p] of Object.entries(boxes)){
        p.x-=Math.min(0,b.x);p.y-=Math.min(0,b.y)
        local[id]={x:p.x,y:p.y}
      }
    }
    return {graph,boxes,sub}
  }
  function place(level,offset){
    for(const n of level.graph.nodes){
      const id=n.id,r=level.boxes[id],nested=level.sub.get(id)
      const p=points[id]={...r,x:r.x+offset.x,y:r.y+offset.y}
      const node={...n,count:children.get(id)||0,inside:parents.get(id)!==scope}
      if(!nested){nodes.push(node);continue}
      if(nested.preview){
        frames.push({...node,preview:nested.preview,count:nested.preview.count})
        continue
      }
      frames.push(node)
      place(nested,{x:p.x+22,y:p.y+50})
    }
  }
  place(collect(scope),{x:0,y:0})
  function visible(id){
    while(id&&id!==scope){
      if(Object.hasOwn(points,id))return id
      id=byId.get(id)?.group
    }
  }
  const edges=[],bundles=new Map()
  const highlighted=new Set(options.trace?.edges)
  model.edges.forEach((edge,index)=>{
    if(options.include&&(!options.include.has(edge.from)||!options.include.has(edge.to)))return
    const a=visible(edge.from),b=visible(edge.to)
    if(!a||!b||(a===b&&(edge.from!==a||edge.to!==b)))return
    const key=keys[index],hit=highlighted.has(key)
    const info={...edge,a,b,index,key,look:data.wires[key]||{},hit,muted:!!options.trace&&!hit,trace:hit?options.trace.color:null}
    if(data.architecture||data.map&&(a!==edge.from||b!==edge.to)){
      const pair=a+'>'+b
      if(bundles.has(pair)){
        const bundle=bundles.get(pair)
        bundle.indices??=[bundle.index]
        bundle.indices.push(index)
        if(data.architecture)bundle.dashed&&=edge.dashed
        if(hit){bundle.hit=true;bundle.muted=false;bundle.trace=options.trace.color}
        return
      }
      if(data.map)info.indices=[index]
      bundles.set(pair,info)
    }
    edges.push(info)
  })
  return {nodes,edges,frames,points,local,parents,byId,scope,data,expandable}
}
