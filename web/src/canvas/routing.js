import { turns, slide, usable } from './bends.js'

export const sides = ['top','right','bottom','left']
export const anchor = v => Array.isArray(v) && sides.includes(v[0]) && Number.isFinite(v[1]) && v[1]>=0 && v[1]<=1

// Assign both incoming and outgoing ends together. Otherwise reciprocal links
// can occupy exactly the same port and look like one bidirectional arrow.
export function sidesFor(edge,graph,points,direction){
  const {a,b,look={}}=edge,A=points[a],B=points[b]
  if(a===b)return ['right','right']
  const dx=B.x+B.w/2-A.x-A.w/2,dy=B.y+B.h/2-A.y-A.h/2
  const inner=graph.data?.architecture&&graph.parents?.get(a)!==graph.scope&&graph.parents?.get(a)===graph.parents?.get(b)
  const right=!inner&&['Left','Right'].includes(direction)
  const flat=Math.abs(dy)<(A.h+B.h)/2+12 || (right&&Math.abs(dx)>(A.w+B.w)/2+10)
  const pair=graph.ports?.get(edge)?.slice()||(flat?['right','left']:['bottom','top'])
  if(!graph.ports?.has(edge)&&(flat?dx:dy)<0)pair.reverse()
  if(anchor(look.start))pair[0]=look.start[0]
  if(anchor(look.end))pair[1]=look.end[0]
  return pair
}

// A row of sibling steps sharing an external source or destination is a
// fork or a join. Turn the outer branches sooner on the way in and later
// on the way out. Each branch remains independently draggable and traceable.
function parallelTurns(graph,plan){
  const result=new Map()
  if(!graph.workflow)return result
  const vertical=['Up','Down'].includes(graph.direction)
  const sign=['Down','Right'].includes(graph.direction)?1:-1
  const axis=vertical?'y':'x',size=vertical?'h':'w'
  const center=r=>vertical?r.x+r.w/2:r.y+r.h/2
  const point=(along,cross)=>vertical?[cross,along]:[along,cross]
  const pair=vertical?['bottom','top']:['right','left']
  if(sign<0)pair.reverse()
  for(const join of [false,true]){
    const rows=new Map(),toward=join?sign:-sign
    for(const e of graph.edges){
      const id=join?e.a:e.b,hub=join?e.b:e.a
      const parent=graph.parents.get(id)
      if(parent===graph.scope||parent===graph.parents.get(hub))continue
      if(anchor(e.look.start)&&e.look.start[0]!==pair[0]||anchor(e.look.end)&&e.look.end[0]!==pair[1])continue
      const card=graph.points[id],root=graph.points[hub]
      const face=card[axis]+(toward>0?card[size]:0)
      const port=root[axis]+(toward<0?root[size]:0)
      if(toward*(port-face)<64)continue
      const key=JSON.stringify([hub,parent,face])
      if(!rows.has(key))rows.set(key,[])
      rows.get(key).push({e,face,port,delta:center(card)-center(root),root,card})
    }
    for(const row of rows.values()){
      if(row.length<2)continue
      let left=0,right=0
      for(const {e,face,port,delta,root,card} of row.sort((a,b)=>Math.abs(a.delta)-Math.abs(b.delta))){
        const lane=delta<0?left++:right++
        const offset=face+toward*(30+lane*22)
        if((port-offset)*toward<22)continue
        const path=[point(port,center(root)),point(offset,center(root)),point(offset,center(card)),point(face,center(card))]
        if(!plan.blocked(e,path))result.set(e,{pair,offset})
      }
    }
  }
  return result
}

