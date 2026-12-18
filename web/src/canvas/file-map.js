import { esc } from '../ui/ui.js'
import { accentOf } from './art/color.js'
import { themeName, shaped, layers } from './art/themes.js'
import { extent } from '../diagram/studio.js'
import { impactLabel, impactDistance } from '../features/review/codebase.js'

const width=222,height=56
export const fileSize={w:width,h:height}
export const fileNode=(n,data)=>n&&data?.map&&typeof data.paths?.[n.id]==='string'&&n?.kind==='node'&&!shaped(n)
const trim=(s,max)=>s.length>max?s.slice(0,max-1)+'…':s
const ink={Added:'var(--yesInk)',Modified:'var(--highlight)',Deleted:'var(--noInk)',Renamed:'var(--highlight)',Potential:'#bd8536'}
const statusOf=(graph,id)=>graph.impact?.affected.get(id)?.status
function tone(graph,id){
  return ink[statusOf(graph,id)]||'var(--sub)'
}

// File metadata belongs inside the card. Keep the same geometry for all
// palettes so changing themes never shifts the reviewer's spatial reference.
export function fileCard(n,g){
  const {id}=n,info=g.impact?.affected.get(id)
  const {incoming,outgoing}=g.degrees?.get(id)||{incoming:0,outgoing:0}
  const status=info?.status,active=g.pivot===id
  const accent=accentOf(n)||tone(g,id)
  const mono=themeName()==='terminal'
  const name=n.text,ext=name.includes('.')?name.split('.').pop().toUpperCase():''
  const note=typeof g.data.notes?.[id]==='string'?g.data.notes[id]:''
  const checked=g.data.reviewed?.[id]===true
  const border=active?accent:'var(--edge)'
  const meta=g.overview&&g.columns.length&&info&&!info.depth&&!info.binary?
    '+'+Number(info.added)+'  −'+Number(info.removed)+'  ·  '+(incoming+outgoing)+' links':
    info?.depth?impactDistance(info.depth):
    info?(info.binary?status+' · binary':status+'   +'+Number(info.added)+'  −'+Number(info.removed)):
    (incoming+' in · '+outgoing+' out')
  const title=trim(name,note||checked?19:22)
  return layers(`<title>${esc(g.data.paths[id])}${note?' — '+esc(note):''}</title>
    <rect x="1" y="1" width="220" height="54" rx="${mono?3:8}" fill="var(--card)" stroke="${border}" stroke-width="${active?2:1}"/>`,`
    <rect x="11" y="15" width="28" height="26" rx="5" fill="${accent}" fill-opacity=".1"/>
    <text x="25" y="32" text-anchor="middle" font-family="Consolas,monospace" font-size="11" font-weight="600" fill="${accent}">${esc(trim(ext,4)||'·')}</text>
    <text x="49" y="23" font-family="${mono?'Consolas,monospace':'Segoe UI,sans-serif'}" font-size="13" font-weight="600" fill="var(--ink)">${esc(title)}</text>
    <text x="49" y="40" font-family="Consolas,monospace" font-size="11" fill="${status?accent:'var(--sub)'}" xml:space="preserve">${esc(meta)}</text>
    ${note?`<path transform="translate(193 13)" d="M1 1H14V10H8L4 14V10H1Z" fill="none" stroke="var(--sub)" stroke-width="1.3" stroke-linejoin="round"/>`:''}
    ${checked?'<path d="M194 37l4 4 8-9" fill="none" stroke="var(--yesInk)" stroke-width="2"/>':''}`,g.points[id])
}

function column(g,name,nodes,x,y,step=68){
  if(!nodes.length)return
  g.columns.push({name,x,y:y-31,count:nodes.length})
  nodes.forEach((n,index)=>{g.points[n.id]={...g.points[n.id],x,y:y+step*index}})
}

function overview(g){
  const groups=new Map()
  const review=g.impact.affected.size>0
  for(const n of g.nodes){
    const info=g.impact.affected.get(n.id)
    const {incoming,outgoing}=g.degrees.get(n.id)
    const key=review?(info?.status||'Other files'):
      !incoming&&outgoing?'Entry points':!incoming?'Standalone':!outgoing?'Dependencies':'Modules'
    if(!groups.has(key))groups.set(key,[])
    groups.get(key).push(n)
  }
  const headings=review?['Modified','Added','Renamed','Deleted','Potential','Other files']:
    ['Entry points','Modules','Dependencies','Standalone']
  const rows=Math.max(9,Math.ceil(Math.sqrt(g.nodes.length*2)))
  let x=0
  for(const heading of headings){
    const files=groups.get(heading)||[]
    if(!files.length)continue
    const chunk=Math.ceil(files.length/Math.ceil(files.length/rows))
    for(let i=0;i<files.length;i+=chunk){
      const label=heading==='Potential'?impactLabel:heading
      column(g,i?label+' (cont.)':label,files.slice(i,i+chunk),x,0)
      x+=width+26
    }
  }
  g.edges=[]
}

