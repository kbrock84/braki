import { esc } from '../../ui/ui.js'
import { artwork, subtitle, visual } from '../../diagram/model.js'
import { colorOf, taskColor } from './color.js'
import { sprite } from './art.js'
import { fitLabel, studioMode, themeName } from './themes.js'
import { glassSurface } from './reflections.js'

const truncate = (s,max) => esc([...s].length>max?[...s].slice(0,max-1).join('')+'…':s)
// Grow a busy node's silhouette while keeping its text and icon at 1:1.
export function layers(body,content,box){
  if(!box?.natural)return body+content
  const {w,h}=box.natural
  return `<g transform="scale(${box.w/w} ${box.h/h})">${body}</g>
    <g transform="translate(${(box.w-w)/2} ${(box.h-h)/2})">${content}</g>`
}
export function cardFrame(ink) {
  if (themeName()==='draft') {
    return glassSurface('M1 1H225V81H1Z',ink)+`
      <path d="M-4 1H230M1 -5V87M225 -4V86M-5 81H231" fill="none" stroke="var(--accent)" opacity=".74" stroke-width="1"/>
      <path d="M0 3L227 1.8M2 83L224 81.8M3 0L2 83" fill="none" stroke="var(--accent)" opacity=".29"/>`
  }
  if (themeName()==='plotter') {
    const outline='M7 1H219Q225 1 225 7V75Q225 81 219 81H7Q1 81 1 75V7Q1 1 7 1Z'
    return glassSurface(outline,ink)+`<path d="M7 1H8V81H7Q1 81 1 75V7Q1 1 7 1Z" fill="${ink}"/>`
  }
  return glassSurface('M1 1H225V81H1Z',ink)
}
export function card(n,art,box) {
  const ink=taskColor(n)
  const size=n.text.length>15?14:16
  return layers(cardFrame(ink),`
    <g transform="translate(10 17)">${art}</g>
    <text x="64" y="37" fill="var(--ink)" font-family="var(--cardFont)" font-weight="600" font-size="${size}"${fitLabel(n.text,size,145)}>${truncate(n.text,18)}</text>
    <text x="64" y="58" font-size="13" font-family="Consolas, monospace" fill="${colorOf(n)?'var(--sub)':ink}">${truncate(subtitle(n),17)}</text>`,box)
}

export const shapes = {
  box:'Rectangle',round:'Rounded rectangle',pill:'Terminator',diamond:'Decision',slant:'Input / output',
  frame:'Subprocess',cylinder:'Database',tube:'Queue',page:'Document',circle:'Circle',
  hexagon:'Hexagon',octagon:'Octagon',triangle:'Triangle',window:'Window',bubble:'Speech bubble'
}
export const isShape = w=>Object.hasOwn(shapes,w)
export const shaped = n => studioMode() && ['db','queue'].includes(n.kind) || n.source.looks.some(visual(isShape)) ||
  globalThis.document?.documentElement.dataset.geometry==='flow' && !['text','note'].includes(n.kind)

export function shape(n) {
  const override=n.source.looks.findLast(visual(isShape))
  if (override) return override
  if (n.kind==='group'||n.file) return 'frame'
  return ({start:'pill',end:'pill',input:'slant',io:'slant',ask:'diamond',if:'diamond',
    db:'cylinder',doc:'page',file:'page',process:'frame',api:'hexagon',queue:'tube',
    err:'octagon',chat:'bubble',screen:'window',browser:'window'})[n.kind] || 'box'
}

export function flowCard(n,art,ink=taskColor(n),box,writing) {
  const d={
    diamond:'M113 1 224 41 113 81 2 41Z',
    hexagon:'M25 2H201L224 41 201 80H25L2 41Z',
    slant:'M26 2H224L200 80H2Z',
    cylinder:'M11 14C11-2 215-2 215 14V66C215 84 11 84 11 66ZM11 14C11 30 215 30 215 14',
    page:'M3 2H223V69C145 35 90 105 3 69Z',
    frame:'M2 2H224V80H2ZM17 2V80M209 2V80',
    box:'M2 2H224V80H2Z',
    pill:'M42 1H184A40 40 0 0 1 184 81H42A40 40 0 0 1 42 1Z',
    round:'M14 1H212Q224 1 224 13V69Q224 81 212 81H14Q2 81 2 69V13Q2 1 14 1Z',
    circle:'M113 1a40 40 0 1 1 0 80 40 40 0 1 1 0-80Z',
    triangle:'M113 1 224 80H2Z',
    octagon:'M24 2H202L224 24V58L202 80H24L2 58V24Z',
    tube:'M19 2H207C229 2 229 80 207 80H19C-3 80-3 2 19 2ZM207 2C185 2 185 80 207 80',
    window:'M2 2H224V80H2ZM2 18H224M11 10h1M19 10h1M27 10h1',
    bubble:'M16 2H210Q224 2 224 16V55Q224 69 210 69H62L40 81V69H16Q2 69 2 55V16Q2 2 16 2Z'
  }
  const kind=shape(n)
  const narrow=['circle','diamond','triangle'].includes(kind)
  const max=kind==='circle'?8:narrow?16:21
  const label=n.text||'Untitled'
  const size=narrow?13:label.length>15?14:16
  const available=kind==='circle'?62:narrow?126:174
  const baseline={diamond:50,cylinder:65,window:64,page:51,bubble:54,triangle:65,circle:56}[kind]||58
  const iconSize=narrow?22:29
  const iconY={diamond:17,triangle:23,circle:15,cylinder:24,window:21,page:6,bubble:9}[kind]||11
  const pencil=themeName()==='draft' ? `<path d="${d[kind]}" transform="translate(.7 .8)" fill="none" stroke="var(--accent)" opacity=".56"/>` : ''
  return layers(glassSurface(d[kind],ink)+pencil,writing?`<g class="flowIcon" transform="translate(104 ${iconY}) scale(.75)">${art}</g>`:`
    <g class="flowIcon" transform="translate(${113-iconSize/2} ${iconY}) scale(${iconSize/24})">${art||sprite(artwork(n),24,ink)}</g>
    <text x="113" y="${baseline}" fill="var(--ink)" font-size="${size}" font-family="var(--cardFont)" font-weight="600" text-anchor="middle"${fitLabel(label,size,available)}>${truncate(label,max)}</text>`,box)+(writing||'')
}

// Insets keep incoming and outgoing arrowheads on sloped boundaries.
export function insets(node,across,flat,sign) {
  if (!shaped(node)) return 0
  const kind=shape(node)
  if (kind==='diamond') return Math.abs(across)*(flat?111/40:40/111)
  if (kind==='slant' && flat) return 12+sign*across*24/78
  if (kind==='circle') return (flat?111:40)-Math.sqrt(Math.max(0,1600-across*across))
  if (kind==='cylinder') return flat?9:Math.pow(across/102,2)*12
  if (kind==='page' && sign>0 && !flat) return 12
  if (kind==='bubble' && sign>0 && !flat) return 12
  if (kind==='triangle') return flat?(39-across)*111/79:sign<0?Math.abs(across)*79/111:1
  if (kind==='hexagon' && flat) return 23*Math.abs(across)/39
  return 0
}
