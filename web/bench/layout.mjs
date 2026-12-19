// Deterministic synthetic workloads for the same renderer as the editor.
// Run after npm --prefix web test: node web/bench/layout.mjs [case...]
import { readFile } from 'node:fs/promises'
import { compiler } from '../src/diagram/model.js'
import { annotate, scene, studio } from '../src/diagram/studio.js'
import { frameObstacles } from '../src/canvas/routing.js'
import { size, wires } from '../src/canvas/drawing.js'
import { fileView, fileNode, fileSize } from '../src/canvas/file-map.js'
import { buildMap, impact } from '../src/features/review/codebase.js'
import { pathToFileURL } from 'node:url'

const inspect=await compiler(await readFile(new URL('../dist/braki.wasm',import.meta.url)))
const seq=n=>Array.from({length:n},(_,i)=>i)
function chart(count,links,direction='right'){
  return [`diagram[Test](${direction})`,...seq(count).map(i=>`n${i} = [Unit ${i}]`),
    ...links.map(([a,b])=>`{n${a}} > {n${b}}`)].join('\n')+'\n'
}
function weave(width,levels,degree,direction){
  const links=[]
  for(const row of seq(levels-1))for(const i of seq(width)){
    for(const k of seq(degree))links.push([row*width+i,(row+1)*width+(i*3+k+row)%width])
  }
  return chart(width*levels,links,direction)
}
function services(count,open){
  const lines=['diagram[Observatory](right)'],nodes={},groups=[]
  for(const i of seq(count)){
    groups.push('s'+i)
    lines.push(`s${i} = group[Station ${i}] {`)
    for(const part of ['sample','filter','archive','publish']){
      nodes[part+i]={type:'module'}
      lines.push(`  ${part}${i} = [${part} ${i}]`)
    }
    lines.push('}',`{sample${i}} > {filter${i}}`,`{filter${i}} > {publish${i}}`,`{filter${i}} > {archive${i}}`)
  }
  for(const i of seq(count)){
    if(i>0)lines.push(`{publish${Math.floor((i-1)/2)}} > {sample${i}}`)
    if(i>2)lines.push(`{archive${i}} > {archive0}`)
    if(i%3===2)lines.push(`{publish${i}} > {filter${i-1}}`)
  }
  return annotate(lines.join('\n')+'\n',d=>{d.architecture={nodes};d.open=groups.slice(0,open)})
}

// Exercise real import discovery and compiler projection, including cycles,
// shared utilities, package boundaries and a mix of reviewed and new files.
function packages(total,width=0,review=false){
  const files=new Map(),changes=new Map()
  for(const i of seq(total)){
    const folder=j=>width?'pkg'+Math.floor(j/width)+'/':''
    const name=folder(i)+'unit'+i+'.ts'
    const targets=[i-1,i-3,i-i%7,i%8]
    if(i%5===1)targets.push(i+2)
    files.set(name,targets.filter(j=>j>=0&&j<total&&j!==i).map(j=>
      `import '${width?'../':'./'}${folder(j)}unit${j}'`).join('\n'))
    if(review&&i%4===0)changes.set(name,{status:i%8?'Modified':'Added',added:2,removed:1,hunks:[]})
  }
  const source=buildMap(files,changes)
  return width?annotate(source,d=>{d.open=seq(total/width).map(i=>'pkg'+(total+1+i))}):source
}

export const cases={
  hub:()=>chart(21,seq(20).map(i=>[i,20])),
  return:()=>chart(18,seq(17).flatMap(i=>[[i,i+1],...(i%4?[]:[[i+1,0]])])),
  braid:()=>weave(8,5,2,'right'),
  down:()=>weave(7,5,3,'down'),
  dense:()=>weave(11,6,3,'left'),
  overview:()=>services(15,0),
  services:()=>services(11,11),
  partial:()=>services(17,5),
  bundles:()=>annotate(packages(80,10),d=>{d.open=[]}),
  review:()=>packages(24,0,true),
  files:()=>packages(72),
  grouped:()=>packages(80,10,true),
  large:()=>packages(240,20),
  limit:()=>packages(400)
}

export function draw(source,options={all:true}){
  const model=inspect('example.braki',source)
  if(!model.valid)throw Error(JSON.stringify(model.issues.slice(0,2)))
  const data=studio(source),paths=new Map()
  const start=performance.now()
  const g=scene(model,null,source,{data,allLinks:options.all,size:(n,inside)=>fileNode(n,data)?fileSize:size(n,data,inside)})
  g.impact=impact(model,data)
  fileView(g,model,options)
  const built=performance.now()
  wires(g,g.points,g.direction,paths)
  return {g,model,paths,layout:Math.round(built-start),render:Math.round(performance.now()-built)}
}

export function metrics({g,paths,layout,render}){
  const runs=[],labels=[]
  let same=0,near=0,cross=0,blocked=0,covered=0,bends=0,pixels=0,ports=0
  const boxes=[...g.nodes.map(n=>({id:n.id,...g.points[n.id]})),
    ...g.frames.flatMap(n=>frameObstacles(n,g.points[n.id]).map(box=>({id:n.id,...box})))]
  const hits=(s,r)=>s.flat?s.at>r.y&&s.at<r.y+r.h&&s.hi>r.x&&s.lo<r.x+r.w:
    s.at>r.x&&s.at<r.x+r.w&&s.hi>r.y&&s.lo<r.y+r.h
  const docks=new Map()
  for(const {edge,pairs,labelBox,start,end} of paths.values()){
    if(!pairs)continue
    for(const [id,[x,y]] of [[edge.a,start],[edge.b,end]]){
      if(!docks.has(id))docks.set(id,[])
      const others=docks.get(id)
      if(others.some(([a,b])=>Math.hypot(x-a,y-b)<10))ports++
      others.push([x,y])
    }
    if(labelBox&&!labelBox.detail)labels.push({edge,x:labelBox.cx-labelBox.width/2,y:labelBox.cy-12,w:labelBox.width,h:24})
    bends+=pairs.length-2
    for(let i=1;i<pairs.length;i++){
      const [x,y]=pairs[i-1],[u,v]=pairs[i],flat=y===v
      const a=flat?x:y,b=flat?u:v
      const run={edge,flat,at:flat?y:x,lo:Math.min(a,b),hi:Math.max(a,b)}
      if(boxes.some(r=>!(r.id===edge.a&&i===1||r.id===edge.b&&i===pairs.length-1)&&hits(run,r)))blocked++
      for(const s of runs){
        if(s.edge===edge)continue
        if(s.flat===flat){
          const shared=Math.min(s.hi,run.hi)-Math.max(s.lo,run.lo)
          if(shared<=0)continue
          if(s.at===run.at){same++;pixels+=shared}
          else if(Math.abs(s.at-run.at)<10&&shared>10)near++
        }else if(s.lo<run.at&&run.at<s.hi&&run.lo<s.at&&s.at<run.hi)cross++
      }
      runs.push(run)
    }
  }
  for(const r of labels){
    if(runs.some(s=>s.edge!==r.edge&&hits(s,r))||[...boxes,...labels].some(b=>b!==r&&
      b.x<r.x+r.w&&b.x+b.w>r.x&&b.y<r.y+r.h&&b.y+b.h>r.y))covered++
  }
  return {nodes:g.nodes.length,edges:g.edges.length,same,px:Math.round(pixels),near,ports,blocked,cross,bends,covered,layout,render}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const names=process.argv.slice(2)
  for(const name of names.length?names:Object.keys(cases)){
    const result=metrics(draw(cases[name]()))
    console.log(name,JSON.stringify(result))
  }
}
