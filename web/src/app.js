import { $, $$, decorate, icon, button, esc, menu, modal, toast, download, inspectorDelay } from './ui/ui.js'
import { add, append, byId, compiler, connection, ident, label, named, position, quoted, removeRanges,
  replace, samples as examples, title, view } from './diagram/model.js'
import factory from './diagram/software-factory.braki?raw'
import { sprite, registerIcons } from './canvas/art/art.js'
import { canvas } from './canvas/canvas.js'
import { isNoteSize, sizeLook } from './diagram/notes.js'
import { inlineLabel, renameLabel } from './features/inspector/inline-label.js'
import { editSource, endTyping, moveHistory } from './diagram/history.ts'
import { mountLayout } from './features/layout/mountLayout.svelte.ts'
import { mountPalette } from './features/palette/mountPalette.svelte.ts'
import { commands } from './features/palette/commands.ts'
import { mountHeader } from './features/header/mountHeader.svelte.ts'
import { mountSidebar } from './features/workspace/mountSidebar.svelte.ts'
import { blockTypes, roleFor } from './features/blocks/catalog.ts'
import { openPicker } from './features/blocks/openPicker.ts'
import { inspectNode, inspectEdge } from './features/inspector/inspect.js'
import { openDrafts, draft, bridge, fileName, directory, unique, save, receiveDisk, serialize } from './storage/storage.js'
import { docs, keys, previewOrigin } from './features/help/docs.js'
import { initialAppearance, isDark, reducedMotion } from './canvas/art/themes.js'
import { isShape } from './canvas/art/cards.js'
import { restyle, isColor, taskColor } from './canvas/art/color.js'

import { size } from './canvas/drawing.js'
import { editableDocks } from './diagram/layout.js'
import { studio, setBend, setExpansion, saveLayout, switchLayout, freePosition, annotate, edgeKeys, reachable, remap, removeHints } from './diagram/studio.js'
import { importMap, findNode, guide, relations, bundle } from './features/review/review.js'
import { mountCode } from './features/code/mountCode.svelte.ts'
import { attachPatch, openDiff } from './features/review/diff.js'
import { readPatch } from './features/review/patch.js'
import { architecture, flowScope, legacyName, nameSystems } from './features/architecture/architecture.js'
import { codebaseDialog, evidence, summary, connections } from './features/architecture/architecture-ui.js'
import { impactCount } from './features/review/codebase.js'

const starter='software-factory.braki'
const samples={[starter]:factory,...examples}
// Renaming a copy and moving or expanding groups do not change what runs.
const workflowBody=source=>source.replace(/^diagram\[[^\n]*?\]\(down\)\r?\n/,'')
  .replace(/^\/\/ @(studio|position) .*$/gm,'').trim()

decorate()
const layoutControl = mountLayout($('#layout'), choice => {
  if (!file || !model.valid) return
  try {change(switchLayout(file.source,model.nodes,board.graph,choice),{reset:true})}
  catch(error){toast(error.message,6000)}
})
const header = mountHeader($('header'), runAction, style, (key,value) => {
  remember(key,value)
  if(key==='gridVisibility')setGrid(value)
  else setLight(value)
})
const dialog=$('#modal'), sidebar=$('#sidebar'), inspector=$('#inspector')
const { state: codeState, pane: codePane } = mountCode($('#code'), {
  onaction: runAction,
  onissue: goIssue,
  onedit: text => change(text, { reset: true, kind: 'typing' }),
})
const navigation = mountSidebar(sidebar, {
  onaction: runAction,
  onopen: openNode,
  onadd: kind => { if (file) addBlock(kind) },
  onbrowse: () => { if (file) browse() },
})
const compact=matchMedia('(max-width: 980px)')
const small=()=>compact.matches
compact.addEventListener('change',()=>sidebar.hidden=small())
let types, compile, browser, cli, folder='', saveFolder='.braki/', disk=[], file, model, scope=null, selected, edge, code=false
let allLinks=false,focusFile=null
let focusChanges=true,trace=null,saveTimer,polling=false,running=false,online=false
const board=canvas({select,editLabel,pick,embedded:name=>{
    const files=sourceMap(file)
    return Object.hasOwn(files,name)?{model:compile(name,files[name],files,isDark()),source:files[name]}:null
  },fileView:()=>({all:allLinks,focus:focusFile}),overview:()=>mapMode(false),focusChanges:()=>focusChanges,trace:traceOf,redock,moveLine,edge:selectEdge,add:addBlock,connect,open:openNode,deselect,browse,
  refresh:()=>render(),position:points=>moveLayout(points),resize:resizeNote})
