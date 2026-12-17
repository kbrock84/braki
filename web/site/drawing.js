import { roleOf } from './architecture.js'
import { fileNode, fileCard, headingSVG, mapBounds } from './file-map.js'
import { impactCount, impactDistance } from './codebase.js'
import { sprite, pixels } from './art.js'
import { artwork, subtitle, W, H } from './model.js'
import { esc } from './ui.js'
import { flowCard, insets, technical, technicalCard, themeName, shaped, shape, isShape } from './themes.js'
import { colorOf } from './color.js'
import { anchor, hex } from './studio.js'
import { glass } from './glass.js'

const tones = { input:'#ff9252', run:'#629df5', group:'#35bda9', ask:'#efbc3a', prompt:'#aa82ee',
  deploy:'#50bf8d', chat:'#ff766e', end:'#43bc96', note:'#f5c64d' }
const trim = (s,n) => [...s].length>n ? [...s].slice(0,n-1).join('') + '…' : s

function systemCard(node,info,role) {
  const [label,kind,tone]=role
  const color=colorOf(node)||tone
  const inferred=info.confidence==='inferred'
  const origin=inferred?' · Inferred':info.confidence==='context'?' · Context':''
  const detail=node.kind==='group'?node.count+' components · Open ↗':String(info.description||'')
  return `<title>${esc(node.text)} · ${esc(info.description)}</title>
    <rect x="1" y="1" rx="9" width="224" height="80" fill="var(--card)" stroke="${color}" stroke-opacity=".8" ${inferred?'stroke-dasharray="5 4"':''}/>
    <rect x="2" y="2" rx="8" width="222" height="78" fill="${color}" fill-opacity=".055"/>
    <g transform="translate(11 8)">${sprite(kind,19)}</g>
    <g font-family="Segoe UI, Arial, sans-serif">
      <text x="37" y="22" font-size="11" font-weight="600" fill="var(--sub)">${label}${origin}</text>
      <text x="13" y="45" font-size="15" font-weight="650" fill="var(--ink)">${esc(trim(node.text,24))}</text>
      <text x="13" y="66" font-size="11.5" fill="var(--sub)">${esc(trim(detail,33))}</text>
    </g>`
}
function system(node,data){
  return roleOf(data?.architecture?.nodes?.[node.id])&&!node.source.looks.some(isShape)&&
    globalThis.document?.documentElement.dataset.geometry!=='flow'
}
export function size(node,data){
  if(system(node,data))return {w:W,h:H}
  if(themeName()!=='studio'||shaped(node)||['note','text'].includes(node.kind))return {w:W,h:H}
  return node.kind==='group'?{w:208,h:60}:{w:178,h:44}
}

