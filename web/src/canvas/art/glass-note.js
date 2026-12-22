import { esc } from '../../ui/ui.js'
import { W, H } from '../../diagram/model.js'
import { genericFonts, noteFont } from '../../diagram/notes.js'
import { glassSurface } from './reflections.js'
import { themeName } from './themes.js'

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
  const crt = themeName()==='crt'
  const screen = crt && glass
  const fallback = crt ? 'Consolas, Menlo, monospace' : glass ? handwriting : 'Segoe UI, Arial, sans-serif'
  const font = !style.family ? fallback : genericFonts.includes(style.family) ? style.family :
    '"'+style.family+'", '+fallback
  const size = style.size || (glass ? 15 : 14)
  const weight = style.bold ? 700 : style.family || crt ? 400 : glass ? 600 : 500
  const italic = style.italic ? 'italic' : 'normal'
  const decoration = [style.underline && 'underline',style.strike && 'line-through'].filter(Boolean).join(' ')
  const ink = style.color || (glass?'var(--noteInk)':'var(--ink)')
  if (pen) pen.font = italic+' '+weight+' '+size+'px '+font
  const pad = shaped ? Math.round(w*.21) : 16
  const left = screen ? 26 : pad
  const fits = line => (pen ? pen.measureText(line).width : line.length * size*.55) <= w-left-pad
  const step = Math.round(size*(screen?1.2:1.32))
  const rows = Math.max(1,Math.floor((h-(shaped?45:screen?26:22))/step))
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
    screen ? size+8 : glass ? size+9+Math.min(2,rows-lines.length)*step/2 : size+12
  const [x,anchor] = style.align==='center' ? [(w+left-pad)/2,'middle'] : style.align==='right' ? [w-pad,'end'] : [left,'start']
  const last = y+(lines.length-1)*step
  const prompt = screen ? `<path class="notePrompt" transform="translate(0 ${last})"
    d="M12 -10L19 -5L12 0V-2.5L16 -5L12 -7.5Z"/>` : ''
  return `<g class="noteWriting" fill="${ink}" color="${ink}" font-family="${esc(font)}" font-size="${size}" font-weight="${weight}"
    font-style="${italic}" text-decoration="${decoration||'none'}" text-anchor="${anchor}">
    ${prompt}
    ${lines.map((line,i)=>`<text x="${x}" y="${y+i*step}">${esc(line)}</text>`).join('')}
  </g>`
}

export function glassNote(accent, box) {
  const {w,h} = box
  const edge = accent || 'var(--noteEdge)'
  if (themeName()==='crt') return crtNote(edge,w,h)
  if (['draft','plotter'].includes(themeName())) return paperNote(edge,w,h)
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

function paperNote(edge,w,h) {
  const sheet=`M2 2H${w-2}V${h-17}L${w-17} ${h-2}H2Z`
  const fold=`M${w-17} ${h-2}v-15h15Z`
  return `<g class="glassNote paperNote" style="--tone:${edge}">
    <path d="${sheet}" fill="var(--paper)"/>
    ${glassSurface(sheet,edge,{note:true})}
    <path d="${fold}" fill="var(--paper)" stroke="${edge}" stroke-linejoin="round"/>
    <path d="${fold}" fill="${edge}" fill-opacity=".26"/>
    <path d="M${w/2-22} -2l44 -2v10l-44 2Z" fill="${edge}" opacity=".34"/>
  </g>`
}

// The bezel stays the same thickness when resizing. Only the tube stretches.
function crtNote(edge,w,h) {
  const b=h-13
  const screen=`M13 6 Q${w/2} 2 ${w-13} 6 Q${w-6} 6 ${w-6} 13 V${b-7}
    Q${w-6} ${b} ${w-13} ${b} Q${w/2} ${b+4} 13 ${b} Q6 ${b} 6 ${b-7} V13 Q6 6 13 6Z`
  return `<g class="glassNote crtNote" style="--tone:${edge}">
    <rect x="1" y="1" width="${w-2}" height="${h-2}" rx="8" fill="var(--paper)" fill-opacity=".75" stroke="${edge}" stroke-opacity=".54"/>
    <path d="${screen}" fill="var(--board)" fill-opacity=".48"/>
    ${glassSurface(screen,edge,{note:true})}
    <path d="${screen}" fill="url(#braki-scan)" opacity=".52"/>
    <path d="${screen}" fill="url(#braki-tube)" opacity=".58"/>
    <path d="M10 14Q10 8 16 8Q${w/2} 4 ${w-17} 8Q${w*.24} 10 10 ${Math.min(32,b-9)}Z" fill="#fff" opacity=".052"/>
    <g transform="translate(0 ${h-6})" stroke="${edge}">
      <path d="M13 0h27" stroke-dasharray="2 2" stroke-width="3" opacity=".48"/>
      <path d="M${w-26} 0h10" stroke-width="4" filter="blur(2px)" opacity=".7"/>
      <path d="M${w-26} 0h10" stroke-width="2"/>
    </g>
  </g>`
}
