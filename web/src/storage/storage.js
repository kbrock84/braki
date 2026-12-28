import { editSource } from '../diagram/history.ts'

// Textareas expose only LF offsets. Keep the parser, selections, undo and
// canvas edits in that coordinate space, and convert at the file boundary.
function loadText(file,raw,version) {
  file.eol=raw.match(/\r\n?|\n/)?.[0]||'\n'
  const source=raw.replace(/\r\n?/g,'\n')
  if (file.source === undefined) file.source=source
  else editSource(file,source)
  file.saved=source
  file.version=version
}
export function draft(name,source,version=null,disk=false) {
  const file={name,disk,undo:[],redo:[],error:'',pending:null,changes:0,savedChanges:0}
  loadText(file,source,version)
  return file
}
export const serialize = (file,text=file.source) => file.eol==='\n'?text:text.replaceAll('\n',file.eol)

// A panel holds offsets into the old text. Never use them on a new version.
export function receiveDisk(file,row,editing=false) {
  if (file.writing) return false
  file.pending=null
  if (file.version===row.version) return false
  if (file.changes!==file.savedChanges) {
    file.error='Changed on disk. Keep a copy of your edits before reloading.'
    return false
  }
  if (editing) {
    file.pending=row
    return false
  }
  file.error=''
  loadText(file,row.source,row.version)
  return true
}

export const fileName = text => (text.toLowerCase().replace(/\.braki$/,'').replace(/[^a-z0-9_-]+/g,'-')
  .replace(/^-+|-+$/g,'').slice(0,100) || 'diagram') + '.braki'
export const directory = name => name.slice(0, name.lastIndexOf('/') + 1)

export function unique(name, files) {
  let result = name
  for (let i=2; files.some(f=>f.name.toLowerCase()===result.toLowerCase()); i++) result=name.replace(/\.braki$/, `-${i}.braki`)
  return result
}

// Links select bundled examples only. A visitor may already have edited
// the seeded draft. Keep that copy and save the new one only if changed.
export function linkedExample(hash,samples,files) {
  const match=/^#example=([a-z0-9-]+)$/.exec(hash)
  if (!match) return
  const name=match[1]+'.braki'
  if (!Object.hasOwn(samples,name)) return
  const source=samples[name]
  const existing=files.find(f=>!f.disk && f.source===source)
  if (existing) return existing
  const example=draft(unique(name,files),source)
  files.unshift(example)
  return example
}

export async function openDrafts(samples) {
  return new Promise((resolve,reject)=>{
    const request = indexedDB.open('braki',1)
    request.onupgradeneeded = () => {
      const store = request.result.createObjectStore('diagrams',{keyPath:'name'})
      for (const [name,source] of Object.entries(samples)) store.add({name,source,version:1})
    }
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      const db = request.result
      const list = db.transaction('diagrams').objectStore('diagrams').getAll()
      list.onerror = () => reject(list.error)
      list.onsuccess = () => resolve({
        files:list.result.map(f=>draft(f.name,f.source,f.version)),
        write(name,source,version) {
          return new Promise((done,fail)=>{
            const tx = db.transaction('diagrams','readwrite')
            const store = tx.objectStore('diagrams')
            const read = store.get(name)
            const next = (version||0)+1
            read.onsuccess = () => {
              if ((read.result?.version ?? null)!==version) return tx.abort()
              if (source===null) store.delete(name)
              else store.put({name,source,version:next})
            }
            tx.oncomplete = () => done(next)
            tx.onabort = () => fail(new Error(tx.error?.message || 'Changed in another tab. Save a copy to keep both versions.'))
          })
        }
      })
    }
  })
}

export function bridge(link) {
  const match = /^(?:https?:\/\/[^#]+#connect=)?(\d{1,5})\.([a-f0-9]{64})$/.exec(link.trim())
  if (!match || Number(match[1])>65535) throw Error('Paste the complete private link printed in the terminal.')
  async function post(path,body) {
    let result
    try {
      result=await fetch(`http://127.0.0.1:${match[1]}/${path}`, {
        method:'POST', redirect:'error', credentials:'omit', signal:AbortSignal.timeout(8000),
        headers:{'X-Braki-Key':match[2],'Content-Type':'application/json'}, body:JSON.stringify(body)
      })
    } catch {
      throw Error('CLI unreachable. Check the terminal and local network permission.')
    }
    if (result.status===403) throw Error('Link expired. Connect with the latest link.')
    const data=await result.json()
    if (!result.ok) throw Error(data.error||'Check that the file is smaller than 512 KiB.')
    return data
  }
  return {
    architecture:()=>post('architecture',{}),
    patch:async ()=>(await post('diff',{})).patch,
    list: (files,refresh=false) => post('files',{refresh,known:Object.fromEntries(files.map(f=>[f.name,f.version]))}),
    write: async (name,source,version) => (await post('save',{name,source,version})).version,
    run: (name,version) => post('run',{name,version})
  }
}

// Keep writes in order even when switching diagrams mid-save.
export function save(file, store, status) {
  if (file.writing) return file.writing
  file.writing = (async()=>{
    while (file.savedChanges!==file.changes && !file.error) {
      const {changes,name,source,version}=file
      try {
        file.version=await store.write(name,serialize(file,source),version)
        file.saved=source
        file.savedChanges=changes
      } catch (error) {
        file.error=error.message
      }
    }
  })().finally(()=>{file.writing=null; status()})
  return file.writing
}
