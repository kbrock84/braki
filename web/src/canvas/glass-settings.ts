import { defaultTheme } from './art/themes.js'

export const defaultLightIntensity = 50

// Pair luminous edges with a darker accent for use on frosted glass.
export const glassColors = [
  {name: 'Violet', accent: '#ad91ff', day: '#5d36d8', shine: '167 103 255'},
  {name: 'Ice', accent: '#77dbff', day: '#0078a4', shine: '23 185 255'},
  {name: 'Mint', accent: '#52f4bb', day: '#007456', shine: '0 215 150'},
  {name: 'Phosphor', accent: '#70ff9f', day: '#006436', shine: '67 255 129'},
  {name: 'Cobalt', accent: '#739bff', day: '#254fd3', shine: '59 106 255'},
  {name: 'Rose', accent: '#ff84b4', day: '#b32162', shine: '255 54 129'},
  {name: 'Amber', accent: '#ffbf68', day: '#985000', shine: '255 138 25'},
]
const violet = glassColors[0].accent

// Keep the existing preference when upgrading from Black Glass.
export const glassColorKey = (theme: string) => theme === defaultTheme ? 'glassColor' : 'glassColor:' + theme

export function readGlassColor(theme: string, fallback: string) {
  try {
    const saved = localStorage.getItem(glassColorKey(theme))
    if (saved && /^#[\da-f]{6}$/i.test(saved)) return saved.toLowerCase()
  } catch { /* Storage may be unavailable. */ }
  return fallback
}

export function glassPalette(hex: string, theme: string) {
  if (theme === 'draft' && hex === '#dedacf') return {name:'Graphite',accent:hex,day:'#383a3c',shine:'79 79 75'}
  const preset = glassColors.find(color => color.accent === hex)
  if (preset) return preset
  const rgb = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16))
  // Keep custom accents legible against both black and white.
  const luma = rgb[0] * .213 + rgb[1] * .715 + rgb[2] * .072
  const night = luma < 128 ? 'color-mix(in srgb, ' + hex + ', white 50%)' : hex
  const day = luma > 105 ? 'color-mix(in srgb, ' + hex + ', black 60%)' : hex
  return { name: hex.toUpperCase(), accent: night, day, shine: rgb.join(' ') }
}

export function applyGlassColor(theme: string, hex: string) {
  const root = document.documentElement
  const palette = glassPalette(hex, theme)
  root.style.setProperty('--glass-night', palette.accent)
  root.style.setProperty('--glass-day', palette.day)
  root.style.setProperty('--glass-rgb', palette.shine)
  root.toggleAttribute('data-glass-tint', theme !== defaultTheme || hex !== violet)
}
