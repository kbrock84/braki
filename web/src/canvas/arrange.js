// Order siblings from their neighbors on the other side of a layer. Sweep
// both ways and keep the best pass. Use normalized positions so a narrow
// layer stays centered on a wide one. The original order breaks ties.
function untangle(bands,links){
  const band=new Map(),position=new Map(),neighbors=new Map()
  function locate(ids,i){
    ids.forEach((id,j)=>{
      position.set(id,(j+.5)/ids.length)
      band.set(id,i)
    })
  }
  bands.forEach(locate)
  const adjacent=(a,b)=>{
    if(!neighbors.has(a))neighbors.set(a,[])
    neighbors.get(a).push(b)
  }
  for(const {a,b} of links){
    adjacent(a,b)
    adjacent(b,a)
  }
  function measure(){
    let cost=0
    for(const {a,b} of links){
      const delta=Math.abs(position.get(a)-position.get(b))
      cost+=(delta+delta*delta)/Math.max(1,Math.abs(band.get(a)-band.get(b)))
    }
    return cost
  }
  let best=measure(),order=bands.map(ids=>ids.slice())
  for(let sweep=0;sweep<8&&best>0;sweep++){
    const step=sweep%2?-1:1
    for(let i=step>0?0:bands.length-1;i>=0&&i<bands.length;i+=step){
      const ids=bands[i]
      if(ids.length<2)continue
      const centers=new Map()
      for(const id of ids){
        let sum=0,total=0
        for(const other of neighbors.get(id)||[]){
          const distance=(i-band.get(other))*step
          let weight=0
          if(distance>0)weight=1/distance
          else if(distance===0)weight=.55
          else if(sweep>=2)weight=.16/-distance
          sum+=position.get(other)*weight
          total+=weight
        }
        centers.set(id,total?sum/total:position.get(id))
      }
      ids.sort((a,b)=>centers.get(a)-centers.get(b))
      locate(ids,i)
    }
    const score=measure()
    if(score<best){
      best=score
      order=bands.map(ids=>ids.slice())
    }
  }
  return order
}

// A folded map has no single flow direction. Move shared dependencies
// towards their importers by accepting swaps that shorten the total wiring.
// Work in numeric grid cells and bound the number of sweeps on large maps.
function cluster(bands,links){
  const ids=bands.flat(),lookup=new Map(ids.map((id,i)=>[id,i]))
  const adjacent=ids.map(()=>[])
  for(const {a,b} of links){
    const i=lookup.get(a),j=lookup.get(b)
    adjacent[i].push(j)
    adjacent[j].push(i)
  }
  const cells=bands.flatMap((band,x)=>band.map((_,y)=>({x,y})))
  const at=ids.map((_,i)=>i)
  const count=ids.length
  const distance=new Float32Array(count*count)
  for(const [i,a] of cells.entries())for(const [j,b] of cells.entries()){
    distance[i*count+j]=Math.abs(a.x-b.x)*2+Math.abs(a.y-b.y)
  }
  function delta(i,j){
    let cost=0
    for(const neighbor of adjacent[i]){
      if(neighbor===j)continue
      cost+=distance[at[j]*count+at[neighbor]]-distance[at[i]*count+at[neighbor]]
    }
    return cost
  }
  const order=at.slice().sort((a,b)=>adjacent[b].length-adjacent[a].length)
  for(let pass=0;pass<4;pass++){
    let changed=false
    for(const i of order){
      let best=0,other
      for(let j=0;j<count;j++){
        const diff=delta(i,j)+delta(j,i)
        if(diff<best){best=diff;other=j}
      }
      if(other!=null){
        const before=at[i]
        at[i]=at[other]
        at[other]=before
        changed=true
      }
    }
    if(!changed)break
  }
  at.forEach((index,i)=>{
    const {x,y}=cells[index]
    bands[x][y]=ids[i]
  })
}

