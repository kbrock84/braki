// Build the standalone, capability-free image module for the local Worker.
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

process.chdir(fileURLToPath(new URL('../', import.meta.url)))
mkdirSync('target/preview', { recursive: true })
await import('../blood/assets.mjs')
execFileSync('blood', [
  'build', 'braki_preview', '--target', 'wasm32-unknown-unknown', '--emit', 'cdylib',
  '-o', '../target/preview/unbounded.wasm',
], { cwd: 'blood', stdio: 'inherit' })

// Blood 0.0.19 emits a defined memory without exposing wasm-ld's --max-memory.
// Add the maximum to the memory declaration only. Refuse other memory formats
// or imported capabilities instead of shipping a Worker without the limit.
function bounded(bytes) {
  const mod = new WebAssembly.Module(bytes)
  if (WebAssembly.Module.imports(mod).length) throw Error('Unexpected preview imports')
  let offset = 8 // magic and version
  function size() {
    let length = 0, shift = 0
    for (;;) {
      const b = bytes[offset++]
      length += (b & 127) * 2 ** shift
      if (!(b & 128)) return length
      shift += 7
    }
  }
  while (offset < bytes.length) {
    const start = offset
    const id = bytes[offset++]
    const length = size()
    if (id !== 5) {
      offset += length
      continue
    }
    const end = offset + length
    if (size() !== 1 || size() !== 0) break // one non-shared memory, no maximum
    const minimum = offset
    if (size() > 1024 || offset !== end || length > 6) break
    // 1 memory, maximum flag, original minimum, 1,024 pages (64 MiB) in LEB128.
    return Buffer.concat([
      bytes.subarray(0, start), Buffer.from([5, 4 + end - minimum, 1, 1]),
      bytes.subarray(minimum, end), Buffer.from([0x80, 0x08]), bytes.subarray(end),
    ])
  }
  throw Error('Unexpected preview memory declaration')
}
const wasm = bounded(readFileSync('target/preview/unbounded.wasm'))
if (!WebAssembly.validate(wasm)) throw Error('Invalid preview module')
writeFileSync('target/preview/braki.wasm', wasm)
