import { placeLabels } from './labels.js'
import { rebase, turns } from './bends.js'
import { crossings, lanes, sidesFor, slots } from './routing.js'
import { roleOf } from '../features/architecture/architecture.js'
import { fileNode, fileSize, fileCard, headingSVG, mapBounds } from './file-map.js'
import { impactCount, impactDistance } from '../features/review/codebase.js'
import { sprite, pixels } from './art/art.js'
import { artwork, subtitle, W, H } from '../diagram/model.js'
import { esc } from '../ui/ui.js'
import { defaultGridVisibility, layers, flowCard, insets, technical, technicalCard, technicalFrame, studioMode, themeName, shaped, shape, isShape } from './art/themes.js'
import { accentOf, taskColor, noteInk } from './art/color.js'
import { anchor, hex, scene, studio } from '../diagram/studio.js'
import { glass } from './art/glass.js'
import { reflections } from './art/reflections.js'
import { glassNote, noteWriting } from './art/glass-note.js'
import { noteSize } from '../diagram/notes.js'

const trim = (s,n) => [...s].length>n ? [...s].slice(0,n-1).join('') + '…' : s

const compactCard={w:178,h:56}
function systemCard(node,info,role,compact,color,box) {
  const [label,kind]=role
  const inferred=info.confidence==='inferred'
  const origin=inferred?' · Inferred':info.confidence==='context'?' · Context':''
  if(compact)return layers(`<title>${esc(node.text)} · ${esc(info.description)}</title>
    <rect x="1" y="1" rx="8" width="${compactCard.w-2}" height="${compactCard.h-2}" fill="var(--card)" stroke="${color}" ${inferred?'stroke-dasharray="5 4"':''}/>`,`
    <g transform="translate(10 8)">${sprite(kind,16,color)}</g>
    <g font-family="Segoe UI, Arial, sans-serif">
      <text x="32" y="20" font-size="11" fill="var(--sub)">${label}${origin}</text>
      <text x="11" y="41" font-size="14" font-weight="650" fill="var(--ink)">${esc(trim(node.text,21))}</text>
    </g>`,box)
  const detail=node.kind==='group'?node.count+' components · Open ↗':String(info.description||'')
  return layers(`<title>${esc(node.text)} · ${esc(info.description)}</title>
    <rect x="1" y="1" rx="9" width="224" height="80" fill="var(--card)" stroke="${color}" stroke-opacity=".8" ${inferred?'stroke-dasharray="5 4"':''}/>
    <rect x="2" y="2" rx="8" width="222" height="78" fill="${color}" fill-opacity=".055"/>`,`
    <g transform="translate(11 8)">${sprite(kind,19,color)}</g>
    <g font-family="Segoe UI, Arial, sans-serif">
      <text x="37" y="22" font-size="11" font-weight="600" fill="var(--sub)">${label}${origin}</text>
      <text x="13" y="45" font-size="15" font-weight="650" fill="var(--ink)">${esc(trim(node.text,24))}</text>
      <text x="13" y="66" font-size="11.5" fill="var(--sub)">${esc(trim(detail,33))}</text>
    </g>`,box)
}
function system(node,data){
  return roleOf(data?.architecture?.nodes?.[node.id])&&!node.source.looks.some(isShape)&&
    globalThis.document?.documentElement.dataset.geometry!=='flow'
}
export function size(node,data,inside=false){
  if(node.kind==='note')return noteSize(node)
  if(system(node,data))return inside?compactCard:{w:W,h:H}
  if(!studioMode()||shaped(node)||node.kind==='text')return {w:W,h:H}
  return node.kind==='group'?{w:208,h:60}:{w:178,h:44}
}

