<script lang="ts">
  import Icon from '../../ui/Icon.svelte'
  import IconButton from '../../ui/IconButton.svelte'
  import DiagramList from './DiagramList.svelte'
  import ProjectDiagrams from './ProjectDiagrams.svelte'
  import BlockPicker from '../blocks/BlockPicker.svelte'
  import type { SidebarActions, SidebarState } from './mountSidebar.svelte.ts'

  let { state, onopen, onaction, onadd, onbrowse }: SidebarActions & { state: SidebarState } = $props()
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
      {#if state.discover}
        <div class="project">
          <small title={state.folder}>{state.folder} · {state.disk.length}</small>
          <button disabled={state.scanning} onclick={e => onaction('rescan', e.currentTarget)}>
            {state.scanning ? 'Scanning…' : 'Rescan'}
          </button>
        </div>
        {#if state.limited}
          <small>Partial scan. Connect a smaller folder to see more diagrams.</small>
        {/if}
        <ProjectDiagrams items={state.disk} scope={state.scope} recursive={state.recursive} {onopen} {onmenu} />
      {:else}
        <small>CLI · {state.folder}</small>
        <DiagramList items={state.disk} scope={state.scope} {onopen} {onmenu} />
      {/if}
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
  {#if state.blocks.kinds.length}
    <BlockPicker catalog={state.blocks} onchoose={onadd} {onbrowse} />
  {/if}
</section>
<button id="cli" onclick={e => onaction('connect', e.currentTarget)}>
  <Icon name="terminal" size={19} />
  {#if state.connected}
    <span>{state.folder}</span><small>{state.online ? 'Connected' : 'Offline'}</small>
  {:else}
    <span>Connect CLI</span><Icon name="right" size={15} />
  {/if}
</button>

<style>
  .project { display: flex; align-items: center; justify-content: space-between }
  .project small { overflow: hidden; white-space: nowrap; text-overflow: ellipsis }
  .project button { padding: 4px 7px; color: var(--accent); font-size: 12px }
</style>
