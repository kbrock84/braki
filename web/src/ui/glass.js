// Only measure the chrome around the canvas. Frames use the existing world
// coordinates, so even a large diagram needs no layout reads per graph item.
export function glassHighlights(refresh) {
  const panels = document.querySelectorAll(
    'header, #sidebar, #inspector, #code, [popover], #menu, #map, .topleft, #zoom, #toolbox, #trail, #empty, #problems, #toast'
  )
  const dialogs = document.getElementsByTagName('dialog')
  const control = 'button:not(.swatch), input, select, textarea, .search, .switch, .bar, [role=option], a, kbd, #brand, .wordmark, #workspace, #explore, #crumbs'
  let lit = new Map()

  // A discovered project can have hundreds of rows in a short scroll area.
  // Track visible controls when the sidebar changes, outside the pointer loop.
  const sidebar = document.querySelector('#sidebar')
  const visible = new Set()
  const visibility = new IntersectionObserver(entries => {
    for (const {target, isIntersecting} of entries) {
      if (isIntersecting) visible.add(target)
      else visible.delete(target)
    }
    refresh()
  }, {root: sidebar})
  function observeSidebar() {
    visibility.disconnect()
    visible.clear()
    for (const el of sidebar.querySelectorAll(control)) visibility.observe(el)
  }
  new MutationObserver(observeSidebar).observe(sidebar, {childList:true, subtree:true})
  observeSidebar()

  // Reuse the last measured bounds between frames. The pointer can move
  // a highlight without reading layout or scanning the rest of the menu.
  function place(el, bounds, pointer) {
    const {left, top, scale} = bounds
    const x = (pointer.clientX-left)*scale, y = (pointer.clientY-top)*scale
    if (bounds.x === x && bounds.y === y) return
    bounds.x = x
    bounds.y = y
    el.style.setProperty('--glass-at', x+'px '+y+'px')
  }
  function paint(next, pointer) {
    for (const el of lit.keys()) {
      if (next.has(el)) continue
      el.classList.remove('glassLit')
      el.style.removeProperty('--glass-at')
    }
    for (const [el, bounds] of next) {
      if (!lit.has(el)) el.classList.add('glassLit')
      if (bounds.frame) el.style.setProperty('--glass-at', bounds.frame)
      else place(el, bounds, pointer)
    }
    lit = next
  }

  return {
    clear: () => paint(new Map()),
    track(pointer) {
      for (const [el, bounds] of lit) if (!bounds.frame) place(el, bounds, pointer)
    },
    project(pointer, at, frames) {
      const next = new Map()
      function light(el, radius, scaled = false) {
        const r = el.getBoundingClientRect()
        const x = pointer.clientX - r.left, y = pointer.clientY - r.top
        if (!r.width || !r.height || x < -radius || x > r.width+radius || y < -radius || y > r.height+radius) return
        // SVG highlights use the wordmark's viewBox coordinates at every header size.
        const width = el.viewBox?.baseVal.width ?? (scaled ? el.offsetWidth : r.width)
        const scale = width / r.width
        const bounds = lit.get(el) ?? {}
        bounds.left = r.left
        bounds.top = r.top
        bounds.scale = scale
        next.set(el, bounds)
        return true
      }
      // Light adjacent edges before the pointer enters a button. Only inspect
      // controls inside nearby panels, never walk the diagram's node buttons.
      function illuminate(panel) {
        if (!light(panel, 180)) return
        const controls = panel === sidebar ? visible : panel.querySelectorAll(control)
        for (const el of controls) {
          if (!next.has(el)) light(el, el.matches('button, input, select, textarea, a, kbd') ? 110 : 180)
        }
      }
      for (const panel of panels) {
        if (!at && panel.closest('#board') && !panel.contains(pointer.target)) continue
        illuminate(panel)
      }
      for (const dialog of dialogs) if (dialog.open) illuminate(dialog)
      const button = pointer.target.closest?.('#world button:not(.face,.port)')
      if (button) light(button, 110, true)
      for (const {el, box} of frames) {
        const x = at.x - box.x, y = at.y - box.y
        const edge = Math.min(x, y, box.w-x, box.h-y)
        if (Math.abs(edge) < 180) next.set(el, {frame:x+'px '+y+'px'})
      }
      paint(next, pointer)
    }
  }
}
