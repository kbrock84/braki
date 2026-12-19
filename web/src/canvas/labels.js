import { frameObstacles } from './routing.js'

// Plan labels after routing so even a later crossing or arrowhead can veto
// an otherwise attractive midpoint. Place the least flexible labels first.
export function placeLabels(graph,points,paths){
  const labels=[...paths.values()].filter(p=>p.labelBox)
  if(!labels.length)return
  const boxes=graph.nodes.map(n=>points[n.id])
  for(const frame of graph.frames||[]){
    const r=points[frame.id]
    boxes.push(...frameObstacles(frame,r))
  }
  const segments=[]
  for(const path of paths.values()){
    const {pairs}=path
    for(let i=1;i<pairs?.length;i++){
      const [x,y]=pairs[i-1],[u,v]=pairs[i]
      segments.push({path,i,x:Math.min(x,u),y:Math.min(y,v),w:Math.abs(x-u),h:Math.abs(y-v)})
    }
  }
  function candidates(path,width,tight=false){
    const {pairs}=path
    if(!pairs)return []
    const choices=[]
    for(let i=1;i<pairs.length;i++){
      const [x,y]=pairs[i-1],[u,v]=pairs[i]
      const len=Math.abs(x-u)+Math.abs(y-v)
      const preferred=graph.parallel?.get(path.edge)?.offset
      const onTurn=preferred!=null&&(y===v?y:x)===preferred
      const space=(y===v?width:24)/2
      // On a short segment, try a smaller margin at the elbow before
      // falling back to the midpoint. Still leave room for arrowheads.
      const min=space+(tight&&i>1?4:12)
      const arrow=tight&&!path.edge.hit?11:16
      const max=len-space-(tight&&i<pairs.length-1?4:arrow)
      if(min>max)continue
      const pad=tight?2:5
      for(const ratio of [.5,0,1,.25,.75,.125,.875,.375,.625]){
        const t=(min+(max-min)*ratio)/len
        const cx=x+(u-x)*t,cy=y+(v-y)*t
        const hit=r=>r.x<cx+width/2+pad&&r.x+r.w>cx-width/2-pad&&r.y<cy+12+pad&&r.y+r.h>cy-12-pad
        if(boxes.some(hit))continue
        if(segments.some(r=>(r.path!==path||r.i!==i)&&hit(r)))continue
        choices.push({cx,cy,width,score:Math.abs(.5-t)*50-Math.min(360,len)/10-(onTurn?24:0)})
        if(max-min<5)break
      }
    }
    return choices.sort((a,b)=>a.score-b.score)
  }
  const occupied=[]
  const fits=({cx,cy,width})=>!occupied.some(box=>
    Math.abs(box.cx-cx)<(width+box.width)/2+6&&Math.abs(box.cy-cy)<30)
  const order=labels.map(path=>({path,options:candidates(path,path.labelBox.width)}))
  for(const {path,options} of order.sort((a,b)=>a.options.length-b.options.length)){
    const box=path.labelBox,count=path.edge.indices?.length
    let choice=options.find(fits)
    if(!choice&&(graph.workflow||graph.data?.architecture))choice=candidates(path,box.width,true).find(fits)
    if(!choice&&count>1){
      const short='×'+count
      choice=candidates(path,short.length*8+14).find(fits)
      if(choice)box.short=short
    }
    if(choice)Object.assign(box,choice)
    else if(count>1)box.detail=true
    if(!box.detail)occupied.push(box)
  }
}