// Select the shortest clear pair of facing sides before distributing ports.
// Reserve direct local links first so a long crossing carries a real cost.
export function preferSides(graph){
  const ports=new Map(),exits=new Map()
  if(graph.edges.length>150)return {ports,exits}
  const points=graph.points,plan=lanes(graph,points),runs=[]
  const parallel=parallelTurns(graph,plan)
  const length=e=>{
    const a=points[e.a],b=points[e.b]
    return Math.abs(a.x+a.w/2-b.x-b.w/2)+Math.abs(a.y+a.h/2-b.y-b.h/2)
  }
  for(const e of graph.edges.slice().sort((a,b)=>length(a)-length(b))){
    if(e.a===e.b)continue
    if(parallel.has(e)){
      ports.set(e,parallel.get(e).pair)
      continue
    }
    const a=points[e.a],b=points[e.b]
    const dx=b.x+b.w/2-a.x-a.w/2,dy=b.y+b.h/2-a.y-a.h/2
    const side=(r,other,pin)=>{
      if(anchor(pin))return [pin[0]]
      const options=[]
      if(r.x+r.w+14<=other.x)options.push('right')
      if(other.x+other.w+14<=r.x)options.push('left')
      if(r.y+r.h+14<=other.y)options.push('bottom')
      if(other.y+other.h+14<=r.y)options.push('top')
      return options
    }
    const port=(r,s,pin)=>{
      const [i,j]=[[0,-1],[1,0],[0,1],[-1,0]][sides.indexOf(s)]
      const t=anchor(pin)?pin[1]:.5
      return [r.x+r.w*(i?(i+1)/2:t),r.y+r.h*(j?(j+1)/2:t),i,j]
    }
    const horizontal=Math.abs(dx)>(a.w+b.w)/2
    const vertical=Math.abs(dy)>(a.h+b.h)/2
    const candidates=[]
    for(const first of side(a,b,e.look.start))for(const last of side(b,a,e.look.end))candidates.push([first,last])
    if(!anchor(e.look.start)&&!anchor(e.look.end)){
      if(horizontal)candidates.push(['top','top'],['bottom','bottom'])
      if(vertical)candidates.push(['left','left'],['right','right'])
    }
    let best=Infinity,chosen
    for(const pair of candidates){
      const [x,y,i,j]=port(a,pair[0],e.look.start),[u,v,k,l]=port(b,pair[1],e.look.end)
      const trial=plan(e,x,y,u,v,i,j,k,l,true)
      if(!trial)continue
      const segments=straightRuns(trial.pairs)
      let score=trial.score+segments.length*18
      for(const s of segments)for(const t of runs){
        if(crosses(s,t))score+=145
      }
      if(score<best){
        best=score
        chosen={pair,segments,pairs:trial.pairs}
      }
    }
    if(chosen){
      ports.set(e,chosen.pair)
      const p=chosen.pairs
      exits.set(e,[p[2],p.at(-3)])
      runs.push(...chosen.segments)
    }
  }
  return {ports,exits,parallel}
}

const crosses=(s,t)=>s.flat!==t.flat&&s.lo<t.at&&s.hi>t.at&&t.lo<s.at&&t.hi>s.at
function straightRuns(pairs){
  const runs=[]
  for(let n=1;n<pairs.length;n++){
    const [x,y]=pairs[n-1],[u,v]=pairs[n]
    if(x===u&&y===v)continue
    const flat=y===v,a=flat?x:y,b=flat?u:v
    runs.push({flat,at:flat?y:x,lo:Math.min(a,b),hi:Math.max(a,b)})
  }
  return runs
}

function endpoints(graph,points,direction){
  const groups=new Map()
  for(const e of graph.edges){
    const ends=sidesFor(e,graph,points,direction)
    ends.forEach((side,i)=>{
      const id=i?e.b:e.a,other=points[i?e.a:e.b]
      const key=id+':'+side,across=side==='left'||side==='right'
      if(!groups.has(key))groups.set(key,[])
      const manual=i?e.look?.end:e.look?.start
      const rect=points[id]
      const at=across?other.y+other.h/2:other.x+other.w/2
      const mid=across?rect.y+rect.h/2:rect.x+rect.w/2
      const reach=across?Math.abs(other.x+other.w/2-rect.x-rect.w/2):Math.abs(other.y+other.h/2-rect.y-rect.h/2)
      // Equal projections on a row/column fan out in depth order. The
      // nearest link turns first, inside the more distant links.
      const depth=Math.sign(mid-at)*reach
      const exit=graph.exits?.get(e)?.[i]?.[across?1:0]??at
      groups.get(key).push({e,i,id,across,manual:anchor(manual)?manual[1]:null,at,depth,exit})
    })
  }
  return groups.values()
}

