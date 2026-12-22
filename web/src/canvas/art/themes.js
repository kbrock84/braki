// Themes share the glass renderer. Register a name and light/dark preview
// colors here, then override the base styles under :root[data-style=…].
// The dark accent doubles as the default glass color for that theme.
export const defaultTheme = 'blackglass'
export const themes = {
  blackglass:['Black Glass',['#d8dce7','#5d36d8'],['#000000','#ad91ff']],
  crt:['CRT Terminal',['#dce9df','#006436'],['#020906','#70ff9f']],
  plotter:['Plotter',['#f5f3ec','#254fd3'],['#101827','#739bff']],
  draft:['Draft',['#f3efe4','#383a3c'],['#191b1b','#dedacf']]
}
export function initialAppearance(style, mode, prefersLight) {
  // Older installations saved the two settings independently. Preserve
  // their implicit Black Glass or dark half when only one was selected.
  if (Object.hasOwn(themes, style) || mode === 'light' || mode === 'dark') {
    return {style:Object.hasOwn(themes, style) ? style : defaultTheme, dark:mode !== 'light'}
  }
  return {style:prefersLight ? 'draft' : defaultTheme, dark:!prefersLight}
}
export const themeName = () => globalThis.document?.documentElement.dataset.style || defaultTheme
export const studioMode = () => globalThis.document?.documentElement.dataset.studioMode === 'on'
export const reducedMotion = () => globalThis.document?.documentElement.dataset.reducedMotion === 'on'
export const isDark = () => globalThis.document?.documentElement.dataset.theme==='dark'
export const defaultGridVisibility = 45

// A mono cell can take 0.61em in fallback fonts. Keep long labels clear
// of the connector without shrinking the whole card or dropping characters.
export function fitLabel(value, size, available) {
  if (!['crt','draft'].includes(themeName()) || [...value].length * size * .61 <= available) return ''
  return ` textLength="${available}" lengthAdjust="spacingAndGlyphs"`
}
