// Themes share the glass renderer. Register a name and light/dark preview
// colors here, then override the base styles under :root[data-style=…].
// The dark accent doubles as the default glass color for that theme.
export const defaultTheme = 'blackglass'
export const themes = {
  blackglass:['Black Glass',['#d8dce7','#5d36d8'],['#000000','#ad91ff']],
  crt:['CRT Terminal',['#dce9df','#006436'],['#020906','#70ff9f']],
  plotter:['Plotter',['#f5f3ec','#254fd3'],['#101827','#739bff']]
}
export const themeName = () => globalThis.document?.documentElement.dataset.style || defaultTheme
export const studioMode = () => globalThis.document?.documentElement.dataset.studioMode === 'on'
export const isDark = () => globalThis.document?.documentElement.dataset.theme==='dark'
export const defaultGridVisibility = 45

// A mono cell can take 0.61em in fallback fonts. Keep long labels clear
// of the connector without shrinking the whole card or dropping characters.
export function fitLabel(value, size, available) {
  if (themeName() !== 'crt' || [...value].length * size * .61 <= available) return ''
  return ` textLength="${available}" lengthAdjust="spacingAndGlyphs"`
}