// Count visible ports on the busiest side, after bundling collapsed links.
export function portSpace(graph,direction){
  const needed=new Map()
  for(const list of endpoints(graph,graph.points,direction)){
    if(list.length<(graph.data?.map?3:4))continue
    const {id,across}=list[0]
    const dim=across?'h':'w'
    const size=needed.get(id)||{w:0,h:0}
    const count=Math.min(graph.data?.map?26:18,list.length)
    const span=graph.data?.map?count*14+16:across?count*24+18:count*38+58
    size[dim]=Math.max(size[dim],span)
    needed.set(id,size)
  }
  return needed
}

export function slots(graph,points,direction){
  const result=new Map(graph.edges.map(e=>[e,[0,0]]))
  for(const list of endpoints(graph,points,direction)){
    const {id,across}=list[0],r=points[id],span=across?r.h:r.w
    const spacing=across?22:graph.workflow&&list.some(p=>p.e.outcome)?64:38
    const step=Math.min(spacing,(graph.data?.map?span-22:span*.69)/Math.max(1,list.length-1))
    const free=list.map((_,i)=>(i-(list.length-1)/2)*step)
    // Reserve the nearest free port for each explicitly placed endpoint.
    for(const {manual} of list)if(manual!==null){
      const pinned=(manual-.5)*span
      let best=0
      for(let j=1;j<free.length;j++)if(Math.abs(free[j]-pinned)<Math.abs(free[best]-pinned))best=j
      free.splice(best,1)
    }
    // Sort by the first clear corridor beyond the port. A nearer
    // obstacle can make that order differ from the final destinations.
    list.sort((a,b)=>a.exit-b.exit||a.at-b.at||a.depth-b.depth)
    let next=0
    for(const {e,i,manual} of list)if(manual===null)result.get(e)[i]=free[next++]
  }
  return result
}

// Wide frames have a title on the left and action buttons on the right.
// The gap between them is usable for both automatic and hand-drawn lines.
export function frameObstacles(frame,box){
  if(frame.preview)return [box]
  const header={...box,h:36}
  if(!frame.text)return [header]
  const title=80+frame.text.length*9
  if(box.w<title+112)return [header]
  return [{...header,w:title},{...header,x:box.x+box.w-68,w:68}]
}

