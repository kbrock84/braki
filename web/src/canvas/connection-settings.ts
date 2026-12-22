export const ranges = {
  lineDim: { label: 'Dim on line hover', initial: 22, min: 0, max: 100, step: 1, unit: '%' },
  nodeDim: { label: 'Dim on node hover', initial: 88, min: 0, max: 100, step: 1, unit: '%' },
  fade: { label: 'Fade time', initial: 460, min: 0, max: 1500, step: 20, unit: ' ms' },
  speed: { label: 'Travel speed', initial: 100, min: 20, max: 300, step: 10, unit: '%' },
  count: { label: 'Orbs per line', initial: 0, min: 0, max: 12, step: 1, unit: '' },
  size: { label: 'Orb size', initial: 100, min: 50, max: 250, step: 10, unit: '%' },
  brightness: { label: 'Brightness', initial: 70, min: 0, max: 100, step: 5, unit: '%' },
  pulse: { label: 'Pulse period', initial: 2.2, min: 0, max: 6, step: .2, unit: ' s' },
}

export const easings = {'ease-in-out':'Smooth', linear:'Linear', 'ease-in':'Ease in', 'ease-out':'Ease out'}
export type Settings = Record<keyof typeof ranges, number> & {
  lines: boolean
  nodes: boolean
  easing: keyof typeof easings
  color: string
}
export const keys = Object.keys(ranges) as (keyof typeof ranges)[]

export function preferences(saved: Partial<Settings> | null = null) {
  const result = {
    lines: saved?.lines !== false,
    nodes: saved?.nodes !== false,
    easing: saved?.easing && Object.hasOwn(easings, saved.easing) ? saved.easing : 'ease-in-out',
    color: saved?.color && /^#[\da-f]{6}$/i.test(saved.color) ? saved.color : '#ffffff',
  } as Settings
  for (const key of keys) {
    const { initial, min, max } = ranges[key]
    const value = saved?.[key]
    result[key] = typeof value === 'number' && value >= min && value <= max ? value : initial
  }
  return result
}

export let settings = preferences()
try { settings = preferences(JSON.parse(localStorage.getItem('connectionEffects') || 'null')) } catch {}

export function saveSettings(value: Settings) {
  settings = preferences(value)
  try { localStorage.setItem('connectionEffects', JSON.stringify(settings)) } catch {}
}
