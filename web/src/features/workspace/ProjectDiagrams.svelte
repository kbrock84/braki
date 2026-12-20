<script lang="ts">
  import { SvelteMap } from 'svelte/reactivity'
  import DiagramList from './DiagramList.svelte'
  import type { DiagramItem } from './mountSidebar.svelte.ts'
  import { directory } from '../../storage/storage.js'

  let { items, scope, recursive, onopen, onmenu }: {
    items: DiagramItem[]
    recursive: boolean
    scope: string | null
    onopen: (id: string) => void
    onmenu: (el: HTMLButtonElement) => void
  } = $props()

  let filter = $state('')
  const expanded = new SvelteMap<string, boolean>()
  const groups = $derived.by(() => {
    const query = filter.trim().toLowerCase()
    const folders = new Map<string, DiagramItem[]>()
    for (const item of items) {
      if (!`${item.title} ${item.name}`.toLowerCase().includes(query)) continue
      const dir = directory(item.name)
      if (!folders.has(dir)) folders.set(dir, [])
      folders.get(dir)!.push(item)
    }
    return [...folders].sort(([a], [b]) => a.localeCompare(b))
  })
</script>

{#if items.length > 6 || filter}
  <input aria-label="Filter project diagrams" placeholder="Filter diagrams or paths" type="search" bind:value={filter} />
{/if}
{#each groups as [dir, files] (dir)}
  {@const current = files.some(file => file.current)}
  {@const open = expanded.get(dir) ?? (!recursive || !dir || current)}
  <details
    open={!!filter.trim() || open}
    ontoggle={e => {
      // Native toggle also fires when selection or filtering opens a folder.
      if (!filter.trim() && e.currentTarget.open !== open) expanded.set(dir, e.currentTarget.open)
    }}
  >
    <summary class:current title={dir || 'Project root'}>
      <span>{dir || 'Project root'}</span>
      <span>{files.length}</span>
    </summary>
    <DiagramList items={files} {scope} {onopen} {onmenu} />
  </details>
{:else}
  <small>{items.length ? 'No matching diagrams' : 'No diagrams found. Use + to create one.'}</small>
{/each}

<style>
  input { width: 100%; margin-block: 4px; padding: 6px 9px; font-size: 12px }
  summary {
    color: var(--sub); cursor: pointer; padding: 5px 10px;
    font: 12px var(--mono); overflow: hidden; white-space: nowrap; text-overflow: ellipsis;
  }
  summary:hover { color: var(--ink) }
  details:not([open]) summary.current { color: var(--highlight); font-weight: 600 }
  summary span:last-child { float: right; margin-left: 6px }
  details :global(.row) { margin-left: 10px }
</style>