export function block(node,graph) {
  if(fileNode(node,graph?.data))return fileCard(node,graph)
  if(system(node,graph?.data)){
    const info=graph.data.architecture.nodes[node.id]
    return systemCard(node,info,roleOf(info))
  }
  const type = artwork(node), sub = node.kind === 'group' || node.file
  const accent=colorOf(node)
  const name = node.text || 'Untitled'
  if (shaped(node)) return flowCard(node)
  const text = (x,y,size,weight,fill,value,mono=false) =>
    `<text x="${x}" y="${y}" font-size="${size}" font-weight="${weight}" fill="${fill}" font-family="${mono?'Consolas, monospace':'Segoe UI, Arial, sans-serif'}">${esc(value)}</text>`
  if (node.kind === 'text') return text(12,46,18,600,accent||'var(--ink)',trim(name,21))
  const note = node.kind === 'note'
  let body = `<rect x="3" y="3" width="${W-4}" height="${H-4}" rx="11" fill="var(--shadow)"/>
    <rect x="1" y="1" width="${W-4}" height="${H-4}" rx="11" stroke="var(--line)" stroke-width="1.7" fill="${note?'var(--paper)':'var(--card)'}"/>`
  if (note) {
    if (accent) body=body.replace('var(--paper)','var(--card)')+`<rect x="1" y="1" width="222" height="78" rx="11" stroke="${accent}" stroke-width="2" fill="${accent}" fill-opacity=".23"/>`
    const lines = name.match(/.{1,25}(?:\s|$)|.{1,25}/g) || []
    return body+lines.slice(0,3).map((s,i)=>text(14,26+i*18,14,500,'var(--ink)',s)).join('')
  }
  if(themeName()==='studio'){
    const {w,h}=size(node)
    const tone=accent||tones[type]||'var(--highlight)'
    const group=node.kind==='group'
    return `<rect x="1" y="1" rx="7" width="${w-2}" height="${h-2}" fill="var(--card)" stroke="${accent||'var(--line)'}"/>
      <rect x="2" y="2" rx="6" width="${w-4}" height="${h-4}" fill="${tone}" fill-opacity="${accent ? .12 : group ? .065 : 0}"/>
      <g transform="translate(10 ${h/2-11})">${sprite(type,22)}</g>
      ${text(39,26,13,600,'var(--ink)',trim(name,group?18:19))}
      ${group?text(39,43,11,400,'var(--sub)',(node.count??0)+' items · Open ↗'):''}`
  }
  if (technical()) return technicalCard(node,sprite(type,48))
  if (!pixels()) {
    body = `<rect x="1" y="1" width="${W-3}" height="${H-3}" rx="14" stroke="var(--line)" stroke-width="1.25" fill="var(--card)"/>`
  }
  if (accent) {
    body+=`<rect x="1" y="1" width="222" height="78" rx="${pixels()?11:14}" stroke="${accent}" stroke-width="2.2" fill="${accent}" fill-opacity=".16"/>
      <rect x="7" y="22" width="4" height="36" rx="2" fill="${accent}"/>`
  }
  const art = sprite(type, pixels()?48:47)
  body += `<g transform="translate(14 16)">${art}</g>`
  const long = name.length>16
  body += text(74,37,long?14:16,600,'var(--ink)',trim(name,sub?15:19))
  body += text(74,57,pixels()?13:14,400,'var(--sub)',trim(subtitle(node),18),pixels())
  if (sub) body += '<path stroke="var(--sub)" stroke-width="1.6" fill="none" stroke-linecap="round" stroke-linejoin="round" d="M199 15h10v10m0-10-10 10"/>'
  return body
}

function curve(a,b,horizontal) {
  const [x,y] = a, [u,v] = b, mid = (y+v)/2, s = Math.sign(u-x), t = Math.sign(v-y)
  const r = Math.min(14,Math.abs(x-u)/2,Math.abs(y-v)/2)
  const at = (x,y) => horizontal ? `${y} ${x}` : `${x} ${y}`
  return `M${at(x,y)} L${at(x,mid-r*t)} Q${at(x,mid)} ${at(x+r*s,mid)} L${at(u-r*s,mid)} Q${at(u,mid)} ${at(u,mid+r*t)} L${at(u,v)}`
}

// Try a clear parallel lane when the normal elbow intersects a third card.
// Frames deliberately remain permeable so dependencies can cross services.
function detour(edge,graph,points,x,y,u,v,i,j){
  const horiz=!!i
  const [a,b,c,d,sign]=horiz?[x,y,u,v,i]:[y,x,v,u,j]
  if((c-a)*sign<60)return
  const start=a+18*sign,end=c-18*sign,mid=(a+c)/2
  const obstacles=[]
  const between=(n,m,lo,hi)=>Math.max(n,m)>lo&&Math.min(n,m)<hi
  for(const {id} of graph.nodes){
    if(id===edge.a||id===edge.b)continue
    const p=points[id]
    const left=(horiz?p.x:p.y)-8,right=left+(horiz?p.w:p.h)+16
    if(!between(start,end,left,right))continue
    const top=(horiz?p.y:p.x)-12,bottom=top+(horiz?p.h:p.w)+24
    obstacles.push({left,right,top,bottom})
  }
  const blocked=obstacles.filter(r=>
    (between(a,mid,r.left,r.right)&&between(b,b,r.top,r.bottom))||
    (between(mid,c,r.left,r.right)&&between(d,d,r.top,r.bottom))||
    (between(mid,mid,r.left,r.right)&&between(b,d,r.top,r.bottom)))
  if(!blocked.length)return
  const lanes=[Math.min(...blocked.map(r=>r.top))-9,Math.max(...blocked.map(r=>r.bottom))+9]
  const score=lane=>Math.abs(b-lane)+Math.abs(d-lane)
  const lane=lanes.sort((l,r)=>score(l)-score(r)).find(t=>!obstacles.some(r=>
    between(t,t,r.top,r.bottom)||
    (between(start,start,r.left,r.right)&&between(t,b,r.top,r.bottom))||
    (between(end,end,r.left,r.right)&&between(t,d,r.top,r.bottom))))
  if(lane===undefined)return
  const path=horiz?`M${x} ${y}H${start}V${lane}H${end}V${v}H${u}`:`M${x} ${y}V${start}H${lane}V${end}H${u}V${v}`
  return {path,cx:horiz?mid:lane,cy:horiz?lane:mid}
}

