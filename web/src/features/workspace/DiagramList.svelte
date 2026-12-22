<script lang="ts">
  import Icon from '../../ui/Icon.svelte'
  import IconButton from '../../ui/IconButton.svelte'
  import type { DiagramItem } from './mountSidebar.svelte.ts'

  interface Props {
    items: DiagramItem[]
    scope: string | null
    onopen: (id: string) => void
    onmenu: (anchor: HTMLButtonElement) => void
  }

  let { items, scope, onopen, onmenu }: Props = $props()
</script>

{#each items as item (item.name)}
  {@const selected = item.current && !scope}
  <div class="row" class:chosen={selected}>
    <button class="diagram" title={item.name} aria-current={selected ? 'page' : undefined}
      onclick={item.open}>
      <Icon name="flow" size={17} /><span>{item.title}</span>
    </button>
    {#if item.current}
      <IconButton icon="more" title={'Options for ' + item.title} onpress={onmenu} />
    {/if}
  </div>
  {#each item.children as child (child.id)}
    <button class="child" class:chosen={scope === child.id}
      aria-current={scope === child.id ? 'page' : undefined} onclick={() => onopen(child.id)}>
      <Icon name="layers" size={15} /><span>{child.text}</span>
    </button>
  {/each}
{/each}

<style>
  .row, .child {
    content-visibility: auto;
    contain-intrinsic-height: auto 35px;
  }
  .child { contain-intrinsic-height: auto 32px }
  :global([data-studio-mode=on]) :is(.row, .child) { contain-intrinsic-height: auto 29px }
  .row {
    display: flex;
    align-items: center;
    border-radius: 6px;
  }
  .row.chosen :global(button) {
    color: inherit;
    font-weight: inherit;
  }
  .diagram {
    min-width: 0;
    flex: 1;
  }
  .row :global(button:focus-visible), .child:focus-visible {
    outline-offset: -2px;
  }
</style>
