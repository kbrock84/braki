<script lang="ts">
  import Icon from '../../ui/Icon.svelte'
  import IconButton from '../../ui/IconButton.svelte'
  import DiagramList from './DiagramList.svelte'
  import type { SidebarActions, SidebarState } from './mountSidebar.svelte.ts'

  let { state, onopen, onaction }: SidebarActions & { state: SidebarState } = $props()
  const onmenu = (el: HTMLButtonElement) => onaction('file', el)
</script>

<section id="workspace">
  <div class="sectionHead">
    <h2>Diagrams</h2>
    <IconButton icon="folder" title="Import .braki files" onpress={el => onaction('import', el)} />
    <IconButton icon="plus" title="New diagram" onpress={el => onaction('new', el)} />
  </div>
  <nav id="diagrams" aria-label="Diagrams">
    {#if state.connected}
      <small>CLI · {state.folder}</small>
      <DiagramList items={state.disk} scope={state.scope} {onopen} {onmenu} />
      <small>Browser</small>
    {/if}
    <DiagramList items={state.local} scope={state.scope} {onopen} {onmenu} />
  </nav>
</section>
<div id="explore">
  <IconButton icon="folder" title="Codebase map" label="Codebase map"
    onpress={el => onaction('codebase', el)} />
  <IconButton icon="flow" title="Change graph" label="Change graph"
    onpress={el => onaction('changes', el)} />
</div>
<section id="library">
  <div class="sectionHead">
    <h2>Blocks</h2>
    <IconButton icon="grid" title="All blocks" onpress={el => onaction('browse', el)} />
  </div>
  <label class="search">
    <Icon name="search" />
    <input type="search" id="search" placeholder="Search blocks" aria-label="Search blocks" />
    <kbd>/</kbd>
  </label>
  <div id="blocks"></div>
</section>
<button id="cli" onclick={e => onaction('connect', e.currentTarget)}>
  <Icon name="terminal" size={19} />
  {#if state.connected}
    <span>{state.folder}</span><small>{state.online ? 'Connected' : 'Offline'}</small>
  {:else}
    <span>Connect CLI</span><Icon name="right" size={15} />
  {/if}
</button>
