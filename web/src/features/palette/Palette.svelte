<script lang="ts">
  import { tick } from 'svelte'
  import Icon from '../../ui/Icon.svelte'
  import type { SidebarState } from '../workspace/mountSidebar.svelte.ts'
  import { diagrams, matches, type Mode, type Result } from './results.ts'

  let { navigation, getCommands }: { navigation: SidebarState, getCommands: () => Result[] } = $props()
  let dialog: HTMLDialogElement
  let input: HTMLInputElement
  let mode = $state<Mode>('diagrams')
  let query = $state('')
  let index = $state(0)
  let actions = $state.raw<Result[]>([])
  let visible = $state(false)
  const modifier = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl'
  const items = $derived(!visible ? [] : mode === 'actions' ? actions :
    diagrams(navigation.local, navigation.disk, navigation.folder))
  const results = $derived(matches(items, query))
  const active = $derived(Math.min(index, results.length - 1))
  const title = $derived(mode === 'diagrams' ? 'Search diagrams' : 'Search actions')

  export function open(next: Mode) {
    mode = next
    actions = next === 'actions' ? getCommands() : []
    visible = true
    query = ''
    move(0)
    if (!dialog.open) dialog.showModal()
    input.focus()
  }

  export function isOpen() { return dialog.open }

  async function move(next: number) {
    index = next
    await tick()
    dialog.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' })
  }

  function choose(result?: Result) {
    if (!result) return
    dialog.close()
    result.choose()
  }

  function keydown(event: KeyboardEvent) {
    if (event.isComposing) return
    if (event.key === 'Enter') {
      event.preventDefault()
      event.stopPropagation()
      choose(results[active])
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      const n = results.length
      if (n) move((active + (event.key === 'ArrowDown' ? 1 : -1) + n) % n)
    }
  }
</script>

<dialog bind:this={dialog} id="palette" aria-label={title} onclose={() => { visible = dialog.open }}>
  <div class="modes">
    <button aria-pressed={mode === 'diagrams'} onclick={() => open('diagrams')}>
      Diagrams <kbd>{modifier} K</kbd>
    </button>
    <button aria-pressed={mode === 'actions'} onclick={() => open('actions')}>
      Actions <kbd>{modifier} P</kbd>
    </button>
    <button class="icon" aria-label="Close" title="Close (Esc)" onclick={() => dialog.close()}>
      <Icon name="close" size={16} />
    </button>
  </div>
  <div class="field">
    <Icon name={mode === 'diagrams' ? 'search' : 'terminal'} />
    <input bind:this={input} bind:value={query} oninput={() => move(0)} onkeydown={keydown}
      role="combobox" aria-label={title} aria-controls="palette-list" aria-autocomplete="list"
      aria-activedescendant={active >= 0 ? 'result-' + active : undefined} aria-expanded="true"
      autocomplete="off" spellcheck="false"
      placeholder={mode === 'diagrams' ? 'Search by title, file or path…' : 'Search editor actions…'} />
  </div>
  <div id="palette-list" role="listbox" aria-label={title}>
    {#each results as item, i}
      <button type="button" role="option" id={'result-' + i} tabindex="-1"
        aria-selected={i === active} onpointermove={() => index = i} onclick={() => choose(item)}>
        <Icon name={item.icon} size={16} />
        <span class="label">{item.label}
          {#if item.path}<small title={item.path}>{item.path}</small>{/if}
        </span>
        {#if item.current}<span class="current">Current</span>{/if}
        <span class="group" title={item.group}>{item.group}</span>
        {#if item.shortcut}<kbd>{item.shortcut.replace('Ctrl', modifier)}</kbd>{/if}
      </button>
    {:else}
      <p>No matching {mode}. Try a different search.</p>
    {/each}
  </div>
  <div class="hints">
    <span role="status">{results.length} {results.length === 1 ? 'result' : 'results'}</span>
    <span>↑ ↓ Navigate</span><span>↵ Select</span><span>Esc Close</span>
  </div>
</dialog>

<style>
  #palette {
    margin: min(12dvh, 100px) auto 0; width: min(530px, 95vw); padding: 0;
    max-height: 83dvh; overflow: hidden; box-shadow: 0 18px 65px #0003, var(--lift);
  }
  #palette[open] { display: flex; flex-direction: column }
  .modes, .field, .hints { display: flex; align-items: center; flex: none }
  .modes { gap: 4px; padding: 8px 10px 0 }
  .modes button { height: 30px; padding: 0 9px; font-size: 13px; color: var(--sub) }
  .modes button[aria-pressed=true] { background: var(--soft); color: var(--ink) }
  .icon { margin-left: auto }
  kbd { font-size: 11px; padding: 1px 4px; border-width: 1px }
  .field { padding: 0 17px; gap: 11px; color: var(--highlight); border-bottom: 1px solid var(--border) }
  .field:focus-within { border-color: var(--highlight) }
  #palette input { padding: 14px 0; border: none; min-width: 0; color: var(--ink); background: transparent; font-size: 16px; outline: none; width: 100% }
  #palette-list { padding: 6px; max-height: 370px; overflow-y: auto; overscroll-behavior: contain }
  #palette-list button {
    display: flex; justify-content: flex-start; text-align: left; width: 100%; height: auto;
    padding: 9px 11px; gap: 11px; font-size: 13px; color: var(--sub)
  }
  #palette-list button[aria-selected=true] { background: var(--chosen); color: var(--highlight) }
  .label { color: var(--ink); margin-right: auto; min-width: 0 }
  small { display: block; margin-top: 2px; font: 11px var(--mono); overflow: hidden; text-overflow: ellipsis }
  small, .group, .hints { color: var(--sub) }
  .group { max-width: 30%; font-size: 12px; flex-shrink: 0 }
  .current { flex: none; color: var(--highlight); font-size: 11px }
  .hints { border-top: 1px solid var(--border); font-size: 12px; gap: 15px; padding: 10px 16px }
  .hints span:first-child { margin-right: auto }
  p { text-align: center; padding: 16px; color: var(--sub) }
  @media (max-width: 440px) {
    .hints, #palette-list button { gap: 7px }
    .modes kbd, .hints span:nth-child(2) { display: none }
    #palette-list button { min-height: 44px }
  }
</style>