// Pick an empty stretch of the top edge after routing. Prefer a folder tab
// on the left, but keep arrowheads, short elbows and review badges clear.
export function tabPosition({x,y,w},paths,width,review=false){
  const left=review?w/2:12
  const blocked=[]
  for(const {pairs,start,end,labelBox} of paths.values()){
    for(let i=1;i<pairs?.length;i++){
      const [a,b]=pairs[i-1],[c,d]=pairs[i]
      if(Math.min(b,d)>y||Math.max(b,d)<y-44)continue
      blocked.push([Math.min(a,c)-x-10,Math.max(a,c)-x+10])
    }
    if(!pairs)for(const [a,b] of [start,end])if(b===y)blocked.push([a-x-10,a-x+10])
    if(labelBox&&!labelBox.detail){
      const {cx,cy,width}=labelBox
      if(cy>=y-52&&cy<=y+12)blocked.push([cx-x-width/2-4,cx-x+width/2+4])
    }
  }
  const right=w-12
  blocked.push([right,right])
  let cursor=left,best=0,at=left
  for(const [lo,hi] of blocked.sort((a,b)=>a[0]-b[0])){
    const space=Math.min(right,lo)-cursor
    if(space>best){best=space;at=cursor}
    if(best>=width*1.9)break
    cursor=Math.max(cursor,hi)
  }
  return {left:at,maxScale:Math.max(.8,Math.min(1.9,best/width))}
}

export function block(node,graph,box=graph?.points?.[node.id],draft) {
  if(fileNode(node,graph?.data))return fileCard(node,graph)
  const tone=taskColor(node,graph?.data)
  if(system(node,graph?.data)){
    const info=graph.data.architecture.nodes[node.id]
    return systemCard(node,info,roleOf(info),node.inside&&(box?.natural||box)?.w===compactCard.w,tone,box)
  }
  const type = artwork(node), sub = node.kind === 'group' || node.file
  const accent=accentOf(node)
  const name = (draft?.name ?? node.text) || 'Untitled'
  const settings = draft?.font ?? graph?.data?.noteFonts?.[node.id]
  const font = node.kind==='note'?{...settings,color:noteInk(node,settings?.color)}:null
  if (shaped(node)) {
    const role=roleOf(graph?.data?.architecture?.nodes?.[node.id])
    const bounds=node.kind==='note'&&box ? {...box,natural:{w:W,h:H}} : box
    const writing=node.kind==='note'?noteWriting(name,bounds||noteSize(node),false,font,true):null
    return flowCard(node,sprite(role?.[1]||type,24,tone),tone,bounds,writing)
  }
  const text = (x,y,size,weight,fill,value,mono=false) =>
    `<text x="${x}" y="${y}" font-size="${size}" font-weight="${weight}" fill="${fill}" font-family="${mono?'Consolas, monospace':'Segoe UI, Arial, sans-serif'}">${esc(value)}</text>`
  if (node.kind === 'text') return text(12,46,18,600,accent||'var(--ink)',trim(name,21))
  if (node.kind==='note') {
    const bounds=box||noteSize(node)
    const glass=themeName()==='blackglass'
    const writing=noteWriting(name,bounds,glass,font)
    if(glass)return glassNote(accent,bounds)+writing
    const rect=`width="${bounds.w-4}" height="${bounds.h-4}" rx="11"`
    return `<rect x="3" y="3" ${rect} fill="var(--shadow)"/>
      <rect x="1" y="1" ${rect} stroke="var(--line)" stroke-width="1.7" fill="${accent?'var(--card)':'var(--paper)'}"/>
      ${accent?`<rect x="1" y="1" ${rect} stroke="${accent}" stroke-width="2" fill="${accent}" fill-opacity=".23"/>`:''}
      ${writing}`
  }
  let body = `<rect x="3" y="3" width="${W-4}" height="${H-4}" rx="11" fill="var(--shadow)"/>
    <rect x="1" y="1" width="${W-4}" height="${H-4}" rx="11" stroke="var(--line)" stroke-width="1.7" fill="var(--card)"/>`
  if(studioMode()){
    const {w,h}=size(node)
    const group=node.kind==='group'
    const mono=['terminal','blueprint','pixel'].includes(themeName())
    const frame=technical()
      ? `<g transform="scale(${w/W} ${h/H})">${technicalFrame(tone)}</g>`
      : `<rect x="1" y="1" rx="7" width="${w-2}" height="${h-2}" fill="var(--card)" stroke="${accent||'var(--line)'}"/>
         <rect x="2" y="2" rx="6" width="${w-4}" height="${h-4}" fill="${tone}" fill-opacity="${accent ? .12 : group ? .065 : 0}"/>`
    return layers(frame,`
      <g transform="translate(10 ${h/2-11})">${sprite(type,22,tone)}</g>
      ${text(39,26,13,600,'var(--ink)',trim(name,mono?16:group?18:19),mono)}
      ${group?text(39,43,11,400,'var(--sub)',(node.count??0)+' items · Open ↗'):''}`,box)
  }
  if (technical()) return technicalCard(node,sprite(type,48,tone),box)
  if (!pixels()) {
    body = `<rect x="1" y="1" width="${W-3}" height="${H-3}" rx="14" stroke="var(--line)" stroke-width="1.25" fill="var(--card)"/>`
  }
  if (accent) {
    body+=`<rect x="1" y="1" width="222" height="78" rx="${pixels()?11:14}" stroke="${accent}" stroke-width="2.2" fill="${accent}" fill-opacity=".16"/>
      <rect x="7" y="22" width="4" height="36" rx="2" fill="${accent}"/>`
  }
  const art = sprite(type, pixels()?48:47)
  let contents = `<g transform="translate(14 16)">${art}</g>`
  const long = name.length>16
  contents += text(74,37,long?14:16,600,'var(--ink)',trim(name,sub?15:19))
  contents += text(74,57,pixels()?13:14,400,'var(--sub)',trim(subtitle(node),18),pixels())
  if (sub) contents += '<path stroke="var(--sub)" stroke-width="1.6" fill="none" stroke-linecap="round" stroke-linejoin="round" d="M199 15h10v10m0-10-10 10"/>'
  return layers(body,contents,box)
}

