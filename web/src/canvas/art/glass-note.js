import { esc } from '../../ui/ui.js'
import { W, H } from '../../diagram/model.js'
import { genericFonts, noteFont } from '../../diagram/notes.js'
import { glassSurface } from './reflections.js'

const handwriting = "'Segoe Print', 'Bradley Hand', 'Chalkboard SE', 'Segoe UI', sans-serif"
let pen

// Wrap at the actual writing width, including long URLs and explicit newlines.
// Keep the lettering at its natural size when a note is stretched.
function* wrap(name, fits) {
  for (const paragraph of name.split(/\r?\n/)) {
    let line = ''
    for (const word of paragraph.trim().split(/\s+/)) {
      const candidate = line ? line+' '+word : word
      if (fits(candidate)) {
        line = candidate
        continue
      }
      if (line) {
        yield line
        line = ''
      }
      if (fits(word)) {
        line = word
        continue
      }
      for (const char of word) {
        if (line && !fits(line+char)) {
          yield line
          line = ''
        }
        line += char
      }
    }
    yield line
  }
}

export function noteWriting(name, {w,h}, glass, raw, shaped=false) {
  pen ??= globalThis.document?.createElement?.('canvas').getContext('2d')
  const style=noteFont(raw)
  const fallback = glass ? handwriting : 'Segoe UI, Arial, sans-serif'
  const font = !style.family ? fallback : genericFonts.includes(style.family) ? style.family :
    '"'+style.family+'", '+fallback
  const size = style.size || (glass ? 15 : 14)
  const weight = style.bold ? 700 : style.family ? 400 : glass ? 600 : 500
  const italic = style.italic ? 'italic' : 'normal'
  const decoration = [style.underline && 'underline',style.strike && 'line-through'].filter(Boolean).join(' ')
  const ink = style.color || (glass?'var(--noteInk)':'var(--ink)')
  if (pen) pen.font = italic+' '+weight+' '+size+'px '+font
  const pad = shaped ? Math.round(w*.21) : 16
  const fits = line => (pen ? pen.measureText(line).width : line.length * size*.55) <= w-2*pad
  const step = Math.round(size*1.32)
  const rows = Math.max(1,Math.floor((h-(shaped?45:22))/step))
  const lines = []
  for (const line of wrap(name,fits)) {
    if (lines.length === rows) {
      const last = [...lines.pop()]
      while (last.length && !fits(last.join('')+'…')) last.pop()
      lines.push(last.join('')+'…')
      break
    }
    lines.push(line)
  }
  const y = shaped ? (h-(lines.length-1)*step)/2+size*.35+11 :
    glass ? size+9+Math.min(2,rows-lines.length)*step/2 : size+12
  const [x,anchor] = style.align==='center' ? [w/2,'middle'] : style.align==='right' ? [w-pad,'end'] : [pad,'start']
  return `<g class="noteWriting" fill="${ink}" font-family="${esc(font)}" font-size="${size}" font-weight="${weight}"
    font-style="${italic}" text-decoration="${decoration||'none'}" text-anchor="${anchor}">
    ${lines.map((line,i)=>`<text x="${x}" y="${y+i*step}">${esc(line)}</text>`).join('')}
  </g>`
}

export function glassNote(accent, box) {
  const {w,h} = box
  const edge = accent || 'var(--noteEdge)'
  const marker = accent || 'var(--highlight)'
  return `<g class="glassNote" style="--tone:${edge}">
    ${glassSurface(`M2 2H${w-2}V${h-5}H2Z`, edge, {note:true})}
    <path d="M3 ${h-7}H${w-3}v3H3Z" fill="${edge}" opacity=".45"/>
    <path d="M3 3H${w-3}L${w*.7} 16L3 8Z" fill="white" opacity=".022"/>
    <path d="M${w-39} 3h28l-39 ${h-11}h-28Z M${w-7} 3h4l-39 ${h-11}h-4Z" fill="white" opacity=".016"/>
    ${[[9,9],[w-9,9],[9,h-12],[w-9,h-12]].map(([x,y]) => `
      <circle cx="${x}" cy="${y}" r="2.1" fill="url(#braki-rim)" stroke="${edge}" stroke-width=".7"/>`).join('')}
    <g transform="translate(${w-W} ${h-H})">
      <path d="M137 76H204L202 80H139Z" fill="${edge}"/>
      <path d="M137 76H204" stroke="white" stroke-opacity=".75"/>
      <path d="M145 73H161" stroke="var(--noteInk)" stroke-width="3.5" stroke-linecap="round"/>
      <path d="M170 73H195" stroke="${marker}" stroke-width="4" stroke-linecap="round"/>
      <path d="M176 71V75M190 71V75" stroke="var(--paper)" stroke-width="1.5"/>
    </g>
  </g>`
}
