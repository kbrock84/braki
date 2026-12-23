// Keep these view IDs aligned with blood/bridge.blood. Each instance owns
// two reusable, disjoint buffers. A render may grow memory and detach views.
const parts = {
  glyph: 0, layout: 1, code: 2, palette: 3, header: 4,
  workspace: 5, shell: 6, canvas: 7, menu: 8, inspector: 9,
}

function buffer(wasm) {
  let ptr = 0, capacity = 0
  return bytes => {
    if (bytes > capacity) {
      const size = Math.max(4096, 2 ** Math.ceil(Math.log2(bytes)))
      const next = wasm.blood_alloc(size, 16) >>> 0
      if (!next) throw Error('Unable to allocate UI buffer')
      if (ptr) wasm.blood_free(ptr, capacity)
      ptr = next
      capacity = size
    }
    return { ptr, capacity }
  }
}

export async function loadRenderer(response) {
  if (!response.ok) throw Error('Editor UI request failed (HTTP ' + response.status + ')')
  // Static servers sometimes send the correct bytes as application/octet-stream.
  const type = response.headers.get('content-type')?.trim().toLowerCase()
  const { instance } = type === 'application/wasm' && WebAssembly.instantiateStreaming
    ? await WebAssembly.instantiateStreaming(response)
    : await WebAssembly.instantiate(await response.arrayBuffer())
  return createRenderer(instance)
}

export function createRenderer(instance) {
  const wasm = instance.exports
  if (!(wasm.memory instanceof WebAssembly.Memory) ||
      !['blood_alloc', 'blood_free', 'braki_ui'].every(key => typeof wasm[key] === 'function')) {
    throw Error('Incompatible editor UI module')
  }
  wasm.__wasm_call_ctors?.()
  const encoder = new TextEncoder()
  const decoder = new TextDecoder('utf-8', { fatal: true })
  const input = buffer(wasm), output = buffer(wasm)

  return (name, state = {}) => {
    if (!Object.hasOwn(parts, name)) throw Error('Unknown UI component ' + name)
    const data = encoder.encode(name === 'glyph' ? state : JSON.stringify(state))
    const src = input(Math.max(1, data.length))
    new Uint8Array(wasm.memory.buffer, src.ptr, data.length).set(data)
    let dest = output(8192)
    const paint = () => {
      const length = wasm.braki_ui(parts[name], src.ptr, data.length, dest.ptr, dest.capacity) >>> 0
      // bridge.blood reserves this value for a failed decode, never a buffer size.
      if (length === 0xffffffff) throw Error('Invalid ' + name + ' view data')
      return length
    }
    let len = paint()
    if (len > dest.capacity) {
      dest = output(len)
      len = paint()
    }
    if (len > dest.capacity) throw Error('Invalid output size for ' + name)
    return decoder.decode(new Uint8Array(wasm.memory.buffer, dest.ptr, len))
  }
}