function curve(a,b,horizontal,mid) {
  const [x,y] = a, [u,v] = b, s = Math.sign(u-x), t = Math.sign(v-y)
  const r = Math.min(14,Math.abs(x-u)/2,Math.abs(y-mid),Math.abs(v-mid))
  const at = (x,y) => horizontal ? `${y} ${x}` : `${x} ${y}`
  return `M${at(x,y)} L${at(x,mid-r*t)} Q${at(x,mid)} ${at(x+r*s,mid)} L${at(u-r*s,mid)} Q${at(u,mid)} ${at(u,mid+r*t)} L${at(u,v)}`
}

function terminals(edge, points, graph, direction, routing) {
  const {a,b} = edge
  const A = points[a], B = points[b]
  const look=edge.look||{}
  const [from,to]=sidesFor(edge,graph,points,direction)
  const offsets=routing?.slots.get(edge)||[0,0]
  function dock(r,key,side,hint,shift){
    const node=graph.byId?.get(edge[key])||graph.nodes.find(n=>n.id===edge[key])
    const across=side==='left'||side==='right'
    const natural=r.natural||r
    const sx=r.w/natural.w,sy=r.h/natural.h
    const circle=node&&natural.w===W&&shaped(node)&&shape(node)==='circle'
    const span=circle?80*(across?sy:sx):across?r.h:r.w
    const offset=anchor(hint)?(hint[1]-.5)*span:circle?shift*span/(across?r.h:r.w):shift
    const dir=['right','bottom'].includes(side)?1:-1
    const inset=node&&natural.w===W&&!system(node,graph.data)?insets(node,offset/(across?sy:sx),across,dir)*(across?sx:sy):0
    return [r.x+r.w/2+(across?dir*(r.w/2-1-inset):offset),r.y+r.h/2+(across?offset:dir*(r.h/2-1-inset)),across?dir:0,across?0:dir]
  }
  const start=dock(A,'a',from,a===b?['right',.24]:look.start,offsets[0])
  const end=dock(B,'b',to,a===b?['right',.76]:look.end,offsets[1])
  return {start,end,offsets}
}

