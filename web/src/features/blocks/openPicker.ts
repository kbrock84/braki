import { render } from '../../blood.js'
import { sprite } from '../../canvas/art/art.js'
import { modal } from '../../ui/ui.js'
import { matchingBlocks, type Catalog } from './catalog.ts'

export function mountPicker(target: HTMLElement, catalog: Catalog, choose: (kind: string) => void, browse?: () => void) {
  const all = !browse
  target.insertAdjacentHTML('beforeend', render('workspace', { view: 'picker', all }))
  const input = target.querySelector<HTMLInputElement>(all ? '#filter' : '#search')!
  const grid = target.querySelector<HTMLElement>(all ? '#all' : '#blocks')!

  function draw() {
    const results = matchingBlocks(catalog, input.value, all)
    const searching = !!input.value.trim()
    grid.innerHTML = render('workspace', { view: 'results', results, all, searching })
    // Only the editor's registered catalog can supply SVG artwork.
    const buttons = grid.querySelectorAll<HTMLButtonElement>('[data-kind]')
    buttons.forEach((button, i) => {
      const { kind } = results[i]
      button.insertAdjacentHTML('afterbegin', sprite(kind))
      button.onclick = () => choose(kind)
      button.ondragstart = e => e.dataTransfer?.setData('application/braki', kind)
    })
    if (browse && !searching) grid.querySelector<HTMLButtonElement>('.moreBlocks')!.onclick = browse
  }

  input.oninput = draw
  input.onkeydown = event => {
    if (event.isComposing) return
    if (event.key === 'Enter') {
      event.preventDefault()
      event.stopPropagation()
      grid.querySelector<HTMLButtonElement>('[data-kind]')?.click()
    } else if (event.key === 'Escape' && input.value) {
      event.preventDefault()
      event.stopPropagation()
      input.value = ''
      draw()
    }
  }
  draw()
  if (all) input.focus()
  return draw
}

export function openPicker(title: string, catalog: Catalog, choose: (kind: string) => void) {
  const dialog = modal(title, '', 'catalog')
  mountPicker(dialog, catalog, kind => {
    dialog.close()
    choose(kind)
  })
}