function layers(nodes,edges,isMap,architecture,method){
  const rank=new Map(),out=new Map(),degree=new Map(nodes.map(n=>[n.id,0]))
  const links=[]
  for(const edge of edges){
    const {a,b}=edge
    if(a===b||!degree.has(a)||!degree.has(b))continue
    if(!out.has(a))out.set(a,new Set())
    if(out.get(a).has(b))continue
    out.get(a).add(b)
    links.push(edge)
    degree.set(b,degree.get(b)+1)
  }
  if(method==='grid'){
    const count=Math.ceil(Math.sqrt(nodes.length))
    const bands=[]
    for(let i=0;i<nodes.length;i+=count)bands.push(nodes.slice(i,i+count).map(n=>n.id))
    return {bands,links}
  }
  const ready=nodes.map(n=>n.id).filter(id=>!degree.get(id))
  const pending=new Set(degree.keys())
  function reaches(start,target,within){
    const seen=new Set([start])
    for(const id of seen)for(const next of out.get(id)||[]){
      if(next===target)return true
      if(!within||within.has(next))seen.add(next)
    }
    return false
  }
  let next=0,feedback=false
  while(pending.size){
    let id
    if(next<ready.length)id=ready[next++]
    else{
      // Only break a loop at one of its members. A downstream join
      // can have fewer inputs and still need to wait for the loop.
      feedback=architecture
      let entry,best=-Infinity
      for(const node of pending){
        if(architecture&&!reaches(node,node,pending))continue
        // Continue from a service the flow has already reached, preferring
        // fewer outstanding inputs. Otherwise prefer a producer.
        if(architecture&&rank.has(node)&&(entry===undefined||degree.get(node)<degree.get(entry)))entry=node
        const score=(out.get(node)?.size||0)-degree.get(node)
        if(score>best){best=score;id=node}
      }
      id=entry??id
    }
    pending.delete(id)
    for(const b of out.get(id)||[])if(pending.has(b)){
      // Keep the first rank for a return path within a feedback loop.
      if(!feedback||!rank.has(b)||!reaches(b,id)){
        rank.set(b,Math.max(rank.get(b)||0,(rank.get(id)||0)+1))
      }
      degree.set(b,degree.get(b)-1)
      if(!degree.get(b))ready.push(b)
    }
  }
  const byRank=new Map()
  const ordered=nodes.map(n=>n.id).sort((a,b)=>(rank.get(a)||0)-(rank.get(b)||0))
  const rows=method==='compact'?Math.ceil(Math.sqrt(nodes.length)):Math.max(3,Math.ceil(Math.sqrt(nodes.length*1.7)))
  const depth=rank.get(ordered.at(-1))||0
  const fold=method==='compact'||method==='auto'&&isMap&&(!links.length||nodes.length>16||depth>=rows)
  ordered.forEach((id,i)=>{
    const r=fold?Math.floor(i/rows):rank.get(id)||0
    if(!byRank.has(r))byRank.set(r,[])
    byRank.get(r).push(id)
  })
  let bands=[...byRank.values()]
  if(fold)for(let i=1;i<bands.length;i+=2)bands[i].reverse()
  if(links.length)bands=untangle(bands,links)
  if(fold&&links.length&&nodes.length<=450)cluster(bands,links)
  return {bands,links}
}

// Size the channel after each band from concurrent journeys through it.
// Long links need horizontal clearance above/below intermediate cards too.
function channels(bands,links){
  const band=new Map(),pos=new Map()
  bands.forEach((ids,i)=>ids.forEach((id,j)=>{
    band.set(id,i)
    pos.set(id,2*j+1-ids.length)
  }))
  const events=bands.map(()=>[])
  for(const {a,b} of links){
    const i=band.get(a),j=band.get(b),u=pos.get(a),v=pos.get(b)
    if(i===j||u===v)continue
    const n=Math.min(i,j)
    events[n].push([Math.min(u,v),1],[Math.max(u,v),-1])
  }
  return events.map(changes=>{
    let peak=0,count=0
    for(const [,delta] of changes.sort(([a,d],[b,e])=>a-b||e-d)){
      count+=delta
      peak=Math.max(peak,count)
    }
    return Math.min(420,40+peak*18)
  })
}

export function arrange({nodes,edges},sizes,direction,{isMap,architecture,compact,expanded,method}) {
  const horizontal=['Left','Right'].includes(direction)
  const reverse=['Up','Left'].includes(direction)
  const main=horizontal?'w':'h',cross=horizontal?'h':'w'
  // Layered retains the original producer-first ordering for feedback.
  const {bands,links}=layers(nodes,edges,isMap,architecture&&method!=='layered',method)
  const widths=channels(bands,links)
  const packages=isMap&&nodes.some(n=>n.kind==='group'&&sizes[n.id].w>400)
  const lanes=packages?Math.min(640,Math.ceil(edges.length/Math.max(1,nodes.length))*28):0
  const result=Object.create(null)
  const crowded=nodes.some(n=>sizes[n.id].natural)
  const grid=method==='grid'||method==='compact'||isMap&&nodes.length>5&&links.length
  // Use a shared baseline for each row of a package, even if a single
  // high-degree file is taller. This leaves through lanes across columns.
  const rows=[]
  if(grid)for(const band of bands)band.forEach((id,i)=>{
    rows[i]=Math.max(rows[i]||0,sizes[id][cross])
  })
  const clearance=architecture&&!expanded?edges.reduce((gap,e)=>Math.max(gap,Math.min(22,e.label?.length||0)*7+48),90):crowded?178:122
  const density=Math.ceil(links.length/Math.max(1,nodes.length))
  const mapGap=links.length?Math.min(124,56+density*14):24
  const gap=isMap?mapGap:crowded?96:compact?72:62
  let start=0
  for(const [i,ids] of bands.entries()){
    const depth=Math.max(...ids.map(id=>sizes[id][main]))
    let across=-(grid?rows:ids.map(id=>sizes[id][cross])).reduce((sum,n)=>sum+n+gap,-gap)/2
    for(const [j,id] of ids.entries()){
      const size=sizes[id],along=(reverse?-start-depth:start)+(depth-size[main])/2
      const span=grid?rows[j]:size[cross]
      const center=across+(span-size[cross])/2
      result[id]=horizontal?{x:along,y:center}:{x:center,y:along}
      across+=span+gap
    }
    // A vertical channel must also clear the width of horizontal file
    // labels and side exits when several rows feed the next one.
    const channel=horizontal?widths[i]:widths[i]*1.35
    const minimum=horizontal?clearance:crowded?108:compact?74:88
    start+=depth+Math.max(lanes,grid&&isMap?180:0,Math.ceil(channel),minimum)
  }
  return result
}
