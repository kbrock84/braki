import { mount } from 'svelte'
import CodePane from './CodePane.svelte'

interface Issue {
  file: string
  line: number
  message: string
  hint?: string
  error: boolean
}

export interface CodeActions {
  onedit: (source: string) => void
  onissue: (index: number) => void
  onaction: (action: 'preview' | 'copy' | 'nameSystems', anchor: HTMLButtonElement) => void
}

export interface CodeState {
  filename: string
  source: string
  issues: Issue[]
  canNameBlocks: boolean
}

export function mountCode(target: HTMLElement, actions: CodeActions) {
  const state = $state<CodeState>({ filename: '', source: '', issues: [], canNameBlocks: false })
  const pane = mount(CodePane, { target, props: { state, ...actions } })
  return { state, pane }
}
