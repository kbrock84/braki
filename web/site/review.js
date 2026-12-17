import { $, button, esc, icon, modal, close, download } from './ui.js'
import { buildMap, example, parseDiff, readFolder } from './codebase.js'
import { annotate } from './studio.js'

export function importMap(review,create){
  const dialog=modal(review?'Change graph':'Codebase map',`
    <p>${review?'Start with a Git patch. Add the repository folder at the same revision to trace potential impact through imports.':'Explore folders as sub-diagrams. Arrows point from a file to the module it imports.'}</p>
    <form id="mapForm">
      ${review?`<label>Git diff or patch<input type="file" name="patch" accept=".diff,.patch,.txt"></label>
        <label>Or paste a diff<textarea name="diff" rows="3" placeholder="diff --git a/… b/…"></textarea></label>
        <code>git -c core.quotePath=false diff --find-renames --output=review.diff main...HEAD</code>`:''}
      <label>${review?'Repository folder · optional':'Source folder'}<input name="folder" type="file" webkitdirectory multiple ${review?'':'required'}></label>
      <small>Local analysis of JS, TS, Rust and Python. Up to 400 files. Only paths, relationships, review metadata and notes are saved in this browser. No source or patch bodies.</small>
      <p class="formError" role="status"></p>
      <footer><button type="button" id="sampleMap">Try an example</button><button class="primary">Build graph</button></footer>
    </form>`)
  const form=$('#mapForm'),message=form.querySelector('.formError')
  const finish=text=>{
    if(dialog.open&&form.isConnected)create(review?'change-graph.braki':'codebase-map.braki',text)
  }
  $('#sampleMap').onclick=()=>finish(example(review))
  form.onsubmit=async e=>{
    e.preventDefault()
    const submit=form.querySelector('.primary')
    submit.disabled=true
    message.textContent='Reading locally…'
    try{
      const {folder,patch,diff}=form.elements
      let changes
      if(review){
        const file=patch.files[0]
        if((file?.size??diff.value.length)>8*1024*1024)throw Error('Choose a patch under 8 MiB.')
        changes=parseDiff(file?await file.text():diff.value)
      }
      const sources=folder.files.length?await readFolder(folder.files):new Map()
      if(sources.size&&review&&![...changes.keys()].some(p=>sources.has(p)))
        throw Error('No changed paths match this folder. Select the Git root or import just the patch.')
      finish(annotate(buildMap(sources,changes),d=>{if(review)d.scanned=sources.size}))
    }catch(err){message.textContent=err.message}
    finally{submit.disabled=false}
  }
}

const pathOf=(g,id)=>typeof g.data.paths?.[id]==='string'?g.data.paths[id]:g.byId.get(id)?.text||id
const note=(g,id)=>typeof g.data.notes?.[id]==='string'?g.data.notes[id]:''
const reviewed=(g,id)=>g.data.reviewed?.[id]===true
const stats=info=>info.binary?'Binary':'+'+Number(info.added)+'  −'+Number(info.removed)
const jumpButton=(g,id,text=pathOf(g,id))=>`<button type="button" class="jump" data-jump="${esc(id)}">${icon('right',14)}<span>${esc(text)}</span></button>`

export function guide(graph){
  const {affected}=graph.impact
  const changes=[...affected].filter(([,info])=>!info.depth)
  const potential=affected.size-changes.length
  const done=changes.filter(([id])=>reviewed(graph,id)).length
  const summary=graph.data.scanned===0?'Patch only. Include a folder to estimate potential impact.':
    'Potential impact follows resolved imports. Runtime behavior and removed dependencies can be missed.'
  const row=([id,info])=>`<button class="guideRow" data-jump="${esc(id)}">
    <span class="status ${info.status}">${reviewed(graph,id)?'✓ ':''}${info.status}</span>
    <span>${esc(pathOf(graph,id))}${note(graph,id)?`<small>${esc(note(graph,id))}</small>`:''}</span>
    <small>${info.depth?'via '+esc(pathOf(graph,info.via)):stats(info)}</small></button>`
  modal('Review guide',`<p>${done} of ${changes.length} reviewed · ${potential} potentially affected</p>
    <small>${summary}</small><h2>In the diff</h2>
    ${changes.map(row).join('')}
    ${potential?'<h2>Potentially affected</h2>'+[...affected].filter(([,info])=>info.depth).map(row).join(''):''}
    <footer><button id="saveGuide" class="border">${icon('download')} Download guide</button>
    ${button('root','fit','Overview','primary')}</footer>`,'reviewDialog')
  $('#saveGuide').onclick=()=>{
    const lines=['Change graph',summary,'']
    for(const [id,info] of affected){
      lines.push((info.depth?'Potential · via '+pathOf(graph,info.via):(reviewed(graph,id)?'[x] ':'[ ] ')+info.status+' '+stats(info))+' · '+pathOf(graph,id))
      if(info.previous)lines.push('  Previously '+info.previous)
      if(note(graph,id))lines.push('  '+note(graph,id))
    }
    download('review-guide.txt',lines.join('\n'),'text/plain')
  }
}

