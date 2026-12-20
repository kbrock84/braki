import { mount } from 'svelte'
import Palette from './Palette.svelte'
import type { SidebarState } from '../workspace/mountSidebar.svelte.ts'
import type { Result } from './results.ts'

export function mountPalette(navigation: SidebarState, getCommands: () => Result[]) {
  return mount(Palette, { target: document.body, props: { navigation, getCommands } })
}
