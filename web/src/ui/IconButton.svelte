<script lang="ts">
  import type { icons } from './ui.js'
  import Icon from './Icon.svelte'

  interface Props {
    icon: keyof typeof icons
    title: string
    label?: string
    class?: string
    pressed?: boolean
    onpress: (button: HTMLButtonElement) => void
  }

  let { icon, title, label, class: style = '', pressed, onpress }: Props = $props()
</script>

<button type="button" class={style} class:icon={!label} class:active={pressed}
  aria-pressed={pressed} aria-label={title} {title} onclick={event => onpress(event.currentTarget)}>
  <Icon name={icon} />
  {#if label}<span>{label}</span>{/if}
</button>
