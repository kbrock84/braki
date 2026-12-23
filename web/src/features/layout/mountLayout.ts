import { reactive, render } from '../../blood.js'
import './layout.css'

export type LayoutChoice = { method: string, direction: string }

export function mountLayout(target: HTMLElement, choose: (choice: LayoutChoice) => void) {
  const state = reactive({method:'auto', direction:'source'}, draw)
  function draw(next: LayoutChoice) {
    const template = document.createElement('template')
    template.innerHTML = render('layout', next)
    const panel = target.querySelector('#layout-options')
    if (!panel) {
      target.replaceChildren(template.content)
      target.querySelector('#layout-options')!.addEventListener('beforetoggle', event => {
        if ((event as ToggleEvent).newState !== 'open') return
        const rect = target.querySelector('.apply')!.getBoundingClientRect()
        const style = (event.currentTarget as HTMLElement).style
        style.setProperty('--x', rect.left + 'px')
        style.setProperty('--y', rect.bottom + 9 + 'px')
      })
      return
    }
    // Preserve the popover and keyboard focus as the choice changes.
    const apply = target.querySelector('button')!
    const update = template.content.querySelector('button')!
    apply.title = update.title
    apply.replaceChildren(...update.childNodes)
    for (const button of panel.querySelectorAll('button')) {
      const key = button.dataset.method ? 'method' : 'direction'
      const changed = template.content.querySelector('button[data-'+key+'="'+button.dataset[key]+'"]')!
      button.setAttribute('aria-pressed',changed.getAttribute('aria-pressed')!)
      button.replaceChildren(...changed.childNodes)
    }
  }
  target.addEventListener('click', e => {
    const button = (e.target as Element).closest('button')
    if (!button) return
    const {method,direction} = button.dataset
    if (method || direction) choose({method:method ?? state.method,direction:direction ?? state.direction})
  })
  draw(state)
  return state
}
