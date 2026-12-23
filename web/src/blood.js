import { loadRenderer } from './renderer.js'
import { toast } from './ui/ui.js'

async function loadUI() {
  const url = new URL('../.generated/blood-ui.wasm', import.meta.url)
  const response = await fetch(url)
  return loadRenderer(response)
}

// Do not start app.js or open any drafts until the UI is available.
const paint = await loadUI().catch(error => {
  const fallback = document.getElementById('startup-error')
  if (fallback) {
    document.body.replaceChildren(fallback.content.cloneNode(true))
    const retry = document.querySelector('#retry-startup')
    retry.onclick = () => location.reload()
    retry.focus()
  }
  throw error
})

export function render(name, state = {}) {
  try {
    return paint(name, state)
  } catch (error) {
    // Never substitute empty HTML or log the view's potentially private data.
    if (document.getElementById('toast')) toast('Could not update the ' + name + ' view.', 6000)
    throw error
  }
}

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
