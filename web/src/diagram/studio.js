import { layoutOptions, layoutView, setLayoutOptions } from './layout.js'
import { arrange } from '../canvas/arrange.js'
import { view, position, positions, W, H } from './model.js'
import { anchor, sides, portSpace, preferSides } from '../canvas/routing.js'
export { anchor, sides } from '../canvas/routing.js'

// A drawing hint, ignored by the workflow engine. Do not interpolate unchecked
// source into CSS or SVG. Unknown fields are left alone on disk.
const line = /^\/\/ @studio\b([^\r\n]*)\r?$/m
export const hex = value => typeof value==='string' && /^#[0-9a-f]{6}$/i.test(value)

const record=value=>value&&typeof value==='object'&&!Array.isArray(value)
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
  if(!record(data.layoutOptions))delete data.layoutOptions
  if(!record(data.layouts))delete data.layouts
  if(!record(data.noteFonts))delete data.noteFonts
  if(record(data.nested)){
    for(const [key,value] of Object.entries(data.nested))data.nested[key]=strings(value)
  }else delete data.nested
  for(const field of ['docks','bends']){
    if(!record(data[field]))delete data[field]
    else for(const [key,view] of Object.entries(data[field]))if(!record(view))delete data[field][key]
  }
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
  if(data.nested){
    for(const [key,ids] of Object.entries(data.nested))if(!ids.length)delete data.nested[key]
    if(!Object.keys(data.nested).length)delete data.nested
  }
  if(!data.stories.length)delete data.stories
  if(!Object.keys(data.wires).length)delete data.wires
  if(data.noteFonts&&!Object.keys(data.noteFonts).length)delete data.noteFonts
  if(data.bends){
    for(const [key,view] of Object.entries(data.bends))if(!Object.keys(view).length)delete data.bends[key]
    if(!Object.keys(data.bends).length)delete data.bends
  }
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
  // Anonymous blocks are numbered in source order. Keep later notes' hints
  // with their original text when a preceding block disappears.
  const removed=ids.filter(id=>id.startsWith('#')).map(id=>Number(id.slice(1)))
  const shift=id=>{
    if(!id.startsWith('#'))return id
    const index=Number(id.slice(1))
    return '#'+(index-removed.filter(i=>i<index).length)
  }
  const survivors=entries=>Object.fromEntries(Object.entries(entries)
    .filter(([id])=>!ids.includes(id)).map(([id,value])=>[shift(id),value]))
  if(removed.length)text=text.replace(/^\/\/ @position (#\d+) /gm,(_,id)=>'// @position '+shift(id)+' ')
  if(!line.test(text))return text
  const before=edgeKeys(model),after=edgeKeys({edges:model.edges.filter((_,i)=>!deleted.has(i))})
  const keys=new Map()
  let j=0
  before.forEach((k,i)=>{if(!deleted.has(i))keys.set(k,after[j++])})
  return annotate(text,data=>{
    if(data.noteFonts)data.noteFonts=survivors(data.noteFonts)
    for(const field of ['paths','notes','reviewed','diff'])if(data[field]&&typeof data[field]==='object'){
      for(const id of ids)delete data[field][id]
    }
    const architecture=data.architecture
    if(architecture?.nodes)for(const id of ids)delete architecture.nodes[id]
    if(architecture?.links)architecture.links=Object.fromEntries(Object.entries(architecture.links)
      .filter(([k])=>keys.has(k)).map(([k,v])=>[keys.get(k),v]))
    data.open=data.open.filter(id=>!ids.includes(id))
    for(const id of ids){
      delete data.nested?.[JSON.stringify([id])]
      delete data.layoutOptions?.[JSON.stringify([id])]
    }
    for(const [key,list] of Object.entries(data.nested||{}))data.nested[key]=list.filter(id=>!ids.includes(id))
    for(const settings of [data.docks,data.bends])for(const [view,entries] of Object.entries(settings||{})){
      settings[view]=Object.fromEntries(Object.entries(entries).filter(([k])=>keys.has(k)).map(([k,v])=>[keys.get(k),v]))
    }
    for(const [key,layout] of Object.entries(data.layouts||{})){
      if(!record(layout))continue
      data.layouts[key]=survivors(layout)
      let state
      try{state=JSON.parse(key)}catch{continue}
      if(Array.isArray(state)&&state.some(id=>ids.includes(id)))delete data.layouts[key]
    }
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

export function setBend(data,view,key,pairs){
  if(!pairs)return delete data.bends?.[view]?.[key]
  data.bends??={}
  data.bends[view]??={}
  data.bends[view][key]=pairs
}

export function remap(data,oldKey,newKey) {
  // Evidence for the previous call does not establish the new relationship.
  if(data.architecture?.links)delete data.architecture.links[oldKey]
  for(const view of Object.values(data.bends||{}))delete view[oldKey]
  for(const docks of Object.values(data.docks||{}))if(record(docks)&&docks[oldKey]){
    docks[newKey]=docks[oldKey]
    delete docks[oldKey]
  }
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

// Frames are painted parent first. A drop belongs to the innermost
// editable frame under the pointer, even when the source is elsewhere.
export function dropPoint(graph,p){
  for(let i=graph.frames.length-1;i>=0;i--){
    const {id,preview}=graph.frames[i],r=graph.points[id]
    if(preview||p.x<r.x||p.x>r.x+r.w||p.y<r.y||p.y>r.y+r.h)continue
    return {x:p.x-r.x-graph.inset.x,y:p.y-r.y-r.insetY,group:id}
  }
  return p
}

// A frame border is a real target. At low zoom the usual card hit area
// can extend past that border, so resolve exact hits before proximity.
export function connectionTarget(graph,p,scale,direct){
  const {points}=graph
  const distance=id=>{
    const r=points[id]
    return Math.max(r.x-p.x,p.x-r.x-r.w,r.y-p.y,p.y-r.y-r.h)
  }
  if(direct&&points[direct]&&distance(direct)<=0)return direct
  const gap=10/scale
  let target,nearest=Infinity
  for(const {id} of graph.nodes){
    const d=distance(id)
    if(d<=0)return id
    if(d<=gap&&d<nearest){target=id;nearest=d}
  }
  // A runnable workflow can only connect steps. Empty space inside a
  // frame is a common place to release the + handle to add a new step.
  if(graph.workflow)return target
  // Frames are painted parent first. Prefer the innermost visible border.
  for(let i=graph.frames.length-1;i>=0;i--){
    const {id}=graph.frames[i]
    const d=distance(id)
    if(d<=0){
      if(graph.frames[i].preview||p.y<=points[id].y+36||d>=-Math.min(gap,12))return id
      return target
    }
    if(d<=gap&&d<=nearest){target=id;nearest=d}
  }
  return target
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

// Saved positions describe the user's collapsed layout. Reflow only when a
// growing frame runs into a sibling, without rewriting the saved coordinates.
function makeRoom(boxes,frames,fixed){
  const ids=Object.keys(boxes).filter(id=>!fixed.has(id))
  const overlaps=(a,b)=>a.x<b.x+b.w+16&&b.x<a.x+a.w+16&&a.y<b.y+b.h+16&&b.y<a.y+a.h+16
  if(!frames.some(id=>ids.some(other=>id!==other&&overlaps(boxes[id],boxes[other]))))return
  const base=Object.fromEntries(ids.map(id=>[id,{...boxes[id]}]))
  // Each pair gets a separation constraint on its dominant axis. Processing
  // in coordinate order also propagates displacement through a row of cards.
  const crowded=ids.some(id=>boxes[id].natural)
  for(const [axis,span,gap] of [['x','w',crowded?196:122],['y','h',crowded?104:68]]){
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

// Opening a child inside a frame is independent of opening the same child
// when working in its parent. Bulk expansion only touches the current level.
export function setExpansion(data,ids,expanded,graph){
  const key=JSON.stringify([graph?.scope??null])
  const next=new Set(data.open),nested=new Set(data.nested?.[key])
  for(const id of ids){
    const target=graph&&!graph.expandable.includes(id)?nested:next
    if(expanded)target.add(id)
    else target.delete(id)
  }
  if(graph&&!expanded){
    const closing=new Set(ids)
    for(const id of nested){
      for(let p=graph.parents.get(id);p&&p!==graph.scope;p=graph.parents.get(p)){
        if(closing.has(p)){nested.delete(id);break}
      }
    }
  }
  data.open=[...next]
  if(nested.size||data.nested?.[key]){
    data.nested??={}
    data.nested[key]=[...nested]
  }
}

// Sweep across the flow. Nudge automatic placements past obstacles without
// pulling a note into a rank or disturbing the user's other manual positions.
function avoidNotes(boxes,moving,hints,direction) {
  const [axis,span,cross,width]=['Right','Left'].includes(direction)?['y','h','x','w']:['x','w','y','h']
  const obstacles=Object.keys(boxes).filter(id=>Object.hasOwn(hints,id)).map(id=>boxes[id])
  const automatic=moving.filter(n=>!Object.hasOwn(hints,n.id)).map(n=>boxes[n.id])
  obstacles.sort((a,b)=>a[axis]-b[axis])
  automatic.sort((a,b)=>a[axis]-b[axis])
  for(const p of automatic){
    for(const other of obstacles){
      if(p[cross]+p[width]+20<=other[cross]||p[cross]>=other[cross]+other[width]+20)continue
      if(p[axis]+p[span]+20>other[axis]&&p[axis]<other[axis]+other[span]+20)
        p[axis]=other[axis]+other[span]+36
    }
    const before=obstacles.findIndex(b=>b[axis]>p[axis])
    obstacles.splice(before<0?obstacles.length:before,0,p)
  }
}

function loosePositions(graph) {
  return Object.fromEntries(Object.entries(graph.local).filter(([id])=>graph.loose.has(id)))
}

// Changing the algorithm also changes the layout key. Carry only loose notes
// into the target view, preserving that view's other saved placements.
export function switchLayout(text,nodes,graph,choice) {
  const {layoutKey}=layoutView(graph.scope,graph.frames.map(n=>n.id),choice)
  const notes=loosePositions(graph)
  const next=annotate(text,data=>{
    setLayoutOptions(data,graph.scope,choice)
    if(layoutKey&&Object.keys(notes).length){
      data.layouts??={}
      data.layouts[layoutKey]={...data.layouts[layoutKey],...notes}
    }
  })
  return !layoutKey&&Object.keys(notes).length?position(next,nodes,notes):next
}

// Keep the base layout in @position for older clients. An expanded view has
// its own positions, keyed by scope and the set of visible frames (order-free).
// An empty override asks for automatic layout even if the base has hints.
export function saveLayout(text,nodes,graph,points){
  // Auto layout releases pinned ports only in the current view. The empty
  // override leaves colors, line styles and pins in other views intact.
  const pins=graph.data.docks?.[graph.portKey]||graph.edges.some(e=>anchor(e.look.start)||anchor(e.look.end))
  if(!points&&(pins||graph.data.bends?.[graph.portKey])){
    text=annotate(text,d=>{
      delete d.bends?.[graph.portKey]
      if(pins){
        d.docks??={}
        d.docks[graph.portKey]={}
      }
    })
  }
  const keep=points||loosePositions(graph)
  if(!graph.layoutKey){
    const clear=points?{}:Object.fromEntries(Object.keys(graph.local).map(id=>[id,null]))
    return position(text,nodes,{...clear,...keep})
  }
  return annotate(text,data=>{
    data.layouts??={}
    const previous=data.layouts[graph.layoutKey]
    const layout=Object.assign(Object.create(null),record(previous)?previous:{})
    for(const id of Object.keys(graph.local))delete layout[id]
    for(const [id,p] of Object.entries(keep))layout[id]={x:Math.round(p.x),y:Math.round(p.y)}
    data.layouts[graph.layoutKey]=layout
  })
}

export function scene(model,scope,text,options={}) {
  const data=options.data||studio(text),open=options.open||new Set(data.open)
  const root=view(model,scope),views=new Map([[scope,root]])
  const canExpand=n=>(!options.include||options.include.has(n.id))&&(n.kind==='group'||n.file&&options.embed)
  const expandable=root.nodes.filter(canExpand).map(n=>n.id)
  const opened=new Set(expandable.filter(id=>open.has(id)))
  const nested=options.open||new Set(data.nested?.[JSON.stringify([scope])])
  // Walk only visible branches. Hidden descendants must not change the
  // layout, pins or manual routes for their collapsed parent.
  if(nested.size)for(const id of opened){
    const inner=view(model,id)
    views.set(id,inner)
    for(const n of inner.nodes)if(nested.has(n.id)&&canExpand(n))opened.add(n.id)
  }
  const layout=layoutOptions(data,scope)
  const flow=layout.direction==='source'?model.direction:layout.direction
  const {portKey,layoutKey,separate}=layoutView(scope,opened,layout)
  const docks=data.docks?.[portKey]??(separate?{}:undefined)
  const saved=layoutKey&&data.layouts?.[layoutKey]
  const custom=!options.hints&&record(saved)
  const hints=options.hints||(custom?Object.fromEntries(Object.entries(saved)
    .filter(([,p])=>Number.isSafeInteger(p?.x)&&Number.isSafeInteger(p?.y))):separate?{}:positions(text))
  // Leave space to route across the top and outside a package's files.
  const workflow=model.hasSteps
  const inset=data.map?{x:52,y:92}:{x:workflow?26:22,y:50}
  const local=Object.create(null),points=Object.create(null),parents=new Map(),frames=[],nodes=[]
  const keys=edgeKeys(model)
  const byId=new Map(model.nodes.map(n=>[n.id,n]))
  const loose=new Set(model.nodes.filter(n=>n.kind==='note').map(n=>n.id))
  for(const edge of model.edges){loose.delete(edge.from);loose.delete(edge.to)}
  const children=new Map()
  for(const node of model.nodes)if(node.group)children.set(node.group,(children.get(node.group)||0)+1)
  let room
  // Keep a collapsed child's tab below its frame title and collapse control.
  function frameTop(graph){
    const tabs=graph.nodes.some(n=>canExpand(n)&&!opened.has(n.id))
    // Leave room below the frame title for incoming horizontal runs.
    if(workflow&&flow==='Down')return graph.nodes.length>2||tabs?116:88
    return tabs?Math.max(80,inset.y):inset.y
  }
  function collect(group){
    if(!views.has(group))views.set(group,view(model,group))
    const graph=views.get(group)
    if(options.include){
      graph.nodes=graph.nodes.filter(n=>options.include.has(n.id))
      graph.edges=graph.edges.filter(e=>options.include.has(e.from)&&options.include.has(e.to))
    }
    const sizes=Object.create(null),sub=new Map(),grown=[]
    for(const n of graph.nodes){
      const groupCard=n.kind==='group',expanded=opened.has(n.id)
      if(expanded&&groupCard){
        grown.push(n.id)
        const content=collect(n.id)
        sub.set(n.id,content)
        const bounds=extent(content.boxes)
        const insetY=frameTop(content.graph)
        sizes[n.id]={w:Math.max(245,bounds.x+bounds.w+2*inset.x),h:Math.max(128,bounds.y+bounds.h+insetY+inset.x+2),insetY}
      }else if(expanded&&n.file){
        const preview=options.embed(n)
        sizes[n.id]={w:preview.w,h:preview.h}
        sub.set(n.id,{preview})
        grown.push(n.id)
      }else {
        const natural=options.size?.(n,group!==scope)||{w:W,h:H}
        const space=room?.get(n.id)
        if(space&&(space.w>natural.w||space.h>natural.h)){
          sizes[n.id]={w:Math.max(space.w,natural.w),h:Math.max(space.h,natural.h),natural}
          grown.push(n.id)
        }else sizes[n.id]=natural
      }
    }
    // Stack the internals of a system vertically so opening several adjacent
    // systems does not multiply the width of the overview by their depth.
    const compact=group!==scope&&!!data.architecture
    const direction=compact&&['Left','Right'].includes(flow)?'Down':flow
    const fixed=new Set(graph.nodes.filter(n=>loose.has(n.id)&&Object.hasOwn(hints,n.id)).map(n=>n.id))
    const moving=fixed.size?graph.nodes.filter(n=>!fixed.has(n.id)):graph.nodes
    const initial=arrange({nodes:moving,edges:graph.edges},sizes,direction,{
      isMap:!!data.map,architecture:!!data.architecture,compact,expanded:opened.size>0,
      method:group===scope?layout.method:'auto'
    })
    // Within an expanded frame, reserve empty space left by an intentional drag.
    if(group!==scope&&moving.length){
      const x=Math.min(...Object.values(initial).map(p=>p.x))
      const y=Math.min(...Object.values(initial).map(p=>p.y))
      // Leave a routing lane below the frame header. Put it in the
      // automatic positions so existing user coordinates keep their origin.
      const lane=compact?96-frameTop(graph):0
      for(const p of Object.values(initial)){p.x-=x;p.y+=lane-y}
    }
    const boxes=Object.create(null)
    for(const n of graph.nodes){
      const id=n.id,at=Object.hasOwn(hints,id)?hints[id]:initial[id]
      parents.set(id,group)
      boxes[id]={x:Math.round(at.x),y:Math.round(at.y),...sizes[id]}
    }
    if(!custom&&opened.size&&grown.length&&graph.nodes.some(n=>Object.hasOwn(hints,n.id)))makeRoom(boxes,grown,fixed)
    if(fixed.size)avoidNotes(boxes,moving,hints,direction)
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
      place(nested,{x:p.x+inset.x,y:p.y+p.insetY})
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
    let look=data.wires[key]||{}
    if(record(docks))look={...look,start:docks[key]?.start,end:docks[key]?.end}
    const bend=data.bends?.[portKey]?.[key]
    const info={...edge,a,b,index,key,look,bend,hit,muted:!!options.trace&&!hit,trace:hit?options.trace.color:null}
    if(data.architecture||a!==edge.from||b!==edge.to){
      // Fold only equivalent branches. Preserve distinct outcomes, labels
      // and line styles, even when they now share two visible endpoints.
      const pair=data.architecture||data.map?a+'>'+b:JSON.stringify([
        a,b,edge.outcome,edge.label,edge.dashed,edge.arrow,edge.back,
        look.color,look.route,look.pattern,look.tip,look.start,look.end,bend
      ])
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
  const toggles=new Set([...frames,...nodes].filter(canExpand).map(n=>n.id))
  const result={nodes,edges,workflow,frames,points,local,parents,byId,scope,data,inset,expandable,toggles,layoutKey,portKey,layout,direction:flow,loose}
  Object.assign(result,preferSides(result))
  // A second placement pass uses visible port counts. Reuse the projected
  // edges and views and leave the saved coordinates untouched.
  if(!data.map||options.allLinks){
    room=portSpace(result,flow)
    if(room.size){
      nodes.length=frames.length=0
      place(collect(scope),{x:0,y:0})
      Object.assign(result,preferSides(result))
    }
  }
  return result
}