// Index obstacles and occupied lanes by the perpendicular coordinate. A
// horizontal segment only needs to check objects in its own row, for example.
const obstruction=1e8
export function lanes(graph,points){
  const extra=[new Set(),new Set()]
  const previous=[],fans=new Map()
  const crossingCost=graph.workflow?220:85
  // Only keep local runs on the smaller diagrams where we also price
  // crossings. Both incoming and outgoing edges share the same gutter.
  function remember(id,runs){
    if(!fans.has(id))fans.set(id,[])
    fans.get(id).push(...runs)
  }
  const boxes=new Map(),rows=new Map(),columns=new Map(),bucket=v=>Math.floor(v/64)
  function index(table,lo,hi,start,end,id,owner){
    // Do not allocate an unbounded grid for hand-authored position hints.
    const from=bucket(lo),to=bucket(hi)
    if(!Number.isSafeInteger(from)||!Number.isSafeInteger(to)||to-from>1024)return
    for(let i=from;i<=to;i++){
      if(!table.has(i))table.set(i,[])
      table.get(i).push({lo,hi,start,end,id,owner})
    }
  }
  function obstacle(id,r){
    boxes.set(id,r)
    index(rows,r.y-16,r.y+r.h+16,r.x-16,r.x+r.w+16,id)
    index(columns,r.x-16,r.x+r.w+16,r.y-16,r.y+r.h+16,id)
  }
  for(const n of graph.nodes)obstacle(n.id,points[n.id])
  for(const n of graph.frames||[]){
    const r=points[n.id]
    const [title,tools]=frameObstacles(n,r)
    obstacle(n.id,title)
    if(tools)obstacle(Symbol(),tools)
  }
  // Search visits many small intervals. Obstacles are indexed before wires,
  // so the first collision tells us whether the step is blocked or busy.
  function searchStep([x,y],[u,v]){
    const flat=y===v,at=flat?y:x
    const lo=flat?Math.min(x,u):Math.min(y,v),hi=flat?Math.max(x,u):Math.max(y,v)
    const length=hi-lo
    for(const r of (flat?rows:columns).get(bucket(at))||[]){
      if(at<=r.lo||at>=r.hi||hi<=r.start||lo>=r.end)continue
      return r.id?obstruction:length+Math.min(length*.35,18)
    }
    return length
  }
  function cost(path,edge,hits,keep=false,refine=false){
    let score=0
    for(let i=1;i<path.length;i++){
      const [x,y]=path[i-1],[u,v]=path[i]
      if(x===u&&y===v)continue
      const horizontal=y===v,table=horizontal?rows:columns,at=horizontal?y:x
      const start=horizontal?Math.min(x,u):Math.min(y,v),end=horizontal?Math.max(x,u):Math.max(y,v)
      if(keep){
        index(table,at-15,at+15,start,end)
        // Offer parallel lanes to the obstacle search on compact diagrams.
        const axis=extra[horizontal?1:0]
        if(axis.size<160&&end-start>40){axis.add(at-22);axis.add(at+22)}
        continue
      }
      score+=end-start
      for(const r of table.get(bucket(at))||[]){
        if(r.owner&&(edge===r.owner||edge.owner===r.owner))continue
        if(at<=r.lo||at>=r.hi||r.id&&(i===1&&edge.a===r.id||i===path.length-1&&edge.b===r.id))continue
        const overlap=Math.min(end,r.end)-Math.max(start,r.start)
        if(overlap<=0)continue
        if(r.id){
          score+=obstruction+overlap
          hits?.add(r.id)
        }else{
          const gap=Math.abs(at-(r.lo+r.hi)/2)
          if(refine&&gap<10){
            score+=gap<1?50000+overlap*40:gap<5?4000+overlap*6:600+overlap*2
          }else score+=gap<1?1400+overlap*4:gap<10?420+overlap*2:40+overlap*.25
        }
      }
    }
    return score
  }

  // Long links can share a channel without sharing a track. Probe the
  // clear rows between cards, independently choosing the two end legs.
  // This avoids a Cartesian product of every possible pair of elbows.
  const tracks=[new Set(),new Set()]
  for(const r of boxes.values()){
    for(const margin of [21,39,57,75]){
      tracks[0].add(r.x-margin).add(r.x+r.w+margin)
      tracks[1].add(r.y-margin).add(r.y+r.h+margin)
    }
  }
  const shifts=[12,24,36,48,60,72,84,96,108,120,6,18,30,42,54,66,78,90,5,10,15,20,25,3,8]
  if(graph.frames?.length)for(let d=132;d<Math.min(640,graph.edges.length);d+=12)shifts.push(d)
  const deltas=shifts.flatMap(n=>[-n,n])
  const big=graph.edges?.length>150
  function route(edge,x,y,u,v,i,j,k=-i,l=-j,probe=false){
    const [a,b,c,d,sign]=i?[x,y,u,v,i]:[y,x,v,u,j]
    const point=(along,cross)=>i?[along,cross]:[cross,along]
    const mid=(a+c)/2,span=(c-a)*sign
    const hits=new Set()
    let best=Infinity,chosen
    function consider(pairs,offset,initial=false){
      let score=cost(pairs,edge,initial?hits:null)+(pairs.length-4)*22
      if(previous.length&&score<best){
        for(const run of straightRuns(pairs))for(const other of previous)if(crosses(run,other))score+=other.crossingCost
      }
      if(score<best){chosen={pairs,offset,score};best=score}
    }
    function elbow(m,initial=false){
      consider([[x,y],point(m,b),point(m,d),[u,v]],m,initial)
    }
    const length=Math.abs(span)+Math.abs(d-b)
    const opposed=i===-k&&j===-l&&span>0
    const same=i===k&&j===l
    if(opposed){
      const turn=graph.parallel?.get(edge)
      if(turn&&!probe)elbow(turn.offset,true)
      if(best>length+.01)elbow(mid,true)
    }else if(same){
      const bound=sign>0?Math.max(a,c):Math.min(a,c)
      // A vertical return with an outcome needs room for its label.
      const labelled=graph.workflow&&i&&edge.outcome
      const limit=probe&&!graph.workflow?64:248
      for(let extra=labelled?48:22;extra<=limit;extra+=labelled?40:18){
        elbow(bound+sign*extra)
        if(best<=length+2*extra)break
      }
      // For wide parallel groups, also try a clear return just outside
      // the group before accepting several jumps through the branches.
      if(graph.workflow&&!probe&&best>length+2*limit){
        for(const t of tracks[i?0:1]){
          const distance=(t-bound)*sign
          if(distance>limit&&length+2*distance<best)elbow(t)
        }
      }
    }else if(i*k+j*l===0&&i*(u-x)+j*(v-y)>16&&k*(x-u)+l*(y-v)>16){
      consider([[x,y],i?[u,y]:[x,v],[u,v]])
    }
    if(opposed&&best>length+.01&&span>38){
      if(b!==d){
        const range=Math.min(180,span/2-18)
        for(let delta=18;delta<range&&best>length+.01;delta+=18){
          elbow(mid+delta)
          elbow(mid-delta)
        }
        if(best>length+.01){elbow(a+sign*21);elbow(c-sign*21)}
      }
      if(best>length+140||hits.size&&probe){
        const candidates=new Set([Math.min(b,d)-22,Math.max(b,d)+22])
        for(const id of hits){
          const r=boxes.get(id)
          candidates.add((i?r.y:r.x)-21).add((i?r.y+r.h:r.x+r.w)+21)
        }
        if(!probe)for(const t of tracks[i?1:0])candidates.add(t)
        const middle=(b+d)/2
        const ordered=[...candidates].sort((p,q)=>Math.abs(p-middle)-Math.abs(q-middle))
        let tried=0
        for(const t of ordered){
          const base=span+Math.abs(t-b)+Math.abs(t-d)
          if(base+44>=best)break
          if(Math.abs(t-b)<12||Math.abs(t-d)<12)continue
          // A through track must at least clear the middle of the gap.
          const reach=Math.min(span/2-1,62)
          if(cost([point(a+sign*reach,t),point(c-sign*reach,t)],{})>=obstruction)continue
          function leg(at,across,side,id){
            let score=Infinity,chosen
            const fan=fans.get(id),limit=Math.min(probe?21:147,span/2-1)
            function tryTurn(dist){
              const turn=at+side*dist
              const path=[point(at,across),point(turn,across),point(turn,t)]
              let value=cost(path,{a:id,owner:edge})-dist
              if(fan&&value<score){
                for(const leg of straightRuns(path))for(const other of fan){
                  if(crosses(leg,other))value+=200
                }
              }
              if(value<score){chosen=turn;score=value}
            }
            for(let dist=21;dist<=limit;dist+=18){
              tryTurn(dist)
              if(score<=Math.abs(t-across))break
            }
            // Standard lanes can straddle the only clear exit. Try the
            // middle of any usable space between two neighboring elbows.
            if(fan&&score>Math.abs(t-across)){
              const runs=fan.filter(r=>r.flat===(i===0)&&r.lo<Math.max(t,across)&&r.hi>Math.min(t,across))
                .map(r=>(r.at-at)*side).sort((a,b)=>a-b)
              for(let n=1;n<runs.length;n++){
                const gap=runs[n]-runs[n-1],center=runs[n-1]+gap/2
                if(center>=21&&center<=limit&&gap>=20)tryTurn(center)
              }
            }
            return chosen
          }
          const first=leg(a,b,sign,edge.a),last=leg(c,d,-sign,edge.b)
          if(first!=null&&last!=null){
            consider([[x,y],point(first,b),point(first,t),point(last,t),point(last,d),[u,v]])
          }
          if(++tried>=(probe?5:big?16:32)&&best<obstruction)break
        }
      }
    }
    if(probe)return chosen
    // Search the irregular gaps in staggered rows and pinned routes. The
    // large-map search uses just box boundaries, independent of link count.
    if(best>=obstruction||!big&&best>length+700){
      // A diamond or cylinder can dock well inside its bounding box.
      // Begin the search outside the padded obstacle, keeping the real port.
      function exit(id,x,y,dx,dy){
        const r=points[id]
        if(!r)return [x+dx*21,y+dy*21]
        if(dx)return [dx>0?r.x+r.w+20:r.x-20,y]
        return [x,dy>0?r.y+r.h+20:r.y-20]
      }
      const start=exit(edge.a,x,y,i,j),end=exit(edge.b,u,v,k,l)
      const search=grid=>around(start,end,boxes,searchStep,grid)
      const path=(!big&&search(extra))||search([[],[]])
      if(path)consider(turns([[x,y],...path,[u,v]]))
    }
    // Shift one interior run at a time if its channel is busy. Keep port
    // directions, adjacent elbows and card clearance intact. This also
    // separates paths sharing part of a longer obstacle detour.
    if(chosen&&best>length+260){
      const path=chosen.pairs
      for(let n=1;n<path.length-2;n++){
        const p=path[n],q=path[n+1],axis=p[0]===q[0]?0:1
        const before=path[n-1][axis],after=path[n+2][axis]
        const move=(p,t)=>axis?[p[0],t]:[t,p[1]]
        const first=n===1,last=n===path.length-3
        const ends={owner:edge,a:first?edge.a:null,b:last?edge.b:null}
        const score=(p,q)=>cost([path[n-1],p,q,path[n+2]],ends,null,false,true)
        const base=Math.abs(q[1-axis]-p[1-axis])+Math.abs(p[axis]-before)+Math.abs(p[axis]-after)
        let bestRun=score(p,q)
        if(bestRun<base+260)continue
        for(const delta of deltas){
          const t=p[axis]+delta
          if((t-before)*Math.sign(p[axis]-before)<(first?17:7)||
             (t-after)*Math.sign(p[axis]-after)<(last?17:7))continue
          const a=move(p,t),b=move(q,t)
          const value=score(a,b)+Math.abs(delta)*.8
          if(value>=bestRun)continue
          bestRun=value
          path[n]=a
          path[n+1]=b
          chosen.offset=undefined
          if(value<=base+140)break
        }
      }
      // Opposing end legs can share a row even after their turns move.
      // Give the later connector its own short jog without moving a port.
      const overlaps=path=>{
        for(let n=1;n<path.length;n++){
          const ends={owner:edge,a:n===1?edge.a:null,b:n===path.length-1?edge.b:null}
          if(cost([path[n-1],path[n]],ends,null,false,true)>=50000)return n-1
        }
        return -1
      }
      const run=overlaps(path)
      if(run>=0&&points[edge.a]&&points[edge.b]){
        let score=Infinity
        for(let step=1;step<=48;step++){
          const delta=(step%2?1:-1)*Math.ceil(step/2)*5
          const trial=slide(path,run,delta,delta,points[edge.a],points[edge.b])
          if(!usable(trial,[x,y,i,j],[u,v,k,l])||overlaps(trial)>=0)continue
          const value=cost(trial,edge)+Math.abs(delta)
          if(value<score){
            score=value
            chosen={pairs:trial,score}
          }
          if(score<=length+250)break
        }
      }
    }
    if(chosen)route.reserve(edge,chosen.pairs)
    return chosen
  }
  route.protect=(edge,[x,y,i,j],id)=>{
    const a=i?x:y,at=i?y:x,b=a+(i||j)*36
    if(graph.edges?.length<=100){
      // A future arrowhead needs a clear exit even before its path exists.
      remember(id,[{flat:!!i,at,lo:Math.min(a,b),hi:Math.max(a,b)}])
    }
    index(i?rows:columns,at-1,at+1,Math.min(a,b),Math.max(a,b),null,edge)
  }
  route.reserve=(edge,pairs)=>{
    cost(pairs,edge,null,true)
    if(graph.edges?.length<=100){
      const runs=straightRuns(pairs)
      // A crossing through the middle of a fork also obscures branch labels.
      for(const run of runs)run.crossingCost=graph.parallel?.has(edge)?250:crossingCost
      previous.push(...runs)
      remember(edge.a,runs.slice(0,2))
      remember(edge.b,runs.slice(-2))
    }
  }
  // Curves and straight lines keep their style where there is clearance.
  // Test each short section's bounds, including the space for the stroke.
  route.blocked=(edge,line,manual=false)=>{
    for(const [id,r] of boxes){
      if(!manual&&(id===edge.a||id===edge.b))continue
      for(let n=1;n<line.length;n++){
        if((n===1&&id===edge.a)||(n===line.length-1&&id===edge.b))continue
        const [x,y]=line[n-1],[u,v]=line[n]
        if(Math.max(x,u)<=r.x-10||Math.min(x,u)>=r.x+r.w+10||
           Math.max(y,v)<=r.y-10||Math.min(y,v)>=r.y+r.h+10)continue
        const distance=Math.abs((u-x)*(r.y+r.h/2-y)-(v-y)*(r.x+r.w/2-x))
        if(distance<=Math.abs(u-x)*(r.h/2+10)+Math.abs(v-y)*(r.w/2+10))return true
      }
    }
    return false
  }
  // Keep the dragged segment and both ports. If a connecting leg now
  // crosses a card, repair just that leg instead of discarding the drag.
  route.drag=({edge,pairs,segment,start,end},dx,dy)=>{
    const shift=(x,y)=>slide(pairs,segment,x,y,points[edge.a],points[edge.b])
    const clear=path=>usable(path,start,end)&&!route.blocked(edge,path,true)
    const path=shift(dx,dy)
    if(path===pairs||clear(path))return path
    if(!big&&usable(path,start,end)){
      const fixed=[path[0]]
      for(let n=1;n<path.length;n++){
        const a=path[n-1],b=path[n]
        if(n>1&&n<path.length-1&&route.blocked({},[a,b])){
          // Leave the requested line as late as possible and rejoin it
          // promptly. A minimum-bend detour can undo the entire drag.
          const axis=a[0]===b[0]?0:1
          function follow(p,q){
            const off=p[axis]===q[axis]&&p[axis]!==a[axis]
            return searchStep(p,q)+(off?0.75*Math.abs(q[1-axis]-p[1-axis]):0)
          }
          const detour=around(a,b,boxes,follow,[[],[]])
          if(!detour)break
          fixed.push(...detour.slice(1))
        }else fixed.push(b)
      }
      const result=turns(fixed)
      if(fixed.at(-1)===path.at(-1)&&clear(result))return result
    }
    // A corner may itself be inside a card. Preview the closest usable
    // lane at its boundary so pointer-up commits exactly what was shown.
    const axis=pairs[segment][0]===pairs[segment+1][0]?0:1
    const origin=pairs[segment][axis],at=origin+(axis?dy:dx)
    const candidates=[...tracks[axis]].filter(t=>Math.abs(t-at)<Math.abs(at-origin))
      .sort((p,q)=>Math.abs(p-at)-Math.abs(q-at))
    for(const t of candidates.slice(0,16)){
      const adjusted=shift(t-origin,t-origin)
      if(clear(adjusted))return adjusted
    }
  }
  return route
}

