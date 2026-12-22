import { label, quoted, replace } from '../../diagram/model.js'

// Keep the command, details, connections and looks byte for byte.
export function renameLabel(source,node,value) {
  const [a,b]=node.source.labelRange
  return replace(source,[a,b],source[a-1]==='"'?quoted(value).slice(1,-1):label(value))
}

// Let the browser count soft wraps and blank lines with the live font and
// gutter. Measuring a single-row copy keeps the caret and scroll position stable.
function followPrompt(field, prompt) {
  const original=prompt.getAttribute('transform')
  const measure=field.cloneNode()
  measure.removeAttribute('aria-label')
  measure.setAttribute('aria-hidden','true')
  measure.tabIndex=-1
  Object.assign(measure.style,{visibility:'hidden',height:'0',overflow:'hidden'})
  field.after(measure)
  const style=getComputedStyle(field)
  const padding=parseFloat(style.paddingTop)+parseFloat(style.paddingBottom)
  const step=parseFloat(style.lineHeight)
  const first=parseFloat(style.fontSize)+8
  const update=()=>{
    measure.value=field.value
    const lines=Math.min(Math.round((measure.scrollHeight-padding)/step), Math.floor((field.clientHeight-padding)/step))
    prompt.setAttribute('transform',`translate(0 ${first+Math.max(0,lines-1)*step})`)
  }
  field.oninput=update
  update()
  return ()=>{
    measure.remove()
    prompt.setAttribute('transform',original)
  }
}

export function inlineLabel(card,node,finish) {
  const note=node.kind==='note'
  const multi=note||node.kind==='text'||node.source.label.includes('\n')
  const field=document.createElement(multi?'textarea':'input')
  field.className='inlineLabel'
  field.setAttribute('aria-label',note?'Edit note text':'Edit block label')
  field.value=node.source.label
  const writing=card.querySelector('.noteWriting')
  const prompt=writing?.querySelector('.notePrompt')
  const text=writing||card.querySelector('.face text,.grip span')
  if(text) {
    const style=getComputedStyle(text)
    Object.assign(field.style,{fontFamily:style.fontFamily,fontSize:style.fontSize,
      fontWeight:style.fontWeight,fontStyle:style.fontStyle})
    if(writing){
      field.style.color=style.fill
      if(prompt)field.style.textShadow=style.textShadow
      field.style.textAlign={start:'left',middle:'center',end:'right'}[style.textAnchor]
      field.style.textDecoration=style.textDecorationLine
      const baseline=writing.querySelector('text')?.y.baseVal[0]?.value
      if(baseline)field.style.paddingTop=Math.max(0,baseline-5-parseFloat(style.fontSize))+'px'
    }
    if(!multi){
      const box=card.getBoundingClientRect(), rect=text.getBoundingClientRect()
      const scale=box.width/card.offsetWidth
      const x=Math.max(5,Math.min((rect.left-box.left)/scale-5,card.offsetWidth*.35))
      const center=(rect.top+rect.height/2-box.top)/scale
      field.style.top=center+'px'
      field.style.left=x+'px'
      field.style.width=Math.max(75,card.offsetWidth-x-12)+'px'
    }
  }
  const done=save=>{
    const value=field.value.trim()
    field.onblur=null
    stopPrompt?.()
    field.remove()
    card.classList.remove('editingLabel')
    finish(save&&value&&value!==node.source.label ? value : null)
  }
  field.onblur=()=>done(true)
  field.onkeydown=e=>{
    e.stopPropagation()
    if(e.isComposing)return
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'){
      e.preventDefault()
      done(true)
      return
    }
    if(e.key==='Escape'||(e.key==='Enter'&&!(multi&&e.shiftKey))){
      e.preventDefault()
      done(e.key==='Enter')
    }
  }
  card.classList.add('editingLabel')
  card.append(field)
  const stopPrompt=prompt && followPrompt(field,prompt)
  field.focus({preventScroll:true})
  field.select()
  return field
}
