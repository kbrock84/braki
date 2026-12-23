import { reactive, render } from '../../blood.js'
import { directory } from '../../storage/storage.js'
import { mountPicker } from '../blocks/openPicker.ts'
import type { Catalog } from '../blocks/catalog.ts'
import './sidebar.css'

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

function fileRow({ name, title, current, children }: DiagramItem, index: number) {
  return { name, title, current, children, index }
}

// Keep locale-aware folder ordering and case folding consistent with the command palette.
function folders(items: DiagramItem[], query: string, expanded: Map<string, string>) {
  const groups = new Map<string, ReturnType<typeof fileRow>[]>()
  items.forEach((item, index) => {
    if (!(item.title + ' ' + item.name).toLowerCase().includes(query)) return
    const dir = directory(item.name)
    if (!groups.has(dir)) groups.set(dir, [])
    groups.get(dir)!.push(fileRow(item, index))
  })
  return [...groups].sort(([a], [b]) => a.localeCompare(b))
    .map(([path, files]) => ({ path, files, expansion: expanded.get(path) ?? '' }))
}

export function mountSidebar(target: HTMLElement, actions: SidebarActions) {
  target.innerHTML = render('workspace', { view: 'shell' })
  const library = target.querySelector<HTMLElement>('#library')!
  const cli = target.querySelector<HTMLElement>('#cli')!
  const nav = target.querySelector<HTMLElement>('#diagrams')!
  const expanded = new Map<string, string>()
  let filter = ''
  let refreshPicker: (() => void) | undefined
  const blocks = reactive({ kinds: [], architecture: false } as Catalog, (catalog: Catalog) => {
    if (!catalog.kinds.length) return
    if (refreshPicker) refreshPicker()
    else refreshPicker = mountPicker(library, catalog, actions.onadd, actions.onbrowse)
  })

  const state = reactive({
    blocks,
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
  }, draw)

  function draw() {
    const { connected, online, folder, discover, limited, recursive, scanning, scope, disk, local } = state
    if (!connected || !discover) {
      filter = ''
      expanded.clear()
    }
    cli.innerHTML = render('workspace', { view: 'cli', connected, online, folder })
    const query = filter.trim().toLowerCase()
    const next = document.createElement('template')
    next.innerHTML = render('workspace', {
      view: 'tree', scope: scope ?? '', connected, folder, discover, limited, scanning, recursive,
      filtering: !!filter, searching: !!query, count: disk.length,
      dirs: discover ? folders(disk, query, expanded) : [],
      disk: discover ? [] : disk.map(fileRow), local: local.map(fileRow),
    })
    // Keep the native input mounted across redraws, including IME composition and rescans.
    const input = nav.querySelector('input')
    const replacement = next.content.querySelector('input')
    if (input && replacement) {
      while (input.previousSibling) input.previousSibling.remove()
      while (input.nextSibling) input.nextSibling.remove()
      while (replacement.previousSibling) input.before(next.content.firstChild!)
      while (replacement.nextSibling) input.after(next.content.lastChild!)
    } else {
      nav.replaceChildren(next.content)
    }
    for (const details of nav.querySelectorAll('details')) {
      let open = details.open
      details.ontoggle = () => {
        if (query || details.open === open) return
        open = details.open
        expanded.set(details.dataset.folder!, open ? 'open' : 'closed')
      }
    }
  }
  nav.oninput = event => {
    filter = (event.target as HTMLInputElement).value
    draw()
  }
  target.addEventListener('click', event => {
    const button = (event.target as Element).closest('button')
    if (!button) return
    const { sidebar, child, disk, local } = button.dataset
    if (sidebar) actions.onaction(sidebar as Action, button)
    else if (child !== undefined) actions.onopen(child)
    else if (disk !== undefined) state.disk[Number(disk)].open()
    else if (local !== undefined) state.local[Number(local)].open()
  })
  return state
}

export type SidebarState = Readonly<ReturnType<typeof mountSidebar>>
