import { $, esc, modal, icon, button, close } from '../../ui/ui.js'
import { sprite } from '../../canvas/art/art.js'
import { roleOf, reportLimit, sourceNames } from './architecture.js'

export function codebaseDialog(open){
  const dialog=modal('Codebase map',`
    <section class="investigate">
      <h2>${icon('flow')} Investigate the architecture</h2>
      <p>Trace real calls from entry points to storage and external systems. Open a service to explore its components, or select a connection to see the evidence.</p>
      <div class="archCommand"><code>braki architecture . --agent gpt</code><button type="button" id="copyCommand" title="Copy command">${icon('copy',16)}</button></div>
      <p>Run in your repository. Add <code>--context systems.md</code> for ownership, deployments or integrations that live outside the code. Preview with <code>--plan</code>.</p>
      <small>The read-only agent may send files and notes to its provider. Braki opens the report in a new local draft.</small>
      <div class="archActions">
        <button id="exampleArchitecture" class="primary">${icon('flow')} Explore Braki</button>
        <button id="chooseReport" class="border">${icon('folder')} Import report</button>
        <input hidden type="file" accept=".json,application/json" id="reportFile">
      </div>
    </section>
    <details class="archPrompt"><summary>Use another agent</summary>
      <p>Give this prompt to an agent with read access to the repository. Save its JSON response and choose <b>Import report</b>.</p>
      <button id="copyPrompt" class="border">${icon('copy')} Copy investigation prompt</button>
      <a href="architecture-prompt.txt" download>Download prompt</a>
    </details>
    <p id="reportError" class="formError" role="alert"></p>
    <div class="archAlternative"><div><b>Explore files and imports</b><small>Scan a local folder without an agent.</small></div>${button('folders','folder','Browse files','border')}</div>`,'architectureDialog')
  const error=$('#reportError'),picker=$('#reportFile')
  async function task(work){
    error.textContent=''
    try{await work()}catch(e){error.textContent=e.message}
  }
  async function resource(name){
    const response=await fetch(name)
    if(!response.ok)throw Error('Could not load '+name+'.')
    return response.text()
  }
  $('#copyCommand').onclick=()=>task(async()=>{
    await navigator.clipboard.writeText($('.archCommand code').textContent)
    $('#copyCommand').textContent='Copied'
  })
  $('#copyPrompt').onclick=()=>task(async()=>{
    await navigator.clipboard.writeText(await resource('architecture-prompt.txt'))
    $('#copyPrompt').textContent='Prompt copied'
  })
  $('#exampleArchitecture').onclick=()=>task(async()=>{
    const report=JSON.parse(await resource('braki-architecture.json'))
    if(dialog.open&&error.isConnected)open(report)
  })
  $('#chooseReport').onclick=()=>picker.click()
  picker.onchange=()=>task(async()=>{
    const file=picker.files[0]
    if(!file)return
    picker.value=''
    if(file.size>reportLimit)throw Error('Choose a report under 512 KiB.')
    const report=JSON.parse(await file.text())
    if(dialog.open&&error.isConnected)open(report)
  })
}

export function connections(graph,model,indices,select){
  const panel=$('#inspector')
  panel.hidden=false
  panel.innerHTML=`<div class="heading"><h2>${indices.length} connections</h2>${close}</div>`+indices.map(i=>{
    const {from,to,label,outcome}=model.edges[i]
    return `<button class="systemRow" data-connection="${i}"><span><b>${esc([outcome,label].filter(Boolean).join(' · ')||'Connection')}</b>
      <small>${esc(graph.byId.get(from)?.text)} → ${esc(graph.byId.get(to)?.text)}</small></span>${icon('right',16)}</button>`
  }).join('')
  for(const b of panel.querySelectorAll('[data-connection]'))b.onclick=()=>select(+b.dataset.connection)
}

export function evidence(info){
  if(!info||!Object.hasOwn(sourceNames,info.confidence))return
  const refs=Array.isArray(info.evidence)?info.evidence:[]
  const role=roleOf(info)
  const box=`<section class="evidence">
    <b>${esc(role?.[0]||info.protocol||'Connection')}</b>
    ${info.description?`<p>${esc(info.description)}</p>`:''}
    <small>${sourceNames[info.confidence]}</small>
    ${refs.map(ref=>`<code>${esc(ref)}</code>`).join('')}
  </section>`
  $('#inspector .heading').insertAdjacentHTML('afterend',box)
}

export function summary(graph,show){
  const {architecture,stories}=graph.data
  const systems=[...graph.byId.values()].filter(n=>!n.group&&roleOf(architecture.nodes?.[n.id]))
    .sort((a,b)=>a.source.range[0]-b.source.range[0])
  const questions=Array.isArray(architecture.questions)?architecture.questions:[]
  const dialog=modal('Architecture overview',`
    <p>${esc(architecture.summary)}</p>
    ${stories.length?`<h2>Follow a flow</h2><div class="archActions">${stories.map((s,i)=>
      `<button class="border" data-story="${i}"><i style="background:${s.color}"></i>${esc(s.name)}</button>`).join('')}</div>`:''}
    <h2>Systems</h2>
    ${systems.map(n=>{
      const info=architecture.nodes[n.id],role=roleOf(info)
      return `<button class="systemRow" data-jump="${esc(n.id)}">${sprite(role[1],23)}
        <span><b>${esc(n.text)}</b> · ${role[0]}<small>${esc(info.description)}</small></span>${icon('right',16)}</button>`
    }).join('')}
    ${questions.length?`<h2>Open questions</h2><ul>${questions.map(q=>`<li>${esc(q)}</li>`).join('')}</ul>`:''}
    <small>Dashed connections are inferred. Select a card or connection to check its sources.</small>`,'architectureDialog')
  for(const b of dialog.querySelectorAll('[data-story]'))b.onclick=()=>{
    dialog.close()
    show(stories[+b.dataset.story].name)
  }
}
