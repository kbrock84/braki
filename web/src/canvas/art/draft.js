// Each labeled division has five graph-paper squares. Use a 1–2–5 scale
// so that coordinates stay readable at overview zoom as well as close up.
export function division(scale) {
  const step = 10 ** Math.floor(Math.log10(72/scale))
  return step * [1,2,5,10].find(n=>n*step*scale>=72)
}

function axis(vertical) {
  const rail=document.createElement('div')
  rail.className=vertical?'draftY':'draftX'
  let start, interval
  return {rail, move(offset,length,unit,pitch){
    const first=Math.floor(-offset/pitch)
    const count=Math.ceil(length/pitch)+2
    // Panning usually only translates the strip. Reuse the labels.
    if(start!==first || interval!==unit || rail.childElementCount!==count){
      while(rail.childElementCount<count) rail.append(document.createElement('span'))
      while(rail.childElementCount>count) rail.lastChild.remove()
      for(let i=0;i<count;i++) rail.children[i].textContent=(first+i)*unit
      start=first
      interval=unit
    }
    const shift=offset+first*pitch
    // A clipped minus sign would turn a negative coordinate positive.
    rail.firstChild.style.color='transparent'
    rail.children[1].style.color=shift+pitch<16?'transparent':''
    rail.style.transform='translate'+(vertical?'Y':'X')+'('+shift+'px)'
  }}
}

export function draftGuides(world,grid){
  const paper=document.createElement('div')
  paper.className='draftPaper'
  paper.setAttribute('aria-hidden','true')
  grid.before(paper)
  const rulers=document.createElement('div')
  rulers.className='draftRulers'
  rulers.setAttribute('aria-hidden','true')
  const horizontal=axis(false), vertical=axis(true)
  rulers.append(horizontal.rail,vertical.rail)
  world.after(rulers)
  // Only the fine paper grain repeats. Rub marks live once on #world.
  const tile=384
  const phase=(offset,period)=>offset-Math.ceil(offset/period)*period
  return (x,y,scale,width,height)=>{
    world.style.setProperty('--draft-wear',Math.min(1,scale*1.65))
    paper.style.width=Math.ceil(width/scale)+tile+'px'
    paper.style.height=Math.ceil(height/scale)+tile+'px'
    const left=phase(x,tile*scale), top=phase(y,tile*scale)
    paper.style.transform=`translate3d(${left}px,${top}px,0) scale(${scale})`
    const unit=division(scale), pitch=unit*scale
    rulers.style.setProperty('--pitch',pitch+'px')
    grid.style.setProperty('--pitch',pitch+'px')
    horizontal.move(x,width,unit,pitch)
    vertical.move(y,height,unit,pitch)
    // Keep the sheet and ruler ticks on the same origin for negative pans too.
    grid.style.transform=`translate3d(${phase(x,pitch)}px,${phase(y,pitch)}px,0)`
  }
}