export function wire(edge, points, graph, direction) {
  const {a,b} = edge
  const A = points[a], B = points[b]
  const look=edge.look||{}
  const color=edge.trace||(hex(look.color)?look.color:'var(--wire)')
  const h = ['Left','Right'].includes(direction)
  const dx=B.x+B.w/2-A.x-A.w/2,dy=B.y+B.h/2-A.y-A.h/2
  const flat=Math.abs(dy)<(A.h+B.h)/2+12 || (h&&Math.abs(dx)>(A.w+B.w)/2+10)
  function dock(r,key,other,hint,sign){
    const node=graph.byId?.get(edge[key])||graph.nodes.find(n=>n.id===edge[key])
    const side=anchor(hint)?hint[0]:flat?(sign>0?'right':'left'):(sign>0?'bottom':'top')
    const across=side==='left'||side==='right'
    const axis=across?'y':'x',span=across?r.h:r.w
    const siblings=graph.edges.filter(e=>e[key]===edge[key]).sort((i,j)=>points[i[other]][axis]-points[j[other]][axis])
    const shift=(siblings.indexOf(edge)-(siblings.length-1)/2)*Math.min(across?18:50,span*.78/siblings.length)
    const offset=anchor(hint)?(hint[1]-.5)*span:shift
    const dir=['right','bottom'].includes(side)?1:-1
    const inset=node&&r.w===W&&!system(node,graph.data)?insets(node,offset,across,dir):0
    return [r.x+r.w/2+(across?dir*(r.w/2-1-inset):offset),r.y+r.h/2+(across?offset:dir*(r.h/2-1-inset)),across?dir:0,across?0:dir]
  }
  const sign=Math.sign(flat?dx:dy)||1
  const [x,y,i,j]=dock(A,'a','b',a===b?['right',.24]:look.start,sign)
  const [u,v,k,l]=dock(B,'b','a',a===b?['right',.76]:look.end,-sign)
  let path,cx=(x+u)/2,cy=(y+v)/2
  if(a===b){
    cx=x+40
    path=`M${x} ${y}H${cx}V${v}H${u}`
  }else if(look.route==='straight'){
    path=`M${x} ${y}L${u} ${v}`
  }else if(look.route==='curve'){
    const d=Math.min(180,Math.max(36,Math.hypot(x-u,y-v)*.43))
    path=`M${x} ${y}C${x+i*d} ${y+j*d} ${u+k*d} ${v+l*d} ${u} ${v}`
    cx+=(i+k)*d*.375;cy+=(j+l)*d*.375
  }else if(i===-k&&j===-l&&(u-x)*i+(v-y)*j>0){
    const clear=detour(edge,graph,points,x,y,u,v,i,j)
    if(clear)({path,cx,cy}=clear)
    else path=i?curve([y,x],[v,u],true):curve([x,y],[u,v],false)
  }else{
    const ax=x+22*i,ay=y+22*j,bx=u+22*k,by=v+22*l
    cx=(ax+bx)/2;cy=(ay+by)/2
    path=`M${x} ${y}L${ax} ${ay}`+(i?`V${cy}H${bx}`:`H${cx}V${by}`)+`L${bx} ${by}L${u} ${v}`
  }
  const label = edge.indices?.length>1?edge.indices.length+(graph.data?.architecture?' links':' imports'):trim([edge.outcome,edge.label].filter(Boolean).join(' · '),22)
  const width = Math.max(label.length*7+20,42)
  const tag = /^(yes|ok|true)$/i.test(label) ? 'yes' : /^(no|failed|false)$/i.test(label) ? 'no' : 'label'
  const tagText = label ? `<g transform="translate(${cx} ${cy})">
    <rect x="${-width/2}" y="-12" width="${width}" height="24" rx="7" fill="var(--${tag})" stroke="var(--${tag}Line)"/>
    <text fill="var(--${tag}Ink)" font-family="Consolas, monospace" text-anchor="middle" font-weight="600" font-size="13" y="4">${esc(label)}</text>
  </g>` : ''
  const dash=look.pattern==='dots'?'2 5':edge.dashed?'6 5':''
  const marker='arrow'+edge.index
  const thick=edge.hit?3:1.7
  return `<g data-edge="${edge.index}" opacity="${edge.muted ? .14 : 1}" class="wire">
    <defs><marker id="${marker}" viewBox="0 0 10 10" refX="9.4" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
    <path fill="${color}" d="M0 0 10 5 0 10z"/></marker></defs>
    <path fill="none" stroke="transparent" stroke-width="15" d="${path}"/>
    ${themeName()==='glass'&&!dash?glass(path,color,2.35):''}
    ${themeName()==='neon'?`<path fill="none" stroke="${color}" stroke-width="5" opacity=".52" filter="blur(3px)" d="${path}"/>`:''}
    <path class="stroke" fill="none" stroke="${color}" stroke-opacity="${themeName()==='glass'&&!dash?0:1}" stroke-width="${thick}" d="${path}" stroke-linejoin="round" stroke-dasharray="${dash||'none'}"
      ${edge.arrow&&look.tip!=='none'?'marker-end="url(#'+marker+')"':''} ${edge.back||look.tip==='both'?'marker-start="url(#'+marker+')"':''}/>
    ${tagText}
    <circle data-end="start" display="none" cx="${x}" cy="${y}" r="7"/>
    <circle data-end="end" display="none" cx="${u}" cy="${v}" r="7"/></g>`
}