// Always lift the horizontal run, regardless of paint order. A real gap in
// the vertical wire lets the grid, group tint and moving light show through.
export function crossings(){
  const vertical=[],horizontal=[]
  return pairs=>{
    pairs=turns(pairs)
    const segments=[]
    for(let n=1;n<pairs.length;n++){
      const [x,y]=pairs[n-1],[u,v]=pairs[n]
      const flat=y===v,a=flat?x:y,b=flat?u:v,at=flat?y:x
      if(a===b)continue
      const low=Math.min(a,b),high=Math.max(a,b),dir=Math.sign(b-a)
      const hits=[]
      for(const r of flat?vertical:horizontal){
        if(r.lo+19>=at||r.hi-19<=at||low+19>=r.at||high-19<=r.at)continue
        hits.push(r.at)
        r.hits.push(at)
      }
      const xy=p=>flat?p+' '+at:at+' '+p
      const next=pairs[n+1]
      let end='L'+xy(b)
      if(next){
        const dx=next[0]-u,dy=next[1]-v
        const radius=Math.min(10,(high-low)/2,(Math.abs(dx)+Math.abs(dy))/2)
        end=`L${xy(b-dir*radius)}Q${u} ${v} ${u+Math.sign(dx)*radius} ${v+Math.sign(dy)*radius}`
      }
      segments.push({lo:low,hi:high,at,flat,dir,hits,end})
    }
    for(const s of segments)(s.flat?horizontal:vertical).push(s)
    // The renderer paints only after all routes have registered their hits.
    return {get path(){
      return 'M'+pairs[0].join(' ')+segments.map(s=>bridges(s)+s.end).join('')
    }}
  }
}

