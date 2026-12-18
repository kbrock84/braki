<script lang="ts">
  import { tick } from 'svelte'
  import { highlight } from './highlight.js'

  interface Props {
    source: string
    onedit: (text: string) => void
  }

  let { source, onedit }: Props = $props()
  let input: HTMLTextAreaElement
  let gutter: HTMLPreElement
  let syntax: HTMLPreElement
  const numbers = $derived(source.split('\n').map((_, i) => i + 1).join('\n'))

  function syncScroll() {
    gutter.scrollTop = syntax.scrollTop = input.scrollTop
    syntax.scrollLeft = input.scrollLeft
  }

  export function resetScroll() {
    input.scrollTop = input.scrollLeft = 0
    syncScroll()
  }

  export async function focus(range?: [number, number]) {
    // A diagnostic may have just switched files. Use the new textarea value.
    await tick()
    input.focus()
    if (!range) return
    input.setSelectionRange(...range)
    const line = source.slice(0, range[0]).split('\n').length
    const height = parseFloat(getComputedStyle(input).lineHeight)
    input.scrollTop = Math.max(0, line - 4) * height
    syncScroll()
  }
</script>

<div id="editor">
  <pre id="lines" bind:this={gutter} aria-hidden="true">{numbers}</pre>
  <div id="syntax">
    <!-- highlight escapes all source text before inserting token spans. -->
    <pre id="highlight" bind:this={syntax} aria-hidden="true">{@html highlight(source)}</pre>
    <textarea id="source" bind:this={input} aria-label="Braki source" value={source}
      autocomplete="off" autocapitalize="off" spellcheck="false" wrap="off"
      oninput={event => onedit(event.currentTarget.value)} onscroll={syncScroll}></textarea>
  </div>
</div>