export function wires(graph,points,direction) {
  return graph.edges.map(edge=>wire(edge,points,graph,direction)).join('')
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

export function artworkFile(graph,points,direction,css) {
  points=Object.fromEntries(Object.entries(points).map(([id,p])=>[id,{w:W,h:H,...p}]))
  const box=mapBounds(graph,points)
  const frames=(graph.frames||[]).map(n=>{
    const {x,y,w,h}=points[n.id]
    const ink=colorOf(n)||'var(--accent)'
    return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="10" fill="${ink}" fill-opacity=".06" stroke="${ink}"/>
    <text x="${x+16}" y="${y+25}" font-family="sans-serif" font-size="13" fill="var(--ink)">${esc(n.text)}</text>`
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
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="${box.w+128}" height="${box.h+100}" viewBox="${view}">
    <defs><pattern id="dots" width="20" height="20" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r="1" fill="var(--dot)"/></pattern></defs>
    <g transform="translate(${box.x-64} ${box.y-50})"><rect width="100%" height="100%" fill="var(--board)"/><rect width="100%" height="100%" fill="url(#dots)"/></g>
    ${headings}${frames}${wires(graph,points,direction)}${cards}${badges}</svg>`
  return svg.replace(/var\((--\w+)\)/g,(_,name)=>css.getPropertyValue(name).trim())
}

export function minimap(graph,points,box,viewport) {
  const {x,y,w,h}=box
  const k = Math.min(118/w,73/h)
  const px = a => 74+(a-x-w/2)*k, py = b => 49+(b-y-h/2)*k
  const cards = graph.nodes.map(node=>{
    const dot = points[node.id]
    return `<rect x="${px(dot.x)}" y="${py(dot.y)}" width="${dot.w*k}" height="${dot.h*k}" rx="2" fill="${colorOf(node)||tones[artwork(node)]||'#acafb7'}"/>`
  })
  const paths = graph.edges.map(({a,b})=>{
    const A=points[a],B=points[b]
    return `<path d="M${px(A.x+A.w/2)} ${py(A.y+A.h/2)}V${py((A.y+B.y+H)/2)}H${px(B.x+B.w/2)}V${py(B.y+B.h/2)}" stroke="var(--sub)" fill="none"/>`
  })
  return paths.join('')+cards.join('')+`<rect x="${px(viewport.x)}" y="${py(viewport.y)}" width="${viewport.w*k}" height="${viewport.h*k}" rx="4" stroke="var(--accent)" stroke-opacity=".65" fill="var(--accent)" fill-opacity=".03"/>`
}
