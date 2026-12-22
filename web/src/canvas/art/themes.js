import { esc } from '../../ui/ui.js'
import { artwork, subtitle, visual } from '../../diagram/model.js'
import { colorOf, taskColor, typeColor } from './color.js'
import { glass, clips } from './glass.js'

export const themes = {
  studio:['Cobalt',['#f6f8fc','#415ddc'],['#10141e','#87a4ff']],
  modern:['Modern',['#f8f9fc','#6052df'],['#131520','#9888ff']],
  blueprint:['Blueprint',['#edf5ff','#1459aa'],['#143a73','#9cdeff']],
  terminal:['Terminal',['#eff7ed','#086337'],['#040d09','#5ef394']],
  neon:['Neon',['#fcf4ff','#ac1988'],['#0d0a1b','#ef83ff']],
  glass:['Neon glass',['#edf5f7','#00696f'],['#080911','#78fff6']],
  blackglass:['Black Glass',['#f1f2fa','#5d36d8'],['#020205','#ad91ff']],
  pixel:['Pixel art',['#f8f8f3','#d34e19'],['#191a1e','#ff8450']]
}
export const studioMode = () => globalThis.document?.documentElement.dataset.studioMode === 'on'
export const isDark = () => globalThis.document?.documentElement.dataset.theme==='dark'
export const themeName = () => globalThis.document?.documentElement.dataset.style || 'modern'
export const technical = () => ['blueprint','terminal','neon','glass','blackglass'].includes(themeName())
const drawings = {
  input:'M5 3h10l4 4v14H5zM14 3v6h5M9 13h6M9 17h4',
  run:'M3 4h18v16H3zM7 9l3 3-3 3m6 0h4',
  prompt:'M7 6h10a4 4 0 0 1 4 4v6a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4v-6a4 4 0 0 1 4-4zM12 3v3M8 12v2m8-2v2M1 12v3m22-3v3',
  group:'m2 8 10-5 10 5-10 5zM2 12l10 5 10-5M2 16l10 5 10-5',
  db:'M4 6c0-5 16-5 16 0s-16 5-16 0v12c0 5 16 5 16 0V6M4 12c0 5 16 5 16 0',
  ask:'M12 2 22 12 12 22 2 12zM9.8 9.8a2.3 2.3 0 1 1 4 1.5L12 13v.5m0 3v.1',
  end:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M8 12l3 3 5-6',
  start:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M10 8v8l6-4z',
  note:'M3 3h18v12l-6 6H3zM15 21v-6h6M7 8h10M7 12h6',
  chat:'M5 4h14q3 0 3 3v8q0 3-3 3h-7l-6 4v-4H5q-3 0-3-3V7q0-3 3-3M7 10h.1m5 0h.1m5 0h.1',
  deploy:'M6 14Q9 3 21 3q0 12-11 15zM8 10H5l-3 4h4m8 2v3l-4 3v-4m-4-1-3 4 4-2M16 8h.1',
  node:'M3 5h18v14H3zM8 12h8',
  api:'m12 2 9 5v10l-9 5-9-5V7zm0 0v10m0 0 9 5m-9-5-9 5',
}
const alias={claude:'prompt',gpt:'prompt',grok:'prompt',if:'ask',ok:'end',io:'input',terminal:'run'}
function tube(d,ink,width) {
  if (themeName()==='glass') return glass(d,ink,width)
  const path=(line,opacity,blur=0)=>`<path d="${d}" fill="none" stroke="${ink}" stroke-linecap="round" stroke-linejoin="round" stroke-width="${line}" opacity="${opacity}" ${blur?`filter="blur(${blur}px)"`:''}/>`
  return (themeName()==='neon'?path(width*3.2,.48,2)+path(width*1.8,.25):'')+path(width,1)
}
export function symbol(type,size,vector,ink=typeColor(type)) {
  const d=drawings[alias[type]||type]||vector||drawings.node
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="-4 -4 32 32" aria-hidden="true">${tube(d,ink,1.65)}</svg>`
}
const truncate = (s,max) => esc([...s].length>max?[...s].slice(0,max-1).join('')+'…':s)
// Grow a busy node's silhouette while keeping its text and icon at 1:1.
export function layers(body,content,box){
  if(!box?.natural)return body+content
  const {w,h}=box.natural
  return `<g transform="scale(${box.w/w} ${box.h/h})">${body}</g>
    <g transform="translate(${(box.w-w)/2} ${(box.h-h)/2})">${content}</g>`
}
// Thin bright core and wider spill stay aligned when Studio scales the frame.
function crystalEdge(path,ink){
  return `<g fill="none" stroke="${ink}" stroke-linejoin="bevel">
    <path d="${path}" stroke-width="5" opacity=".28" filter="blur(4px)"/>
    <path d="${path}" stroke-width="1.6" opacity=".82"/>
    <path d="${path}" stroke="white" stroke-width=".65" opacity=".42" stroke-dasharray="24 123 7 96"/>
  </g>`
}

function crystalFrame(ink){
  const path='M1 1H224V65L209 81H1Z'
  return `<path d="${path}" fill="var(--card)" fill-opacity=".94"/>
    <path fill="${ink}" opacity=".10" d="M1 1H86L1 40ZM1 81H59L1 67ZM224 15V65L209 81H168Z"/>
    <path fill="white" opacity=".055" d="M1 1H185L1 22ZM182 81L224 44L208 71Z"/>
    <path fill="${ink}" opacity=".42" d="M1 1H46L1 5ZM224 44V65L208 71ZM209 81H182L208 71Z"/>
    <path fill="white" opacity=".72" d="M1 1H67L1 2.5ZM208 71L224 64L209 73Z"/>
    ${crystalEdge(path,ink)}`
}
export function technicalFrame(ink) {
  const style=themeName()
  if(style==='blackglass')return crystalFrame(ink)
  const neon=style==='neon'||style==='glass', terminal=style==='terminal'
  const border=neon?'M17 1H209Q224 1 224 16V65Q224 80 209 80H17Q2 80 2 65V16Q2 1 17 1Z':
    terminal?'M1 1H224V80H1Z':'M1 1H211L225 15V81H1Z'
  const corners=style==='blueprint'?tube('M-2 9V-2H9M215 83h12V72M206 1v17h19',ink,1.5):''
  const outline=style==='glass'?glass(border,ink,4.8,true)+clips():tube(border,ink,neon?1.5:1.2)
  return `<path d="${border}" fill="var(--card)"/>${outline}${corners}`
}
export function technicalCard(n,art,box) {
  const ink=taskColor(n),style=themeName()
  const neon=style==='neon'||style==='glass', terminal=style==='terminal'
  return layers(technicalFrame(ink),`
    <g transform="translate(10 17)">${art}</g>
    <text x="64" y="37" fill="var(--ink)" font-family="${neon||style==='blackglass'?'Segoe UI, sans-serif':'Consolas, monospace'}" font-weight="600" font-size="${n.text.length>15?14:16}">${truncate(n.text,18)}</text>
    <text x="64" y="58" font-size="13" font-family="Consolas, monospace" fill="${colorOf(n)?'var(--sub)':ink}">${terminal?'&gt; ':''}${truncate(subtitle(n),17)}${terminal?' _':''}</text>`,box)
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

export function flowCard(n,art,ink=taskColor(n),box) {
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
  const style=themeName(), path=d[kind], pixel=style==='pixel'
  const narrow=['circle','diamond','triangle'].includes(kind)
  const max=kind==='circle'?8:narrow?16:21
  const label=n.text||'Untitled'
  const baseline={diamond:50,cylinder:65,window:64,page:51,bubble:54,triangle:65,circle:56}[kind]||58
  const iconSize=narrow?22:29
  const iconY={diamond:17,triangle:23,circle:15,cylinder:24,window:21,page:6,bubble:9}[kind]||11
  const outline=style==='glass'?glass(path,ink,4.6,true):
    style==='blackglass'?crystalEdge(path,ink):tube(path,ink,pixel?2.6:2)
  const font=['pixel','blueprint','terminal'].includes(style)?'Consolas, monospace':'Segoe UI, sans-serif'
  return layers(`${pixel?`<path transform="translate(3 3)" fill="var(--shadow)" d="${path}"/>`:''}
    <path d="${path}" fill="var(--card)"/>
    <path d="${path}" fill="${ink}" fill-opacity="${technical()?.05:.13}"/>
    ${outline}`,`
    <g class="flowIcon" transform="translate(${113-iconSize/2} ${iconY}) scale(${iconSize/24})">${art||symbol(artwork(n),24,undefined,ink)}</g>
    <text x="113" y="${baseline}" fill="var(--ink)" font-size="${narrow?13:label.length>15?14:16}" font-family="${font}" font-weight="600" text-anchor="middle">${truncate(label,max)}</text>`,box)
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
