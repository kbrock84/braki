<script lang="ts">
  import IconButton from '../../ui/IconButton.svelte'
  import SourceEditor from './SourceEditor.svelte'
  import type { CodeActions, CodeState } from './mountCode.svelte.ts'

  let { state, onedit, onissue, onaction }: CodeActions & { state: Readonly<CodeState> } = $props()
  let editor: ReturnType<typeof SourceEditor>

  export function focus(range?: [number, number]) {
    return editor.focus(range)
  }

  export function resetScroll() {
    editor.resetScroll()
  }
</script>

<div class="sectionHead">
  <h2 id="filename" title={state.filename}>{state.filename}</h2>
  {#if state.canNameBlocks}
    <button class="name-blocks" onclick={e => onaction('nameSystems', e.currentTarget)}
      title="Replace numbered IDs with names from block labels">Name blocks</button>
  {/if}
  <button title="Preview Braki SVG" onclick={e => onaction('preview', e.currentTarget)}>Preview</button>
  <IconButton icon="copy" title="Copy code" onpress={el => onaction('copy', el)} />
</div>
<SourceEditor bind:this={editor} source={state.source} {onedit} />
<div id="issues">
  {#each state.issues as issue, i}
    <button class="issue" class:danger={issue.error} onclick={() => onissue(i)}>
      {issue.file} L{issue.line} · {issue.message} {issue.hint ?? ''}
    </button>
  {/each}
</div>

<style>
  .sectionHead {
    gap: 4px;
  }
  .sectionHead button {
    width: auto;
    flex: none;
    padding: 0 6px;
  }
  .sectionHead .name-blocks {
    color: var(--highlight);
  }
</style>