const files=()=>[...browser.files,...disk]
const workspace=()=>file.disk ? disk : browser.files
const basename = name => name.slice(directory(name).length)
const fileTitle=f=>f===file&&model?.title || f.source.match(/^\s*diagram\[([^\]\n]+)\]/m)?.[1] || basename(f.name).slice(0,-6)
const store=f=>f.disk?cli:browser
const sourceMap=f=>Object.fromEntries((f.disk?disk:browser.files).map(d=>[d.name,d.source]))
const inspect=text=>compile(file.name,text,{...sourceMap(file),[file.name]:text},isDark())
function remember(key,value) {try {localStorage.setItem(key,value)} catch {}}
function recall(key) {try {return localStorage.getItem(key)} catch {}}
function setLight(value) {
  header.intensity = value
  board.setLight(value / 100)
}
const savedLight = Number(recall('glassIntensity') || header.intensity)
setLight(Number.isFinite(savedLight) ? Math.max(0, Math.min(150, savedLight)) : header.intensity)
function setGrid(value) {
  header.gridVisibility=value
  $('#board').style.setProperty('--grid-visibility',String(value/100))
}
const savedGrid=Number(recall('gridVisibility')||header.gridVisibility)
setGrid(Number.isFinite(savedGrid)?Math.max(0,Math.min(100,savedGrid)):header.gridVisibility)
const systemLight = matchMedia('(prefers-color-scheme: light)')
function saveAppearance() {
  systemLight.removeEventListener('change', followSystem)
  // A hover preview only changes the DOM. Save the committed selection.
  remember('style',header.style)
  remember('theme',header.dark?'dark':'light')
}
function theme(dark,save=true) {
  document.documentElement.dataset.theme=dark?'dark':'light'
  header.dark = dark
  if (save) saveAppearance()
  if (file && model) {
    model.svg=inspect(file.source).svg
    // Embedded SVGs need a redraw. Otherwise only computed note ink needs
    // refreshing, since the other live colors follow CSS variables.
    if(board.graph.frames.some(n=>n.preview))drawCanvas()
    else board.refreshNoteInk()
    noteInspector?.refreshInk()
  }
}
const savedStyle = recall('style')
const savedMode = recall('theme') || recall('technical-mode')
const initial = initialAppearance(savedStyle,savedMode,systemLight.matches)
document.documentElement.dataset.style = header.style = initial.style
// Older versions tied density and flowchart shapes to the theme. Migrate
// those choices before replacing a retired theme with the default.
const savedDensity = recall('studioMode')
document.documentElement.dataset.studioMode = savedDensity ?? (savedStyle && savedStyle !== 'studio' ? 'off' : 'on')
if (savedDensity == null) remember('studioMode', document.documentElement.dataset.studioMode)
document.documentElement.dataset.jumps=recall('jumps')==='off'?'off':'on'
document.documentElement.dataset.reducedMotion=recall('reducedMotion')==='on'?'on':'off'
const geometry = recall('geometry') ?? savedStyle
document.documentElement.dataset.geometry = geometry === 'flow' ? 'flow' : 'cards'
if (savedStyle === 'flow') remember('geometry', document.documentElement.dataset.geometry)
theme(initial.dark, false)
function followSystem() {
  const next = initialAppearance(null,null,systemLight.matches)
  header.style = next.style
  document.documentElement.dataset.style = next.style
  theme(next.dark,false)
  if (model) drawCanvas()
}
if (!savedStyle && !savedMode) systemLight.addEventListener('change', followSystem)
else if (savedStyle !== initial.style || !savedMode) saveAppearance()
function canvasPreference(key, value) {
  document.documentElement.dataset[key] = value
  remember(key, value)
  if (model.valid) board.draw(model, scope, file.source)
}
function style(value,preview=false) {
  if (!preview) {
    header.style=value
    saveAppearance()
  }
  document.documentElement.dataset.style=value
  if (model) drawCanvas()
  noteInspector?.refreshInk()
}
function status() {
  if (!file) return
  header.saveError = file.error
  header.pending = !!file.pending
  header.saving = file.changes !== file.savedChanges
  header.disk = file.disk
  header.inMemory = !!browser.offline && !file.disk
  header.running = running
  navigation.folder = folder
  navigation.connected = !!cli
  navigation.online = online
}
function saveNow(f=file) {
  if (f.changes===f.savedChanges || f.error) return f.writing
  return save(f,store(f),status)
}
function touched() {
  file.changes++
  clearTimeout(saveTimer)
  const current=file
  if (file.disk) saveTimer=setTimeout(()=>saveNow(current),320)
  else saveNow(file)
  status()
}
function visibleChildren() {
  if (!model.valid) return []
  const parents = new Set([null])
  for (let n = byId(model, scope); n; n = byId(model, n.group)) parents.add(n.id)
  return model.nodes
    .filter(n => (n.kind === 'group' || n.file) && parents.has(n.group))
    .map(({ id, text }) => ({ id, text }))
}
function entry(f) {
  return {
    name: f.name,
    title: fileTitle(f),
    current: f === file,
    open: () => setFile(f),
    children: f === file ? visibleChildren() : [],
  }
}
function tree() {
  navigation.scope = scope
  navigation.disk = disk.map(entry)
  if (navigation.discover) navigation.disk.sort((a,b) => a.name.localeCompare(b.name))
  navigation.local = browser.files.map(entry)
    .sort((a,b)=>Number(b.name===starter)-Number(a.name===starter))
  header.title = fileTitle(file)
  header.filename = file.name
  document.title=fileTitle(file)+' · braki'
  codeState.filename = file.name
  status()
}
function setFile(f) {
  if (file?.pending) deselect()
  if (file) saveNow(file)
  focusChanges=true
  allLinks=false
  focusFile=null
  trace=null
  file=f; scope=null
  endTyping(file)
  if (!file.disk) remember('diagram',file.name)
  codePane.resetScroll()
  board.setTool('select')
  deselect()
  render(true)
  if (small()) sidebar.hidden=true
}
function navigate(id) {
  focusFile=null
  allLinks=false
  deselect()
  scope=id
  board.setTool('select')
  render(true)
  if (small()) sidebar.hidden=true
}
function toggleCode(value, range) {
  code=value
  $('#code').hidden=!code
  header.code = code
  document.body.classList.toggle('coding',code)
  deselect()
  if (small()) sidebar.hidden=true
  if (value) codePane.focus(range)
}
function drawCanvas(reset=false) {
  board.draw(model.valid?model:{...model,nodes:[],edges:[]},scope,file.source,reset)
  if(picked.size)showPicked()
}
function render(reset=false) {
  codeState.source = file.source
  model=inspect(file.source)
  if (!byId(model,scope) || !model.valid) scope=null
  tree()
  $('[data-action=undo]').disabled=!file.undo.length
  $('[data-action=redo]').disabled=!file.redo.length
  const problems=$('#problems')
  problems.hidden=!model.issues.length
  problems.innerHTML=icon('warn',16)+model.issues.length+' issue'+(model.issues.length===1?'':'s')
  codeState.issues = model.issues
  const crumbs=[]
  for(let n=byId(model,scope);n;n=byId(model,n.group)) {
    if (n.kind==='group') crumbs.unshift(icon('right',15)+`<button data-open="${n.id}">${esc(n.text)}</button>`)
  }
  $('#crumbs').innerHTML=scope?button('root','flow',fileTitle(file))+crumbs.join(''):''
  drawCanvas(reset)
  context()
  const architecture=!!board.graph.data.architecture
  codeState.canNameBlocks = !!(architecture&&model.valid&&!model.hasSteps&&model.nodeNames&&
    model.nodes.some(n=>legacyName(n.id)))
  navigation.blocks.architecture = architecture
}
function change(text, { reset = false, kind = 'command', keepSelection = false } = {}) {
  if (file.pending) return warnPending()
  if (!editSource(file, text, kind)) return
  touched()
  if (!keepSelection) deselect()
  render(reset)
}
function historyMove(direction) {
  if (file.pending) return warnPending()
  if (!moveHistory(file, direction)) return
  deselect()
  touched()
  render(true)
}
function locate(range) {
  toggleCode(true, range || [0, 0])
}
function goIssue(i) {
  const d=model.issues[i], f=workspace().find(f=>f.name===d.file)
  if (f && file!==f) setFile(f)
  const lines=file.source.split('\n'), start=lines.slice(0,d.line-1).join('\n').length+(d.line>1?1:0)
  locate([start,start+(lines[d.line-1]?.length||0)])
}

