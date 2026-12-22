<script lang="ts">
  import Icon from '../../ui/Icon.svelte'
  import { tick } from 'svelte'
  import { applyGlassColor, defaultLightIntensity, glassColorKey, glassColors, glassPalette, readGlassColor } from '../../canvas/glass-settings.ts'
  import ConnectionEffects from './ConnectionEffects.svelte'
  import { defaultGridVisibility, reducedMotion, themes, themeName } from '../../canvas/art/themes.js'
  import type { HeaderAction, SetStyle, SetLevel } from './mountHeader.svelte.ts'

  let { current, dark, intensity, gridVisibility, onlevel, onaction, onstyle }: {
    current: string
    dark: boolean
    intensity: number
    gridVisibility: number
    onlevel: SetLevel
    onaction: HeaderAction
    onstyle: SetStyle
  } = $props()

  let trigger: HTMLButtonElement
  let flow = $state(false)
  let jumps = $state(true)
  let reduced = $state(false)
  let compact = $state(false)
  let effects = $state(false)
  const defaults = Object.fromEntries(Object.entries(themes).map(([key, palette]) => [key, palette[2][1]]))
  let colors = $state(Object.fromEntries(Object.entries(defaults).map(([key, ink]) => [key, readGlassColor(key, ink)])))
  let color = $derived(colors[current])
  let tintLabel = $derived(current === 'draft' ? 'Pencil color' : current === 'plotter' ? 'Ink color' : 'Glass color')

  $effect(() => applyGlassColor(current, color))

  function showTheme(key: string, preview = false) {
    applyGlassColor(key, colors[key])
    onstyle(key, preview)
  }

  function selectColor(value: string) {
    colors[current] = value
    applyGlassColor(current, value)
    try { localStorage.setItem(glassColorKey(current), value) } catch { /* Keep the session color. */ }
  }

  async function showEffects(open: boolean) {
    effects = open
    await tick()
    document.getElementById(open ? 'effects-back' : 'effects-open')?.focus()
  }

  function restore() {
    if (themeName() !== current) showTheme(current, true)
  }

  function opening(event: ToggleEvent & { currentTarget: HTMLDivElement }) {
    if (event.newState === 'closed') {
      effects = false
      return restore()
    }
    const { geometry, jumps: lines, studioMode } = document.documentElement.dataset
    flow = geometry === 'flow'
    jumps = lines !== 'off'
    reduced = reducedMotion()
    compact = studioMode === 'on'
    event.currentTarget.style.setProperty('--anchor-x', trigger.getBoundingClientRect().left + 'px')
  }
</script>

