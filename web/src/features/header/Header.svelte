<script lang="ts">
  import IconButton from '../../ui/IconButton.svelte'
  import Icon from '../../ui/Icon.svelte'
  import Appearance from './Appearance.svelte'
  import Wordmark from './Wordmark.svelte'
  import type { HeaderAction, HeaderState, SetStyle } from './mountHeader.svelte.ts'

  let { state, onaction, onstyle, onlight }: {
    state: HeaderState
    onaction: HeaderAction
    onstyle: SetStyle
    onlight: (value: number) => void
  } = $props()

  const saveLabel = $derived.by(() => {
    if (state.saveError) return 'Save failed'
    if (state.pending) return 'Changed on disk'
    if (state.saving) return 'Saving…'
    if (state.disk) return 'On disk'
    return state.inMemory ? 'In memory' : 'Saved locally'
  })
  const runLabel = $derived(state.running ? 'Running' : 'Run')
</script>

<div id="brand">
  <Wordmark />
  <IconButton icon="sidebar" title="Toggle sidebar" onpress={el => onaction('sidebar', el)} />
</div>
<button id="name" title="Diagram options" onclick={e => onaction('file', e.currentTarget)}>
  <span>{state.title}</span><Icon name="chevron" size={15} />
</button>
<button id="saved" title={state.saveError || saveLabel + ' · ' + state.filename}
  class:danger={!!state.saveError || state.inMemory} aria-label={saveLabel}
  onclick={e => onaction('storage', e.currentTarget)}>
  <Icon name={state.saveError || state.pending ? 'warn' : 'saved'} /><span>{saveLabel}</span>
</button>
<div id="modes" class="switch" role="group" aria-label="Editor view">
  <IconButton icon="canvas" title="Canvas" label="Canvas" pressed={!state.code}
    onpress={el => onaction('canvas', el)} />
  <IconButton icon="code" title="Code" label="Code" pressed={state.code}
    onpress={el => onaction('code', el)} />
</div>
<div class="actions">
  <Appearance dark={state.dark} intensity={state.intensity} {onaction} {onstyle} {onlight} />
  <IconButton class="mode" icon={state.dark ? 'sun' : 'moon'}
    title={state.dark ? 'Switch to light mode' : 'Switch to dark mode'}
    onpress={el => onaction('theme', el)} />
  <IconButton icon="book" title="Documentation" label="Docs" onpress={el => onaction('docs', el)} />
  <i></i>
  <IconButton icon="export" title="Export diagram" label="Export" class="border"
    onpress={el => onaction('export', el)} />
  <IconButton icon="play" title={runLabel + ' workflow'} label={runLabel} class="primary"
    onpress={el => onaction('run', el)} />
</div>
