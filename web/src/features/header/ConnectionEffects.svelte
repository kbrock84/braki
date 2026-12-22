<script lang="ts">
  import { onMount } from 'svelte'
  import Icon from '../../ui/Icon.svelte'
  import { easings, keys, preferences, ranges, saveSettings, settings, type Settings } from '../../canvas/connection-settings.ts'
  import { illuminate } from '../../canvas/wire-light.js'

  let { onback }: { onback: () => void } = $props()
  let values = $state({ ...settings })
  let preview: SVGSVGElement
  const media = matchMedia('(prefers-reduced-motion: reduce)')
  let reduced = $state(media.matches)
  onMount(() => {
    const update = () => reduced = media.matches
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  })
  function change(patch: Partial<Settings>) {
    values = { ...values, ...patch }
    saveSettings(values)
  }
  $effect(() => {
    if (reduced || (!values.lines && !values.nodes)) return
    return illuminate(Array.from(preview.querySelectorAll('.sample')), values)
  })
</script>

<div class="effects">
  <div class="heading">
    <button id="effects-back" aria-label="Back to Appearance" onclick={onback}><Icon name="right" size={16} /></button>
    <h2>Connection effects</h2>
    <button class="reset" aria-label="Reset connection effects" onclick={() => change(preferences())}>Reset</button>
  </div>
  <svg bind:this={preview} viewBox="0 0 208 70" aria-label="Connection preview" role="img">
    <defs>
      <marker id="sample-tip" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
        <path d="M0 0L8 4L0 8Z" fill="var(--accent)" />
      </marker>
    </defs>
    {#each [14,35,56] as y, i}
      <path class="sample" d={`M15 ${y}H193`} fill="none" stroke="var(--accent)" stroke-width="2"
        marker-start={i === 1 ? 'url(#sample-tip)' : undefined}
        marker-end={i < 2 ? 'url(#sample-tip)' : undefined} />
    {/each}
  </svg>
  {#if reduced}<small>System reduced motion is on.</small>{/if}
  <div class="toggles">
    {#each ['lines','nodes'] as key}
      {@const k = key as 'lines' | 'nodes'}
      <button role="switch" aria-checked={values[k]} onclick={() => change({ [k]: !values[k] })}>
        <i></i>{k === 'lines' ? 'Line hover' : 'Node hover'}
      </button>
    {/each}
  </div>
  {#each keys as key}
    {@const range = ranges[key]}
    {@const value = values[key]}
    {@const text = key === 'count' && !value ? 'Auto' : key === 'pulse' && !value ? 'Off' : value + range.unit}
    <div class="setting">
      <label for={'wire-'+key}>{range.label}</label>
      <output for={'wire-'+key}>{text}</output>
      <input id={'wire-'+key} type="range" min={range.min} max={range.max} step={range.step}
        {value} aria-valuetext={text} oninput={e => change({ [key]: e.currentTarget.valueAsNumber })} />
    </div>
    {#if key === 'fade'}
      <div class="setting option">
        <label for="wire-easing">Fade easing</label>
        <select id="wire-easing" value={values.easing} onchange={e => change({easing: e.currentTarget.value as Settings['easing']})}>
          {#each Object.entries(easings) as [value, label]}<option {value}>{label}</option>{/each}
        </select>
      </div>
    {:else if key === 'size'}
      <div class="setting option">
        <label for="wire-color">Orb color</label>
        <input id="wire-color" type="color" value={values.color} oninput={e => change({color: e.currentTarget.value})} />
      </div>
    {/if}
  {/each}
</div>

<style>
  .effects { padding: 0 5px 4px; font-size: 12px }
  .heading { display: flex; align-items: center; margin: 0 0 6px; gap: 2px; padding: 0; border: none }
  .heading h2 { font-size: 13px; font-weight: 600 }
  .effects button { height: 28px; font-size: 12px; padding: 0 5px; gap: 6px }
  #effects-back :global(svg) { transform: rotate(180deg) }
  .reset { margin-left: auto; color: var(--highlight) }
  .effects > svg { width: 100%; display: block; background: var(--board); border: 1px solid var(--border) }
  .toggles { display: grid; grid-template-columns: 1fr 1fr; gap: 4px; margin: 8px 0 11px }
  .toggles button { background-color: var(--soft); color: var(--sub) }
  .toggles button[aria-checked=true] { background-color: var(--chosen); color: var(--highlight) }
  .toggles i { width: 10px; height: 10px; border-radius: 50%; border: 1px solid; background: transparent; margin: 0 }
  [aria-checked=true] i { background: currentColor; box-shadow: inset 0 0 0 2px var(--chosen) }
  .setting { display: grid; grid-template-columns: 1fr auto; align-items: center; margin-top: 5px }
  .setting label { margin: 0; font-size: 12px; font-weight: 500 }
  .option { margin: 4px 0 10px }
  .option select, .option input { margin: 0; height: 25px; padding: 1px 4px; font-size: 12px }
  .option input { width: 42px; padding: 0 2px; cursor: pointer }
  output { color: var(--sub); font-variant-numeric: tabular-nums }
  .effects input[type=range] { grid-column: 1 / -1; height: 20px; margin: 0; padding: 0; width: 100%; cursor: pointer; accent-color: var(--accent) }
</style>