const deferInspector=inspectorDelay(inspector,window)
let noteInspector,editing
const picked=new Set()
function showPicked(){
  for(const el of $$('#world .card,#world .frame')){
    const active=picked.has(el.dataset.id)
    el.classList.toggle('selected',active)
    const face=el.querySelector('.face,.grip')
    if(active)face.setAttribute('aria-pressed','true')
    else face.removeAttribute('aria-pressed')
  }
}
function pick(id){
  editing?.blur()
  if(!picked.size)deselect()
  if(!picked.delete(id))picked.add(id)
  showPicked()
  $('#board').focus({preventScroll:true})
}
function editLabel(id) {
  editing?.blur()
  deselect()
  const node=byId(model,id)
  const card=$$('.card,.frame').find(el=>el.dataset.id===id)
  if(!node||!card)return
  if(file.pending)return warnPending()
  if(small())sidebar.hidden=true
  editing=inlineLabel(card,node,value=>{
    editing=null
    if(value)applyPanel(text=>renameLabel(text,node,value))
    else if(file.pending)deselect()
  })
}
function deselect() {
  if(picked.size){picked.clear();showPicked()}
  if(noteInspector)board.previewNote(selected.id)
  noteInspector=undefined
  selected=edge=null
  board.handles(null)
  inspector.hidden=true
  deferInspector(false)
  for(const el of $$('.selected')) el.classList.remove('selected')
  if (file?.pending && receiveDisk(file,file.pending)) {
    render()
    toast('Updated from disk')
  }
}
function warnPending() {
  toast('Changed on disk. Close the panel to load the new version.')
}
function showPending() {
  const submit=inspector.querySelector('button[type=submit]')
  $('#diskUpdate')?.remove()
  if (submit) submit.textContent=file.pending?'Apply to copy':'Apply'
  if (!file.pending) return
  const note=document.createElement('div')
  note.id='diskUpdate'
  note.setAttribute('role','status')
  note.innerHTML='<b>Changed on disk</b><p>Closing this panel loads the new version.'+
    (submit?' Use Apply to copy to keep your edits in a browser draft.':'')+'</p>'+
    button('close','folder','Load disk version','wide border')
  inspector.prepend(note)
  warnPending()
}
function applyPanel(edit) {
  if (!file.pending) return commit(edit)
  const text=edit(file.source)
  if (text===file.source) return deselect()
  const copy=serialize(file,text)
  create(file.name,copy)
  toast('Kept your edits in a browser draft. The original has updated from disk.')
}
function commit(edit) {
  if (file.pending) return warnPending()
  const next=edit(file.source), check=inspect(next)
  if (!check.valid) {
    const problem=check.issues.find(d=>d.error)
    const msg=[problem.message,problem.hint].filter(Boolean).join('. ')
    if (!inspector.hidden && $('.formError')) $('.formError').textContent=msg
    else toast(msg)
    return false
  }
  change(next)
  deselect()
  return true
}
function resizeNote(id,box) {
  const node=byId(model,id)
  if(file.pending){render();return warnPending()}
  const next=restyle(file.source,node,sizeLook(box),isNoteSize)
  if(next===file.source)return render()
  const check=inspect(next)
  if(!check.valid){render();return toast(check.issues.find(d=>d.error).message)}
  const keepSelection=selected?.id===id
  board.keepView([id],()=>change(next,{keepSelection}))
  if(keepSelection){
    selected=byId(model,id)
    noteInspector?.resize(selected,box)
    $$('.card').find(el=>el.dataset.id===id)?.classList.add('selected')
  }
}
function select(id,{focus=false,pointer=false}={}) {
  editing?.blur()
  const waitForDoubleClick=pointer && (inspector.hidden || inspector.classList.contains('opening'))
  deselect()
  selected=byId(model,id)
  if (!selected) return
  const graph=board.graph
  if(!allLinks&&graph.data.map&&graph.data.paths?.[id]&&!traceOf(graph.data)&&(graph.dense||graph.pivot)){
    focusFile=id
    board.draw(model,scope,file.source,true)
    context()
  }
  if (small()) sidebar.hidden=true
  const card=$$('.card,.frame').find(el=>el.dataset.id===id)
  card?.classList.add('selected')
  if (waitForDoubleClick) deferInspector(true)
  noteInspector=inspectNode(selected,model,types,applyPanel,(node,value,shape)=>{
    if (file.pending) return warnPending()
    const next=restyle(file.source,node,value,shape?isShape:isColor)
    const check=inspect(next)
    if (!check.valid) return toast(check.issues.find(d=>d.error).message)
    change(next, { keepSelection: true })
    selected=byId(model,node.id)
    $$('.card,.frame').find(el=>el.dataset.id===id)?.classList.add('selected')
    return selected
  },board.graph.data.architecture?.nodes?.[id],
    board.graph.toggles.has(id)&&!board.graph.pivot?board.graph.frames.some(n=>n.id===id):undefined,
    {saved:board.graph.data.noteFonts?.[id],preview:(name,font)=>board.previewNote(id,{name,font})})
  evidence(board.graph.data.architecture?.nodes?.[id])
  relations(board.graph,model,selected,applyPanel)
  if (focus) inspector.querySelector('[name=label]').select()
}
function selectEdge(index,individual=false) {
  deselect()
  edge=model.edges[index]
  if (!edge) return
  if (small()) sidebar.hidden=true
  $(`[data-edge="${index}"]`)?.classList.add('selected')
  const shown=board.graph.edges.find(e=>e.index===index)
  if(shown&&!individual&&!board.graph.pivot){
    board.handles(index,!shown.indices&&shown.a===edge.from&&shown.b===edge.to)
  }
  function pathControl(){
    if(!shown?.bend||individual)return
    inspector.querySelector('.heading')?.insertAdjacentHTML('afterend',button('resetLine','undo','Reset path','wide border'))
    const reset=inspector.querySelector('[data-action=resetLine]')
    if(reset)reset.onclick=()=>moveLine(shown,null)
  }
  if(shown?.indices&&!individual){
    edge=null
    if(board.graph.data.architecture||!board.graph.data.map)connections(board.graph,model,shown.indices,i=>selectEdge(i,true))
    else bundle(board.graph,model,shown.indices)
    return pathControl()
  }
  const key=edgeKeys(model)[index]
  const source=board.graph.byId.get(shown?.a||edge.from)
  const g=board.graph
  inspectEdge(edge,model,applyPanel,key,shown?.look||g.data.wires[key],taskColor(source,g.data),g.portKey)
  evidence(board.graph.data.architecture?.links?.[key])
  pathControl()
  const story=traceOf(board.graph.data)
  if(story&&typeof trace==='string'){
    inspector.querySelector('.heading').insertAdjacentHTML('afterend',button('traceEdge','connect',story.edges.includes(key)?'Remove from trace':'Add to trace','wide border'))
  }
}
function openNode(id) {
  const n=byId(model,id)
  if (n.kind==='group') return navigate(id)
  if (n.file) return setFile(workspace().find(f=>f.name===n.file))
  select(id,{focus:true})
}
function remove() {
  if (edge) {
    if (!edge.source.simple) return locate(edge.source.line)
    commit(text=>removeHints(removeRanges(text,[edge.source.line]),model,new Set([model.edges.indexOf(edge)])))
  } else if (selected||picked.size) {
    const chosen=picked.size?model.nodes.filter(n=>picked.has(n.id)):[selected]
    // A selected group already covers all its children. Never splice a line twice.
    const roots=chosen.filter(n=>!chosen.some(parent=>parent!==n&&
      parent.kind==='group'&&parent.source.range[0]<n.source.range[0]&&parent.source.range[1]>n.source.range[1]))
    const shared=roots.find(n=>!n.source.alone)
    if(shared){locate(shared.source.line);return toast('Edit this shared statement in Code.')}
    const ranges=roots.map(n=>n.source.line)
    const covered=([start,end])=>ranges.some(([a,b])=>start>=a&&end<=b)
    const removed=model.nodes.filter(m=>covered(m.source.range))
    const ids=removed.map(n=>n.id)
    const deleted=new Set(model.edges.flatMap((e,i)=>ids.includes(e.from)||ids.includes(e.to)?[i]:[]))
    for(const index of deleted){
      const source=model.edges[index].source
      if(covered(source.line))continue
      if(!source.simple){locate(source.line);return toast('Remove the shared connections in Code first.')}
      ranges.push(source.line)
    }
    commit(text=>removeHints(position(removeRanges(text,ranges),model.nodes.filter(m=>!removed.includes(m))),model,deleted,ids))
  }
}
function connectionEnd(id,output) {
  const n=byId(model,id)
  if (n.kind!=='group'||board.graph.frames.some(frame=>frame.id===id)) return n
  const {nodes}=view(model,id)
  const next=output?nodes.at(-1):nodes[0]
  return next && connectionEnd(next.id,output)
}
function connect(a,b) {
  const from=connectionEnd(a,true), to=connectionEnd(b,false)
  if(model.hasSteps&&(from?.kind==='group'||to?.kind==='group'))return toast('Choose a step inside the group.')
  if (!named(from)||!named(to)) return toast('Name both blocks in Code first.')
  if (model.edges.some(e=>e.from===from.id&&e.to===to.id)) return toast('These blocks are already connected.')
  const choices=['yes','no']
  const outgoing=model.edges.filter(e=>e.from===from.id)
  const outcome=from.kind==='ask'?choices.find(s=>!outgoing.some(e=>e.outcome===s))||'':''
  const line=connection(from.id,to.id,outcome)
  if (commit(text=>append(text,model,scope,line))) {
    const index=model.edges.findIndex(e=>e.from===from.id&&e.to===to.id)
    if(index>=0) selectEdge(index)
  }
}

