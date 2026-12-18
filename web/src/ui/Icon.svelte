<script lang="ts">
  import { icons } from './ui.js'

  let { name, size = 18 }: { name: keyof typeof icons, size?: number } = $props()
</script>

<svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"
  fill={name === 'pointer' || name === 'play' ? 'currentColor' : 'none'}
  stroke="currentColor" stroke-width={name === 'more' ? 3 : 1.75}
  stroke-linecap="round" stroke-linejoin="round">
  <path d={icons[name]} />
</svg>
