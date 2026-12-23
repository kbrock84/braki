import {render} from '../../blood.js'
import {diagrams,matches,type Mode,type Result} from './results.ts'
import type {SidebarState} from '../workspace/mountSidebar.ts'
import './palette.css'

export function mountPalette(navigation:SidebarState, getCommands:()=>Result[]) {
  const modifier = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl'
  let mode: Mode, results:Result[] = [], actions:Result[] = [], active = -1
  let dialog: HTMLDialogElement, input: HTMLInputElement
  function draw(query:string,initial:boolean) {
    const items = mode === 'actions' ? actions : diagrams(navigation.local,navigation.disk,navigation.folder)
    results = matches(items,query)
    const template = document.createElement('template')
    template.innerHTML = render('palette',{diagrams:mode === 'diagrams',modifier,
      items: results.map(({label,icon,group,current,path,shortcut})=>({
        label,icon,group,current:!!current,path:path || '',shortcut:shortcut || ''
      }))})
    const next = template.content.querySelector('dialog')!
    if (!dialog) {
      dialog = next
      document.body.append(dialog)
      dialog.onclick = click
      dialog.onpointermove = e => {
        const item = (e.target as Element).closest('[role=option]')
        if (item) move(Number(item.id.slice(7)),false)
      }
    } else if (initial) {
      dialog.setAttribute('aria-label',next.getAttribute('aria-label')!)
      dialog.replaceChildren(...next.childNodes)
    } else {
      for (const sel of ['#palette-list','.hints']) dialog.querySelector(sel)!.replaceWith(next.querySelector(sel)!)
    }
    input = dialog.querySelector('input')!
    active = -1
    move(results.length ? 0 : -1)
  }
  function open(next:Mode) {
    mode = next
    actions = mode === 'actions' ? getCommands() : []
    draw('',true)
    input.oninput = () => draw(input.value,false)
    input.onkeydown = event => {
      if (event.isComposing) return
      if (event.key === 'Enter') {
        event.preventDefault()
        event.stopPropagation()
        choose(active)
      } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault()
        const n = results.length
        if (n) move((active+(event.key === 'ArrowDown'?1:-1)+n)%n)
      }
    }
    if (!dialog.open) dialog.showModal()
    input.focus()
  }
  function move(index:number,scroll=true) {
    dialog.querySelector('[aria-selected=true]')?.setAttribute('aria-selected','false')
    active = index
    const item = index >= 0 ? dialog.querySelector('#result-'+index) : null
    if (!item) return input.removeAttribute('aria-activedescendant')
    input.setAttribute('aria-activedescendant',item.id)
    item.setAttribute('aria-selected','true')
    if (scroll) item.scrollIntoView({block:'nearest'})
  }
  function choose(index:number) {
    const result = results[index]
    if (result) {dialog.close();result.choose()}
  }
  function click(e: MouseEvent) {
    const button = (e.target as Element).closest('button')
    if (!button) return
    if (button.dataset.mode) open(button.dataset.mode as Mode)
    else if (button.id) choose(Number(button.id.slice(7)))
    else dialog.close()
  }
  return {open,isOpen:()=>!!dialog?.open}
}
