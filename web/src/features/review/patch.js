// Normalize Git and paired unified file headers into a common representation.
// Only changes (paths, counts and ranges) may be serialized into a diagram.
export const patchLimit=8*1024*1024
export const checkPath=path=>{
  if(!path||path.length>512||/[\x00-\x1f\\]/.test(path)||path.split('/').some(p=>!p||p==='..'||p==='.')||path.split('/').length>24)
    throw Error('Unsupported path. Use plain relative paths and a folder depth of at most 24.')
  return path
}

function headers(left,right){
  let before=left.slice(4).split('\t')[0],after=right.slice(4).split('\t')[0]
  if(before==='/dev/null')before=null
  if(after==='/dev/null')after=null
  if((!before||before.startsWith('a/'))&&(!after||after.startsWith('b/'))){
    before=before?.slice(2)||null
    after=after?.slice(2)||null
  }
  return [before,after]
}

export function parseDiff(diff,capture){
  const files=new Map()
  const lines=diff.split(/\r?\n/)
  let current,sections,section,git=false,paired=false,oldLeft=0,newLeft=0
  function finish(){
    if(!current)return
    const {before,after}=current
    if(!before&&!after)throw Error('Missing file name in diff.')
    if(before)checkPath(before)
    const path=checkPath(after||before)
    if(files.has(path))throw Error('Repeated path in patch. Use a single comparison instead of a series of commits.')
    current.status=!before?'Added':!after?'Deleted':before!==after?'Renamed':'Modified'
    files.set(path,current)
    capture?.(path,{sections,git})
  }
  function begin(before,after,isGit){
    finish()
    current={before,after,added:0,removed:0,hunks:[]}
    sections=[]
    section=null
    git=isGit
    paired=false
  }
  for(let i=0;i<lines.length;i++){
    const line=lines[i]
    if(oldLeft||newLeft){
      const mark=line[0]
      if(line.startsWith('\\ ')){section.lines.push(line);continue}
      if(mark==='-'&&oldLeft){oldLeft--;current.removed++}
      else if(mark==='+'&&newLeft){newLeft--;current.added++}
      else if((mark===' '||!line)&&oldLeft&&newLeft){oldLeft--;newLeft--}
      else throw Error('Incomplete or invalid diff hunk. Include all context lines.')
      section.lines.push(line||' ')
    }else if(line.startsWith('diff --git ')){
      const match=/^diff --git a\/(.+?) b\/(.+)$/.exec(line)
      if(!match)throw Error('Use standard Git headers. For quoted paths try git -c core.quotePath=false diff.')
      begin(match[1],match[2],true)
    }else if(line.startsWith('--- ')&&lines[i+1]?.startsWith('+++ ')){
      const [before,after]=headers(line,lines[++i])
      if(git&&!paired&&!sections.length)Object.assign(current,{before,after})
      else begin(before,after,false)
      paired=true
    }else if(current){
      if(line.startsWith('@@ ')){
        const range=/^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/.exec(line)
        if(!range)throw Error('Invalid unified diff hunk header.')
        const old=+range[1],next=+range[3]
        oldLeft=+(range[2]??1)
        newLeft=+(range[4]??1)
        if(![old,next,oldLeft,newLeft].every(Number.isSafeInteger))throw Error('Invalid diff range.')
        if(current.hunks.length<30)current.hunks.push([old,next])
        section={old,next,header:line,lines:[]}
        sections.push(section)
      }else if(line.startsWith('\\ ')&&section)section.lines.push(line)
      else if(line.startsWith('new file mode '))current.before=null
      else if(line.startsWith('deleted file mode '))current.after=null
      else if(line.startsWith('rename from '))current.before=checkPath(line.slice(12))
      else if(line.startsWith('rename to '))current.after=checkPath(line.slice(10))
      else if(line.startsWith('Binary files ')||line==='GIT binary patch')current.binary=true
    }
  }
  if(oldLeft||newLeft)throw Error('Incomplete diff. Include all the lines of the final hunk.')
  finish()
  if(!files.size)throw Error('No Git changes or unified diff headers found.')
  return files
}

export async function readPatch(text){
  const normalized=text.replace(/^\uFEFF/,'').replaceAll('\r\n','\n').replace(/\n?$/,'\n')
  const bytes=new TextEncoder().encode(normalized)
  if(bytes.length>patchLimit)throw Error('Choose a patch up to 8 MiB.')
  const files=new Map()
  const changes=parseDiff(normalized,(path,file)=>files.set(path,file))
  const hash=await crypto.subtle.digest('SHA-256',bytes)
  const fingerprint=Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,'0')).join('')
  return {changes,files,fingerprint}
}

export function matchesPatch(data,patch){
  if(data.patchHash)return data.patchHash===patch.fingerprint
  // Older graphs predate fingerprints. Check all available metadata and
  // disclose that the revision itself cannot be verified.
  const paths=Object.entries(data.diff||{})
  return paths.length>0&&paths.length===patch.changes.size&&paths.every(([id,info])=>{
    const row=patch.changes.get(data.paths?.[id])
    return row&&row.status===info.status&&row.added===info.added&&row.removed===info.removed&&
      !!row.binary===!!info.binary&&(info.status!=='Renamed'||info.previous===row.before)&&
      JSON.stringify(info.hunks)===JSON.stringify(row.hunks)
  })
}

export const pageSize=300

export function diffPage(file,page=0){
  const rows=[]
  let count=0
  function add(kind,old,next,text){
    if(count>=page*pageSize&&rows.length<pageSize)rows.push({kind,old,next,text})
    count++
  }
  for(const section of file.sections){
    add('hunk','','',section.header)
    let {old,next}=section
    for(const line of section.lines){
      if(line[0]==='+')add('add','',next++,line.slice(1))
      else if(line[0]==='-')add('remove',old++,'',line.slice(1))
      else if(line[0]==='\\')add('notice','','',line)
      else add('context',old++,next++,line.slice(1))
    }
  }
  return {rows,pages:Math.max(1,Math.ceil(count/pageSize))}
}