// A focused view is transient. Never change membership, file positions, the
// underlying import list, or the edge indices used by the inspector.
function neighbors(g,id){
  const before=new Set(),after=new Set()
  g.edges=g.edges.filter(e=>{
    if(e.a===id)after.add(e.b)
    else if(e.b===id)before.add(e.a)
    else return false
    return true
  }).map(e=>({...e,muted:false,trace:null,look:{...e.look,route:'curve',start:['right',.5],end:['left',.5]}}))
  const center=g.nodes.find(n=>n.id===id)
  const left=g.nodes.filter(n=>before.has(n.id)&&!after.has(n.id)&&n!==center)
  const right=g.nodes.filter(n=>after.has(n.id)&&n!==center)
  const top=nodes=>-(nodes.length-1)*36
  const gap=width+106
  column(g,'Imported by',left,-gap,top(left),72)
  column(g,'Selected file',[center],0,0)
  column(g,'Imports',right,gap,top(right),72)
  g.nodes=[...left,center,...right]
  g.points=Object.fromEntries(g.nodes.map(n=>[n.id,g.points[n.id]]))
  g.pivot=id
  for(const edge of g.edges){
    const a=g.points[edge.a],b=g.points[edge.b]
    edge.look.start=[a.x<b.x?'right':'left',.5]
    edge.look.end=[a.x<b.x?'left':'right',.5]
    if(edge.a===id)edge.look.start[1]=(right.findIndex(n=>n.id===edge.b)+1)/(right.length+1)
    if(edge.b===id&&a.x<0)edge.look.end[1]=(left.findIndex(n=>n.id===edge.a)+1)/(left.length+1)
  }
}

export function fileView(g,model,{all=false,focus=null,trace=null}={}){
  if(!g.data.map)return
  g.columns=[]
  g.degrees=new Map(model.nodes.map(n=>[n.id,{incoming:0,outgoing:0}]))
  for(const {from,to} of model.edges){
    g.degrees.get(from).outgoing++
    g.degrees.get(to).incoming++
  }
  g.linkCount=g.edges.length
  const flat=!g.frames.length&&g.nodes.every(n=>fileNode(n,g.data))
  g.dense=g.edges.length>=10||g.nodes.length>=12
  if(trace){
    if(g.dense)g.edges=g.edges.filter(e=>e.hit)
    return
  }
  if(all)return
  if(focus&&g.byId.has(focus)&&fileNode(g.byId.get(focus),g.data)){
    const ids=new Set([focus])
    g.edges=[]
    model.edges.forEach((e,index)=>{
      if(e.from!==focus&&e.to!==focus)return
      if(!fileNode(g.byId.get(e.from),g.data)||!fileNode(g.byId.get(e.to),g.data))return
      ids.add(e.from)
      ids.add(e.to)
      g.edges.push({...e,a:e.from,b:e.to,index,look:{}})
    })
    g.frames=[]
    g.nodes=[...ids].map(id=>g.byId.get(id))
    g.points=Object.fromEntries([...ids].map(id=>[id,fileSize]))
    neighbors(g,focus)
  }else if(g.dense){
    g.overview=true
    if(flat)overview(g)
    else {
      // Preserve service frames and bundled package dependencies. Reveal
      // fine-grained imports on selection instead of filling every frame.
      g.edges=g.edges.filter(e=>e.indices&&g.parents.get(e.a)===g.parents.get(e.b))
    }
  }
}

export function headingSVG({name,x,y,count}){
  return `<g transform="translate(${x} ${y})">
    <text x="3" y="13" font-family="Segoe UI,sans-serif" font-size="13" font-weight="600" fill="var(--ink)">${esc(name)}</text>
    <text x="218" y="13" font-family="Consolas,monospace" font-size="12" text-anchor="end" fill="var(--sub)">${name==='Selected file'?'':count}</text>
    <path d="M2 21H220" stroke="var(--edge)"/></g>`
}

export function mapBounds(g,points,paths){
  const b=extent(points)
  function include(x,y){
    const right=Math.max(b.x+b.w,x),bottom=Math.max(b.y+b.h,y)
    b.x=Math.min(b.x,x)
    b.y=Math.min(b.y,y)
    b.w=right-b.x
    b.h=bottom-b.y
  }
  for(const {pairs,labelBox} of paths?.values()||[]){
    for(const [x,y] of pairs||[])include(x,y)
    if(labelBox){
      const {cx,cy,width}=labelBox
      include(cx-width/2,cy-12)
      include(cx+width/2,cy+12)
    }
  }
  return g.columns?.length?{...b,y:b.y-40,h:b.h+40}:b
}