export function findNode(graph){
  modal('Find in diagram',`<label class="search">${icon('search')}<input id="findNode" type="search" autofocus placeholder="File, folder or block…" aria-label="Find by path or name"></label><div id="matches"></div>`)
  const field=$('#findNode')
  function filter(){
    const q=field.value.toLowerCase()
    $('#matches').innerHTML=[...graph.byId.values()].filter(n=>n.kind!=='layout'&&(pathOf(graph,n.id)+' '+n.text).toLowerCase().includes(q))
      .map(n=>jumpButton(graph,n.id)).join('')||'<p>No matches</p>'
  }
  field.oninput=filter
  field.onkeydown=e=>{if(e.key==='Enter')$('#matches button')?.click()}
  filter()
}

export function bundle(graph,model,indices){
  const panel=$('#inspector')
  panel.hidden=false
  panel.innerHTML=`<div class="heading"><h2>${indices.length} imports</h2>${close}</div>`+indices.map(i=>{
    const {from,to}=model.edges[i]
    return '<div class="relations">'+jumpButton(graph,from)+'<small>imports</small>'+jumpButton(graph,to)+'</div>'
  }).join('')
}

export function relations(graph,model,node,apply){
  const {id}=node,info=graph.impact.affected.get(id)
  const panel=$('#inspector')
  const isMap=graph.data.map
  if(isMap)panel.querySelector('.heading h2').textContent=node.kind==='group'?'Folder':'File'
  const list=(incoming,title)=>{
    const ids=model.edges.filter(e=>(incoming?e.to:e.from)===id).map(e=>incoming?e.from:e.to)
    if(!ids.length)return ''
    return `<details><summary>${title} · ${ids.length}</summary>${ids.map(other=>jumpButton(graph,other)).join('')}</details>`
  }
  const changes=[...graph.impact.affected].filter(([,v])=>!v.depth)
  const next=changes.find(([key])=>key!==id&&!reviewed(graph,key))
  const detail=!info?'':info.depth?`<small>Potential impact · ${info.depth} hop(s) via</small>${jumpButton(graph,info.via)}`:
    `<b class="status ${info.status}">${info.status} · ${stats(info)}</b>
    ${info.previous?'<small>From '+esc(String(info.previous))+'</small>':''}
    ${Array.isArray(info.hunks)?'<small>'+info.hunks.filter(Array.isArray).map(([a,b])=>'L'+Number(a)+' → L'+Number(b)).join(' · ')+'</small>':''}`
  panel.querySelector('.heading').insertAdjacentHTML('afterend',`<section class="relations">
    ${isMap?'<strong>'+esc(pathOf(graph,id))+'</strong>':''}${detail}
    ${isMap?`<textarea id="annotation" rows="${note(graph,id)?4:2}" maxlength="2000" aria-label="Review note" placeholder="Add a review note…">${esc(note(graph,id))}</textarea>
      ${info?.depth===0?`<label class="check"><input id="reviewed" type="checkbox" ${reviewed(graph,id)?'checked':''}> Reviewed</label>`:''}
      <button id="saveNote" class="wide border">Save note${info?.depth===0?' & status':''}</button>
      ${info&&next?jumpButton(graph,next[0],'Next unreviewed · '+pathOf(graph,next[0])):''}`:''}
    ${node.kind!=='group'?`<div class="traceButtons">${button('upstream','arrow',isMap?'Importers':'Upstream')}${button('downstream','arrow',isMap?'Imports':'Downstream')}</div>
    ${list(false,isMap?'Imports':'Outputs')}${list(true,isMap?'Imported by':'Inputs')}`:''}
  </section>`)
  if(isMap)$('#saveNote').onclick=()=>{
    const value=$('#annotation').value.trim(),checked=$('#reviewed')?.checked
    apply(text=>annotate(text,d=>{
      d.notes={...d.notes,[id]:value}
      if(!value)delete d.notes[id]
      if(checked!==undefined)d.reviewed={...d.reviewed,[id]:checked}
    }))
  }
}
