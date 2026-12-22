import { W, H } from '../../diagram/model.js'

// One set of studio lights for the entire drawing, including standalone SVG.
export const reflections = `
  <linearGradient id="braki-sky" x2="0" y2="1">
    <stop stop-color="#e1eaff" stop-opacity=".19"/>
    <stop offset=".08" stop-color="#bdcfff" stop-opacity=".085"/>
    <stop offset=".48" stop-color="#8daaff" stop-opacity=".012"/>
    <stop offset=".68" stop-color="#243757" stop-opacity=".04"/>
    <stop offset=".94" stop-color="#7285be" stop-opacity=".055"/>
    <stop offset="1" stop-color="#dae9ff" stop-opacity=".16"/>
  </linearGradient>
  <linearGradient id="braki-window" x2="1" y2=".2">
    <stop stop-color="#c8d9ff" stop-opacity="0"/>
    <stop offset=".12" stop-color="#deeeff" stop-opacity=".07"/>
    <stop offset=".21" stop-color="#a0beff" stop-opacity="0"/>
    <stop offset=".8" stop-color="#b1d5ff" stop-opacity="0"/>
    <stop offset=".97" stop-color="#b1d5ff" stop-opacity=".07"/>
  </linearGradient>
  <linearGradient id="braki-rim" x2="1" y2=".22">
    <stop stop-color="#f8ffff"/>
    <stop offset=".14" stop-color="#eaf6ff" stop-opacity=".2"/>
    <stop offset=".43" stop-color="#01051c" stop-opacity=".46"/>
    <stop offset=".74" stop-color="#bac6ff" stop-opacity=".08"/>
    <stop offset=".93" stop-color="#ffffff" stop-opacity=".86"/>
    <stop offset="1" stop-color="#e6fcff" stop-opacity=".13"/>
  </linearGradient>`

// The same surface follows any flowchart outline. Keep text and icons above it.
export function glassSurface(path, ink) {
  return `<g stroke-linejoin="round">
    <path d="${path}" fill="none" stroke="${ink}" stroke-width="4" opacity=".23" filter="blur(4px)"/>
    <path d="${path}" fill="var(--card)" fill-opacity=".91" stroke="${ink}" stroke-width="1.8" stroke-opacity=".9"/>
    <path d="${path}" fill="${ink}" opacity=".055"/>
    <path d="${path}" fill="url(#braki-sky)" stroke="url(#braki-rim)" stroke-width="1.15" stroke-opacity=".83"/>
    <path class="glassSurface" d="${path}" fill="url(#braki-window)"/>
  </g>`
}

// Black light excites the edge dye. Light mode replaces the same stops with white.
const spot = `<radialGradient id="braki-spot" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="1">
  <stop stop-color="#ecd0ff" stop-opacity=".82"/>
  <stop offset=".08" stop-color="#dfa0ff" stop-opacity=".78"/>
  <stop offset=".17" stop-color="#bc61ff" stop-opacity=".68"/>
  <stop offset=".30" stop-color="#9d3bff" stop-opacity=".49"/>
  <stop offset=".57" stop-color="#6a1aff" stop-opacity=".23"/>
  <stop offset="1" stop-color="#4c00ff" stop-opacity="0"/>
</radialGradient>`

export function glassLight(board, cards, screen, inside) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  let targets = [], pointer, frame
  const pool = document.createElement('div')
  pool.className = 'glassLight'
  function hide(target) {
    if (!target.active) return
    target.paint.style.display = 'none'
    target.bloom.style.display = 'none'
    target.active = false
  }
  function project() {
    frame = null
    const p = screen(pointer)
    const at = inside(p)
    pool.style.transform = `translate(${p.x}px,${p.y}px)`
    // Work in diagram coordinates. Pan and zoom never require a DOM read per node.
    for (const target of targets) {
      const {box, surface, id} = target
      const dx = at.x - box.x - box.w/2, dy = at.y - box.y - box.h/2
      // Measure proximity to the edge so wide cards illuminate at both ends.
      const gapX = Math.max(0,Math.abs(dx)-box.w/2)
      const gapY = Math.max(0,Math.abs(dy)-box.h/2)
      if (gapX > 210 || gapY > 210) {
        hide(target)
        continue
      }
      if (!target.paint) {
        const gradient = document.createElementNS(surface.namespaceURI,'radialGradient')
        gradient.id = id
        gradient.setAttribute('href','#braki-spot')
        const paint = surface.cloneNode()
        paint.setAttribute('class','glassGlint')
        paint.setAttribute('fill',`url(#${id})`)
        paint.setAttribute('stroke',`url(#${id})`)
        const bloom = surface.cloneNode()
        bloom.setAttribute('class','glassBloom')
        surface.after(gradient,bloom,paint)
        target.bloom = bloom
        target.gradient = gradient
        target.paint = paint
      }
      // The apparent light lies between the viewer and the pointer. Convert
      // from world units to the unscaled 226 × 82 face, including Studio cards.
      const sx = W/box.w, sy = H/box.h
      target.gradient.setAttribute('gradientTransform',
        `translate(${W/2+dx*sx*.76} ${H/2+dy*sy*.76}) scale(${sx} ${sy}) rotate(20) scale(103 158)`)
      const intensity = Math.max(0,1-Math.hypot(gapX,gapY)/190)**2
      target.bloom.style.opacity = intensity
      if (!target.active) {
        target.bloom.style.display = ''
        target.paint.style.display = ''
      }
      target.active = true
    }
  }
  function refresh() {
    if (pointer && !frame) frame = requestAnimationFrame(project)
  }
  function clear() {
    if (!pointer) return
    cancelAnimationFrame(frame)
    pointer = frame = null
    pool.remove()
    targets.forEach(hide)
  }
  function move(event) {
    if (reduced.matches || event.pointerType === 'touch' || event.buttons) return clear()
    if (!pointer) board.insertBefore(pool, board.querySelector('#world'))
    pointer = event
    refresh()
  }
  reduced.addEventListener('change', clear)
  board.addEventListener('pointerleave', clear)
  board.addEventListener('pointerdown', clear)
  return {
    refresh,
    mount(points) {
      clear()
      targets = []
      board.removeEventListener('pointermove', move)
      if (!points) return
      cards.insertAdjacentHTML('afterbegin', `<svg width="0" height="0" aria-hidden="true"><defs>${reflections}${spot}</defs></svg>`)
      targets = [...cards.querySelectorAll('.glassSurface')].map((surface, i) => ({
        surface, box: points[surface.closest('.card').dataset.id], id: 'braki-light-' + i
      }))
      if (targets.length) board.addEventListener('pointermove', move)
    }
  }
}
