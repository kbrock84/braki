import { mount } from 'svelte'
import Sidebar from './Sidebar.svelte'
import type { Catalog } from '../blocks/catalog.ts'

export interface DiagramItem {
  name: string
  title: string
  current: boolean
  open: () => void
  children: { id: string, text: string }[]
}

type Action = 'new' | 'import' | 'file' | 'codebase' | 'changes' | 'browse' | 'connect' | 'rescan'
export interface SidebarActions {
  onaction: (action: Action, anchor: HTMLButtonElement) => void
  onopen: (id: string) => void
  onadd: (kind: string) => void
  onbrowse: () => void
}

export function mountSidebar(target: HTMLElement, actions: SidebarActions) {
  const state = $state({
    blocks: { kinds: [], architecture: false, style: '' } as Catalog,
    local: [] as DiagramItem[],
    disk: [] as DiagramItem[],
    scope: null as string | null,
    folder: '',
    connected: false,
    discover: false,
    limited: false,
    recursive: false,
    scanning: false,
    online: false,
  })
  mount(Sidebar, { target, props: { state, ...actions } })
  return state
}

export type SidebarState = Readonly<ReturnType<typeof mountSidebar>>
