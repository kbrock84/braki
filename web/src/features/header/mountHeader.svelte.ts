import { mount } from 'svelte'
import Header from './Header.svelte'

type Action = 'sidebar' | 'file' | 'storage' | 'canvas' | 'code' | 'appearance'
  | 'theme' | 'docs' | 'export' | 'run'
export type HeaderAction = (action: Action, anchor: HTMLButtonElement) => void

export function mountHeader(target: HTMLElement, onaction: HeaderAction) {
  const state = $state({
    title: '',
    filename: '',
    code: false,
    dark: false,
    running: false,
    saveError: '',
    pending: false,
    saving: false,
    disk: false,
    inMemory: false,
  })
  mount(Header, { target, props: { state, onaction } })
  return state
}

export type HeaderState = Readonly<ReturnType<typeof mountHeader>>