{#snippet level(id: string, name: string, value: number, max: number, initial: number, set: (n: number) => void)}
  <div class="lighting">
    <label for={id}>{name}</label>
    <output for={id}>{value ? value + '%' : 'Off'}</output>
    <button aria-label={'Reset ' + name.toLowerCase()} onclick={() => set(initial)}>Reset</button>
    <input {id} type="range" min="0" {max} step="5" {value}
      aria-valuetext={value ? value + '%' : 'Off'} oninput={e => set(e.currentTarget.valueAsNumber)} />
  </div>
{/snippet}

<button class="icon" title="Appearance" aria-label="Appearance" popovertarget="appearance" bind:this={trigger}>
  <Icon name="gear" />
</button>

<div id="appearance" popover="auto" onbeforetoggle={opening} role="group" aria-label="Appearance">
  {#if effects}
    <ConnectionEffects {reduced} onback={() => showEffects(false)} />
  {:else}
  <div class="pair" role="group" aria-label="Color mode">
    <button aria-pressed={!dark} onclick={e => onaction('light', e.currentTarget)}><Icon name="sun" size={15} />Light</button>
    <button aria-pressed={dark} onclick={e => onaction('dark', e.currentTarget)}><Icon name="moon" size={15} />Dark</button>
  </div>
  <button class="toggle" role="switch" aria-checked={reduced} title="Use fixed reflections and static connection highlights"
    onclick={e => { reduced = !reduced; onaction('motion', e.currentTarget) }}>
    <Icon name="motion" size={16} />Reduced motion
  </button>
  <h2>Theme</h2>
  {#each Object.entries(themes) as [key, palette]}
    {@const [bg] = palette[dark ? 2 : 1]}
    {@const ink = glassPalette(colors[key], key)[dark ? 'accent' : 'day']}
    <button class="theme" aria-pressed={current === key}
      onpointerenter={e => { if (e.pointerType === 'mouse' && key !== current) showTheme(key, true) }}
      onpointerleave={restore}
      onclick={() => showTheme(key)}>
      <svg width="26" height="18" viewBox="0 0 26 18" aria-hidden="true">
        <rect x=".5" y=".5" width="25" height="17" rx="4" fill={bg} stroke="var(--edge)" />
        <path d="M6 6h7v6h7" fill="none" stroke={ink} stroke-width="1.5" />
        <g fill={ink}><circle cx="6" cy="6" r="2.5" /><circle cx="20" cy="12" r="2.5" /></g>
      </svg>
      {palette[0]}
      {#if current === key}<Icon name="check" size={15} />{/if}
    </button>
  {/each}
  <div class="lighting" role="group" aria-label={tintLabel}>
    <label for="glass-color">{tintLabel}</label>
    <output for="glass-color">{glassPalette(color, current).name}</output>
    <button aria-label={'Reset ' + tintLabel.toLowerCase()} onclick={() => selectColor(defaults[current])}>Reset</button>
    <div class="colors">
      {#each glassColors as item}
        <button class="swatch" style:--swatch={dark ? item.accent : item.day} aria-label={item.name}
          title={item.name} aria-pressed={color === item.accent} onclick={() => selectColor(item.accent)}>
          {#if color === item.accent}<Icon name="check" size={14} />{/if}
        </button>
      {/each}
      <input type="color" id="glass-color" title={'Custom ' + tintLabel.toLowerCase()} aria-label={'Custom ' + tintLabel.toLowerCase()}
        value={color} oninput={e => selectColor(e.currentTarget.value)} />
    </div>
  </div>
  {@render level('glass-intensity', 'Light intensity', intensity, 150, defaultLightIntensity, v => onlevel('glassIntensity', v))}
  {@render level('grid-visibility', 'Grid visibility', gridVisibility, 100, defaultGridVisibility, v => onlevel('gridVisibility', v))}
  <h2>Shapes</h2>
  <div class="pair" role="group" aria-label="Shapes">
    <button aria-pressed={!flow} onclick={e => { flow = false; onaction('cards', e.currentTarget) }}>
      <Icon name="box" size={15} />Cards
    </button>
    <button aria-pressed={flow} onclick={e => { flow = true; onaction('flow', e.currentTarget) }}>
      <Icon name="flow" size={15} />Flowchart
    </button>
  </div>
  <button class="toggle" role="switch" aria-checked={jumps}
    onclick={e => { jumps = !jumps; onaction('jumps', e.currentTarget) }}>
    <Icon name="connect" size={16} />Line jumps
  </button>
  <button id="effects-open" onclick={() => showEffects(true)}>
    <Icon name="flow" size={16} />Connection effects<Icon name="right" size={15} />
  </button>
  <button class="toggle" role="switch" aria-checked={compact} title="Compact panels and cards"
    onclick={e => { compact = !compact; onaction('studio', e.currentTarget) }}>
    <Icon name="grid" size={16} />Studio mode
  </button>
  <h2>About</h2>
  <a href="https://github.com/kbrock84/braki" target="_blank" rel="noopener noreferrer">
    <Icon name="code" size={16} />Braki on GitHub<Icon name="open" size={15} />
  </a>
  {/if}
</div>

<style>
  #appearance {
    --anchor-y: calc(var(--header) + 5px);
    position: fixed;
    inset: var(--anchor-y) auto auto clamp(8px, var(--anchor-x), 100vw - 252px);
    margin: 0;
    width: min(244px, 100vw - 16px);
    max-height: calc(100dvh - var(--anchor-y) - 8px);
    padding: 9px;
    overflow: auto;
    background: var(--bg);
    color: var(--ink);
    border: 1px solid var(--edge);
    border-radius: 12px;
    box-shadow: 0 8px 26px #0002, var(--lift);
  }
  h2 { margin: 12px 8px 5px; color: var(--sub); font-size: 12px; font-weight: 600 }
  a {
    display: flex; align-items: center; gap: 8px; padding: 0 9px; min-height: 31px;
    color: var(--ink); text-decoration: none; font-size: 13px; font-weight: 500;
  }
  a :global(svg:last-child) { margin-left: auto; color: var(--sub) }
  a:hover { background: var(--soft); color: var(--highlight) }
  a:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px }
  #appearance button { height: 31px; width: 100%; gap: 8px; padding: 0 9px; font-size: 13px; border-radius: 6px }
  #appearance button:focus-visible { outline-offset: -2px }
  .pair { display: grid; grid-template-columns: 1fr 1fr; padding: 3px; border-radius: 8px; background: var(--soft) }
  #appearance .pair button { height: 28px; gap: 5px; padding: 0 3px; color: var(--sub); font-size: 12px }
  #appearance .pair button:is(:hover, [aria-pressed=true]) { color: var(--ink) }
  #appearance .pair button[aria-pressed=true] { background: var(--bg); border-color: var(--border); box-shadow: var(--lift) }
  .theme, .toggle { justify-content: flex-start }
  #effects-open :global(svg:last-child) { margin-left: auto }
  .theme[aria-pressed=true] { background: var(--chosen); color: var(--highlight) }
  #appearance .theme svg { width: 26px; height: 18px }
  .theme :global(svg + svg) { margin-left: auto }
  .lighting { display: grid; grid-template-columns: 1fr auto auto; gap: 0 8px; align-items: center; margin: 8px 8px 0; font-size: 12px }
  .lighting output { font-variant-numeric: tabular-nums; color: var(--sub) }
  .lighting label { margin: 0; font-size: 12px }
  #appearance .lighting button { height: 24px; padding: 0 4px; font-size: 12px; color: var(--highlight) }
  #appearance .lighting input[type=range] { grid-column: 1 / -1; width: 100%; height: 20px; margin: 0; cursor: pointer; accent-color: var(--accent) }
  .colors { grid-column: 1 / -1; display: flex; align-items: center; justify-content: space-between; padding: 4px 0 }
  #appearance .colors .swatch { width: 22px; height: 22px; padding: 0; color: var(--board); border-radius: 4px }
  #appearance #glass-color { width: 26px; height: 24px; margin: 0; padding: 1px; cursor: pointer }
  .pair + .toggle { margin-top: 6px }
  .toggle::after {
    content: '';
    margin-left: auto;
    width: 28px;
    height: 16px;
    border-radius: 9px;
    background: radial-gradient(circle at 8px, var(--bg) 5px, transparent 5.75px) var(--sub);
  }
  .toggle[aria-checked=true]::after {
    background: radial-gradient(circle at 20px, var(--bg) 5px, transparent 5.75px) var(--highlight);
  }
</style>
