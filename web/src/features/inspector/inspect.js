import { roleOf, roles } from '../architecture/architecture.js'
import { editableDocks } from '../../diagram/layout.js'
import { annotate, anchor, hex, sides, wireStyle, setBend } from '../../diagram/studio.js'
import {render} from '../../blood.js'
import { $ } from '../../ui/ui.js'
import { agents, agentOptions, byId, connection, expression, label, named, quoted, replace, steps, title, visual } from '../../diagram/model.js'
import { sprite } from '../../canvas/art/art.js'
import { bindColor, colorPanel, isColor, resolvedColor } from '../../canvas/art/color.js'
import { shapes, isShape } from '../../canvas/art/cards.js'
import { isNoteSize, minNote, maxSide, noteSize, sizeLook, setNoteFont } from '../../diagram/notes.js'
import { fontControls, bindNoteFont } from './note-font.js'

const panel=$('#inspector')
const optionsOf=keys=>keys.map(key=>({key,text:title(key)}))
export function inspectNode(n,model,types,commit,setColor,info,expanded,typography) {
  const system=roleOf(info)
  const {source:s,kind,id}=n
  const group=kind==='group'
  const kinds = s.step ? steps : [...new Set([kind,...types.filter(t=>!steps.includes(t)&&t!=='group')])]
  const chips = model.nodes.filter(a=>a.source.step && a.id!==id && named(a))
  const agent=agents.includes(kind)
  const fields=agent ? agentOptions(s.looks) : { model:'', effort:'', writable:false, looks:s.looks }
  const note=kind==='note'
  const dimensions=note&&noteSize(n)
  const styled=visual(w=>isColor(w)||isShape(w)||(note&&isNoteSize(w)))
  const looks=fields.looks.filter((w,i)=>!styled(w,i,fields.looks)).join(' ')
  panel.hidden=false
  const selected=s.looks.findLast(visual(isShape))
  const html=render('inspector',{
    view:'node',title:title(n.file?'group':kind),kind,id:named(n)?id:'',linked:!!n.file,
    step:!!s.step,agent,model:fields.model,effort:fields.effort,writable:fields.writable,expanded:expanded===undefined?'':expanded?'yes':'no',
    label:s.label??'',looks,work:s.work??'',details:(s.details||[]).join('\n'),
    chips:chips.map(a=>a.id),shapes:Object.entries(shapes).map(([key,text])=>({key,text})),
    shape:selected||'',kinds:optionsOf(kinds),roles:system?Object.entries(roles).map(([key,[text]])=>({key,text})):[],
    role:info?.type||'',description:info?.description||'',
    width:String(dimensions?.w??''),height:String(dimensions?.h??''),
    minWidth:String(minNote.w),minHeight:String(minNote.h),maxSize:String(maxSide)
  })
  panel.innerHTML=html.replace(/<braki-(icon|colors|fonts)\/>/g,(_,slot)=>
    slot==='icon'?sprite(n.file?'group':kind):slot==='colors'?colorPanel(n,model.nodes):fontControls())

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
  if (s.step && form.elements.kind) form.elements.kind.onchange=event=>{
    form.querySelector('.agentOptions').hidden=!agents.includes(event.target.value)
  }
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
    if (agents.includes(nextKind)) {
      const model=data.model.trim()
      if (model && !/^[a-z0-9][a-z0-9_./@-]*$/i.test(model)) return $('.formError').textContent='Enter a single model ID.'
      const effort=data.effort.trim()
      if (effort && !/^[a-z0-9][a-z0-9_-]*$/i.test(effort)) return $('.formError').textContent='Enter a single effort level.'
      if (model) options.push('model',model)
      if (model && effort) options.push('effort',effort)
      if (data.write) options.push('can','edit')
    }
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
  const describe=id=>byId(model,id)?.text||id
  panel.hidden=false
  panel.innerHTML=render('inspector',{
    view:'edge',source:describe(edge.from),target:describe(edge.to),simple:!!edge.source.simple,
    outcome:edge.outcome||'',label:edge.label||'',start:anchor(look.start)?look.start[0]:'auto',
    end:anchor(look.end)?look.end[0]:'auto',route:look.route||'elbow',tip:look.tip||'forward',
    pattern:look.pattern==='dots'?'dots':edge.dashed?'dashed':'solid',
    color:hex(look.color)?look.color:resolvedColor(automatic,'#5478dc'),auto:!hex(look.color),
    sides:optionsOf(['auto',...sides]),routes:optionsOf(['elbow','curve','straight']),
    strokes:optionsOf(['solid','dashed','dots']),arrows:optionsOf(['forward','both','none'])
  })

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
