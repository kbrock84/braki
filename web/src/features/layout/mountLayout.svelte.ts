import { mount } from 'svelte'
import LayoutControl from './LayoutControl.svelte'

export type LayoutChoice = { method: string, direction: string }

export function mountLayout(target: HTMLElement, choose: (choice: LayoutChoice) => void) {
  const state = $state({ method: 'auto', direction: 'source' })
  mount(LayoutControl, { target, props: { state, choose } })
  return state
}