export function wire(edge,points,graph,direction,routing){
  const {a,b}=edge,look=edge.look||{}
  const source=graph.byId?.get(a)||graph.nodes.find(n=>n.id===a)
  const color=edge.trace||(hex(look.color)?look.color:taskColor(source,graph.data))
  const {start,end,offsets}=routing?.ports?.get(edge)||terminals(edge,points,graph,direction,routing)
  const [x,y,i,j]=start,[u,v,k,l]=end
  let path,jump,cx=(x+u)/2,cy=(y+v)/2
  const plan=routing===undefined?lanes(graph,points):routing?.plan
  const saved=edge.bend&&!graph.pivot&&rebase(edge.bend,start,end)
  const manual=routing?.manual||(saved&&!plan?.blocked(edge,saved,true)?saved:null)
  let pairs
  if(manual){
    plan?.reserve(edge,manual)
  }else if(a===b){
    cx=x+40
    pairs=[[x,y],[cx,y],[cx,v],[u,v]]
    path=`M${x} ${y}H${cx}V${v}H${u}`
  }else if(look.route==='straight'&&!routing?.plan?.blocked(edge,[[x,y],[u,v]])){
    path=`M${x} ${y}L${u} ${v}`
  }else if(look.route==='curve'){
    const d=Math.min(180,Math.max(36,Math.hypot(x-u,y-v)*.43))
    const sample=Array.from({length:33},(_,n)=>{
      const t=n/32,s=1-t
      const axis=(a,b,f,g)=>s*s*s*a+3*s*s*t*(a+f*d)+3*s*t*t*(b+g*d)+t*t*t*b
      return [axis(x,u,i,k),axis(y,v,j,l)]
    })
    if(!plan?.blocked(edge,sample)){
      path=`M${x} ${y}C${x+i*d} ${y+j*d} ${u+k*d} ${v+l*d} ${u} ${v}`
      ;[cx,cy]=sample[16]
    }
  }
  if(!path){
    const route=manual?{pairs:manual}:plan?.(edge,x,y,u,v,i,j,k,l)
    if(route){
      const p=route.pairs
      pairs=p
      let mid=p.length/2
      if(route.offset===undefined){
        // Center the label on the longest clear run.
        let longest=-1
        for(let n=1;n<p.length;n++){
          const length=Math.hypot(p[n][0]-p[n-1][0],p[n][1]-p[n-1][1])
          if(length>longest){mid=n;longest=length}
        }
      }
      cx=(p[mid-1][0]+p[mid][0])/2
      cy=(p[mid-1][1]+p[mid][1])/2
      const original=()=>`M${x} ${y}`+p.slice(1).map(([a,b],n)=>p[n][0]===a?'V'+b:'H'+a).join('')
      if(routing?.jumps){
        jump=routing.jumps(p)
      }else if(route.offset===undefined)path=original()
      else path=i?curve([y,x],[v,u],true,cx):curve([x,y],[u,v],false,cy)
    }else if(i===-k&&j===-l&&(u-x)*i+(v-y)*j>0){
      path=i?curve([y,x],[v,u],true,cx):curve([x,y],[u,v],false,cy)
    }else{
      const ax=x+22*i,ay=y+22*j,bx=u+22*k,by=v+22*l
      cx=(ax+bx)/2;cy=(ay+by)/2
      path=`M${x} ${y}L${ax} ${ay}`+(i?`V${cy}H${bx}`:`H${cx}V${by}`)+`L${bx} ${by}L${u} ${v}`
    }
  }
  const count=edge.indices?.length
  const caption=trim([edge.outcome,edge.label].filter(Boolean).join(' · '),22)
  const label=count>1
    ? graph.data?.architecture?count+' links':graph.data?.map?count+' imports':(caption?caption+' ':'')+'×'+count
    : caption
  let width = Math.max(label.length*7+20,42)
  const labelBox=label&&{cx,cy,width}
  if(routing?.paths&&edge.key&&!graph.columns?.length){
    routing.paths.set(edge.index,{edge,start,end,pairs:pairs&&turns(pairs),offsets,labelBox})
  }
  function paint(){
    if(jump)path=jump.path
    if(labelBox)({cx,cy,width}=labelBox)
    const tag = /^(yes|ok|true)$/i.test(caption) ? 'yes' : /^(no|failed|false)$/i.test(caption) ? 'no' : 'label'
    const subdued=labelBox?.detail||graph.data?.architecture&&graph.frames?.length&&!edge.hit
    const tagText = label ? `<g ${subdued?'class="detail" ':''}transform="translate(${cx} ${cy})">
      <rect x="${-width/2}" y="-12" width="${width}" height="24" rx="7" fill="var(--${tag})" stroke="var(--${tag}Line)"/>
      <text fill="var(--${tag}Ink)" font-family="Consolas, monospace" text-anchor="middle" font-weight="600" font-size="13" y="4">${esc(labelBox.short||label)}</text>
    </g>` : ''
    const dash=look.pattern==='dots'?'2 5':edge.dashed?'6 5':''
    const marker='arrow'+edge.index
    const forward=look.tip==='both'||(edge.arrow&&look.tip!=='none')
    const backward=look.tip==='both'||(edge.back&&look.tip!=='none')
    const thick=edge.hit?3:1.7
    return `<g data-edge="${edge.index}" opacity="${edge.muted ? .14 : 1}" class="wire">
      <defs><marker id="${marker}" viewBox="0 0 10 10" refX="9.4" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path fill="${color}" d="M0 0 10 5 0 10z"/></marker></defs>
      <path fill="none" stroke="transparent" stroke-width="15" d="${path}"/>
      ${themeName()==='glass'&&!dash?glass(path,color,2.35):''}
      ${themeName()==='neon'?`<path fill="none" stroke="${color}" stroke-width="5" opacity=".52" filter="blur(3px)" d="${path}"/>`:''}
      <path class="stroke" fill="none" stroke="${color}" stroke-opacity="${themeName()==='glass'&&!dash?0:1}" stroke-width="${thick}" d="${path}" stroke-linejoin="round" stroke-dasharray="${dash||'none'}"
        ${forward?'marker-end="url(#'+marker+')"':''} ${backward?'marker-start="url(#'+marker+')"':''}/>
      ${tagText}
      <circle data-end="start" display="none" cx="${x}" cy="${y}" r="7"/>
      <circle data-end="end" display="none" cx="${u}" cy="${v}" r="7"/></g>`
  }
  return routing?.defer?paint:paint()
}

