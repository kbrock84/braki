import { anchor } from './studio.js'

// Assign both incoming and outgoing ends together. Otherwise reciprocal links
// can occupy exactly the same port and look like one bidirectional arrow.
export function sidesFor(edge,graph,points,direction){
  const {a,b,look={}}=edge,A=points[a],B=points[b]
  if(a===b)return ['right','right']
  const dx=B.x+B.w/2-A.x-A.w/2,dy=B.y+B.h/2-A.y-A.h/2
  const inner=graph.data?.architecture&&graph.parents?.get(a)!==graph.scope&&graph.parents?.get(a)===graph.parents?.get(b)
  const right=!inner&&['Left','Right'].includes(direction)
  const flat=Math.abs(dy)<(A.h+B.h)/2+12 || (right&&Math.abs(dx)>(A.w+B.w)/2+10)
  const pair=flat?['right','left']:['bottom','top']
  if((flat?dx:dy)<0)pair.reverse()
  if(anchor(look.start))pair[0]=look.start[0]
  if(anchor(look.end))pair[1]=look.end[0]
  return pair
}

export function slots(graph,points,direction){
  const groups=new Map(),result=new Map()
  for(const e of graph.edges){
    const ends=sidesFor(e,graph,points,direction)
    const offsets=[0,0]
    result.set(e,offsets)
    ends.forEach((side,i)=>{
      const id=i?e.b:e.a,other=points[i?e.a:e.b]
      const key=id+':'+side,across=side==='left'||side==='right'
      if(!groups.has(key))groups.set(key,[])
      groups.get(key).push({offsets,i,id,across,at:across?other.y+other.h/2:other.x+other.w/2})
    })
  }
  for(const list of groups.values()){
    const {id,across}=list[0],r=points[id]
    const step=Math.min(across?17:36,(across?r.h:r.w)*.78/list.length)
    list.sort((a,b)=>a.at-b.at)
    list.forEach(({offsets,i},j)=>offsets[i]=(j-(list.length-1)/2)*step)
  }
  return result
}

// Index obstacles and occupied lanes by the perpendicular coordinate. A
// horizontal segment only needs to check objects in its own row, for example.
export function lanes(graph,points){
  const rows=new Map(),columns=new Map(),bucket=v=>Math.floor(v/64)
  function index(table,lo,hi,start,end,id){
    // Do not allocate an unbounded grid for hand-authored position hints.
    const from=bucket(lo),to=bucket(hi)
    if(!Number.isSafeInteger(from)||!Number.isSafeInteger(to)||to-from>1024)return
    for(let i=from;i<=to;i++){
      if(!table.has(i))table.set(i,[])
      table.get(i).push({lo,hi,start,end,id})
    }
  }
  function obstacle(id,r){
    index(rows,r.y-9,r.y+r.h+9,r.x-9,r.x+r.w+9,id)
    index(columns,r.x-9,r.x+r.w+9,r.y-9,r.y+r.h+9,id)
  }
  for(const n of graph.nodes)obstacle(n.id,points[n.id])
  for(const n of graph.frames||[]){
    const r=points[n.id]
    obstacle(n.id,n.preview?r:{...r,h:32})
  }
  function cost(path,edge,hits,keep=false){
    let score=0
    for(let i=1;i<path.length;i++){
      const [x,y]=path[i-1],[u,v]=path[i]
      if(x===u&&y===v)continue
      const horizontal=y===v,table=horizontal?rows:columns,at=horizontal?y:x
      const start=horizontal?Math.min(x,u):Math.min(y,v),end=horizontal?Math.max(x,u):Math.max(y,v)
      if(keep){index(table,at-8,at+8,start,end);continue}
      score+=end-start
      for(const r of table.get(bucket(at))||[]){
        if(at<=r.lo||at>=r.hi||edge.a===r.id||edge.b===r.id)continue
        const overlap=Math.min(end,r.end)-Math.max(start,r.start)
        if(overlap<=0)continue
        if(r.id){
          score+=50000+overlap
          hits?.add(r.id)
        }else score+=overlap*6+40
      }
    }
    return score
  }

  // Test parallel elbows first. When a card is in the way, try both sides
  // of the obstruction. Previously allocated lanes penalize shared runs.
  return (edge,x,y,u,v,i,j)=>{
    const [a,b,c,d,sign]=i?[x,y,u,v,i]:[y,x,v,u,j]
    const point=(along,cross)=>i?[along,cross]:[cross,along]
    const mid=(a+c)/2,span=(c-a)*sign
    const hits=new Set()
    let best=Infinity,chosen
    function consider(pairs,offset,initial=false){
      const score=cost(pairs,edge,initial?hits:null)+(pairs.length-4)*14
      if(score<best){chosen={pairs,offset};best=score}
    }
    function elbow(m,initial=false){
      consider([[x,y],point(m,b),point(m,d),[u,v]],m,initial)
    }
    elbow(mid,true)
    const length=span+Math.abs(d-b)
    if(best>length+.01&&span>38){
      if(b!==d)for(const delta of [12,-12,24,-24,36,-36,span/2-18,18-span/2]){
        if(Math.abs(delta)<=span/2-16)elbow(mid+delta)
        if(best<=length+.01)break
      }
      if(best>length+.01){
        const tracks=new Set([Math.min(b,d)-24,Math.max(b,d)+24])
        let low=Infinity,high=-Infinity
        for(const id of hits){
          const r=points[id]
          low=Math.min(low,(i?r.y:r.x)-21)
          high=Math.max(high,(i?r.y+r.h:r.x+r.w)+21)
        }
        if(hits.size)for(const gap of [0,12,24,36]){
          tracks.add(low-gap)
          tracks.add(high+gap)
        }
        // The two ends need not have matching clearances. A dense fan-out
        // beside a card may have a wide open channel at the far side.
        for(const track of tracks){
          for(const inset of [18,30,42,54]){
            if(inset+16>=span)break
            const start=a+sign*inset
            for(const back of [18,30,42,54]){
              if(inset+back>=span)break
              const end=c-sign*back
              consider([[x,y],point(start,b),point(start,track),point(end,track),point(end,d),[u,v]])
            }
          }
        }
      }
    }
    cost(chosen.pairs,edge,null,true)
    return chosen
  }
}