function bridges({flat,at,dir,hits}){
  if(!hits.length)return ''
  hits.sort((a,b)=>dir*(a-b))
  let path=''
  for(let i=0;i<hits.length;i++){
    const first=hits[i]
    // Two close parallel wires share a crest. Merge overlapping gaps too.
    while(i+1<hits.length&&Math.abs(hits[i+1]-hits[i])<=(flat?18:7))i++
    const last=hits[i]
    if(!flat){
      path+=`V${first-5-dir*3.5}M${at} ${last-5+dir*3.5}`
      continue
    }
    const top=at-5
    path+=`H${first-8*dir}C${first-4*dir} ${at} ${first-4*dir} ${top} ${first} ${top}`
    if(last!==first)path+='H'+last
    path+=`C${last+4*dir} ${top} ${last+4*dir} ${at} ${last+8*dir} ${at}`
  }
  return path
}

// Sparse A* on a rectilinear grid through the ends and card boundaries.
// No pixel grid or unbounded allocation for distant hand-positioned nodes.
function around(start,end,boxes,score,extra){
  const xs=new Set([start[0],end[0],...extra[0]]),ys=new Set([start[1],end[1],...extra[1]])
  for(const r of boxes.values()){
    xs.add(r.x-20);xs.add(r.x+r.w+20)
    ys.add(r.y-20);ys.add(r.y+r.h+20)
  }
  const x=[...xs].sort((a,b)=>a-b),y=[...ys].sort((a,b)=>a-b)
  const queue=[],seen=new Map()
  function visit(i,j,axis,cost,prev){
    const key=(j*x.length+i)*3+axis
    if((seen.get(key)??Infinity)<=cost)return
    seen.set(key,cost)
    // Prefer vertices making progress towards the target on large grids.
    // Uniform-cost ties in a wide empty channel otherwise exhaust the search.
    const distance=Math.abs(x[i]-end[0])+Math.abs(y[j]-end[1])
    const estimate=cost+distance*(boxes.size>80?1.6:1.01)
    let lo=0,hi=queue.length
    while(lo<hi){
      const mid=(lo+hi)>>1
      if(queue[mid].estimate>estimate)lo=mid+1
      else hi=mid
    }
    queue.splice(lo,0,{i,j,axis,cost,key,estimate,prev,p:[x[i],y[j]]})
  }
  visit(x.indexOf(start[0]),y.indexOf(start[1]),0,0,null)
  while(queue.length&&seen.size<48000){
    const n=queue.pop()
    if(seen.get(n.key)!==n.cost)continue
    if(n.p[0]===end[0]&&n.p[1]===end[1]){
      const path=[n.p]
      for(let cur=n;cur.prev;cur=cur.prev)if(cur.axis!==cur.prev.axis)path.push(cur.prev.p)
      return path.reverse()
    }
    for(const [di,dj] of [[1,0],[-1,0],[0,1],[0,-1]]){
      const i=n.i+di,j=n.j+dj,axis=di?1:2
      if(i<0||i>=x.length||j<0||j>=y.length)continue
      const step=score(n.p,[x[i],y[j]])
      if(step>=obstruction)continue
      visit(i,j,axis,n.cost+step+(n.axis&&n.axis!==axis?35:0),n)
    }
  }
}
