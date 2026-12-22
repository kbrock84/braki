import { mount } from 'svelte'
import Header from './Header.svelte'
import { defaultGridVisibility, defaultTheme } from '../../canvas/art/themes.js'
import { defaultLightIntensity } from '../../canvas/glass-settings.ts'

type Action = 'sidebar' | 'file' | 'storage' | 'canvas' | 'code'
  | 'cards' | 'flow' | 'jumps' | 'studio' | 'light' | 'dark' | 'motion'
  | 'theme' | 'docs' | 'export' | 'run'
export type HeaderAction = (action: Action, anchor: HTMLButtonElement) => void

export type SetStyle = (key: string, preview?: boolean) => void
export type SetLevel = (key: 'glassIntensity' | 'gridVisibility', value: number) => void

export function mountHeader(target: HTMLElement, onaction: HeaderAction, onstyle: SetStyle, onlevel: SetLevel) {
  const state = $state({
    intensity: defaultLightIntensity,
    gridVisibility: defaultGridVisibility,
    title: '',
    filename: '',
    code: false,
    dark: false,
    style: defaultTheme as string,
    running: false,
    saveError: '',
    pending: false,
    saving: false,
    disk: false,
    inMemory: false,
  })
  mount(Header, { target, props: { state, onaction, onstyle, onlevel } })
  return state
}

export type HeaderState = Readonly<ReturnType<typeof mountHeader>>