export function wires(graph,points,direction,paths=new Map()) {
  const jumps=globalThis.document?.documentElement.dataset.jumps!=='off'?crossings():null
  const routing={plan:lanes(graph,points),slots:slots(graph,points,direction),jumps,paths,defer:true}
  // Keep enough room for every future arrowhead and first turn, including
  // unrelated wires leaving two facing cards at the same height.
  routing.ports=new Map()
  for(const edge of graph.edges){
    const ports=terminals(edge,points,graph,direction,routing)
    routing.ports.set(edge,ports)
    routing.plan.protect(edge,ports.start,edge.a)
    routing.plan.protect(edge,ports.end,edge.b)
  }
  // Honor explicit bends first and give short links the direct path.
  // Later wires can then take longer, less contested corridors.
  const length=e=>{
    if(e.bend)return -2
    if(graph.parallel?.has(e))return -1
    const a=points[e.a],b=points[e.b]
    return Math.abs(a.x-b.x)+Math.abs(a.y-b.y)
  }
  const order=graph.edges.slice().sort((a,b)=>length(a)-length(b))
  const draw=order.map(edge=>wire(edge,points,graph,direction,routing))
  placeLabels(graph,points,paths)
  return draw.map(paint=>paint()).join('')
}

export function reviewBadge(graph,id){
  const info=graph.impact?.affected.get(id),counts=graph.impact?.counts.get(id)
  const label=info?(info.depth?impactDistance(info.depth):info.status):counts?
    [counts.changed?counts.changed+' changed':'',counts.potential?impactCount(counts.potential):''].filter(Boolean).join(' · '):''
  const note=typeof graph.data?.notes?.[id]==='string'?graph.data.notes[id]:''
  if(!label&&!note)return null
  const status=info?.status||(counts&&!counts.changed?'Potential':'')
  return {status,note,text:(graph.data?.reviewed?.[id]===true?'✓ ':'')+label+(note?' ✎':'')}
}

// Linked files have their own model and edge IDs. Render the first level
// as an isolated SVG, so edits and clicks never target the parent file.
export function linkedPreview(file,css){
  if(!file?.model.valid)return {w:260,h:140,count:0,content:'<text x="22" y="80" fill="var(--sub)">Preview unavailable</text>'}
  const {model,source}=file,data=studio(source)
  const inner=scene(model,null,source,{data,open:new Set(),size:n=>fileNode(n,data)?fileSize:size(n,data)})
  const bounds=mapBounds(inner,inner.points)
  const scale=Math.min(1,490/(bounds.w+128),310/(bounds.h+100))
  const w=Math.max(260,Math.ceil((bounds.w+128)*scale)),h=Math.ceil((bounds.h+100)*scale)+48
  const svg=artworkFile(inner,inner.points,inner.direction,css)
  const content=`<image x="6" y="42" width="${w-12}" height="${h-48}" href="data:image/svg+xml,${encodeURIComponent(svg)}"/>`
  return {w,h,count:inner.nodes.length,content}
}

