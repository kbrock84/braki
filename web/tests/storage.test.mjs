import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { add, byId, compiler, replace } from '../src/diagram/model.js'
import { draft, receiveDisk, save, serialize } from '../src/storage/storage.js'

const inspect = await compiler(await readFile(new URL('../dist/braki.wasm', import.meta.url)))
const hash = text => createHash('sha256').update(text).digest('hex')
const raw = 'a = [🧪]\r\nb = [Server]\r\nc = worker[Mailer]\r\n\r\n{a} > {b} > {c}\r\n'

test('textarea ranges use LF while disk saves preserve CRLF and exact versions', async () => {
  const f=draft('jobs.braki',raw,hash(raw),true)
  const range=byId(inspect(f.name,f.source),'c').source.range
  assert.equal(f.source.slice(...range),'worker[Mailer]')
  assert.equal(serialize(f),raw)
  const store={raw,async write(name,text,version) {
    assert.equal(version,hash(this.raw))
    this.raw=text
    return hash(text)
  }}
  f.source=replace(f.source,range,'worker[Mail]')
  f.changes++
  await save(f,store,()=>{})
  assert.equal(store.raw,raw.replace('Mailer','Mail'))
  f.source=add(f.source,inspect(f.name,f.source),null,'node').source
  f.changes++
  await save(f,store,()=>{})
  assert.equal(store.raw,raw.replace('Mailer','Mail')+'node = [Step]\r\n')
  assert.equal(f.version,hash(store.raw))
  assert.equal(f.saved,f.source)
  assert.ok(!f.source.includes('\r'))
})

test('closing the panel loads the latest disk text, line endings and version', () => {
  const f=draft('jobs.braki',raw,'v1',true)
  const old=f.source
  const update={source:'a = [Agent]\r\n',version:'v2'}
  assert.equal(receiveDisk(f,update,true),false)
  assert.equal(f.pending,update)
  assert.equal(f.version,'v1')
  assert.equal(f.source,old)
  const latest={source:'a = [Latest]\n',version:'v3'}
  receiveDisk(f,latest,true)
  assert.equal(receiveDisk(f,f.pending),true)
  assert.equal(f.pending,null)
  assert.equal(f.version,'v3')
  assert.deepEqual(f.undo,[old])
  assert.equal(serialize(f),latest.source)
  assert.equal(f.changes,f.savedChanges)
})

test('an agent reverting its edit clears the pending change', () => {
  const f=draft('jobs.braki',raw,'v1',true)
  receiveDisk(f,{source:'other',version:'v2'},true)
  receiveDisk(f,{source:null,version:'v1'},true)
  assert.equal(f.pending,null)
  assert.equal(serialize(f),raw)
})

test('a disk update cannot replace unsaved local changes', () => {
  const f=draft('jobs.braki',raw,'v1',true)
  f.source+='d = [Local]\n'
  f.changes++
  assert.equal(receiveDisk(f,{source:'agent',version:'v2'},true),false)
  assert.match(f.error,/Changed on disk/)
  assert.equal(f.pending,null)
  assert.equal(f.version,'v1')
  assert.equal(serialize(f),raw+'d = [Local]\r\n')
})
