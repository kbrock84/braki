import { roleOf, roles } from '../architecture/architecture.js'
import { editableDocks } from '../../diagram/layout.js'
import { annotate, anchor, hex, sides, wireStyle, setBend } from '../../diagram/studio.js'
import { $, button, close, esc, icon } from '../../ui/ui.js'
import { byId, connection, expression, label, named, quoted, replace, steps, title, visual } from '../../diagram/model.js'
import { sprite } from '../../canvas/art/art.js'
import { bindColor, colorPanel, isColor, resolvedColor } from '../../canvas/art/color.js'
import { shapes, isShape } from '../../canvas/art/themes.js'
import { isNoteSize, minNote, maxSide, noteSize, sizeLook, setNoteFont } from '../../diagram/notes.js'
import { fontControls, bindNoteFont } from './note-font.js'

const panel=$('#inspector')
const field=(caption,name,value,extra='')=>`<label>${caption}<input name="${name}" value="${esc(value)}" ${extra}></label>`
const select=(caption,name,choices,current)=>`<label>${caption}<select name="${name}">${choices.map(k=>`<option value="${esc(k)}" ${k===current?'selected':''}>${esc(title(k))}</option>`).join('')}</select></label>`
const end=`<p class="formError" role="alert"></p><footer>${button('remove','trash','Delete','danger')}<button type="submit" class="primary">Apply</button></footer>`
const workLabels={run:'Command',input:'Default value',ask:'Question details'}
export function inspectNode(n,model,types,commit,setColor,info,expanded,typography) {
  const system=roleOf(info)
  const {source:s,kind,id}=n
  const group=kind==='group'
  const kinds = s.step ? steps : [...new Set([kind,...types.filter(t=>!steps.includes(t)&&t!=='group')])]
  const chips = model.nodes.filter(a=>a.source.step && a.id!==id && named(a))
  const insert=chips.map(a=>`<button type="button" data-result="${a.id}">\${${a.id}}</button>`).join('')
  const agent=['prompt','claude','gpt','grok'].includes(kind) && s.step
  const canEdit=s.looks.join(' ').includes('can edit')
  const note=kind==='note'
  const dimensions=note&&noteSize(n)
  const styled=visual(w=>isColor(w)||isShape(w)||(note&&isNoteSize(w)))
  const looks=s.looks.filter((w,i)=>!styled(w,i,s.looks)).join(' ').replace(/\bcan edit\b/,'').trim()
  panel.hidden=false
  panel.innerHTML=`<div class="heading">${sprite(n.file?'group':kind)}<h2>${esc(title(n.file?'group':kind))}</h2>${close}</div>
    ${expanded!==undefined?button('expandHere',expanded?'minus':'plus',expanded?'Collapse in view':'Expand in view','border wide'):''}
    ${group||n.file?button('open','layers','Open sub-diagram','border wide'):''}
    <div class="ref">${named(n)?`{${id}}`:'Unnamed block'}</div>
    ${colorPanel(n,model.nodes)}
    <label>Shape<select id="shape"><option value="">Automatic</option>${Object.entries(shapes).map(([value,name])=>
      `<option value="${value}" ${s.looks.findLast(visual(isShape))===value?'selected':''}>${name}</option>`).join('')}</select></label>
    <form>
      ${kind==='note' || kind==='text' ? `<label>Text<textarea name="label" rows="4">${esc(s.label)}</textarea></label>` : field('Label','label',s.label,'required')}
      ${note?`${fontControls()}<div class="duo">
        ${field('Width','width',dimensions.w,`type="number" required min="${minNote.w}" max="${maxSide}"`)}
        ${field('Height','height',dimensions.h,`type="number" required min="${minNote.h}" max="${maxSide}"`)}
      </div>`:''}
      ${system?`<label>Architecture role<select name="role">${Object.entries(roles).map(([type,[label]])=>
        `<option value="${type}" ${type===info.type?'selected':''}>${label}</option>`).join('')}</select></label>
        <label>Responsibility<textarea name="responsibility" maxlength="1000" rows="3">${esc(info.description)}</textarea></label>`:
        !group&&!n.file?select('Type','kind',kinds,kind):''}
      ${s.step?`<label>${workLabels[kind]||'Instructions'}<textarea name="work" rows="5" placeholder="${kind==='run'?'git status':agent?'Use the label as instructions':'Optional'}">${esc(s.work)}</textarea></label>
        ${chips.length && kind!=='input'?`<small>Insert a result</small><div class="chips">${insert}</div>`:''}
        ${agent?`<label class="check"><input type="checkbox" name="write" ${canEdit?'checked':''}> Allow agent to edit files</label>`:''}`:
          group?'':`<label>Details<textarea name="details" rows="2" placeholder="One detail per line">${esc(s.details.join('\n'))}</textarea></label>`}
      ${!group?field('Looks and options','looks',looks,'placeholder="dashed, thick"'):''}
      ${end}
    </form>
    <div class="stack">${button('link','connect','Connect to…')}${button('locate','code','Find in code')}</div>`
  function look(value,shape=false) {
    const next=setColor(n,value,shape)
    if (!next) return false
    Object.assign(s,next.source)
    n.color=next.color
    font?.update()
    return true
  }
  bindColor(panel,n,look)
  panel.querySelector('#shape').onchange=e=>look(e.target.value,true)
  const form=panel.querySelector('form')
  const font=note?bindNoteFont(form,n,typography.saved,typography.preview):null
  form.onclick=event=>{
    const key=event.target.dataset.result
    if (key) {
      const el=form.elements.work
      el.setRangeText('${'+key+'}',el.selectionStart,el.selectionEnd,'end')
      el.focus()
    }
  }
  form.onsubmit=event=>{
    event.preventDefault()
    const data=Object.fromEntries(new FormData(form))
    const name=data.label.trim()
    function apply(edit){
      if(!system)return commit(edit)
      const description=data.responsibility.trim()
      return commit(text=>annotate(edit(text),d=>{
        if(info.type!==data.role||description!==info.description)
          d.architecture.nodes[id]={type:data.role,description,confidence:'manual'}
      }))
    }
    if (group) {
      return apply(text=>{
        const [a,b]=s.labelRange
        return replace(text,[a,b],text[a-1]==='"' ? quoted(name).slice(1,-1) : label(name))
      })
    }
    const options=data.looks.trim().split(/[\s,]+/).filter(Boolean)
    const nextKind=system?roles[data.role][1]:data.kind||kind
    const style=nextKind==='note'&&font ? font.read() : {}
    if(note&&nextKind==='note'&&!options.some(visual(isNoteSize))){
      const size=sizeLook({w:+data.width,h:Math.max(+data.height,22+Math.round((style.size||0)*1.32))})
      if(size)options.push(size)
    }
    if (!options.some(visual(isColor))) options.push(...s.looks.filter(visual(isColor)))
    if (!options.some(visual(isShape))) options.push(...s.looks.filter(visual(isShape)))
    if (data.write) options.push('can','edit')
    if (/[()]/.test(data.looks)) return $('.formError').textContent='Use words without parentheses.'
    const text=expression(nextKind,name,data.work,options,s.step,data.details?.trim()?data.details.split('\n'):[])
    apply(source=>{
      const next=replace(source,s.range,text)
      if(!note||(!typography.saved&&!Object.keys(style).length))return next
      return annotate(next,data=>setNoteFont(data,id,style))
    })
  }
  // A resize commits immediately, without replacing pending text in this form.
  if(note)return {
    refreshInk:font.refreshInk,
    resize(next,box){
      Object.assign(s,next.source)
      form.elements.width.value=box.w
      form.elements.height.value=box.h
      font.update()
    }
  }
}
export function inspectEdge(edge,model,commit,key,look={},automatic,portKey) {
  const describe=id=>esc(byId(model,id)?.text||id)
  panel.hidden=false
  panel.innerHTML=`<div class="heading">${icon('connect')}<h2>Connection</h2>${close}</div>
    <p>${describe(edge.from)} → ${describe(edge.to)}</p>
    ${edge.source.simple?`<form>
      ${field('Outcome','outcome',edge.outcome,'placeholder="yes, no, ok, failed…" pattern="[^{}]*"')}
      <small>Follow this path only for this result. Leave empty for the default path.</small>
      ${field('Label','label',edge.label,'placeholder="Optional description"')}
      <small>Drag a line to bend it. Drag a round endpoint to reconnect it.</small>
      <div class="duo">${['start','end'].map(k=>select(k==='start'?'From':'To',k,['auto',...sides],anchor(look[k])?look[k][0]:'auto')).join('')}</div>
      ${select('Routing','route',['elbow','curve','straight'],look.route)}
      <div class="duo">${select('Stroke','pattern',['solid','dashed','dots'],look.pattern==='dots'?'dots':edge.dashed?'dashed':'solid')}
      ${select('Arrow','tip',['forward','both','none'],look.tip)}</div>
      <div class="duo">${field('Line color','color',hex(look.color)?look.color:resolvedColor(automatic,'#5478dc'),'type="color"')}
        <label class="check"><input name="auto" type="checkbox" ${hex(look.color)?'':'checked'}> Auto</label></div><small>Auto follows the source block’s color or task type.</small>${end}</form>`:
      '<p>This connection shares a statement or has custom styling. Change it in Code.</p>'}
    ${button('locate','code','Find in code')}`
  const form=panel.querySelector('form')
  if(!form)return
  form.elements.color.oninput=()=>form.elements.auto.checked=false
  form.onsubmit=e=>{
    e.preventDefault()
    const data=Object.fromEntries(new FormData(form))
    const line=connection(edge.from,edge.to,data.outcome.trim(),data.label,data.pattern!=='solid')
    commit(source=>annotate(replace(source,edge.source.line,line),d=>{
      const style=wireStyle(data,look)
      if(style.route!==look.route||['start','end'].some(k=>style[k]?.[0]!==look[k]?.[0]))
        setBend(d,portKey,key,null)
      const docks=editableDocks(d,portKey)
      if(docks){
        docks[key]={start:style.start,end:style.end}
        for(const side of ['start','end']){
          delete style[side]
          if(d.wires[key]?.[side])style[side]=d.wires[key][side]
        }
      }
      if(Object.keys(style).length)d.wires[key]=style
      else delete d.wires[key]
      if(d.architecture?.links&&(data.label!==edge.label||data.outcome!==edge.outcome))
        delete d.architecture.links[key]
    }))
  }
}