export function artworkFile(graph,points,direction,css) {
  points=Object.fromEntries(Object.entries(points).map(([id,p])=>[id,{w:W,h:H,...p}]))
  const paths=new Map(),lines=wires(graph,points,direction,paths)
  const box=mapBounds(graph,points,paths)
  const frames=(graph.frames||[]).map(n=>{
    const {x,y,w,h}=points[n.id]
    const ink=taskColor(n,graph.data)
    return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="10" fill="${ink}" fill-opacity=".06" stroke="${ink}"/>
    <text x="${x+16}" y="${y+25}" font-family="sans-serif" font-size="13" fill="var(--ink)">${esc(n.text)}</text>${n.preview?`<g transform="translate(${x} ${y})">${n.preview.content}</g>`:''}`
  }).join('')
  const view=`${box.x-64} ${box.y-50} ${box.w+128} ${box.h+100}`
  const cards = graph.nodes.map(n=>`<g transform="translate(${points[n.id].x} ${points[n.id].y})">${block(n,graph)}</g>`).join('')
  const headings=(graph.columns||[]).map(headingSVG).join('')
  const badges=[...(graph.frames||[]),...graph.nodes].map(n=>{
    if(fileNode(n,graph.data))return ''
    const badge=reviewBadge(graph,n.id)
    if(!badge)return ''
    const {x,y}=points[n.id]
    const ink=badge.status==='Potential'?'#ce8e3d':'var(--highlight)'
    return `<g transform="translate(${x+9} ${y-13})"><title>${esc(badge.note)}</title>
      <rect width="${badge.text.length*6.5+13}" height="18" rx="5" fill="var(--bg)" stroke="${ink}"/>
      <text x="6" y="13" font-size="11" font-family="sans-serif" fill="var(--ink)">${esc(badge.text)}</text></g>`
  }).join('')
  const visibility=parseFloat(css.getPropertyValue('--grid-visibility'))
  const gridOpacity=(Number.isFinite(visibility)?visibility:defaultGridVisibility/100)*(graph.data?.map ? .68 : 1)
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="${box.w+128}" height="${box.h+100}" viewBox="${view}">
    <defs>${themeName()==='blackglass'?reflections:''}
      <pattern id="dots" width="20" height="20" patternUnits="userSpaceOnUse">
        <circle cx="10" cy="10" r=".85" fill="var(--dot)" fill-opacity="${gridOpacity}"/>
      </pattern>
    </defs>
    <g transform="translate(${box.x-64} ${box.y-50})"><rect width="100%" height="100%" fill="var(--board)"/><rect width="100%" height="100%" fill="url(#dots)"/></g>
    ${headings}${frames}${lines}${cards}${badges}</svg>`
  return svg.replace(/var\((--\w+)\)/g,(_,name)=>css.getPropertyValue(name).trim())
}

export function miniWindow(box,viewport){
  const k=Math.min(118/box.w,73/box.h)
  return {x:74+(viewport.x-box.x-box.w/2)*k,y:49+(viewport.y-box.y-box.h/2)*k,
    width:viewport.w*k,height:viewport.h*k}
}
export function minimap(graph,points,box) {
  const {x,y,w,h}=box
  const k = Math.min(118/w,73/h)
  const px = a => 74+(a-x-w/2)*k, py = b => 49+(b-y-h/2)*k
  const cards = [...(graph.frames||[]).filter(n=>n.preview),...graph.nodes].map(node=>{
    const dot = points[node.id]
    return `<rect x="${px(dot.x)}" y="${py(dot.y)}" width="${dot.w*k}" height="${dot.h*k}" rx="2" fill="${taskColor(node,graph.data)}"/>`
  })
  const paths = graph.edges.map(({a,b})=>{
    const A=points[a],B=points[b]
    return `<path d="M${px(A.x+A.w/2)} ${py(A.y+A.h/2)}V${py((A.y+B.y+H)/2)}H${px(B.x+B.w/2)}V${py(B.y+B.h/2)}" stroke="var(--sub)" fill="none"/>`
  })
  return paths.join('')+cards.join('')+`<rect id="miniWindow" rx="4" stroke="var(--accent)" stroke-opacity=".65" fill="var(--accent)" fill-opacity=".03"/>`
}
