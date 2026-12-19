import { quoted, connection } from '../../diagram/model.js'
import { annotate, edgeKeys, studio } from '../../diagram/studio.js'

// Only drawing primitives can cross the boundary from an investigation to a diagram.
export const roles={
  client:['Client','app','#9274e0'], cli:['CLI','terminal','#9274e0'],
  gateway:['Gateway','gateway','#0ca39d'], api:['API','api','#0ca39d'],
  service:['Service','service','#0ca39d'], worker:['Worker','worker','#da8d34'],
  queue:['Queue','queue','#da8d34'], database:['Data store','db','#548fea'],
  external:['External system','cloud','#b87848'], runtime:['Runtime','container','#548fea'],
  module:['Module','code','#798ba7']
}
export const roleOf=info=>typeof info?.type==='string'&&Object.hasOwn(roles,info.type)?roles[info.type]:null
export const sourceNames={observed:'Repository evidence',context:'Supplied context',inferred:'Inferred',manual:'Your design'}
export const reportLimit=512*1024
// Escape Braki interpolation in agent text, including text with a literal backslash.
const literal=value=>value.replaceAll('${','\\${')

export function systemLine(id,type,name){
  if(!Object.hasOwn(roles,type))throw Error('Choose a known architecture role.')
  return id+' = '+roles[type][1]+'['+quoted(literal(name))+']'
}
function field(value,name,max=128){
  if(typeof value!=='string'||!value.trim()||value.length>max)throw Error('Expected '+name+' (1–'+max+' characters).')
  return value.replace(/\s+/g,' ').trim()
}
function list(items,name,max){
  if(!Array.isArray(items)||items.length>max)throw Error('Expected a list of up to '+max+' '+name+'.')
  return items
}
function provenance(item,name){
  const confidence=item.confidence
  if(!['observed','context','inferred'].includes(confidence))throw Error('Missing or unknown confidence for '+name+'.')
  const evidence=list(item.evidence??[],'references',24).map(e=>field(e,'reference',512))
  if(confidence!=='inferred'&&!evidence.length)throw Error('Include evidence for '+name+' or mark it inferred.')
  return {confidence,evidence}
}

// A journey entirely inside a collapsed system would have no visible links.
export function flowScope(model,story){
  if(!story?.edges.length)return null
  const keys=new Set(story.edges),parents=new Map(model.nodes.map(n=>[n.id,n.group]))
  const groups=new Set()
  edgeKeys(model).forEach((key,i)=>{
    if(!keys.has(key))return
    groups.add(parents.get(model.edges[i].from))
    groups.add(parents.get(model.edges[i].to))
  })
  return groups.size===1?[...groups][0]??null:null
}

// Keep report IDs stable across investigations. Older reports can contain
// hyphens or generated ordinals, neither of which makes a good Braki name.
const ordinal=id=>/^(?:sys(?:tem)?|node|component|n)_?\d+$/i.test(id)
const portable=id=>/^[a-zA-Z]\w*$/.test(id)&&!ordinal(id)&&!Object.hasOwn(Object.prototype,id)&&id!=='prototype'

function allocate(items,keep=portable){
  // Reserve real names first so an earlier fallback cannot steal one.
  const used=new Set(items.map(n=>n.id).filter(keep))
  const names=new Map()
  for(const {id,name,type} of items){
    if(keep(id)){names.set(id,id);continue}
    const clean=id.replaceAll('-','_')
    const slug=name.normalize('NFKD').replace(/[\u0300-\u036f]/g,'')
      .replace(/([a-z\d])([A-Z])/g,'$1_$2').toLowerCase().replace(/[^a-z0-9]+/g,'_').replace(/^[\d_]+|_+$/g,'')
    const base=portable(clean)?clean:portable(slug)?slug:type+'_block'
    let key=base
    for(let i=2;used.has(key);i++)key=base+'_'+i
    used.add(key)
    names.set(id,key)
  }
  return names
}

