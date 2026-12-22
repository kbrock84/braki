import { settings } from './connection-settings.ts'

const svg = (tag, attributes) => {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag)
  for (const [name, value] of Object.entries(attributes)) el.setAttribute(name, value)
  return el
}

// Animate the rendered path, including bends and bridges, only while hovered.
// Keep the decorations behind labels and out of hit testing and SVG exports.
function decorate(path, length, options, budget) {
  const start = path.hasAttribute('marker-start'), end = path.hasAttribute('marker-end')
  const color = path.getAttribute('stroke')
  const light = svg('g', {'pointer-events':'none', 'aria-hidden':'true', class:'wireLight'})
  path.after(light)
  if (!start && !end) {
    if (options.pulse) {
      const pulse = path.cloneNode()
      pulse.setAttribute('class','wirePulse')
      pulse.setAttribute('stroke-opacity', options.brightness/100)
      pulse.setAttribute('stroke-width','5')
      pulse.style.animationDuration = options.pulse+'s'
      light.append(pulse)
    }
    return light
  }

  const both = start && end
  const auto = Math.min(8, Math.max(length < 48 ? 1 : 2, Math.ceil(length/78)))
  const count = Math.min(budget, options.count || auto)
  const duration = Math.max(2.4, Math.min(9.5, length/100)) * (both ? 2 : 1) * 100/options.speed
  const now = path.ownerSVGElement.getCurrentTime()
  for (let i=0; i<count; i++) {
    const orb = svg('g', {})
    const motion = svg('animateMotion', {
      path:path.getAttribute('d'), calcMode:'linear',
      keyPoints:both ? '0;1;0' : start ? '1;0' : '0;1',
      keyTimes:both ? '0;0.5;1' : '0;1',
      // Negative start times distribute the orbs even on a freshly loaded SVG.
      dur:duration+'s', repeatCount:'indefinite', begin:(now-i*duration/count)+'s'
    })
    orb.append(
      svg('circle', {r:3.6*options.size/100, fill:color, opacity:.006*options.brightness, filter:'blur(2px)'}),
      svg('circle', {r:1.45*options.size/100, fill:options.color, opacity:options.brightness/100}),
      motion
    )
    light.append(orb)
  }
  return light
}

export function illuminate(paths, options) {
  if (!options.brightness) return
  // Read all lengths before inserting lights. On high-degree nodes keep at
  // least one light per arrow while limiting the total number of moving parts.
  const lengths = paths.map(path => path.getTotalLength())
  const budget = Math.max(1, Math.floor(80 / paths.length))
  const lights = paths.map((path, i) => decorate(path, lengths[i], options, budget))
  return () => lights.forEach(light => light.remove())
}

export function wireHover(layer) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  let current, remove, active = []
  function show(wire, neighbors) {
    const next = wire ? settings.lines && wire : settings.nodes && neighbors
    if (next === current) return
    remove?.()
    remove = null
    for (const el of active) el.classList.remove('incident')
    current = next
    active = next ? (wire ? [wire] : neighbors) : []
    layer.classList.toggle('following', !!next)
    if (!next) return
    layer.style.setProperty('--wire-fade', settings.fade+'ms')
    layer.style.setProperty('--wire-ease', settings.easing)
    layer.style.setProperty('--wire-dim', 1-(wire ? settings.lineDim : settings.nodeDim)/100)
    for (const el of active) el.classList.add('incident')
    if (!reduced.matches) remove = illuminate(active.map(el => el.querySelector('.stroke')), settings)
  }
  reduced.addEventListener('change', () => show(null))
  return show
}
