import { $, esc, icon, modal } from '../../ui/ui.js'
import { diffPage, matchesPatch, patchLimit, readPatch } from './patch.js'

// Draft objects live only in this tab. Never add source text to a draft,
// undo history, the graph's JSON metadata, or an exported guide.
const attachments=new WeakMap()
export function attachPatch(draft,patch){
  if(patch)attachments.set(draft,patch)
}

export const patchFields=`<label>Git or unified diff<input type="file" name="patch" accept=".diff,.patch,.txt"></label>
  <label>Or paste a patch<textarea name="diff" rows="3" spellcheck="false" placeholder="diff --git a/… b/…"></textarea></label>`

export async function formPatch(form){
  const file=form.elements.patch.files[0]
  if(file?.size>patchLimit)throw Error('Choose a patch up to 8 MiB.')
  return readPatch(file?await file.text():form.elements.diff.value)
}

export const diffButton=id=>`<button class="openDiff border" type="button" data-diff="${esc(id)}">${icon('code',15)}Open diff</button>`

function attachDialog(graph,draft,id){
  const dialog=modal('Open original diff',`<p>The diagram saves a summary. Select the original patch to see changed lines again in this tab.</p>
    <form id="reattach">${patchFields}
      ${graph.data.patchHash?'':'<small>This graph predates patch fingerprints. Check the revision yourself. Only file names, status, counts and ranges can be matched.</small>'}
      <p class="formError" role="alert"></p><footer><button class="primary">Open diff</button></footer></form>`)
  const form=$('#reattach')
  form.onsubmit=async event=>{
    event.preventDefault()
    try{
      const patch=await formPatch(form)
      if(!dialog.open||!form.isConnected)return
      if(!matchesPatch(graph.data,patch))throw Error('This patch does not match the saved change graph. Choose the original comparison or build a new graph.')
      attachPatch(draft,patch)
      openDiff(graph,draft,id)
    }catch(error){form.querySelector('.formError').textContent=error.message}
  }
}

export function rowHTML({kind,old,next,text}){
  const mark=kind==='add'?'+':kind==='remove'?'−':''
  return `<div class="diffLine ${kind}"><span>${old}</span><span>${next}</span><b>${mark}</b><code>${esc(text)}</code></div>`
}

export function openDiff(graph,draft,id){
  const data=graph.data,patch=attachments.get(draft)
  const ids=[...graph.impact.affected].filter(([,info])=>!info.depth).map(([key])=>key)
  if(!ids.includes(id))return
  if(!patch||!matchesPatch(data,patch))return attachDialog(graph,draft,id)
  const path=data.paths[id],file=patch.files.get(path)
  if(!file)return attachDialog(graph,draft,id)
  const index=ids.indexOf(id),info=patch.changes.get(path),note=data.notes?.[id]
  const dialog=modal('File diff',`
    <div class="diffBar">
      <select id="diffFile" aria-label="Changed file">${ids.map(key=>`<option value="${esc(key)}" ${key===id?'selected':''}>${esc(data.paths[key])}</option>`).join('')}</select>
      <button title="Previous file" aria-label="Previous file" id="prevFile" ${index===0?'disabled':''}>${icon('right',16)}</button>
      <small>${index+1} / ${ids.length}</small>
      <button title="Next file" aria-label="Next file" id="nextFile" ${index===ids.length-1?'disabled':''}>${icon('right',16)}</button>
    </div>
    <div class="diffInfo">
      <span class="status ${info.status}">${info.status}</span>
      ${info.binary?'Binary':`<b class="plus">+${info.added}</b><b class="minus">−${info.removed}</b>`}
      <small>${file.git?'Git':'Unified diff'}</small>
      <label class="check"><input id="wrapDiff" type="checkbox"> Wrap lines</label>
    </div>
    ${info.status==='Renamed'?'<small>Previously '+esc(info.before)+'</small>':''}
    ${note?'<div class="diffNote">'+esc(note)+'</div>':''}
    <div id="diffBody" tabindex="0" role="region" aria-label="Changed lines"></div>
    <footer><button type="button" data-action="guide">Review guide</button>
      <div id="diffPager" hidden><button id="prevPage">Previous</button><small></small><button id="nextPage">Next</button></div>
      <button type="button" class="border" data-jump="${esc(id)}">Show in graph ${icon('right',15)}</button></footer>`,'diffDialog')
  const body=$('#diffBody'),pager=$('#diffPager')
  const show=page=>{
    const {rows,pages}=diffPage(file,page)
    const empty=info.binary?'Binary change. No text to compare.':
      info.status==='Renamed'?'Renamed without text changes.':'No text changes in this patch.'
    body.innerHTML=rows.length?'<div class="diffLines">'+rows.map(rowHTML).join('')+'</div>':'<p>'+empty+'</p>'
    body.scrollTop=body.scrollLeft=0
    pager.hidden=pages<2
    pager.querySelector('small').textContent=(page+1)+' / '+pages
    $('#prevPage').disabled=page===0
    $('#nextPage').disabled=page+1>=pages
    $('#prevPage').onclick=()=>show(page-1)
    $('#nextPage').onclick=()=>show(page+1)
  }
  show(0)
  $('#wrapDiff').onchange=e=>body.classList.toggle('wrap',e.target.checked)
  $('#diffFile').onchange=e=>openDiff(graph,draft,e.target.value)
  $('#prevFile').onclick=()=>openDiff(graph,draft,ids[index-1])
  $('#nextFile').onclick=()=>openDiff(graph,draft,ids[index+1])
  dialog.addEventListener('close',()=>{if(!dialog.open&&body.isConnected)body.replaceChildren()},{once:true})
}
