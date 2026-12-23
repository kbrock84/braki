import { reactive, render } from '../../blood.js'
import { defaultGridVisibility, defaultTheme, reducedMotion, themes, themeName } from '../../canvas/art/themes.js'
import { applyGlassColor, defaultLightIntensity, glassColorKey, glassColors, glassPalette, readGlassColor } from '../../canvas/glass-settings.ts'
import { easings, keys, preferences, ranges, saveSettings, settings, type Settings } from '../../canvas/connection-settings.ts'
import { illuminate } from '../../canvas/wire-light.js'
import './header.css'

type Action = 'sidebar' | 'file' | 'storage' | 'canvas' | 'code'
  | 'cards' | 'flow' | 'jumps' | 'studio' | 'light' | 'dark' | 'motion'
  | 'theme' | 'docs' | 'export' | 'run'
export type HeaderAction = (action: Action, anchor: HTMLButtonElement) => void
export type SetStyle = (key: string, preview?: boolean) => void
export type SetLevel = (key: 'glassIntensity' | 'gridVisibility', value: number) => void

function initialHeader() {
  return {
    intensity: defaultLightIntensity, gridVisibility: defaultGridVisibility,
    title: '', filename: '', code: false, dark: false, style: defaultTheme as string,
    running: false, saveError: '', pending: false, saving: false, disk: false, inMemory: false,
  }
}
export type HeaderState = Readonly<ReturnType<typeof initialHeader>>

// Each page has fixed controls in a fixed order. Keep them mounted across
// updates so focus, native color pickers, slider drags and anchor positions survive.
function update(target: HTMLElement, section: string, props: object) {
  const view = document.createElement('template')
  view.innerHTML = render('header', { section, ...props })
  if (!view.content.childElementCount) throw Error('Invalid header view: ' + section)
  if (!target.childElementCount || (section !== 'bar' && !!target.querySelector('.effects') !== (section === 'effects'))) {
    target.replaceChildren(view.content)
    return
  }
  // Appearance stays mounted inside the bar and patches its own controls.
  const selector = section === 'bar'
    ? 'button[data-header]:not(#appearance *)'
    : 'button,input,label,output,select,.lighting[role]'
  const current = target.querySelectorAll<HTMLElement>(selector)
  view.content.querySelectorAll<HTMLElement>(selector).forEach((next, i) => {
    const el = current[i]
    for (const attr of next.attributes) {
      if (attr.name === 'class' || attr.name === 'style' || attr.name === 'value') continue
      if (el.getAttribute(attr.name) !== attr.value) el.setAttribute(attr.name, attr.value)
    }
    if (el instanceof HTMLInputElement && next instanceof HTMLInputElement ||
        el instanceof HTMLSelectElement && next instanceof HTMLSelectElement) {
      if (el.value !== next.value) el.value = next.value
    } else if (el instanceof HTMLButtonElement) {
      for (const name of ['active', 'danger']) el.classList.toggle(name, next.classList.contains(name))
      if (next.dataset.swatch) el.style.setProperty('--swatch', next.style.getPropertyValue('--swatch'))
      if (el.innerHTML !== next.innerHTML) el.replaceChildren(...next.childNodes)
    } else if (el.matches('label,output') && el.textContent !== next.textContent) {
      el.textContent = next.textContent
    }
  })
}

