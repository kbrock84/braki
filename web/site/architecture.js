import { quoted, connection } from './model.js'
import { annotate, edgeKeys } from './studio.js'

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

export function architecture(report){
  if(report?.version!==1)throw Error('Choose a version 1 Braki architecture report.')
  const title=field(report.title,'title')
  const nodes={},links={},ids=new Map(),stories=[]
  const summary=field(report.summary,'summary',3000)
  const questions=list(report.questions??[],'questions',24).map(q=>field(q,'question',512))
  function node(item,inside=false){
    const key=item?.id
    if(typeof key!=='string'||!/^[a-zA-Z][\w-]{0,63}$/.test(key)||ids.has(key))throw Error('Each system and component needs a unique short ID.')
    if(ids.size>=120)throw Error('Keep the overview under 120 systems and components.')
    const id='sys'+(ids.size+1)
    ids.set(key,id)
    const name=field(item.name,'name')
    if(!roleOf(item))throw Error('Unknown architecture role for '+name+'.')
    nodes[id]={type:item.type,description:field(item.description,'description',1000),...provenance(item,name)}
    const children=list(item.components??[],'components',36)
    if(!children.length)return systemLine(id,item.type,name)
    if(inside)throw Error('Only one level of components is supported.')
    return id+' = group['+quoted(literal(name))+'] {\n'+children.map(n=>'  '+node(n,true)).join('\n')+'\n}'
  }
  const lines=['diagram['+quoted(literal(title))+'](right)',...list(report.nodes,'systems',36).map(n=>node(n))]
  if(!ids.size)throw Error('Include at least one system.')
  function endpoint(key){
    if(!ids.has(key))throw Error('A connection refers to an unknown system or component.')
    return ids.get(key)
  }
  for(const link of list(report.links,'connections',360)){
    const from=endpoint(link?.from),to=endpoint(link.to),key=from+'>'+to
    const action=field(link.action,'action')
    if(links[key])throw Error('Combine parallel architecture links for '+action+'.')
    const protocol=link.protocol?field(link.protocol,'protocol'):''
    links[key]={action,protocol,...provenance(link,action)}
    lines.push(connection(from,to,'',literal(action),link.confidence==='inferred'))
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
  const source=annotate(lines.join('\n')+'\n',d=>{
    d.architecture={summary,nodes,links,questions}
    d.stories=stories
  })
  if(new TextEncoder().encode(source).length>reportLimit)throw Error('Reduce the report to a diagram under 512 KiB.')
  return source
}