function addBlock(kind,point) {
  if (!types.includes(kind)) return
  if (!model.valid) return toggleCode(true)
  if (small()) {sidebar.hidden=true;toggleCode(false)}
  if(file.pending)return warnPending()
  const group=point?.group??scope
  const result=add(file.source,model,group,kind)
  let next=result.source
  const architecturePalette = !!board.graph.data.architecture
  const role=roleFor(kind)
  if(architecturePalette&&role)next=annotate(next,d=>{
    d.architecture.nodes[result.id]={type:role[0],description:'',confidence:'manual'}
  })
  if(point?.from){
    const target=kind==='group'?view(inspect(next),result.id).nodes[0]?.id:result.id
    const parent=connectionEnd(point.from,true)
    const from=parent?.id
    if(!named(byId(model,from))||!target)return toast('Connect from a named block first.')
    const outcome=byId(model,from)?.kind==='ask'?['yes','no'].find(o=>!model.edges.some(e=>e.from===from&&e.outcome===o)):''
    next=append(next,model,null,connection(from,target,outcome))
    if(typeof trace==='string')next=annotate(next,d=>traceOf(d)?.edges.push(from+'>'+target))
  }
  if (Number.isFinite(point?.x)) {
    const n=byId(inspect(next),result.id)
    if(!n)return toast('Could not add that block here.')
    const update={...board.graph.local,[result.id]:freePosition(board.graph,group,point,size(n,architecturePalette?studio(next):null,group!==scope))}
    try{next=saveLayout(next,[...model.nodes,{id:result.id}],board.graph,update)}
    catch(error){return toast(error.message,6000)}
  }
  if (!inspect(next).valid) return toast('Check the diagram source before adding this block.')
  focusChanges=false
  change(next)
  if (Number.isFinite(point?.x)) board.reveal(result.id)
  else board.fit()
  editLabel(result.id)
}
function browse(point) {
  let heading = 'Add a block'
  if (point?.from) heading = 'Add after ' + byId(model, point.from).text
  else if (point?.group) heading = 'Add to ' + byId(model, point.group).text
  openPicker(heading, navigation.blocks, kind => addBlock(kind, point))
}

function create(name,source,onDisk=false) {
  if (!onDisk) name=basename(name)
  const list=onDisk?disk:browser.files
  const f=draft(unique(name,list),source,null,onDisk)
  list.unshift(f)
  setFile(f)
  touched()
  return f
}
function destination(adding) {
  if (!cli) return ''
  if (!navigation.discover) return `<label class="check"><input name="disk" type="checkbox" ${file.disk?'checked':''}> Save to ${esc(folder)} with CLI</label>`
  const selected=adding ? saveFolder : file.disk ? directory(file.name) : null
  const dirs=new Set([saveFolder, '', ...disk.map(f=>directory(f.name))])
  const options=[...dirs].map(dir=>`<option value="cli:${esc(dir)}" ${dir===selected?'selected':''}>${esc(folder+'/'+dir)}</option>`)
  return `<label>Save in<select name="destination"><option value="">Browser drafts</option>${options.join('')}</select></label>`
}
function nameDialog(mode) {
  const adding=mode==='new', rename=mode==='rename'
  const initial=adding?'Untitled diagram':fileTitle(file)+(rename?'':' copy')
  modal(adding?'New diagram':rename?'Rename diagram':'Duplicate diagram',
    `<form id="naming"><label>Diagram name<input autofocus name="name" maxlength="100" value="${esc(initial)}" required></label>
      ${adding?`<label>Start with<select name="template"><option value="">Blank canvas</option>${Object.entries(samples).map(([name,source])=>`<option value="${name}">${esc(fileTitle({name,source}))}</option>`).join('')}</select></label>`:''}
      ${rename?'<small>The file name stays the same so links keep working.</small>':destination(adding)}
      ${adding?`<div class="duo">${button('codebase','folder','Codebase map','border')}${button('changes','flow','Change graph','border')}</div>`:''}
      <footer><button class="primary">${rename?'Rename':'Create diagram'}</button></footer></form>`)
  $('#naming input').select()
  $('#naming').onsubmit=e=>{
    e.preventDefault()
    const data=Object.fromEntries(new FormData(e.target))
    const name=data.name.trim()
    if (!name) return
    const text=adding?samples[data.template]||'':file.source
    const range=adding?inspect(text).titleRange:model.titleRange
    const value=range && text[range[0]-1]==='"'?quoted(name).slice(1,-1):label(name)
    const source=range?replace(text,range,value):`diagram[${label(name)}]\n\n`+text
    dialog.close()
    if (rename) change(source)
    else {
      const dir=data.destination?.slice(4) || ''
      create(dir+fileName(name),adding?source:serialize(file,source),!!(data.disk || data.destination))
    }
  }
}
function embed() {
  const dir=directory(file.name)
  const others=workspace().filter(f=>f!==file && f.name.startsWith(dir))
  modal('Embed a diagram','<p>Choose a drawing from this workspace. Its steps stay separate from the active workflow.</p>'+
    (others.map((f,i)=>button('embed-'+i,'layers',file.disk && navigation.discover ? f.name.slice(dir.length) : fileTitle(f),'wide border')).join('')||'<p>Add another diagram here or in a subfolder first.</p>'))
  for (const [i,el] of $$('#modal .wide').entries()) el.onclick=()=>{
    const part=others[i], id=ident(fileTitle(part),model.nodes)
    dialog.close()
    if (commit(text=>append(text,model,scope,`${id} = open(${quoted('./'+part.name.slice(dir.length))})[${label(fileTitle(part))}]`))) board.fit()
  }
}
$('#picker').onchange=async e=>{
  const picked=[...e.target.files]
  e.target.value=''
  for (const item of picked) {
    if (!item.name.endsWith('.braki') || item.size>524288) {toast('Choose a .braki file up to 512 KiB.');continue}
    create(item.name,await item.text())
  }
}

