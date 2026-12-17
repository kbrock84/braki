import { quoted } from './model.js'
import { annotate } from './studio.js'

const sourceFile=/\.(?:[cm]?[jt]sx?|rs|py)$/i
const generated=/(^|\/)(?:\.git|\.env[^/]*|\.venv|venv|__pycache__|node_modules|vendor|dist|build|coverage|target|\.next|out|\.cache)(\/|$)|\.(?:min\.js|d\.ts)$/i
const checkPath=path=>{
  if (!path || path.length>512 || /[\x00-\x1f\\]/.test(path) || path.split('/').some(p=>!p||p==='..'||p==='.') || path.split('/').length>24)
    throw Error('Unsupported path. Choose a shallower folder or a Git patch with plain relative paths.')
  return path
}

// Read only file headers, line counts and ranges. Never keep patch bodies.
export function parseDiff(diff) {
  const files=new Map()
  let current,body=false
  function finish(){
    if(!current)return
    const {before,after}=current
    if(!before&&!after)throw Error('Missing file name in diff.')
    current.status=!before?'Added':!after?'Deleted':before!==after?'Renamed':'Modified'
    files.set(checkPath(after||before),current)
  }
  for(const line of diff.split(/\r?\n/)){
    if(line.startsWith('diff --git ')){
      finish()
      const match=/^diff --git a\/(.+?) b\/(.+)$/.exec(line)
      if(!match)throw Error('Use a plain Git patch with a/ and b/ prefixes and core.quotePath=false.')
      current={before:match[1],after:match[2],added:0,removed:0,hunks:[]}
      body=false
    }else if(current){
      if(line.startsWith('@@ ')){
        body=true
        const range=/^@@ -(\d+)(?:,\d+)? \+(\d+)/.exec(line)
        if(range&&current.hunks.length<30)current.hunks.push([+range[1],+range[2]])
      }else if(body){
        if(line.startsWith('+'))current.added++
        if(line.startsWith('-'))current.removed++
      }else if(line.startsWith('new file mode '))current.before=null
      else if(line.startsWith('deleted file mode '))current.after=null
      else if(line.startsWith('rename from '))current.before=checkPath(line.slice(12))
      else if(line.startsWith('rename to '))current.after=checkPath(line.slice(10))
      else if(line.startsWith('Binary files ')||line==='GIT binary patch')current.binary=true
    }
  }
  finish()
  if(!files.size)throw Error('No Git changes found. Use git diff, including its diff --git headers.')
  return files
}

function resolve(base,relative) {
  const parts=base.split('/').filter(Boolean)
  for(const piece of relative.split('/')){
    if(piece==='..'){if(!parts.length)return null;parts.pop()}
    else if(piece&&piece!=='.')parts.push(piece)
  }
  return parts.join('/')
}

