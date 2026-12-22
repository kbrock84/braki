import { esc } from '../../ui/ui.js'
import { glassSurface } from './reflections.js'
import { layers } from './themes.js'

const handwriting = "'Segoe Print', 'Bradley Hand', 'Chalkboard SE', 'Segoe UI', sans-serif"
let pen

// Fit the actual handwriting font when available. Export the writing as text.
function writing(name) {
  pen ??= globalThis.document?.createElement?.('canvas').getContext('2d')
  if (pen) pen.font = '600 15px ' + handwriting
  const width = line => pen ? pen.measureText(line).width : line.length * 8
  const lines = []
  for (const paragraph of name.split(/\r?\n/)) {
    let line = ''
    for (const word of paragraph.trim().split(/\s+/)) {
      const next = line ? line+' '+word : word
      if (line && width(next) > 194) {
        lines.push(line)
        line = word
      } else line = next
      if (lines.length === 3) break
    }
    lines.push(line)
    if (lines.length > 3) break
  }
  return lines.slice(0,3).map((line,i) => {
    if (i === 2 && lines.length > 3) line += '…'
    const fit = width(line) > 194 ? ' textLength="194" lengthAdjust="spacingAndGlyphs"' : ''
    const y = 44 - 10 * (Math.min(3,lines.length)-1) + i*20
    return `<text x="16" y="${y}"${fit}>${esc(line)}</text>`
  }).join('')
}

export function glassNote(name, accent, box) {
  const edge = accent || 'var(--noteEdge)'
  const marker = accent || 'var(--highlight)'
  const face = `<g class="glassNote" style="--tone:${edge}">
    ${glassSurface('M2 2H224V77H2Z', edge, {base:'var(--paper)', opacity:'var(--noteOpacity)'})}
    <path d="M3 75H223V78H3Z" fill="${edge}" opacity=".45"/>
    <path d="M3 3H223L159 16L3 8Z" fill="white" opacity=".055"/>
    <path d="M187 3H215L176 74H148Z M219 3H223L184 74H180Z" fill="white" opacity=".045"/>
    ${[[9,9],[217,9],[9,70],[217,70]].map(([x,y]) => `
      <circle cx="${x}" cy="${y}" r="2.1" fill="url(#braki-rim)" stroke="${edge}" stroke-width=".7"/>`).join('')}
    <path d="M137 76H204L202 80H139Z" fill="${edge}"/>
    <path d="M137 76H204" stroke="white" stroke-opacity=".75"/>
    <path d="M145 73H161" stroke="var(--noteInk)" stroke-width="3.5" stroke-linecap="round"/>
    <path d="M170 73H195" stroke="${marker}" stroke-width="4" stroke-linecap="round"/>
    <path d="M176 71V75M190 71V75" stroke="var(--paper)" stroke-width="1.5"/>
  </g>`
  return layers(face,`<g fill="var(--noteInk)" font-family="${handwriting}" font-size="15" font-weight="600">
    ${writing(name)}
  </g>`,box)
}