function storage() {
  if (file.pending) return warnPending()
  modal(file.error?'Save interrupted':'Where this lives',`<p>${esc(file.name)} · ${file.disk?esc(folder):'Browser'}</p>
    <p>${esc(file.error || (file.disk?'Changes save to the connected folder. Agent edits appear here automatically.':
      browser.offline?'Persistent browser storage is unavailable. Export a file before closing this tab.':
      'This draft saves automatically in this browser. Clearing site data will remove it. Export a file for a permanent copy.'))}</p>
    ${file.error?button('recover','copy','Keep as a new browser draft','wide border'):''}
    ${button('download','download','Download .braki','wide border')}
    ${!file.disk?cli?button('toDisk','terminal','Save copy to CLI','wide border'):button('connect','terminal','Connect CLI','wide border'):''}
    ${button('storageDocs','book','Storage and agents','wide')}`)
}
function connectionDialog() {
  if (cli) {
    modal('Braki CLI',`<p>${online?'Connected to':'Lost connection to'} <strong>${esc(folder)}</strong>. Only .braki files in this folder${navigation.discover?' and discovered subfolders':''} are shared.</p>
    ${!file.disk?button('toDisk','copy','Save copy to CLI','wide border'):''}
    ${button('disconnect','plug','Disconnect this tab','wide border')}
    <small>Stop braki edit in the terminal to revoke the link for every tab.</small>`)
    return
  }
  modal('Connect CLI',`<p>Work on local diagrams with your agent and run workflows on this machine.</p>
    ${previewOrigin ? `<p>For this preview, set <code>BRAKI_EDITOR_ORIGIN</code> to <code>${esc(previewOrigin)}</code> in a new terminal.</p>` : ''}
    <p>Open a connected tab from your project folder.</p><pre>braki edit</pre>
    <p>Keep the terminal open. Press Ctrl+C to disconnect.</p>
    <p>To connect this tab, add <code>--no-open</code> and paste the private link below.</p>
    <form id="pair"><label>Private link from the terminal<input autofocus type="password" name="link" required autocomplete="off" placeholder="Paste the link here"></label>
    <small>By default, the editor shares diagrams in the current folder, .braki/ and diagrams/. Runs require separate approval.</small>
    <div class="formError"></div>
    <footer><button type="button" data-action="storageDocs">Setup guide</button><button class="primary">Connect</button></footer></form>`)
  $('#pair').onsubmit=async e=>{
    e.preventDefault()
    const link=e.target.elements.link.value
    try {
      await pair(link,false)
      dialog.close()
      if (!file.disk) storage()
    } catch (err) {e.target.querySelector('.formError').textContent=err.message}
  }
}
function projectFolders(data) {
  saveFolder=(data.saveFolder || '.braki')+'/'
  navigation.limited=!!data.limited
  navigation.recursive=!!data.recursive
}
async function pair(link,open) {
  const session=bridge(link), data=await session.list([],true)
  cli=session; folder=data.folder; online=true
  navigation.discover=!!data.discover
  projectFolders(data)
  disk=data.files.map(f=>draft(f.name,f.source,f.version,true)).sort((a,b)=>a.name.localeCompare(b.name))
  running=data.running
  try {sessionStorage.setItem('cli',link)} catch {}
  if (open && disk.length) setFile(disk[0])
  else tree()
  toast('Connected to '+folder)
}
async function poll(rescan=false) {
  if (!cli || polling || document.hidden) return
  const session=cli, snapshot=disk.map(({name,version})=>({name,version}))
  polling=true
  navigation.scanning=rescan===true
  try {
    const data=await session.list(snapshot,rescan===true)
    if (session!==cli) return
    projectFolders(data)
    online=true
    if (running&&!data.running) toast(data.result?'Workflow finished':'Run stopped. Check the CLI terminal for details.',6000)
    running=data.running
    let changed=false,refresh=false
    const known=new Map(snapshot.map(f=>[f.name,f.version]))
    const current=new Map(disk.map(f=>[f.name,f]))
    const present=new Set(data.files.map(f=>f.name))
    for (const row of data.files) {
      const f=current.get(row.name)
      if (!f) {disk.push(draft(row.name,row.source,row.version,true));changed=true;continue}
      if (f.writing || f.version!==known.get(row.name)) continue
      const previous=f.pending?.version
      if (receiveDisk(f,row,f===file&&(!inspector.hidden||!!editing))) {
        changed=true
        if (f===file) {toast('Updated from disk');refresh=true}
      }
      if (f===file && previous!==f.pending?.version) showPending()
    }
    for (const f of [...disk]) {
      if (f.version && known.get(f.name)===f.version && !present.has(f.name)) {
        if (f!==file && !f.writing && f.changes===f.savedChanges) {
          disk.splice(disk.indexOf(f),1)
          changed=true
          continue
        }
        if (f.pending) {
          f.pending=null
          if (f===file) showPending()
        }
        f.error='File missing or inaccessible on disk. Save a copy to recover it.'
      }
    }
    if (refresh || changed&&file.disk&&file.source.includes('open(')) render(true)
    else if (changed) tree()
    if (rescan===true) toast(data.files.length===1 ? 'Found 1 project diagram' : 'Found '+data.files.length+' project diagrams')
  } catch { if(session===cli) online=false }
  finally { polling=false;navigation.scanning=false;status() }
}
async function disconnect() {
  await Promise.all(disk.map(saveNow))
  const unsaved=disk.filter(f=>f.error && f.changes!==f.savedChanges)
  cli=null; disk=[]; online=running=false; navigation.discover=false
  try {sessionStorage.removeItem('cli')}catch{}
  if (file.disk) setFile(browser.files[0])
  for (const f of unsaved) create(f.name,serialize(f))
  tree()
  if (unsaved.length) toast('Unsaved files kept as browser drafts.')
}
async function toDisk() {
  const f=create((navigation.discover?saveFolder:'')+fileName(file.name),serialize(file),true)
  await saveNow(f)
  if (f.error) return storage()
  toast('Saved '+f.name+' in '+folder)
}
function run() {
  if (file.pending) return warnPending()
  if (running) return modal('Workflow in progress','<p>Open the live page to approve, answer questions or stop. Its private link is in your CLI terminal.</p>')
  if (!model.runnable) {
    return modal('Check workflow',`<p>${model.hasSteps?'Resolve these issues before running.':'Add an AI agent, Decision or Script block to make this drawing runnable.'}</p>
      ${model.issues.filter(d=>d.error).map(d=>`<p>Line ${d.line} · ${esc(d.message)} ${esc(d.hint)}</p>`).join('')}
      ${button('code','code','Open code','border')} ${button('runDocs','book','Run guide')}`)
  }
  const plan=model.nodes.filter(n=>n.source.step).map(n=>`<div class="step">${sprite(n.kind)}<div><b>${esc(n.text)}</b><small>${esc(title(n.kind))} ${esc(n.source.looks.join(' '))}</small>
    ${n.source.work?`<code>${esc(n.source.work)}</code>`:''}</div></div>`).join('')
  modal('Run '+fileTitle(file),`<p>${file.disk?`The CLI will open a separate live page for approval in ${esc(folder)}.`:
    'Run from a local folder with the Braki CLI. Your browser draft stays here.'}</p>
    ${workflowBody(file.source)===workflowBody(factory)?'<p>This example uses Node.js and Claude Haiku. Run in an empty folder. Claude receives the example data and can read local files. The canary replays sample traffic locally. Try a cap of 30 seconds to pass or 60 to roll back.</p>':''}
    <div class="plan">${plan}</div><small>Review the complete plan in the live page before starting. Scripts run with your permissions.</small>
    <footer>${button('runDocs','book','Run guide')}
    ${!cli?button('connect','terminal','Connect CLI','primary'):file.disk?button('launch','play','Open live run','primary'):button('saveRun','copy','Save copy to CLI','primary')}</footer>`)
}
async function launch() {
  await saveNow()
  if (file.pending) return warnPending()
  if (file.error) return storage()
  if (!file.disk || !model.runnable) return run()
  const current=file
  const {opens}=await cli.run(current.name,current.version)
  running=true
  status()
  if (opens) toast('Check the live page or CLI terminal for the plan.',6000)
  else modal('Review in the live page','<p>Your CLI is running with --no-open. Follow the private live link in your terminal to approve this run.</p>')
}
function fileMenu(el) {
  menu(el,button('diagrams','search','Search diagrams')+button('commands','terminal','All actions')+
    button('rename','edit','Rename diagram')+button('duplicate','copy','Duplicate')+
    button('embed','layers','Embed diagram')+button('storage','saved','Storage details')+
    (cli&&!file.disk?button('toDisk','terminal','Save copy to CLI'):'')+
    (!file.disk?button('delete','trash','Delete draft','danger'):''))
}
function exportMenu(el) {
  menu(el,button('download','download','Braki source (.braki)')+button('art','canvas','Canvas SVG')+
    button('svg','code','Braki SVG')+button('copy','copy','Copy source'))
}
function svg(name,content) {
  if(!content || !model.valid) return toast('Resolve diagram errors before exporting.')
  download(basename(file.name).slice(0,-6)+name+'.svg',content,'image/svg+xml')
}
function preview() {
  if (!model.svg) return actions.issues()
  const url=URL.createObjectURL(new Blob([model.svg],{type:'image/svg+xml'}))
  modal('Braki SVG',`<img class="preview" alt="Rendered diagram" src="${url}">`,'previewDialog')
  dialog.addEventListener('close',()=>URL.revokeObjectURL(url),{once:true})
}

