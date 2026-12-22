import { fileView, fileNode, fileSize, headingSVG, mapBounds } from './file-map.js'
import { $, $$, esc, toast, button, icon } from '../ui/ui.js'
import { pixels } from './art/art.js'
import { themeName } from './art/themes.js'
import { glassLight } from './art/reflections.js'
import { wireHover } from './wire-light.js'
import { named, revealOffset } from '../diagram/model.js'
import { noteBounds } from '../diagram/notes.js'
import { slots, lanes, crossings, frameObstacles } from './routing.js'
import { nearestSegment, turns } from './bends.js'
import { scene, extent, dropPoint, connectionTarget, nearestAnchor, studio } from '../diagram/studio.js'
import { impact } from '../features/review/codebase.js'
import { noteInk, taskColor } from './art/color.js'
import { size, tabPosition, linkedPreview, reviewBadge, artworkFile, block, minimap, miniWindow, wire, wires } from './drawing.js'

const board=$('#board')
const point = (x,y) => ({x,y})
const distance = (a,b) => Math.hypot(a.x-b.x,a.y-b.y)

export function canvas(actions) {
  let graph, points, direction, noteDraft, groupClick
  let x=0,y=0,scale=1,tool='select',first=null,gesture,space=false
  let autoFit=true
  const touches = new Map()
  const screen = event => {
    const r=board.getBoundingClientRect()
    return point(event.clientX-r.left,event.clientY-r.top)
  }
  const inside = p => point((p.x-x)/scale,(p.y-y)/scale)
  const center = () => point(board.clientWidth/2,board.clientHeight/2)
  const world=$('#world'),grid=$('#grid'),map=$('#map'),scaleText=$('#scale')
  const light=glassLight(board,$('#cards'),screen,inside)
  let miniBounds,windowRect,lastScale,lastStep
  function transform() {
    light.refresh()
    // Only the viewport changes while panning. Keep the map and grid layers.
    const width=board.clientWidth,height=board.clientHeight
    world.style.transform=`translate3d(${x}px,${y}px,0) scale(${scale})`
    // Dots scale continuously with the world. Only fixed-width line grids
    // need a coarser interval to stay legible at overview zoom.
    const lines=!graph?.data.map && ['blueprint','terminal'].includes(themeName())
    const step=20*scale*(lines&&scale<.55?2:1)
    if(lastStep!==step){
      grid.style.backgroundSize=`${step}px ${step}px`
      lastStep=step
    }
    if(lastScale!==scale){
      grid.style.setProperty('--grid-scale',scale)
      scaleText.textContent=Math.round(scale*100)+'%'
      // Keep the disclosure readable when Fit shrinks a large architecture.
      // Bound its footprint so the button never swallows the card.
      world.classList.toggle('overview',scale<.36)
      world.style.setProperty('--fold-scale',Math.max(1,Math.min(scale<.36?3:2,.85/scale)))
      lastScale=scale
    }
    grid.style.transform=`translate3d(${(x+64)%step}px,${(y+64)%step}px,0)`
    if(windowRect){
      const rect=miniWindow(miniBounds,{...inside(point(0,0)),w:width/scale,h:height/scale})
      for(const [key,value] of Object.entries(rect))windowRect.setAttribute(key,value)
    }
  }
  function focus(p) {
    x=Math.round(center().x-p.x*scale)
    y=Math.round(center().y-p.y*scale)
    transform()
  }
  function fit() {
    autoFit=true
    if (!graph || !board.clientWidth) return
    const b=mapBounds(graph,points,paths)
    const extra=graph.columns?.length?55:0
    const top=98+extra,bottom=78
    scale=Math.min(1,Math.max(80,board.clientWidth-55)/b.w,Math.max(100,board.clientHeight-top-bottom)/b.h)
    focus(point(b.x+b.w/2,b.y+b.h/2+(bottom-top)/(2*scale)))
  }
  function zoom(value,at=center()) {
    autoFit=false
    const p=inside(at)
    scale=Math.max(0.1,Math.min(2.5,value))
    x=at.x-p.x*scale; y=at.y-p.y*scale
    transform()
  }
  // Anchor a single toggle, or the section nearest the viewport center
  // when a whole level changes. Layout can move a frame as well as resize it.
  function keepView(ids, edit) {
    const mid=inside(center())
    let anchor, nearest=Infinity, closestCenter=Infinity
    for (const id of ids) {
      const p=points[id]
      if (!p) continue
      // A large frame can surround the viewport while its center is offscreen.
      const dx=Math.abs(mid.x-p.x-p.w/2), dy=Math.abs(mid.y-p.y-p.h/2)
      const distance=Math.hypot(Math.max(0,dx-p.w/2),Math.max(0,dy-p.h/2))
      const centerDistance=Math.hypot(dx,dy)
      if (distance<nearest || (distance===nearest && centerDistance<closestCenter)) {
        anchor=id
        nearest=distance
        closestCenter=centerDistance
      }
    }
    const before=points[anchor]
    edit()
    const after=points[anchor]
    if (!before || !after || before===after) return
    autoFit=false
    x+=(before.x-after.x)*scale
    y+=(before.y-after.y)*scale
    // The frame origin may be offscreen when it shrinks to a card.
    // Keep its header reachable without centering an oversized frame.
    const offset=revealOffset(x+after.x*scale,y+after.y*scale,scale,
      board.clientWidth,board.clientHeight,Math.min(before.w,after.w),Math.min(before.h,after.h))
    x+=offset.x
    y+=offset.y
    transform()
  }
  const paths=new Map()
  function grips(index){
    const {pairs,labelBox}=paths.get(+index)||{}
    if(!pairs)return ''
    return pairs.slice(1).map(([u,v],n)=>{
      const [x,y]=pairs[n],flat=y===v,length=Math.abs(u-x)+Math.abs(v-y)
      if(length<36)return ''
      // Keep grip pills clear of the label and the round reconnect handles.
      for(const t of [.5,.25,.75]){
        const a=x+(u-x)*t,b=y+(v-y)*t
        if(Math.min(t,1-t)*length<17)continue
        if(labelBox&&Math.abs(a-labelBox.cx)<labelBox.width/2+12&&Math.abs(b-labelBox.cy)<23)continue
        const w=flat?18:7,h=flat?7:18
        return `<rect data-edge="${index}" data-segment="${n}" x="${a-w/2}" y="${b-h/2}" width="${w}" height="${h}" rx="3.5" cursor="${flat?'ns':'ew'}-resize"/>`
      }
      return ''
    }).join('')
  }
  function handles(index,ends=true){
    const wire=index!=null&&$('#wires [data-edge="'+index+'"]')
    const circles=wire&&ends?[...wire.querySelectorAll('[data-end]')].map(c=>
      '<circle data-edge="'+index+'" data-end="'+c.dataset.end+'" cx="'+c.getAttribute('cx')+'" cy="'+c.getAttribute('cy')+'" r="8"/>').join(''):''
    $('#handles').innerHTML=wire?grips(index)+circles:''
  }
  // On a dense map, isolate a file's immediate links without rearranging
  // anything. Index once per draw so pointer motion needn't scan the graph.
  const incident=new Map(),wireLayer=$('#wires')
  const follow=wireHover(wireLayer)
  board.onpointerleave=()=>follow(null)
  function renderEdges() {
    follow(null)
    incident.clear()
    handles(null)
    paths.clear()
    wireLayer.innerHTML=wires(graph,points,direction,paths)
    const byIndex=new Map(graph.edges.map(edge=>[edge.index,edge]))
    for(const el of wireLayer.querySelectorAll('.wire')){
      const edge=byIndex.get(+el.dataset.edge)
      if(!edge)continue
      for(const id of new Set([edge.a,edge.b])){
        if(!incident.has(id))incident.set(id,[])
        incident.get(id).push(el)
      }
    }
  }
  function setTool(value,source=null) {
    follow(null)
    first=source
    tool=value
    board.dataset.tool=value
    for (const el of $$('[data-tool]')) el.classList.toggle('active',el.dataset.tool===value)
    for (const el of $$('.card')) el.classList.toggle('linking',el.dataset.id===source)
    if (tool==='link') toast(first?'Choose a destination block':'Choose the first block')
    if (['text','note'].includes(tool)) toast(`Click the canvas to add a ${tool}`)
  }
  function draw(model,scope,source,reset) {
    clearTimeout(groupClick)
    const data=studio(source)
    const review=impact(model,data)
    const focused=!scope&&review.affected.size>0&&actions.focusChanges()
    const include=focused?new Set([...review.affected.keys(),...review.counts.keys()]):null
    const trace=actions.trace(data)
    const measure=(n,inside)=>fileNode(n,data)?fileSize:size(n,data,inside)
    const previews=new Map()
    function embed(n){
      if(!previews.has(n.file))previews.set(n.file,linkedPreview(actions.embedded(n.file),getComputedStyle(board)))
      return previews.get(n.file)
    }
    const mapView=actions.fileView()
    graph=scene(model,scope,source,{data,size:measure,trace,include,embed,allLinks:mapView.all})
    graph.impact=review
    graph.focused=focused
    if(review.affected.size&&!trace){
      for(const edge of graph.edges){
        const targets=(edge.indices||[edge.index]).map(i=>model.edges[i])
          .filter(e=>review.affected.has(e.from)&&review.affected.has(e.to))
        edge.muted=!targets.length
        if(targets.length)edge.trace=targets.some(e=>!review.affected.get(e.to).depth)?'var(--highlight)':'#ce8e3d'
      }
    }
    fileView(graph,model,{...mapView,trace})
    board.classList.toggle('mapping',!!data.map)
    board.classList.toggle('reading',!!graph.columns?.length)
    $('#layout').hidden=!!graph.columns?.length
    points=graph.points
    direction=graph.direction
    const style=n=>{
      const p=points[n.id]
      return 'left:'+p.x+'px;top:'+p.y+'px;width:'+p.w+'px;height:'+p.h+'px;--tone:'+taskColor(n,data)
    }
    const badge=n=>{
      if(fileNode(n,data))return ''
      const tag=reviewBadge(graph,n.id)
      return tag?`<span class="badge status ${tag.status}">${esc(tag.text)}</span>`:''
    }
    const toggle=(n,open)=>{
      const action=open?'Collapse':'Expand'
      let style=''
      if(!open){
        const width=n.file?36:n.count>9?56:46
        const {left,maxScale}=tabPosition(points[n.id],paths,width,!!reviewBadge(graph,n.id))
        style=`--tab-width:${width}px;--tab-x:${left}px;--tab-max:${maxScale}`
      }
      const detail=n.file?'Linked diagram':n.count+(n.count===1?' block':' blocks')
      return `<button class="toggle" style="${style}" data-toggle="${esc(n.id)}" aria-expanded="${open}"
        aria-label="${action} ${esc(n.text)}" aria-description="Sub-diagram · ${detail}"
        title="${action} sub-diagram in place · ${detail}">
        ${open?'':icon('layers',13)+(n.file?'':`<span>${n.count}</span>`)}
        ${icon('chevron',open?18:13)}
      </button>`
    }
    const properties=n=>`<button class="blockProperties" aria-label="Properties for ${esc(n.text)}" title="Block properties">${icon('more',16)}</button>`
    $('#frames').innerHTML=graph.frames.map(n=>`<div class="frame" data-id="${esc(n.id)}" style="${style(n)}">
      <div class="frameHeader" style="--title-width:${frameObstacles(n,points[n.id])[0].w}px">${toggle(n,true)}
        <button class="grip" title="Drag to move · Double-click to open"><span>${esc(n.text)}</span> <small>${n.count}</small></button>
        ${n.file?`<small>Linked</small>`:`<button data-inside="${esc(n.id)}" title="Add inside ${esc(n.text)}">${icon('plus',15)}</button>`}
        ${properties(n)}<button data-open="${esc(n.id)}" title="Open sub-diagram">${icon('open',15)}</button>
      </div>${n.preview?`<svg class="linkedPreview" width="${n.preview.w}" height="${n.preview.h}">${n.preview.content}</svg>`:''}${badge(n)}</div>`).join('')
    if(graph.columns?.length)$('#frames').insertAdjacentHTML('beforeend',
      '<svg class="columns" width="1" height="1" overflow="visible">'+graph.columns.map(headingSVG).join('')+'</svg>')
    renderEdges()
    $('#cards').innerHTML=graph.nodes.map(n=>{
      const p=points[n.id]
      return `<div class="card" data-id="${esc(n.id)}" style="${style(n)}">
        <button class="face" aria-label="${esc(n.text)}" title="${esc(n.text)}${n.kind==='group'||n.file?' · Double-click to open':''}">
          ${cardFace(n,p)}
        </button>
        ${n.kind==='note'&&!graph.columns?.length?'<button class="resizeNote" aria-label="Resize note" title="Drag to resize note"></button>':''}
        ${properties(n)}
        ${graph.toggles.has(n.id)?toggle(n,false):''}${badge(n)}
        <button class="port" aria-label="Connect from ${esc(n.text)}" title="Click to add a connected block · Drag to connect">+</button>
      </div>`
    }).join('')
    light.mount(themeName()==='blackglass'?points:null)
    $('#empty').hidden=!!(graph.nodes.length+graph.frames.length)
    $('#empty').innerHTML= model.valid ? `<img src="${pixels()?'bot':'mark'}.svg" width="52" alt=""><h2>What happens first?</h2>${button('browse','plus','Add a block','border')}`
      : `<h2>Check the diagram source</h2>${button('code','code','Open code','border')}`
    miniBounds=extent(points)
    map.innerHTML=minimap(graph,points,miniBounds)
    windowRect=map.querySelector('#miniWindow')
    if (reset || (reset===undefined&&autoFit)) fit()
    else transform()
  }
  function cardFace(node,p){
    const draft=noteDraft?.id===node.id?noteDraft:null
    return `<svg width="${p.w}" height="${p.h}" viewBox="0 0 ${p.w} ${p.h}">${block(node,graph,p,draft)}</svg>`
  }
  function refreshNoteInk(){
    for(const writing of board.querySelectorAll('#cards .noteWriting')){
      const card=writing.closest('.card')
      const id=card.dataset.id
      const font=noteDraft?.id===id?noteDraft.font:graph.data.noteFonts?.[id]
      const ink=noteInk(graph.byId.get(id),font?.color)
      writing.setAttribute('fill',ink)
      const field=card.querySelector('.inlineLabel')
      if(field)field.style.color=ink
    }
  }
  function previewNote(id,draft){
    if(!draft&&!noteDraft)return
    noteDraft=draft&&{id,...draft}
    const writing=board.querySelector('.card[data-id="'+CSS.escape(id)+'"] .noteWriting')
    if(!writing)return
    // Replace only the lettering. Keep the pointer light and wire geometry intact.
    const face=document.createElementNS(writing.namespaceURI,'svg')
    face.innerHTML=block(graph.byId.get(id),graph,points[id],draft)
    writing.replaceWith(face.querySelector('.noteWriting'))
  }
  const atId = el => el?.closest('.card,.frame')?.dataset.id
  function quick(id,at){
    if(at)return actions.browse({...dropPoint(graph,at),from:id})
    const r=points[id],pos=graph.local[id]
    actions.browse({x:pos.x+r.w+180,y:pos.y+r.h/2,group:graph.parents.get(id),from:id})
  }
  const dockLabel=$('#dockLabel')
  function dockTarget(e){
    const direct=document.elementFromPoint(e.clientX,e.clientY)?.closest('.card')
    return connectionTarget(graph,inside(screen(e)),scale,direct?.dataset.id)
  }
  function clearDock(g){
    g?.dock?.classList.remove('docking')
    dockLabel.hidden=true
  }
  function previewTarget(g,e,p){
    const target=dockTarget(e)
    if(g.dock?.dataset.id!==target){
      clearDock(g)
      g.dock=target&&$('#world [data-id="'+CSS.escape(target)+'"]')
      if(g.dock){
        g.dock.classList.add('docking')
        const frame=g.dock.classList.contains('frame')
        dockLabel.textContent=(frame?'Frame · ':'Block · ')+graph.byId.get(target).text
        dockLabel.hidden=false
      }
    }
    if(g.dock){
      dockLabel.style.transform=`translate(${Math.max(4,Math.min(board.clientWidth-205,p.x+15))}px,${p.y>52?p.y-43:p.y+17}px)`
    }
    return target
  }
  board.onwheel=e=>{
    if(e.target.closest('.inlineLabel'))return
    if(e.target.closest('[popover]'))return
    e.preventDefault()
    zoom(scale*Math.exp(-e.deltaY*0.0016),screen(e))
  }
  let frame=0,pending
  function stopFrame(){
    if(frame)cancelAnimationFrame(frame)
    frame=0
    pending=null
  }
  function paintMove(){
    frame=0
    const event=pending
    pending=null
    if(event)movePointer(event)
  }
  function previewLine(g,dx,dy){
    const b=g.bend
    const {edge,start,end,offsets}=b
    if(!b.plan){
      b.plan=lanes(graph,points)
      // A dragged curve or diagonal becomes an editable elbow route.
      if(!b.pairs){
        const [x,y,i,j]=start,[u,v,k,l]=end
        const route=b.plan(edge,x,y,u,v,i,j,k,l)
        b.pairs=route?turns(route.pairs):[]
      }
      if(b.pairs.length<2)return
      b.segment??=nearestSegment(b.pairs,inside(g.start),scale)
      b.original=$('#wires [data-edge="'+g.edge+'"]')
      b.el=b.original
      board.classList.add('bending')
    }
    if(!b.el)return
    const snap=v=>Math.round(v/scale)
    const proposal=b.plan.drag(b,snap(dx),snap(dy))
    const pairs=proposal||b.result||b.pairs
    b.changed=pairs!==b.pairs
    b.result=pairs
    const routing={slots:new Map([[edge,offsets]]),manual:pairs,
      jumps:document.documentElement.dataset.jumps!=='off'?crossings():null}
    const old=b.el
    old.insertAdjacentHTML('afterend',wire(edge,points,graph,direction,routing))
    b.el=old.nextElementSibling
    b.el.classList.add('selected')
    old.remove()
  }
  function restoreLine(g){
    if(!g?.bend?.el)return
    g.bend.el.replaceWith(g.bend.original)
    board.classList.remove('bending')
  }
  function cancelLine(){
    if(!gesture?.bend&&!gesture?.resize)return false
    board.onpointercancel()
    return true
  }
  board.onpointerdown=e=>{
    clearTimeout(groupClick)
    const pick=tool==='select'&&e.button===0&&(e.shiftKey||e.ctrlKey||e.metaKey)
    if(e.target.closest('.inlineLabel')&&!pick)return
    if(e.target.closest('.blockProperties')){
      e.preventDefault()
      actions.select(atId(e.target))
      return
    }
    if (e.target.closest('.bar,#map,#empty,#problems,#trail,[data-toggle],[data-inside],[data-open]') || !graph || e.button===2) return
    follow(null)
    const start=screen(e), id=atId(e.target)
    const el=e.target.closest('.card,.frame')
    if(pick&&el)e.preventDefault()
    const edge=e.target.closest('[data-edge]')?.dataset.edge
    const linking=e.target.closest('.port') || tool==='link'
    const pan=space || tool==='hand' || e.button===1
    if(linking&&!pan&&graph.workflow&&el?.classList.contains('frame'))return toast('Choose a step inside the group.')
    touches.set(e.pointerId,start)
    board.setPointerCapture(e.pointerId)
    if (touches.size===2) {
      stopFrame()
      clearDock(gesture)
      restoreLine(gesture)
      if(gesture?.drag&&(gesture.move||gesture.linking||gesture.end))actions.refresh()
      gesture={pinch:distance(...touches.values()),scale}
      return
    }
    const move=el && !pan && !linking && !graph.columns?.length
    const resize=move && e.target.closest('.resizeNote')
    const end=e.target.dataset.end
    const line=!pan&&!end&&tool==='select'&&paths.get(+edge)
    const bend=line&&{...line,segment:e.target.dataset.segment===undefined?null:+e.target.dataset.segment}
    const moving=[]
    if(move)for(const child of $$('#world [data-id]')){
      const key=child.dataset.id
      for(let parent=key;parent;parent=graph.parents.get(parent)){
        if(parent===id){moving.push({key,child,origin:points[key]});break}
      }
    }
    gesture={start,x,y,id,el,edge,bend,linking,pan,move,pick,resize,moving,end,port:!!e.target.closest('.port'),origin:id && points[id]}
  }
  board.onpointermove=e=>{
    if(!gesture&&tool==='select'){
      const wire=e.target.closest('.wire')
      if(e.pointerType==='touch'||e.buttons)follow(null)
      else follow(wire,incident.get(e.target.closest('.card,.frameHeader')?.closest('[data-id]')?.dataset.id))
      const line=wire&&paths.get(+wire.dataset.edge)
      if(line){
        const p=line.pairs
        const n=p?.length>1?nearestSegment(p,inside(screen(e)),scale):-1
        wire.style.cursor=n<0?'move':p[n][1]===p[n+1][1]?'ns-resize':'ew-resize'
      }
    }
    if (!gesture || !touches.has(e.pointerId)) return
    // One paint per frame even on high-frequency pointer devices.
    if(gesture.pinch!=null)touches.set(e.pointerId,screen(e))
    pending=e
    if(!frame)frame=requestAnimationFrame(paintMove)
  }
  function movePointer(e){
    if(!gesture||!touches.has(e.pointerId))return
    const p=screen(e), g=gesture
    touches.set(e.pointerId,p)
    if ('pinch' in g) {
      if (touches.size===2) zoom(g.scale*distance(...touches.values())/Math.max(g.pinch,1))
      return
    }
    if (distance(g.start,p)<4 && !g.drag) return
    g.drag=true
    const dx=p.x-g.start.x,dy=p.y-g.start.y
    if(g.end&&!g.pan){
      const handle=$('#handles [data-end="'+g.end+'"]')
      if(!handle)return
      const b=inside(p)
      handle.style.pointerEvents='none'
      const target=previewTarget(g,e,p)
      if(g.dock?.classList.contains('frame')){
        const r=points[target],[side,t]=nearestAnchor(b,r)
        b.x=r.x+r.w*(side==='left'?0:side==='right'?1:t)
        b.y=r.y+r.h*(side==='top'?0:side==='bottom'?1:t)
      }
      handle.setAttribute('cx',b.x)
      handle.setAttribute('cy',b.y)
    }else if(g.bend){
      previewLine(g,dx,dy)
    }else if (g.linking && g.id && !g.pan) {
      previewTarget(g,e,p)
      const a=inside(g.start), b=inside(p)
      if(!g.preview){
        $('#wires').insertAdjacentHTML('beforeend','<path stroke="var(--accent)" stroke-width="2" stroke-dasharray="6 4" pointer-events="none"/>')
        g.preview=$('#wires').lastElementChild
      }
      g.preview.setAttribute('d',`M${a.x} ${a.y} L${b.x} ${b.y}`)
    } else if (g.move) {
      const node=graph.byId.get(g.id)
      if (!named(node)&&node?.kind!=='note') return
      autoFit=false
      g.delta=point(dx/scale,dy/scale)
      if(!g.affected){
        g.routing={slots:slots(graph,points,direction)}
        const ids=new Set(g.moving.map(m=>m.key))
        const elements=new Map($$('#wires .wire').map(el=>[Number(el.dataset.edge),el]))
        g.affected=graph.edges.filter(e=>ids.has(e.a)||ids.has(e.b))
          .map(e=>({edge:e,el:elements.get(e.index),internal:ids.has(e.a)&&ids.has(e.b)}))
        handles(null)
      }
      const translation=`translate(${g.delta.x}px,${g.delta.y}px)`
      for(const {key,origin,child} of g.moving){
        if(g.resize){
          const size=noteBounds(origin.w+g.delta.x,origin.h+g.delta.y)
          points[key]={...origin,...size}
          child.style.width=size.w+'px'
          child.style.height=size.h+'px'
          child.querySelector('.face').innerHTML=cardFace(graph.byId.get(key),points[key])
          continue
        }
        points[key]={...origin,x:origin.x+g.delta.x,y:origin.y+g.delta.y}
        child.style.transform=translation
      }
      // Interior wires ride with the frame. Only its boundary links change
      // shape until the drop recomputes all obstacle detours.
      for(const w of g.affected){
        if(w.internal&&!g.resize)w.el.style.transform=translation
        else{
          w.el.insertAdjacentHTML('afterend',wire(w.edge,points,graph,direction,g.routing))
          const old=w.el
          w.el=old.nextElementSibling
          old.remove()
        }
      }
    } else {
      autoFit=false
      x=g.x+dx;y=g.y+dy
      transform()
    }
  }
  board.onpointercancel=()=>{
    stopFrame()
    touches.clear()
    if (gesture?.move||gesture?.linking) actions.refresh()
    clearDock(gesture)
    restoreLine(gesture)
    if(gesture?.end)handles(gesture.edge)
    gesture=null
  }
  board.onpointerup=e=>{
    const flush=pending||gesture?.drag
    stopFrame()
    if(flush)movePointer(e)
    touches.delete(e.pointerId)
    const g=gesture
    clearDock(g)
    gesture=null
    if (!g || 'pinch' in g || g.pan) return
    if(g.end){
      const target=dockTarget(e)
      handles(g.edge)
      if(g.drag&&target)actions.redock(+g.edge,g.end,target,nearestAnchor(inside(screen(e)),points[target]))
      return
    }
    if(g.bend&&g.drag){
      restoreLine(g)
      const b=g.bend
      if(!b.changed)return
      autoFit=false
      return actions.moveLine(b.edge,b.result)
    }
    if (g.linking && g.id) {
      g.preview?.remove()
      if(g.port&&!g.drag){
        setTool('select')
        return quick(g.id)
      }
      const target=dockTarget(e)
      const a=first || g.id
      if (target && target!==a) {
        setTool('select')
        actions.connect(a,target)
      } else if(g.port&&(!g.drag||!target||graph.frames.some(n=>n.id===target))){
        setTool('select')
        quick(g.id,g.drag?inside(screen(e)):null)
      } else setTool('link',g.id)
    } else if (g.drag && g.move) {
      if(g.resize)return actions.resize(g.id,points[g.id])
      if (points[g.id]===g.origin) return toast('Give this block a name in Code to position it.')
      const local=graph.local[g.id]
      const snap=value=>Math.round(value/5)*5
      const dx=snap(g.delta.x),dy=snap(g.delta.y)
      if(!dx&&!dy)return actions.refresh()
      actions.position({...graph.local,[g.id]:point(local.x+dx,local.y+dy)})
    } else if (!g.drag) {
      if (g.id) {
        if(g.pick)return actions.pick(g.id)
        const node=graph.byId.get(g.id)
        if(node?.file||graph.data.map||graph.columns?.length)return actions.select(g.id,{pointer:true})
        if(node?.kind==='group')groupClick=setTimeout(()=>actions.editLabel(g.id),450)
        else actions.editLabel(g.id)
      }
      else if (g.edge!==undefined) actions.edge(+g.edge)
      else if (['note','text'].includes(tool)) {
        actions.add(tool,inside(screen(e)))
        setTool('select')
      } else {
        setTool('select')
        if(graph.pivot)actions.overview()
        else actions.deselect()
      }
    }
  }
  // Captured mouse events target the board. Resolve double clicks by location.
  board.ondblclick=e=>{
    if(e.shiftKey||e.ctrlKey||e.metaKey)return
    const target=document.elementFromPoint(e.clientX,e.clientY)
    clearTimeout(groupClick)
    if(target?.closest('[data-toggle],[data-open],[data-inside],.port,.resizeNote,.inlineLabel,.blockProperties'))return
    const id=atId(target)
    if (id) actions.open(id)
    else if (target===board) actions.browse(inside(screen(e)))
  }
  board.addEventListener('click',e=>{
    if(e.target.closest('[data-toggle],[data-inside],[data-open],.inlineLabel'))return
    const id=atId(e.target)
    if (e.detail===0 && id) {
      if (e.target.closest('.port')) quick(id)
      else if (first) {actions.connect(first,id);setTool('select')}
      else if (e.target.closest('.blockProperties,.resizeNote')||graph.data.map||graph.byId.get(id)?.file||graph.columns?.length) actions.select(id)
      else actions.editLabel(id)
    }
  })
  board.ondragover=e=>e.preventDefault()
  board.ondrop=e=>{
    e.preventDefault()
    const kind=e.dataTransfer.getData('application/braki')
    if (kind) actions.add(kind,dropPoint(graph,inside(screen(e))))
  }
  window.addEventListener('keydown',e=>{
    if (e.code==='Space' && e.target.matches('body,#board')) {e.preventDefault();space=true}
  })
  window.addEventListener('keyup',e=>{if(e.code==='Space') space=false})
  map.onclick=e=>{
    autoFit=false
    const r=map.getBoundingClientRect(), b=extent(points), k=Math.min(118/b.w,73/b.h)
    focus(point(b.x+b.w/2+(e.clientX-r.left-74)/k,b.y+b.h/2+(e.clientY-r.top-49)/k))
  }
  map.onkeydown=e=>{if(e.key==='Enter') fit()}
  function reveal(id) {
    const p=id && points[id]
    if (p) {
      const offset=revealOffset(p.x*scale+x,p.y*scale+y,scale,board.clientWidth,board.clientHeight,p.w,p.h)
      x+=offset.x
      y+=offset.y
    }
    transform()
  }
  // The board clips instead of scrolling so focus never scrolls its tools away.
  board.onfocusin=e=>{
    const id=atId(e.target)
    if (id && e.target.matches(':focus-visible')) reveal(id)
  }
  new ResizeObserver(()=>{
    if (!graph || !board.clientWidth) return
    if (autoFit) return fit()
    // A dock opening should not undo a manual pan or zoom.
    reveal(board.querySelector('.card.selected')?.dataset.id)
  }).observe(board)
  return {
    setLight: light.setPower,previewNote,refreshNoteInk,
    draw,fit,keepView,reveal,handles,cancelLine,setTool,zoom:factor=>zoom(factor?scale*factor:1),
    image:()=>artworkFile(graph,points,direction,getComputedStyle(board)),
    get graph(){return graph},get points(){return points},get autoFit(){return autoFit},
  }
}
