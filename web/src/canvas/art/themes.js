// Themes share the glass renderer. Register a name and light/dark preview
// colors here, then override the base styles under :root[data-style=…].
export const defaultTheme = 'blackglass'
export const themes = {
  blackglass:['Black Glass',['#d8dce7','#5d36d8'],['#000000','#ad91ff']]
}
export const themeName = () => globalThis.document?.documentElement.dataset.style || defaultTheme
export const studioMode = () => globalThis.document?.documentElement.dataset.studioMode === 'on'
export const isDark = () => globalThis.document?.documentElement.dataset.theme==='dark'
export const defaultGridVisibility = 45