// Older architecture reports were numbered by traversal order. Use parser
// ranges so a label, comment or text variable containing "sys2" stays intact.
export const legacyName=id=>/^sys\d+$/.test(id)
export function nameSystems(text,model){
  if(!model.valid||model.hasSteps||!model.nodeNames||!studio(text).architecture)
    throw Error('Choose a valid architecture diagram with no executable steps.')
  const names=allocate(model.nodes.map(n=>({id:n.id,name:n.text,type:n.kind})),id=>!legacyName(id))
  const id=key=>names.get(key)??key
  const edge=key=>key.replace(/^[^>]+|(?<=>)[^:]+/g,id)
  const view=key=>{
    let list
    try{list=JSON.parse(key)}catch{return key}
    return Array.isArray(list)&&list.length?JSON.stringify([id(list[0]),...list.slice(1).map(id).sort()]):key
  }
  function rekey(obj,key,values=v=>v){
    if(!obj||typeof obj!=='object'||Array.isArray(obj))return obj
    return Object.fromEntries(Object.entries(obj).map(([k,v])=>[key(k),values(v)]))
  }
  let out='',last=0
  for(const [a,b] of model.nodeNames){
    out+=text.slice(last,a)+id(text.slice(a,b))
    last=b
  }
  out+=text.slice(last)
  out=out.replace(/^(\/\/ @position )(\w+)(?= )/gm,(_,prefix,name)=>prefix+id(name))
  return annotate(out,d=>{
    d.architecture.nodes=rekey(d.architecture.nodes,id)
    if(d.architecture.links)d.architecture.links=rekey(d.architecture.links,edge)
    d.open=d.open.map(id)
    if(d.layoutOptions)d.layoutOptions=rekey(d.layoutOptions,view)
    if(d.nested)d.nested=rekey(d.nested,view,ids=>ids.map(id))
    if(d.layouts)d.layouts=rekey(d.layouts,view,entries=>rekey(entries,id))
    d.wires=rekey(d.wires,edge)
    for(const key of ['docks','bends'])if(d[key])d[key]=rekey(d[key],view,entries=>rekey(entries,edge))
    for(const story of d.stories)story.edges=story.edges.map(edge)
  })
}

export function architecture(report){
  if(report?.version!==1)throw Error('Choose a version 1 Braki architecture report.')
  const title=field(report.title,'title')
  const nodes={},links={},items=new Map(),stories=[]
  const summary=field(report.summary,'summary',3000)
  const questions=list(report.questions??[],'questions',24).map(q=>field(q,'question',512))
  function collect(item,owners=[]){
    const key=item?.id
    if(typeof key!=='string'||!/^[a-zA-Z][\w-]{0,63}$/.test(key)||items.has(key))throw Error('Each system and component needs a unique short ID.')
    if(items.size>=120)throw Error('Keep the overview under 120 systems and components.')
    if(owners.length>8)throw Error('Use at most eight levels of components.')
    const name=field(item.name,'name')
    if(!roleOf(item))throw Error('Unknown architecture role for '+name+'.')
    const info={type:item.type,description:field(item.description,'description',1000),...provenance(item,name)}
    const node={id:key,name,type:item.type,owners,arrows:[],info}
    items.set(key,node)
    node.children=list(item.components??[],'components',36).map(n=>collect(n,[...owners,node]))
    return node
  }
  const systems=list(report.nodes,'systems',36).map(n=>collect(n))
  if(!items.size)throw Error('Include at least one system.')
  const ids=allocate([...items.values()])
  const arrows=[]
  function render(n,indent=''){
    const id=ids.get(n.id)
    nodes[id]=n.info
    if(!n.children.length)return indent+systemLine(id,n.type,n.name)
    const contents=n.children.map(child=>render(child,indent+'  '))
    if(n.arrows.length)contents.push('',...n.arrows.map(line=>indent+'  '+line))
    return [indent+id+' = group['+quoted(literal(n.name))+'] {',...contents,indent+'}'].join('\n')
  }
  function endpoint(key){
    if(!ids.has(key))throw Error('A connection refers to an unknown system or component.')
    return ids.get(key)
  }
  for(const link of list(report.links,'connections',360)){
    const from=endpoint(link?.from),to=endpoint(link.to),key=from+'>'+to
    const action=field(link.action,'action')
    if(links[key])throw Error('Combine parallel architecture links for '+action+'.')
    const protocol=link.protocol?field(link.protocol,'protocol'):''
    links[key]={protocol,...provenance(link,action)}
    // Keep calls with their closest shared group. Only cross-system
    // connections need to be read at the bottom of the document.
    const a=items.get(link.from).owners,b=items.get(link.to).owners
    let local=arrows
    for(let i=0;i<a.length&&a[i]===b[i];i++)local=a[i].arrows
    local.push(connection(from,to,'',literal(action),link.confidence==='inferred'))
  }
  const colors=['#318fe0','#14b29e','#e29534','#9474dc']
  for(const flow of list(report.flows??[],'flows',20)){
    const name=field(flow?.name,'flow name')
    const steps=list(flow.steps,'steps',120).map(endpoint)
    if(steps.length<2||stories.some(s=>s.name===name))throw Error('Give each flow a distinct name and at least two steps.')
    const edges=steps.slice(1).map((id,i)=>{
      const key=steps[i]+'>'+id
      if(!links[key])throw Error('Missing connection in '+name+' at step '+(i+1)+'.')
      return key
    })
    stories.push({name,color:colors[stories.length%colors.length],edges})
  }
  const lines=['diagram['+quoted(literal(title))+'](right)',...systems.map(n=>render(n))]
  if(arrows.length)lines.push(arrows.join('\n'))
  const source=annotate(lines.join('\n\n')+'\n',d=>{
    d.architecture={summary,nodes,links,questions}
    d.stories=stories
  })
  if(new TextEncoder().encode(source).length>reportLimit)throw Error('Reduce the report to a diagram under 512 KiB.')
  return source
}
