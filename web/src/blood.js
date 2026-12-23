import { createRenderer } from './renderer.js'

const url = new URL('../.generated/blood-ui.wasm', import.meta.url)
const { instance } = await WebAssembly.instantiateStreaming(fetch(url))
export const render = createRenderer(instance)

export function reactive(initial, draw) {
  let pending = false
  function schedule() {
    if (pending) return
    pending = true
    queueMicrotask(() => { pending = false; draw(state) })
  }
  const state = new Proxy(initial, {
    set(target,key,value) {
      if (!Object.is(target[key],value)) {
        target[key] = value
        schedule()
      }
      return true
    }
  })
  schedule()
  return state
}
