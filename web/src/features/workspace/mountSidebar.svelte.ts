import { mount } from 'svelte'
import Sidebar from './Sidebar.svelte'

export interface DiagramItem {
  name: string
  title: string
  current: boolean
  open: () => void
  children: { id: string, text: string }[]
}

type Action = 'new' | 'import' | 'file' | 'codebase' | 'changes' | 'browse' | 'connect'
export interface SidebarActions {
  onaction: (action: Action, anchor: HTMLButtonElement) => void
  onopen: (id: string) => void
}

export function mountSidebar(target: HTMLElement, actions: SidebarActions) {
  const state = $state({
    local: [] as DiagramItem[],
    disk: [] as DiagramItem[],
    scope: null as string | null,
    folder: '',
    connected: false,
    online: false,
  })
  mount(Sidebar, { target, props: { state, ...actions } })
  return state
}

export type SidebarState = Readonly<ReturnType<typeof mountSidebar>>
