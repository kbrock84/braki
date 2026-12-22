// Only measure the chrome around the canvas. Frames use the existing world
// coordinates, so even a large diagram needs no layout reads per graph item.
export function glassHighlights() {
  const panels = document.querySelectorAll(
    'header, #sidebar, #inspector, #code, #appearance, #menu, #map, .bar, #crumbs, #problems, #toast'
  )
  const control = 'dialog, button:not(.face,.swatch), input, select, textarea, .search, .switch, .bar, [role=option], a, kbd'
  let lit = new Map()

  function paint(next) {
    for (const el of lit.keys()) {
      if (next.has(el)) continue
      el.classList.remove('glassLit')
      el.style.removeProperty('--glass-at')
    }
    for (const [el, position] of next) {
      if (!lit.has(el)) el.classList.add('glassLit')
      el.style.setProperty('--glass-at', position)
    }
    lit = next
  }

  return {
    clear: () => paint(new Map()),
    project(pointer, at, frames) {
      const next = new Map()
      function light(el, scaled = false) {
        const r = el.getBoundingClientRect()
        const x = pointer.clientX - r.left, y = pointer.clientY - r.top
        if (!r.width || !r.height || x < -180 || x > r.width+180 || y < -180 || y > r.height+180) return
        const scale = scaled ? el.offsetWidth / r.width : 1
        next.set(el, x*scale+'px '+y*scale+'px')
      }
      for (const panel of panels) light(panel)
      // Include transient controls such as the command palette and inspector.
      for (let el = pointer.target; el instanceof Element; el = el.parentElement) {
        if (el.id === 'board') break
        if (!next.has(el) && el.matches(control)) light(el, !!el.closest('#world'))
      }
      for (const {el, box} of frames) {
        const x = at.x - box.x, y = at.y - box.y
        const edge = Math.min(x, y, box.w-x, box.h-y)
        if (Math.abs(edge) < 180) next.set(el, x+'px '+y+'px')
      }
      paint(next)
    }
  }
}