function openArchitecture(report){
  const source=architecture(report)
  const check=compile('architecture.braki',source)
  if(!check.valid||check.hasSteps)throw Error(check.issues.find(i=>i.error)?.message||'Expected a non-executable architecture diagram.')
  dialog.close()
  toggleCode(false)
  create('architecture.braki',source)
}
function openMap(review,incoming){
  importMap(review,(name,text,patch)=>{
    const result=inspect(text)
    if(!result.valid)throw Error(result.issues.find(i=>i.error)?.message||'Invalid map')
    dialog.close()
    toggleCode(false)
    attachPatch(create(name,text),patch)
  },incoming)
}
function jump(id){
  const n=byId(model,id)
  if(!n)return
  dialog.close()
  toggleCode(false)
  if(!n.group&&!board.graph.impact.affected.has(id))focusChanges=false
  navigate(n.group)
  select(id)
  board.reveal(id)
}
function editStudio(edit,reset=false){
  try {change(annotate(file.source,edit), { reset })}
  catch(error){toast(error.message,6000)}
}
function moveLayout(points){
  try{change(saveLayout(file.source,model.nodes,board.graph,points), { reset: !points })}
  catch(error){render();toast(error.message,6000);return false}
  return true
}
function expandInView(expanded,id=null){
  const ids=id===null?board.graph.expandable:[id]
  if(!ids.length||!model.valid)return
  focusFile=null
  const edit=d=>setExpansion(d,ids,expanded,board.graph)
  if(id===null && board.autoFit)return editStudio(edit,true)
  board.keepView(ids, () => editStudio(edit))
}
function toggleFrame(id){
  const g=board.graph
  if(!g.toggles.has(id))return
  const focused=document.activeElement?.dataset.toggle===id
  expandInView(!g.frames.some(n=>n.id===id),id)
  if(focused)$$('#world [data-toggle]').find(b=>b.dataset.toggle===id)?.focus({preventScroll:true})
}
function service(){
  if(!model.valid)return toggleCode(true)
  modal('Add a service',`<form id="addService"><label>Service name<input name="label" autofocus required maxlength="80" placeholder="Media library"></label>
    <small>Add blocks with the frame’s + button or drag them from the library.</small>
    <footer><button class="primary">Add service</button></footer></form>`)
  $('#addService').onsubmit=e=>{
    e.preventDefault()
    const name=e.target.elements.label.value.trim()
    if(!name)return
    const id=ident(name,model.nodes)
    dialog.close()
    focusChanges=false
    if(commit(text=>annotate(append(text,model,scope,id+' = group['+quoted(name)+'] {\n}'),d=>{
      d.open.push(id)
      if(d.architecture)d.architecture.nodes[id]={type:'service',description:'',confidence:'manual'}
    })))board.fit()
  }
}
function moveLine(shown,pairs){
  const g=board.graph
  if(!g.edges.includes(shown)||!shown.key)return
  const active=$('#wires .selected')?.dataset.edge===String(shown.index)
  // Moving or resetting a folded wire applies to every branch it represents.
  const keys=shown.indices&&!g.data.map&&!g.data.architecture?edgeKeys(model):null
  editStudio(data=>{
    if(keys)for(const i of shown.indices)setBend(data,g.portKey,keys[i],pairs)
    else setBend(data,g.portKey,shown.key,pairs)
  })
  if(active&&!file.pending)selectEdge(shown.index)
}
function redock(index,end,target,at){
  const e=model.edges[index],shown=board.graph.edges.find(w=>w.index===index)
  if(!shown||shown.a!==e.from||shown.b!==e.to)return toast('Expand both groups to edit the endpoints.')
  const from=end==='start'?target:e.from,to=end==='end'?target:e.to
  const key=edgeKeys(model)[index],next=from+'>'+to
  const rewire=from!==e.from||to!==e.to
  if(rewire&&model.hasSteps&&byId(model,target)?.kind==='group')return toast('Expand the group and choose a step inside it.')
  if(rewire&&(!e.source.simple||!named(byId(model,target))||from===to))return toast('Choose another named block on a simple connection.')
  if(rewire&&model.edges.some((other,i)=>i!==index&&((other.from===from&&other.to===to)||(other.from===e.from&&other.to===e.to))))
    return toast('Edit parallel connections in Code.')
  if(commit(text=>{
    if(rewire)text=replace(text,e.source.line,connection(from,to,e.outcome,e.label,e.dashed))
    return annotate(text,d=>{
      if(rewire)remap(d,key,next)
      else setBend(d,board.graph.portKey,key,null)
      const k=rewire?next:key
      const docks=editableDocks(d,board.graph.portKey)||d.wires
      docks[k]={...docks[k],[end]:at}
    })
  }))selectEdge(index)
}

