<script lang="ts">
  import { onMount } from 'svelte'
  import { sprite } from '../../canvas/art/art.js'
  import Icon from '../../ui/Icon.svelte'
  import { matchingBlocks, type Catalog } from './catalog.ts'

  interface Props {
    catalog: Catalog
    onchoose: (kind: string) => void
    onbrowse?: () => void
  }

  let { catalog, onchoose, onbrowse }: Props = $props()
  let input: HTMLInputElement
  let search = $state('')
  const all = $derived(!onbrowse)
  const results = $derived(matchingBlocks(catalog, search, all))

  onMount(() => {
    if (all) input.focus()
  })

  function keydown(event: KeyboardEvent) {
    if (event.isComposing) return
    if (event.key === 'Enter') {
      event.preventDefault()
      event.stopPropagation()
      if (results.length) onchoose(results[0].kind)
    } else if (event.key === 'Escape' && search) {
      event.preventDefault()
      event.stopPropagation()
      search = ''
    }
  }
</script>

<label class="search">
  <Icon name="search" />
  <input type="search" bind:this={input} bind:value={search} onkeydown={keydown}
    id={all ? 'filter' : 'search'}
    placeholder={all ? 'Find a block…' : 'Search blocks'}
    aria-label={all ? 'Find a block' : 'Search blocks'} />
  {#if !all}<kbd>/</kbd>{/if}
</label>
<div id={all ? 'all' : 'blocks'}>
  {#each results as block (block.kind)}
    <button type="button" title={'Add ' + block.label} onclick={() => onchoose(block.kind)}
      draggable={!all} ondragstart={e => e.dataTransfer?.setData('application/braki', block.kind)}>
      {#key catalog.style}
        <!-- Only compiler-registered block kinds reach the local SVG renderer. -->
        {@html sprite(block.kind, 32, undefined)}
      {/key}
      <span>{block.label}</span>
    </button>
  {:else}
    <small role="status">No matching blocks</small>
  {/each}
  {#if onbrowse && !search.trim()}
    <button type="button" class="moreBlocks" onclick={onbrowse}>
      <Icon name="plus" /><span>More blocks</span>
    </button>
  {/if}
</div>
