import { artwork, replace, visual } from '../../diagram/model.js'
import { esc,icon } from '../../ui/ui.js'

// These are the language's named colors. "Auto" inherits the block type.
export const palette={
  gray:'#64748b',red:'#dc3d43',orange:'#e8702a',yellow:'#d39e00',green:'#2f9e5b',
  teal:'#0d949e',blue:'#3b7ddd',purple:'#8257d9',pink:'#d6489a'
}
export const isColor = word => Object.hasOwn(palette,word)||/^#(?:[\da-f]{3}|[\da-f]{6})$/i.test(word)
export function colorOf(node) {
  const value=node.source.looks.findLast(visual(isColor))
  if (!value) return null
  return palette[value]|| (value.length===4?'#'+[...value.slice(1)].map(c=>c+c).join(''):value).toLowerCase()
}

// Named colors follow the current theme in both SVG and the live editor.
// Custom hex colors are literal, including values that match a palette entry.
const paint=word=>'var(--task'+word[0].toUpperCase()+word.slice(1)+')'
export function accentOf(node) {
  const value=node.source.looks.findLast(visual(isColor))
  return Object.hasOwn(palette,value)?paint(value):colorOf(node)
}
const types={
  input:'orange',io:'orange',queue:'orange',worker:'orange',file:'orange',doc:'orange',
  prompt:'purple',ai:'purple',claude:'purple',gpt:'purple',grok:'purple',client:'purple',app:'purple',
  ask:'yellow',if:'yellow',note:'yellow',timer:'yellow',wait:'yellow',
  db:'blue',database:'blue',run:'blue',terminal:'blue',cli:'blue',test:'blue',script:'blue',
  end:'green',deploy:'green',ok:'green',start:'green',runtime:'green',
  group:'teal',api:'teal',service:'teal',gateway:'teal',server:'teal',
  err:'red',error:'red',chat:'pink',external:'pink',email:'pink',module:'gray'
}
export const typeColor=type=>paint(Object.hasOwn(types,type)?types[type]:'cyan')
export function taskColor(node,data){
  if(!node)return 'var(--wire)'
  return accentOf(node)||typeColor(data?.architecture?.nodes?.[node.id]?.type||artwork(node))
}

// Edit only the final look list. Quoted commands and labels can contain
// parentheses, braces, color names, and references of their own.
export function restyle(text,node,value,matches) {
  const {range:[start,end],labelRange,looks}=node.source
  const tail=node.kind==='group'?text.indexOf('{',labelRange[1]):end
  const section=text.slice(start,tail).trimEnd()
  const replaceWord=visual(matches)
  const words=looks.filter((w,i)=>!replaceWord(w,i,looks))
  if (value) words.push(value)
  const style=words.length?'('+words.join(' ')+')':''
  const at=section.endsWith(')')&&(looks.length || section.endsWith('()'))?section.lastIndexOf('('):section.length
  return replace(text,[start+at,start+section.length],style)
}

const swatches={auto:null,...palette}
// The native color picker needs the resolved value of a named CSS color.
export function resolvedColor(paint,fallback){
  if(paint?.startsWith('#'))return paint
  const name=paint?.match(/^var\((--\w+)\)$/)?.[1]
  if(name&&globalThis.getComputedStyle){
    const hex=getComputedStyle(document.documentElement).getPropertyValue(name).trim()
    if(/^#[\da-f]{6}$/i.test(hex))return hex
  }
  return fallback
}
// Preserve hue while giving lettering more contrast than the glass edge.
export function noteInk(node,explicit) {
  if(typeof explicit==='string'&&/^#[\da-f]{6}$/i.test(explicit))return explicit
  const {theme,style}=globalThis.document?.documentElement.dataset||{}
  const edge=accentOf(node)||(style==='blackglass'?'var(--noteEdge)':taskColor(node))
  const color=resolvedColor(edge,colorOf(node)||palette.yellow)
  const rgb=color.slice(1).match(/../g).map(pair=>parseInt(pair,16))
  const min=Math.min(...rgb), range=Math.max(...rgb)-min
  if(range<10)return theme==='dark'?'#f3f5fb':'#222632'
  const low=theme==='dark'?132:0, high=theme==='dark'?255:111
  return '#'+rgb.map(c=>Math.round(low+(c-min)/range*(high-low)).toString(16).padStart(2,'0')).join('')
}
function selection(n) {
  const active=colorOf(n)
  const name=n.source.looks.findLast(visual(isColor))
  const word=active?(Object.hasOwn(palette,name)?name:'Custom'):'auto'
  return {active,word,hex:resolvedColor(taskColor(n),active||n.color||palette.gray)}
}

// Draw the extra palette from the file itself, so agent-authored colors and
// colors used inside a collapsed sub-diagram are immediately reusable.
export function colorPanel(n,nodes) {
  const {active,word:selected,hex}=selection(n)
  const shared=new Set(nodes.filter(other=>other.id!==n.id).map(colorOf))
  for (const color of Object.values(swatches)) shared.delete(color)
  return `<div class="colorPanel">
    <div class="colorTitle"><b>Block color</b><small>${esc(selected)}</small></div>
    <div class="swatches">${Object.entries(swatches).map(([word,value])=>
      `<button type="button" class="swatch" aria-label="${word==='auto'?'Reset color':word}" aria-pressed="${selected===word}" title="${word==='auto'?'Use type default':word+' · '+resolvedColor(paint(word),value)}" data-color="${value?word:''}" style="--swatch:${value?paint(word):'var(--bg)'}">${value?icon('check',14):''}</button>`
    ).join('')}</div>
    <div class="custom"><input aria-label="Custom block color" type="color" value="${hex}">
      <input type="text" aria-label="Hex color" maxlength="7" value="${hex}" spellcheck="false" placeholder="#64748b">
      <button type="button" data-color="" title="Use type default">Reset</button>
    </div>
    ${shared.size?`<div class="sharedColors"><small>In this diagram</small><div>${[...shared].map(c=>
      `<button type="button" class="swatch" data-color="${c}" title="${c}" aria-label="Use ${c}" aria-pressed="${active===c}" style="--swatch:${c}">${icon('check',14)}</button>`
    ).join('')}</div></div>`:''}
  </div>`
}

export function bindColor(panel,n,set) {
  const el=panel.querySelector('.colorPanel')
  const picker=el.querySelector('[type=color]'), hex=el.querySelector('[type=text]')
  const apply=value=>{
    if(!set(value)) return
    // Replacing the focused input fires another change event during Enter.
    // Keep the controls mounted so keyboard focus and pending edits survive.
    const selected=selection(n)
    el.querySelector('.colorTitle small').textContent=selected.word
    for (const b of el.querySelectorAll('.swatch')) {
      const color=b.dataset.color||'auto'
      b.setAttribute('aria-pressed',color===selected.word||color===selected.active)
    }
    hex.setCustomValidity('')
    hex.value=picker.value=selected.hex
  }
  for (const b of el.querySelectorAll('[data-color]')) b.onclick=()=>apply(b.dataset.color)
  picker.oninput=()=>hex.value=picker.value
  picker.onchange=()=>apply(picker.value)
  function useHex() {
    const value='#'+hex.value.trim().replace(/^#/,'')
    if (!isColor(value)) {
      hex.setCustomValidity('Use three or six hexadecimal digits, for example #5b21b6.')
      hex.reportValidity()
      return
    }
    if (value.toLowerCase()!==colorOf(n)) apply(value.toLowerCase())
    else hex.value=colorOf(n)
  }
  hex.oninput=()=>hex.setCustomValidity('')
  hex.onchange=useHex
  hex.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();useHex()}}
}