function traceOf(data){
  return typeof trace==='string'?data.stories.find(s=>s.name===trace):trace
}
function mapMode(all){
  allLinks=all
  focusFile=null
  deselect()
  render(true)
}
function context(){
  const g=board.graph,active=traceOf(g.data)
  Object.assign(layoutControl,g.layout)
  const count=[...g.impact.affected.values()].filter(info=>!info.depth).length
  const potential=g.impact.affected.size-count
  const filter=count&&!scope?button('filterChanges','layers',g.focused?'Full map':'Impact only','bar'):''
  const mode=g.data.map&&!active&&(g.dense||g.pivot)?
    (g.pivot||allLinks?button('overview','grid','Overview','bar'):'')+
    (!allLinks?button('allLinks','connect','All links · '+g.linkCount,'bar'):''):''
  const groups=g.pivot?[]:g.expandable
  $('#expansion').innerHTML=(groups.some(id=>!g.data.open.includes(id))?
    button('expandAll','layers','Expand all','bar'):'')+
    (g.frames.length?button('collapseAll','minus','Collapse all','bar'):'')
  for(const b of $('#expansion').children){
    const action=b.dataset.action==='expandAll'?'Expand':'Collapse'
    b.title=action+' all sub-diagrams at this level'
    b.setAttribute('aria-label',b.textContent)
  }
  let brief=''
  if(g.data.architecture){
    brief=button('summary','flow','Architecture overview','bar')
    if(!active&&!scope)brief+=g.data.stories.slice(0,3).map((s,i)=>
      `<button class="bar quickFlow" data-flow="${i}"><i style="background:${s.color}"></i>${esc(s.name)}</button>`).join('')
  }
  $('#context').innerHTML=brief+mode+filter+(count?button('guide','book','Review · '+count+' changed · '+impactCount(potential),'bar'):'')+
    (active?`<button class="bar activeTrace" data-action="clearTrace" style="--trace:${active.color}">${icon('close',14)} ${esc(active.name)} · ${active.edges.length}</button>`:'')
}
function showTrace(value){
  focusFile=null
  trace=value
  if(board.graph.data.architecture&&typeof value==='string')
    return navigate(flowScope(model,traceOf(board.graph.data)))
  deselect()
  render()
}
function follow(incoming){
  const edges=reachable(model,selected.id,incoming)
  if(!edges.length)return toast('No connections in that direction.')
  const path={name:selected.text,color:incoming?'#cf8130':'#268fc8',edges}
  const visible=new Set(board.graph.edges.flatMap(e=>e.indices||[e.index]))
  if(scope&&edgeKeys(model).some((key,i)=>edges.includes(key)&&!visible.has(i))){
    focusChanges=false
    trace=path
    navigate(null)
  }else showTrace(path)
}
function traces(){
  const {stories}=board.graph.data,active=traceOf(board.graph.data)
  modal('Feature traces',`<p>Choose a trace to highlight its path. Select a connection and use Add to trace to include it.</p>
    ${stories.map((s,i)=>`<div class="story"><button data-story="${i}"><i style="background:${s.color}"></i>${esc(s.name)} · ${s.edges.length}</button>
      <button data-forget="${i}" aria-label="Remove trace">${icon('trash',16)}</button></div>`).join('')}
    <form id="newTrace"><label>Trace name<input autofocus required name="name" maxlength="60" placeholder="Publish a photo"></label>
      <label>Line color<input type="color" name="color" value="#188cbe"></label>
      <footer>${active?button('clearTrace','close','Show all'):''}<button class="primary">${active&&typeof trace==='object'?'Save highlighted path':'New trace'}</button></footer></form>`)
  for(const el of $$('#modal [data-story]'))el.onclick=()=>{
    dialog.close()
    showTrace(stories[+el.dataset.story].name)
  }
  for(const el of $$('#modal [data-forget]'))el.onclick=()=>{
    dialog.close()
    trace=null
    editStudio(d=>d.stories.splice(+el.dataset.forget,1))
  }
  $('#newTrace').onsubmit=e=>{
    e.preventDefault()
    const name=e.target.elements.name.value.trim(),color=e.target.elements.color.value
    if(!name||stories.some(s=>s.name===name))return toast('Choose a unique trace name.')
    const edges=typeof trace==='object'&&active?active.edges:[]
    trace=name
    dialog.close()
    editStudio(d=>d.stories.push({name,color,edges:edges.slice()}))
  }
}
function traceEdge(){
  const key=edgeKeys(model)[model.edges.indexOf(edge)]
  editStudio(d=>{
    const story=traceOf(d)
    if(story)story.edges=story.edges.includes(key)?story.edges.filter(k=>k!==key):[...story.edges,key]
  })
}

const palette = mountPalette(navigation, () => commands({
  code, disk: file.disk, connected: !!cli, valid: model.valid, dark: isDark(),
  rescan: navigation.discover && !navigation.scanning,
  undo: !!file.undo.length, redo: !!file.redo.length, nested: !!scope, issues: !!model.issues.length,
  expand: !!$('#expansion [data-action=expandAll]'), collapse: !!$('#expansion [data-action=collapseAll]'),
}, runAction))

