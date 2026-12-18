// Orthogonal routes in canvas coordinates. Keep only actual turns, including
// when two elbows meet as a segment is dragged back onto a straight line.
export function turns(pairs){
  const out=[]
  for(const p of pairs){
    const a=out.at(-2),b=out.at(-1)
    if(b&&p[0]===b[0]&&p[1]===b[1])continue
    if(a&&((a[0]===b[0]&&b[0]===p[0])||(a[1]===b[1]&&b[1]===p[1]))){
      out.pop()
      if(a[0]===p[0]&&a[1]===p[1])continue
    }
    out.push(p)
  }
  return out
}

export function nearestSegment(pairs,{x,y},scale=1){
  let best=Infinity,index=0
  for(let n=0;n<pairs.length-1;n++){
    const [a,b]=pairs[n],[u,v]=pairs[n+1]
    // Subpixel steps look straight. Give the adjoining visible segment
    // priority over a tiny elbow with the opposite drag direction.
    const tiny=(Math.abs(a-u)+Math.abs(b-v))*scale<6
    const d=(tiny?6/scale:0)+Math.hypot(Math.max(0,Math.min(a,u)-x,x-Math.max(a,u)),
      Math.max(0,Math.min(b,v)-y,y-Math.max(b,v)))
    if(d<best){best=d;index=n}
  }
  return index
}

// Shift a run perpendicular to its axis. A run at either end needs a short
// return to the original port. A straight wire needs one at both ends.
export function slide(pairs,index,dx,dy,source,target){
  const a=pairs[index],b=pairs[index+1]
  const flat=a[1]===b[1],along=flat?0:1,cross=1-along
  const at=a[cross]+(flat?dy:dx)
  if(at===a[cross])return pairs
  const xy=(s,t)=>flat?[s,t]:[t,s]
  function join(p,q,port,box){
    const dir=Math.sign(q[along]-p[along])
    if(port===0){
      const stub=Math.min(22,Math.abs(q[along]-p[along])/(pairs.length===2?3:2))
      const turn=p[along]+dir*stub
      return [p,xy(turn,p[cross]),xy(turn,at)]
    }
    if(port===1){
      // Passing the port must never turn the first or last leg back
      // through the block. Go around its outside edge instead.
      const root=pairs[p===a?0:pairs.length-1]
      const outward=Math.sign(p[cross]-root[cross])
      if((at-root[cross])*outward<12){
        const side=flat?box.x:box.y,span=flat?box.w:box.h
        const beyond=dir>0?side+span+20:side-20
        const turn=root[cross]+outward*22
        return [xy(p[along],turn),xy(beyond,turn),xy(beyond,at)]
      }
    }
    return [xy(p[along],at)]
  }
  return turns([...pairs.slice(0,index),...join(a,b,index,source),
    ...join(b,a,pairs.length-2-index,target).reverse(),...pairs.slice(index+2)])
}

const coordinate=n=>Number.isFinite(n)&&Math.abs(n)<=1e8
const valid=p=>Array.isArray(p)&&p.length===2&&p.every(coordinate)
export function usable(pairs,from,to){
  if(!Array.isArray(pairs)||pairs.length<2||pairs.length>128||!pairs.every(valid))return false
  for(let i=1;i<pairs.length;i++){
    const [x,y]=pairs[i-1],[u,v]=pairs[i]
    if((x===u)===(y===v))return false
  }
  const leaves=([x,y,i,j],[u,v])=>(u-x)*i+(v-y)*j>0&&(u-x)*j===(v-y)*i
  return leaves(from,pairs[1])&&leaves(to,pairs.at(-2))
}

// Hints come from editable source. Ignore malformed paths and stale routes
// when a port changes sides. Translating a group carries its internal bends.
export function rebase(pairs,from,to){
  if(!Array.isArray(pairs)||pairs.length<2||pairs.length>128||!pairs.every(valid))return
  const dx=from[0]-pairs[0][0],dy=from[1]-pairs[0][1]
  let path
  if(to[0]-pairs.at(-1)[0]===dx&&to[1]-pairs.at(-1)[1]===dy){
    path=pairs.map(([x,y])=>[x+dx,y+dy])
  }else{
    path=pairs.map(p=>p.slice())
    function move(n,next,[x,y,i]){
      path[n]=[x,y]
      if(path.length>2)path[next][i?1:0]=i?y:x
    }
    move(0,1,from)
    move(path.length-1,path.length-2,to)
  }
  if(usable(path,from,to))return path
}