export function mountHeader(target: HTMLElement, onaction: HeaderAction, onstyle: SetStyle, onlevel: SetLevel) {
  const palettes = Object.entries(themes)
  const defaults = Object.fromEntries(palettes.map(([key, palette]) => [key, palette[2][1] as string]))
  const colors = Object.fromEntries(palettes.map(([key]) => [key, readGlassColor(key, defaults[key])]))
  let activeStyle = ''
  let stopPreview: (() => void) | undefined
  let panel: HTMLElement
  const state = reactive(initialHeader(), draw)

  function draw(h: HeaderState) {
    if (activeStyle !== h.style) {
      activeStyle = h.style
      applyGlassColor(h.style, colors[h.style])
    }
    update(target, 'bar', h)
    if (!panel) {
      panel = target.querySelector<HTMLElement>('#appearance')!
      panel.addEventListener('beforetoggle', event => {
        if ((event as ToggleEvent).newState === 'closed') {
          stopPreview?.()
          stopPreview = undefined
          restore()
          return
        }
        const trigger = target.querySelector('[popovertarget=appearance]')!
        panel.style.setProperty('--anchor-x', trigger.getBoundingClientRect().left + 'px')
        appearance()
      })
    } else if (panel.matches(':popover-open') && !panel.querySelector('.effects')) appearance()
  }

  function appearance() {
    const { style, dark, intensity, gridVisibility } = state
    const { geometry, jumps, studioMode } = document.documentElement.dataset
    const color = colors[style]
    update(panel, 'appearance', {
      style, dark, flow: geometry === 'flow', jumps: jumps !== 'off', reduced: reducedMotion(), compact: studioMode === 'on',
      color, colorName: glassPalette(color, style).name, intensity: String(intensity), gridVisibility: String(gridVisibility),
      themes: palettes.map(([key, palette]) => ({
        key, name: palette[0], background: palette[dark ? 2 : 1][0],
        ink: glassPalette(colors[key], key)[dark ? 'accent' : 'day'],
      })),
      swatches: glassColors.map(({name, accent, day}) => ({name, accent, ink: dark ? accent : day})),
    })
  }

  function effects(patch?: Partial<Settings>) {
    stopPreview?.()
    stopPreview = undefined
    if (patch) saveSettings({ ...settings, ...patch })
    const reduced = reducedMotion()
    update(panel, 'effects', {
      ...settings, reduced,
      ranges: keys.map(key => {
        const { label, min, max, step, unit } = ranges[key]
        return { key, label, low: String(min), high: String(max), step: String(step), value: String(settings[key]), unit }
      }),
      easings: Object.entries(easings).map(([key, label]) => ({ key, label })),
    })
    if (!reduced && (settings.lines || settings.nodes)) {
      stopPreview = illuminate(Array.from(panel.querySelectorAll('.sample')), settings)
    }
  }

  function showTheme(key: string, preview = false) {
    applyGlassColor(key, colors[key])
    onstyle(key, preview)
  }
  function restore() {
    if (themeName() !== state.style) showTheme(state.style, true)
  }
  function selectColor(value: string) {
    colors[state.style] = value
    applyGlassColor(state.style, value)
    try { localStorage.setItem(glassColorKey(state.style), value) } catch { /* Keep the session color. */ }
    appearance()
  }

  target.addEventListener('pointerenter', event => {
    const key = (event.target as HTMLElement).dataset?.theme
    if (key && event.pointerType === 'mouse' && key !== state.style) showTheme(key, true)
  }, true)
  target.addEventListener('pointerleave', event => {
    if ((event.target as HTMLElement).dataset?.theme) restore()
  }, true)
  target.addEventListener('click', event => {
    const button = (event.target as Element).closest('button')
    if (!button) return
    const { header, theme, reset, swatch, wire } = button.dataset
    if (header) {
      onaction(header as Action, button)
      if (panel.contains(button) && header !== 'light' && header !== 'dark') appearance()
    } else if (theme) showTheme(theme)
    else if (swatch) selectColor(swatch)
    else if (reset === 'glass-color') selectColor(defaults[state.style])
    else if (reset === 'glass-intensity') onlevel('glassIntensity', defaultLightIntensity)
    else if (reset === 'grid-visibility') onlevel('gridVisibility', defaultGridVisibility)
    else if (reset === 'effects') effects(preferences())
    else if (wire === 'lines' || wire === 'nodes') effects({ [wire]: !settings[wire] })
    else if (button.id === 'effects-open') {
      effects()
      panel.querySelector<HTMLElement>('#effects-back')!.focus()
    } else if (button.id === 'effects-back') {
      stopPreview?.()
      stopPreview = undefined
      appearance()
      panel.querySelector<HTMLElement>('#effects-open')!.focus()
    }
  })
  target.addEventListener('input', event => {
    const input = event.target
    if (!(input instanceof HTMLInputElement)) return
    if (input.id === 'glass-color') selectColor(input.value)
    else if (input.id === 'glass-intensity') onlevel('glassIntensity', input.valueAsNumber)
    else if (input.id === 'grid-visibility') onlevel('gridVisibility', input.valueAsNumber)
    else if (input.id === 'wire-color') effects({ color: input.value })
    else if (input.id.startsWith('wire-')) effects({ [input.id.slice(5)]: input.valueAsNumber })
  })
  target.addEventListener('change', event => {
    const select = event.target
    if (select instanceof HTMLSelectElement && select.id === 'wire-easing') effects({easing: select.value as Settings['easing']})
  })
  draw(state)
  return state
}
