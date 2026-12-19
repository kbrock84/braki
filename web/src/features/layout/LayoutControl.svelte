<script lang="ts">
  import Icon from '../../ui/Icon.svelte'
  import { directions } from '../../diagram/layout.js'
  import type { LayoutChoice } from './mountLayout.svelte.ts'

  let { state, choose }: {
    state: LayoutChoice
    choose: (choice: LayoutChoice) => void
  } = $props()

  const methods = [
    ['auto', 'Auto', 'Adapt to the diagram', 'arrange'],
    ['layered', 'Layered', 'Follow dependency levels', 'flow'],
    ['compact', 'Compact', 'Wrap long chains', 'layers'],
    ['grid', 'Grid', 'Keep source order', 'grid'],
  ] as const
  const current = $derived(methods.find(([id]) => id === state.method) ?? methods[0])
  let trigger: HTMLButtonElement
  function opening(event: ToggleEvent & { currentTarget: HTMLDivElement }) {
    if (event.newState !== 'open') return
    const rect = trigger.getBoundingClientRect()
    event.currentTarget.style.setProperty('--x', rect.left + 'px')
    event.currentTarget.style.setProperty('--y', rect.bottom + 9 + 'px')
  }
</script>

<button class="apply" bind:this={trigger} data-action="arrange" aria-label="Auto layout"
  title="Reapply {current[1]} layout and reset manual edits in this view">
  <Icon name={current[3]} size={16} />
  <span>{current[1]}{state.method === 'auto' ? ' layout' : ''}</span>
</button>
<button class="options" aria-label="Layout options" title="Layout options" popovertarget="layout-options">
  <Icon name="chevron" size={15} />
</button>

<div id="layout-options" popover="auto" onbeforetoggle={opening} role="group" aria-label="Layout options">
  <h2>Layout for this graph</h2>
  {#each methods as [method, name, hint, icon]}
    <button class="method" aria-pressed={method === state.method}
      onclick={() => choose({ method, direction: state.direction })}>
      <Icon name={icon} />
      <span>{name}<small>{hint}</small></span>
      {#if method === state.method}<Icon name="check" size={15} />{/if}
    </button>
  {/each}
  <h2>Direction</h2>
  <div class="directions" role="group" aria-label="Direction">
    <button aria-pressed={state.direction === 'source'} title="Follow diagram source"
      onclick={() => choose({ method: state.method, direction: 'source' })}>Source</button>
    {#each directions as direction, i}
      <button title={direction} aria-label={direction} aria-pressed={state.direction === direction}
        onclick={() => choose({ method: state.method, direction })}>
        <span style:transform={'rotate(' + i * 90 + 'deg)'}><Icon name="arrow" size={16} /></span>
      </button>
    {/each}
  </div>
  <p>Each combination keeps its own manual positions and routes.</p>
</div>

<style>
  #layout-options {
    position: fixed;
    inset: var(--y) auto auto clamp(8px, var(--x), 100vw - 258px);
    margin: 0;
    width: min(250px, 100vw - 16px);
    max-height: calc(100dvh - var(--y) - 8px);
    overflow: auto;
    padding: 8px;
    color: var(--ink);
    background: var(--bg);
    border: 1px solid var(--edge);
    border-radius: 10px;
    box-shadow: 0 8px 26px #0002, var(--lift);
  }
  :global(#layout) .apply { width: auto; padding: 0 7px; gap: 7px; font-size: 13px }
  :global(#layout) .options { width: 25px; color: var(--sub) }
  .options::before { content: ''; height: 15px; border-left: 1px solid var(--edge) }
  h2, p { font-size: 12px; color: var(--sub); margin: 7px 8px }
  h2 { font-weight: 600 }
  p { line-height: 1.4; margin-bottom: 3px }
  .method { width: 100%; height: 45px; padding: 0 10px; gap: 11px; font-size: 13px; text-align: left }
  .method span { flex: 1 }
  small { display: block; margin-top: 2px; color: var(--sub); font-size: 11.5px; font-weight: 400 }
  .directions { display: flex; background: var(--soft); border-radius: 7px; padding: 3px }
  .directions button { flex: 1; padding: 0 7px; height: 28px; font-size: 12px; border-radius: 5px }
  .directions span { display: flex }
  button[aria-pressed=true] { background: var(--chosen); color: var(--highlight) }
  @media (max-width: 1050px) {
    .apply span { display: none }
  }
</style>
