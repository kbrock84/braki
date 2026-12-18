import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildMap, samplePatch, impactCount, impactDistance } from '../src/features/review/codebase.js'
import { readPatch, matchesPatch, diffPage, pageSize } from '../src/features/review/patch.js'
import { rowHTML } from '../src/features/review/diff.js'
import { studio } from '../src/diagram/studio.js'

test('unified diffs retain both line numbers, escapes and file boundaries',async()=>{
  const patch=await readPatch(`--- src/example.ts\t2024-01-02
+++ src/example.ts\t2024-01-03
@@ -9,3 +9,3 @@ main
 context
--- previous
+++ next
-<script>oops</script>
+fix
\\ No newline at end of file
@@ -25 +25 @@
-left
+right
--- /dev/null
+++ tests/new.js
@@ -0,0 +1 @@
+testing`)
  const {rows}=diffPage(patch.files.get('src/example.ts'))
  assert.equal(patch.files.size,2)
  assert.equal(patch.changes.get('tests/new.js').status,'Added')
  assert.deepEqual(rows[1],{kind:'context',old:9,next:9,text:'context'})
  assert.equal(rows[2].text,'-- previous')
  assert.equal(rows[3].next,10)
  assert.equal(rows[6].kind,'notice')
  assert.equal(rows.at(-1).next,25)
  assert.doesNotMatch(rowHTML(rows[4]),/<script>/)
  assert.match(rowHTML(rows[4]),/&lt;script&gt;/)
  const source=buildMap(new Map(),patch.changes)
  assert.doesNotMatch(source,/oops|previous|testing/)
  assert.ok(matchesPatch(studio(source),patch))
})

test('reopening a saved patch checks content, including changes of identical size',async()=>{
  const a=await readPatch(samplePatch)
  const data={patchHash:a.fingerprint}
  assert.ok(matchesPatch(data,await readPatch(samplePatch.replaceAll('\n','\r\n'))))
  assert.ok(!matchesPatch(data,await readPatch(samplePatch.replace('resize(area)','resize(crop)'))))
  await assert.rejects(readPatch(samplePatch.split('+expect')[0]),/Incomplete/)
  await assert.rejects(readPatch('--- ../file\n+++ ../file\n'),/Unsupported path/)
  assert.equal(impactCount(3),'Potential impact (3)')
  assert.equal(impactDistance(1),'Potential impact · 1 hop')
  assert.equal(impactDistance(2),'Potential impact · 2 hops')
})

test('binary and renamed files have metadata without invented lines, long hunks paginate',async()=>{
  const patch=await readPatch('diff --git a/icon.png b/icon.png\nBinary files a/icon.png and b/icon.png differ\n'+
    'diff --git a/old.ts b/new.ts\nrename from old.ts\nrename to new.ts\n'+
    'diff --git a/large.ts b/large.ts\n@@ -0,0 +1,'+pageSize+' @@\n'+'+x\n'.repeat(pageSize))
  assert.equal(patch.changes.get('icon.png').binary,true)
  assert.equal(patch.changes.get('new.ts').status,'Renamed')
  assert.deepEqual(diffPage(patch.files.get('new.ts')).rows,[])
  const file=patch.files.get('large.ts')
  assert.equal(diffPage(file).pages,2)
  assert.equal(diffPage(file,1).rows[0].next,pageSize)
})
