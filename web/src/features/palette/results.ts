import type { icons } from '../../ui/ui.js'

export type Mode = 'diagrams' | 'actions'
export interface Result {
  label: string
  icon: keyof typeof icons
  group: string
  path?: string
  shortcut?: string
  current?: boolean
  keywords?: string
  choose: () => void
}

interface Diagram {
  name: string
  title: string
  current: boolean
  open: () => void
}

export function diagrams(local: Diagram[], disk: Diagram[], folder: string): Result[] {
  function item(file: Diagram, group: string): Result {
    return {
      label: file.title, icon: 'flow', path: file.name, group, current: file.current,
      choose: () => { if (!file.current) file.open() },
    }
  }
  return [
    ...disk.map(file => item(file, 'CLI · ' + folder)),
    ...local.map(file => item(file, 'Browser')),
  ]
}

// Prefer titles to incidental matches in a directory or command alias.
// Preserve the sidebar and command order for ties.
export function matches(items: Result[], query: string): Result[] {
  const text = query.trim().toLowerCase()
  if (!text) return items
  const words = text.split(/\s+/)
  const ranks: Result[][] = [[], [], [], [], []]
  for (const item of items) {
    const label = item.label.toLowerCase()
    const search = [label, item.path, item.group, item.keywords].join(' ').toLowerCase()
    if (!words.every(word => search.includes(word))) continue
    const rank = label === text ? 0 : label.split(' ').includes(text) ? 1 :
      label.startsWith(text) ? 2 : words.every(word => label.includes(word)) ? 3 : 4
    ranks[rank].push(item)
  }
  return ranks.flat()
}
