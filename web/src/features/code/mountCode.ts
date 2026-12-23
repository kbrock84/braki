import {render, reactive} from '../../blood.js'
import {highlight} from './highlight.js'
import './code.css'

interface Issue {
  file: string
  line: number
  message: string
  hint?: string
  error: boolean
}

export interface CodeActions {
  onedit: (source: string) => void
  onissue: (index: number) => void
  onaction: (action: 'preview' | 'copy' | 'nameSystems', anchor: HTMLButtonElement) => void
}

export interface CodeState {
  filename: string
  source: string
  issues: Issue[]
  canNameBlocks: boolean
}

export function mountCode(target: HTMLElement, actions: CodeActions) {
  const state = reactive({ filename:'', source:'', issues:[], canNameBlocks:false } as CodeState, draw)
  let previous = '', source: string | undefined
  let input: HTMLTextAreaElement, gutter: HTMLPreElement, syntax: HTMLPreElement
  function syncScroll() {
    gutter.scrollTop = syntax.scrollTop = input.scrollTop
    syntax.scrollLeft = input.scrollLeft
  }
  function draw({filename, source:text, issues, canNameBlocks}: CodeState) {
    const html = render('code', {filename, canNameBlocks, issues:issues.map(i => ({
      file:i.file ?? '', line:i.line ?? 0, message:i.message, hint:i.hint ?? '', error:!!i.error
    }))})
    if (!html) throw Error('Invalid editor state')
    if (!previous) {
      target.innerHTML = html
      input = target.querySelector('textarea')!
      gutter = target.querySelector('#lines')!
      syntax = target.querySelector('#highlight')!
      input.oninput = () => actions.onedit(input.value)
      input.onscroll = syncScroll
    } else if (previous !== html) {
      // Keep the live textarea and its selection, composition and native undo history.
      const next = document.createElement('template')
      next.innerHTML = html
      for (const sel of ['.sectionHead','#issues']) {
        const before = target.querySelector(sel)!, after = next.content.querySelector(sel)!
        if (!before.isEqualNode(after)) before.replaceWith(after)
      }
    }
    previous = html
    if (source === text) return
    source = text
    if (input.value !== text) input.value = text
    gutter.textContent = text.split('\n').map((_,i)=>i+1).join('\n')
    syntax.innerHTML = highlight(text)
    syncScroll()
  }
  target.onclick = event => {
    const button = (event.target as Element).closest('button')
    if (!button) return
    if (button.dataset.issue) actions.onissue(Number(button.dataset.issue))
    if (button.dataset.code) actions.onaction(button.dataset.code as Parameters<CodeActions['onaction']>[0],button)
  }
  return {state,pane:{
    resetScroll() {
      input.scrollTop = input.scrollLeft = 0
      syncScroll()
    },
    async focus(range?:[number,number]) {
      await Promise.resolve()
      input.focus()
      if (!range) return
      input.setSelectionRange(...range)
      const line = input.value.slice(0,range[0]).split('\n').length
      input.scrollTop = Math.max(0,line-4)*parseFloat(getComputedStyle(input).lineHeight)
      syncScroll()
    }
  }}
}
