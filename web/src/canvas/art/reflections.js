import { W, H } from '../../diagram/model.js'
import { glassHighlights } from '../../ui/glass.js'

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
  </linearGradient>
  <pattern id="braki-scan" width="3" height="3" patternUnits="userSpaceOnUse">
    <rect width="3" height="1" fill="var(--ink)" opacity=".12"/>
  </pattern>
  <radialGradient id="braki-tube" r=".68">
    <stop offset=".45" stop-opacity="0"/>
    <stop offset="1" stop-opacity=".5"/>
  </radialGradient>`

// The same surface follows any flowchart outline. Keep text and icons above it.
export function glassSurface(path, ink, { note = false } = {}) {
  // Give notes the same single 6% tint as a group. Keep the shine on the rim.
  return `<g stroke-linejoin="round">
    <path d="${path}" fill="none" stroke="${ink}" stroke-width="4" opacity="var(--glassEdge)" filter="blur(4px)"/>
    <path d="${path}" fill="${note ? ink : 'var(--card)'}" fill-opacity="${note ? '.06' : 'var(--glassBody)'}" stroke="${ink}" stroke-width="1.8" stroke-opacity=".9"/>
    ${note ? '' : `<path d="${path}" fill="${ink}" opacity="var(--glassDye)"/>`}
    <path d="${path}" fill="${note ? 'none' : 'url(#braki-sky)'}" fill-opacity="var(--glassSky)" stroke="url(#braki-rim)" stroke-width="1.15" stroke-opacity="var(--glassRim)"/>
    <path class="glassSurface" d="${path}" fill="url(#braki-window)" fill-opacity="${note ? '.18' : 'var(--glassWindow)'}"/>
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
  const highlights = glassHighlights(queueProjection)
  let targets = [], frames = [], pointer, frame, position, power = 1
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
    if (!position) {
      highlights.project(pointer, null, [])
      return
    }
    const at = inside(position)
    highlights.project(pointer, at, frames)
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
      // Notes draw at their actual dimensions. Cards scale a 226 × 82 face.
      const w = target.note ? box.w : W, h = target.note ? box.h : H
      const sx = w/box.w, sy = h/box.h
      target.gradient.setAttribute('gradientTransform',
        `translate(${w/2+dx*sx*.76} ${h/2+dy*sy*.76}) scale(${sx} ${sy}) rotate(20) scale(103 158)`)
      const intensity = Math.max(0,1-Math.hypot(gapX,gapY)/190)**2
      target.bloom.style.opacity = intensity * power
      if (!target.active) {
        target.bloom.style.display = ''
        target.paint.style.display = ''
      }
      target.active = true
    }
  }
  function queueProjection() {
    if (pointer && !frame) frame = requestAnimationFrame(project)
  }
  function leaveCanvas() {
    if (!position) return
    position = null
    pool.remove()
    targets.forEach(hide)
  }
  function clear() {
    if (!pointer) return
    cancelAnimationFrame(frame)
    pointer = frame = null
    leaveCanvas()
    highlights.clear()
  }
  function place(x, y) {
    pool.style.transform = `translate3d(${x}px,${y}px,0)`
  }
  function align() {
    position = screen(pointer)
    place(position.x, position.y)
  }
  // Some browsers hold pointermove until the next frame. Use earlier samples
  // for the halo and active menu highlights, without reading layout.
  function track(event) {
    if (!pointer || event.buttons || event.pointerId !== pointer.pointerId) return
    if (position) place(position.x + event.clientX - pointer.clientX, position.y + event.clientY - pointer.clientY)
    else highlights.track(event)
  }
  function move(event) {
    if (!power || reduced.matches || event.pointerType === 'touch') return clear()
    const onCanvas = event.target === board || event.target.closest?.('#world')
    if (event.buttons && onCanvas) return clear()
    pointer = event
    // Move the composited light immediately. Only the secondary reflections
    // need a frame callback, and menu hovers should never repaint the graph.
    if (onCanvas) {
      if (!position) board.insertBefore(pool, board.querySelector('#world'))
      align()
    } else {
      leaveCanvas()
      highlights.track(event)
    }
    queueProjection()
  }
  if ('onpointerrawupdate' in window) document.addEventListener('pointerrawupdate', track, {passive:true})
  reduced.addEventListener('change', () => {
    if (reduced.matches) clear()
  })
  window.addEventListener('blur', clear)
  document.addEventListener('pointerleave', clear)
  document.addEventListener('pointercancel', clear)
  document.addEventListener('scroll', queueProjection, true)
  return {
    refresh() {
      // A dock or resize can shift the board beneath a stationary pointer.
      if (position) align()
      queueProjection()
    },
    setPower(value) {
      power = value
      document.documentElement.style.setProperty('--glass-power', String(value))
      if (!power) clear()
      else queueProjection()
    },
    mount(points) {
      const hover = pointer
      clear()
      targets = []
      frames = []
      document.removeEventListener('pointermove', move, true)
      document.removeEventListener('pointerdown', move, true)
      document.removeEventListener('pointerup', move, true)
      if (!points) return
      frames = [...board.querySelectorAll('.frame')].map(el => ({el, box: points[el.dataset.id]}))
      cards.insertAdjacentHTML('afterbegin', `<svg width="0" height="0" aria-hidden="true"><defs>${reflections}${spot}</defs></svg>`)
      targets = [...cards.querySelectorAll('.glassSurface')].map((surface, i) => ({
        surface, note: !!surface.closest('.glassNote'), box: points[surface.closest('.card').dataset.id], id: 'braki-light-' + i
      }))
      document.addEventListener('pointermove', move, true)
      document.addEventListener('pointerdown', move, true)
      document.addEventListener('pointerup', move, true)
      if (hover) move(hover)
    }
  }
}