const actions={
  diagrams:()=>palette.open('diagrams'),commands:()=>palette.open('actions'),
  layoutOptions:()=>$('[popovertarget="layout-options"]').click(),
  appearance:()=>$('[popovertarget=appearance]').click(),print:()=>window.print(),
  nameSystems:()=>{
    try{
      if(commit(text=>nameSystems(text,model)))toast('Replaced numbered names · Undo with Ctrl Z')
    }catch(error){toast(error.message,6000)}
  },
  expandHere:()=>toggleFrame(selected.id),
  expandAll:()=>expandInView(true),
  collapseAll:()=>expandInView(false),
  overview:()=>mapMode(false),allLinks:()=>mapMode(true),
  filterChanges:()=>{focusChanges=!focusChanges;deselect();render(true)},
  service,trace:traces,traceEdge,clearTrace:()=>showTrace(null),
  upstream:()=>follow(true),downstream:()=>follow(false),
  codebase:()=>codebaseDialog(openArchitecture),folders:()=>openMap(false),
  summary:()=>summary(board.graph,showTrace),
  changes:()=>openMap(true),guide:()=>guide(board.graph),find:()=>findNode(board.graph),
  jumps: () => canvasPreference('jumps', document.documentElement.dataset.jumps === 'off' ? 'on' : 'off'),
  motion: () => {
    const value = reducedMotion() ? 'off' : 'on'
    document.documentElement.dataset.reducedMotion = value
    remember('reducedMotion', value)
    board.clearEffects()
  },
  studio: () => canvasPreference('studioMode', document.documentElement.dataset.studioMode === 'on' ? 'off' : 'on'),
  cards: () => canvasPreference('geometry', 'cards'),
  flow: () => canvasPreference('geometry', 'flow'),
  light: () => theme(false),
  dark: () => theme(true),
  sidebar:()=>sidebar.hidden=!sidebar.hidden,
  canvas:()=>toggleCode(false),code:()=>toggleCode(true),
  theme:()=>theme(!isDark()),
  file:fileMenu,export:exportMenu,storage,preview,
  rescan:()=>poll(true),
  import:()=>$('#picker').click(),new:()=>nameDialog('new'),rename:()=>nameDialog('rename'),duplicate:()=>nameDialog('duplicate'),
  embed,delete:()=>modal('Delete browser draft?',`<p>${esc(file.name)} will be removed from this browser.</p><footer>${button('close','','Cancel')}${button('confirmDelete','trash','Delete','danger border')}</footer>`),
  confirmDelete:async()=>{
    await saveNow()
    await browser.write(file.name,null,file.version)
    browser.files=browser.files.filter(f=>f!==file)
    if(browser.files.length) setFile(browser.files[0])
    else create('untitled.braki','diagram[Untitled]\n')
  },
  recover:()=>create(file.name,serialize(file)),
  download:()=>download(basename(file.name),serialize(file),'text/plain'),
  svg:()=>svg('',model.svg),art:()=>svg('-canvas',board.image()),
  copy:async()=>{await navigator.clipboard.writeText(file.source);toast('Source copied')},
  undo:()=>historyMove('undo'),redo:()=>historyMove('redo'),
  root:()=>navigate(null),arrange:()=>{
    if(board.graph.columns?.length)return board.fit()
    if(!moveLayout(null))return
    board.fit()
    toast('Layout arranged')
  },
  browse:()=>browse(),keys:()=>modal('Keyboard shortcuts',keys()),
  fit:board.fit,in:()=>board.zoom(1.18),out:()=>board.zoom(1/1.18),actual:()=>board.zoom(0),
  docs:()=>docs(),storageDocs:()=>docs('Storage and agents'),runDocs:()=>docs('Running workflows'),
  connect:connectionDialog,disconnect,toDisk,saveRun:async()=>{await toDisk();if(!file.error)run()},
  run,launch,close:()=>board.graph.pivot?mapMode(false):deselect(),open:()=>openNode(selected.id),remove,
  locate:()=>locate((selected||edge)?.source.line),
  link:()=>{board.setTool('link',selected.id);deselect()},
  issues:()=>goIssue(Math.max(0,model.issues.findIndex(d=>d.error))),
}
async function runAction(action, el) {
  if (!file) return
  if (action==='close' && dialog.open) return dialog.close()
  if (dialog.open) dialog.close()
  try {
    await actions[action]?.(el)
  } catch (error) {
    modal('Could not complete action', `<p>${esc(error.message)}</p>`)
  }
}
// Close the old menu before either Svelte or a delegated button opens one.
window.addEventListener('click', () => { $('#menu').hidden = true }, true)
window.addEventListener('click',e=>{
  const el=e.target.closest('button')
  if (!el || !file) return
  const d=el.dataset
  if(d.flow!==undefined)showTrace(board.graph.data.stories[+d.flow].name)
  else if(d.diff)openDiff(board.graph,file,d.diff)
  else if (d.toggle)toggleFrame(d.toggle)
  else if(d.inside)browse({group:d.inside})
  else if(d.jump)jump(d.jump)
  else if (d.open) openNode(d.open)
  else if (d.tool) {deselect();board.setTool(d.tool)}
  else if (d.action) runAction(d.action, el)
})
dialog.addEventListener('click',e=>{if (e.target===dialog && !dialog.matches(':hover')) dialog.close()})
window.addEventListener('keydown',e=>{
  if (!file) return
  const key=e.key.toLowerCase(),mod=e.ctrlKey||e.metaKey
  const blocked=dialog.open || document.querySelector('[popover]:popover-open')
  if (mod && !e.altKey && !e.shiftKey && !e.isComposing && (key==='k' || key==='p')) {
    e.preventDefault()
    if (blocked) return
    $('#menu').hidden=true
    if (!e.repeat) palette.open(key==='k'?'diagrams':'actions')
    return
  }
  if (blocked || palette.isOpen()) return
  if (key==='escape') {
    if(board.cancelLine())return
    if (!$('#menu').hidden) {
      $('#menu').hidden=true
    }
    else if (picked.size) deselect()
    else if (small() && !sidebar.hidden && !code) sidebar.hidden=true
    else if(board.graph.pivot)mapMode(false)
    else if (!inspector.hidden) deselect()
    else if (code) toggleCode(false)
    else if (scope && $('#board').dataset.tool==='select') navigate(byId(model,scope).group)
    else board.setTool('select')
    return
  }
  if (mod && key==='s') {e.preventDefault();saveNow();return}
  const inSource = e.target.matches('#source')
  if (e.target.matches('input,textarea,select') && !inSource) return
  if (mod && ['z','y'].includes(key)) {
    e.preventDefault()
    return key==='y'||e.shiftKey?actions.redo():actions.undo()
  }
  if (mod || e.altKey || inSource) return
  const action={b:'browse',f:'fit','+':'in','=':'in','-':'out','?':'keys',delete:'remove',backspace:'remove'}[key]
  const tool={v:'select',h:'hand',c:'link',t:'text',n:'note'}[key]
  if (action) {e.preventDefault();actions[action]()}
  if (tool) {e.preventDefault();board.setTool(tool)}
  if (key==='/' ) {e.preventDefault();sidebar.hidden=false;$('#search').focus()}
  if (key==='enter'&&picked.size===1) {e.preventDefault();openNode([...picked][0])}
  else if (key==='enter'&&selected) {e.preventDefault();openNode(selected.id)}
})
window.onbeforeunload=e=>{
  if (file && files().some(f=>f.changes!==f.savedChanges)) {e.preventDefault();e.returnValue=true}
}
async function init() {
  const link=location.hash.match(/^#connect=(.+)$/)?.[1]
  const review=location.hash.match(/^#review=(.+)$/)?.[1]
  const report=location.hash.match(/^#architecture=(.+)$/)?.[1]
  if(link||review||report) history.replaceState(null,'',location.pathname)
  compile=await compiler(await fetch('braki.wasm').then(r=>r.arrayBuffer()))
  const {types:builtins,icons}=compile.catalog
  registerIcons(icons)
  types = blockTypes(builtins)
  navigation.blocks.kinds = types
  try {browser=await openDrafts(samples)} catch {
    browser={files:Object.entries(samples).map(([name,text])=>draft(name,text)),offline:true,write:async()=>{throw Error('Browser storage unavailable. Download your draft.')}}
  }
  sidebar.hidden=small()
  if (!browser.files.length) create('untitled.braki','diagram[Untitled]\n')
  else setFile(browser.files.find(f=>f.name===(recall('diagram')||starter)) || browser.files[0])
  let previous
  try {previous=sessionStorage.getItem('cli')}catch{}
  if(report){
    try {openArchitecture(await bridge(report).architecture())}
    catch(error){modal('Could not open the architecture report','<p>'+esc(error.message)+'</p>'+button('codebase','flow','Import a report'))}
  }else if(review){
    try {openMap(true,await readPatch(await bridge(review).patch()))}
    catch(error){modal('Could not load the patch','<p>'+esc(error.message)+'</p>'+button('changes','folder','Import a patch'))}
  }else if (link || previous) {
    try {await pair(link||previous,true)} catch (e) {toast(e.message,6000)}
  }
  if (location.hash==='#docs') docs()
  setInterval(poll,2000)
  window.addEventListener('focus',()=>poll())
}
init().catch(e=>modal('Could not open the editor',`<p>${esc(e.message)}</p><p>Refresh the page to try again.</p>`))