// Deliberately static. Never execute a module, package script or resolver.
function imports(path,content,find){
  const directory=path.split('/').slice(0,-1).join('/')
  if(path.endsWith('.rs')){
    const root=path.match(/^(.*?\/)?src\//)?.[0]||''
    const base=/(^|\/)(main|lib|mod)\.rs$/.test(path)?directory:path.slice(0,-3)
    for(const [,name] of content.matchAll(/^\s*(?:pub(?:\([^)]*\))?\s+)?mod\s+(\w+)\s*;/gm)){
      const p=resolve(base,name)
      find([p+'.rs',p+'/mod.rs'])
    }
    for(const [,name] of content.matchAll(/\bcrate::([\w:]+)/g)){
      const parts=name.split('::'),choices=[]
      while(parts.length){
        const p=root+parts.join('/')
        choices.push(p+'.rs',p+'/mod.rs')
        parts.pop()
      }
      find(choices)
    }
  }else if(path.endsWith('.py')){
    for(const [,dots,name] of content.matchAll(/^\s*(?:from|import)\s+(\.*)([\w.]+)/gm)){
      const base=dots?resolve(directory,'../'.repeat(dots.length-1)):''
      if(base===null)continue
      const p=resolve(base,name.replaceAll('.','/'))
      find([p+'.py',p+'/__init__.py'])
    }
  }else{
    for(const [,name] of content.matchAll(/(?:\b(?:import|from)\s*|\b(?:import|require)\s*\(\s*)["'](\.{1,2}\/[^"'?#\r\n]+)["']/g)){
      const p=resolve(directory,name)
      if(!p)continue
      const paths=[p]
      for(const ext of ['.js','.ts','.tsx','.jsx','.mjs','.cjs','.mts','.cts']){
        paths.push(p+ext,p+'/index'+ext)
        if(/\.[mc]?js$/.test(p))paths.push(p.replace(/\.[mc]?js$/,ext))
      }
      find(paths)
    }
  }
}

export async function readFolder(files){
  const entries=new Map()
  let size=0
  for(const file of files){
    const path=file.webkitRelativePath.split('/').slice(1).join('/')
    if(generated.test(path)||!sourceFile.test(path))continue
    size+=file.size
    if(entries.size>=400 || size>16*1024*1024)throw Error('Choose a smaller folder. Maps support 400 source files and 16 MiB of source.')
    entries.set(checkPath(path),file)
  }
  if(!entries.size)throw Error('No supported source files. Choose a folder containing JS, TS, Rust or Python.')
  const sources=new Map()
  for(const [path,file] of entries)sources.set(path,await file.text())
  return sources
}

export function buildMap(sources,changes=new Map()){
  const ids=new Map(),root=new Map(),paths={},diff={},edges=new Set(),aliases=new Map()
  let seq=0
  const files=new Set([...sources.keys(),...changes.keys()])
  if(files.size>450)throw Error('Map a smaller directory or use a smaller diff (450 files maximum).')
  for(const path of [...files].sort()){
    const parts=checkPath(path).split('/'),name=parts.pop()
    let folder=root
    for(const part of parts){
      if(!folder.has(part))folder.set(part,new Map())
      folder=folder.get(part)
      if(!(folder instanceof Map))throw Error('A file was replaced with a directory. Map the affected directories separately.')
    }
    const id='f'+(++seq)
    folder.set(name,id)
    ids.set(path,id)
    paths[id]=path
    if(changes.has(path)){
      const {status,added,removed,before,hunks,binary}=changes.get(path)
      if(status==='Renamed')aliases.set(before,id)
      diff[id]={status,added,removed,hunks,binary,previous:status==='Renamed'?before:undefined}
    }
  }
  const lines=['diagram['+(changes.size?'Change graph':'Codebase map')+'](right)']
  const folders=new Map()
  function walk(folder,indent,prefix=''){
    for(const [name,item] of folder){
      if(typeof item==='string')lines.push(indent+item+' = ['+quoted(name)+']')
      else {
        const key='pkg'+(++seq)
        folders.set(prefix+name+'/',key)
        lines.push(indent+key+' = group['+quoted(name)+'] {')
        walk(item,indent+'  ',prefix+name+'/')
        lines.push(indent+'}')
      }
    }
  }
  walk(root,'')
  for(const [path,content] of sources){
    const a=ids.get(path)
    imports(path,content,candidates=>{
      for(const key of candidates){
        const b=ids.get(key)||aliases.get(key)
        if(!b)continue
        if(a!==b)edges.add('{'+a+'} > {'+b+'}')
        return
      }
    })
  }
  if(edges.size>1600)throw Error('Too many dependencies. Map a smaller folder.')
  const source=annotate([...lines,...edges].join('\n'),d=>{
    d.map=true
    d.paths=paths
    if(changes.size)d.diff=diff
    // A review scoped to one package would otherwise start as one closed box.
    // Open only shared ancestors, keeping unrelated subsystems compact.
    const targets=[...(changes.size?changes.keys():files)]
    d.open=[...folders].filter(([prefix])=>targets.every(p=>p.startsWith(prefix))).map(([,id])=>id)
  })
  if(new TextEncoder().encode(source).length>524288)throw Error('Map exceeds 512 KiB. Select a smaller folder.')
  return source
}

// Follow imports backwards. Breadth first gives each potential consumer a
// shortest explanation, including in cycles with multiple changed files.
export function impact(model,data){
  const nodes=new Map(model.nodes.map(n=>[n.id,n]))
  const consumers=new Map(),affected=new Map(),counts=new Map()
  for(const {from,to} of model.edges){
    if(!consumers.has(to))consumers.set(to,[])
    consumers.get(to).push(from)
  }
  for(const [id,info] of Object.entries(data.diff||{})){
    if(nodes.has(id)&&['Modified','Added','Deleted','Renamed'].includes(info?.status))
      affected.set(id,{...info,depth:0})
  }
  for(const [id,info] of affected){
    for(const from of consumers.get(id)||[])if(!affected.has(from))
      affected.set(from,{status:'Potential',via:id,depth:info.depth+1})
    for(let group=nodes.get(id)?.group;group;group=nodes.get(group)?.group){
      if(!counts.has(group))counts.set(group,{changed:0,potential:0})
      counts.get(group)[info.depth?'potential':'changed']++
    }
  }
  return {affected,counts}
}

export function example(review){
  const sources=new Map([
    ['client/editor/page.ts',"import { publish } from '../../media/api'"],
    ['client/editor/preview.ts',"import '../../media/render/thumb'"],
    ['media/api.ts',"import './render/thumb'\nimport './store/write'"],
    ['media/render/thumb.ts',"import '../store/write'"],
    ['media/store/write.ts',''],
    ['tools/icons.ts',''],
    ['tests/thumb.test.ts',"import '../media/render/thumb'"]
  ])
  const changes=review?parseDiff('diff --git a/media/render/thumb.ts b/media/render/thumb.ts\n@@ -14 +14,2 @@\n-old\n+new\n+new\ndiff --git a/tests/thumb.test.ts b/tests/thumb.test.ts\nnew file mode 100644\n@@ -0,0 +1 @@\n+test'):undefined
  return annotate(buildMap(sources,changes),data=>{
    data.open=review?['pkg8','pkg10','pkg11']:['pkg8','pkg10']
    if(review)data.notes={f4:'Check that the preview and published photo use the same crop.'}
  })
}
