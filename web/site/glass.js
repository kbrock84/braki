// Draw a bent glass tube by layering its shadow, surrounding light, glass
// edges, phosphor and hot center. Stroke widths are in diagram units, so the
// details become visible as you zoom in or open the exported SVG.
export function glass(d, color, width=4, mounting=false) {
  const line=(w,c,opacity=1,extra='')=>`<path d="${d}" stroke="${c}" stroke-width="${(w*width).toFixed(2)}" opacity="${opacity}" ${extra}/>`
  const blur=v=>`filter="blur(${v}px)"`
  const shift=(x,y)=>`transform="translate(${x} ${y})"`
  return `<g fill="none" stroke-linecap="round" stroke-linejoin="round">
    ${mounting?line(1.7,'#010107',.88,shift(1,4)+' '+blur(1.8)):''}
    ${line(5,color,.18,blur(width*3.1))}
    ${line(2.4,color,.44,blur(width*1.35))}
    ${line(1.28,'#080717',.7)}
    ${line(1.10,color,.74)}
    ${line(.90,'#120e2e',.38)}
    ${line(.77,color)}
    ${line(.58,color,1,blur(width*.42))}
    ${line(.39,'#fff',.9)}
    ${line(.12,'#fff',.63,shift(-width*.34,-width*.34)+' stroke-dasharray="36 15 7 40 18 11"')}
  </g>`
}

export function clips() {
  // Snap-on metal supports straddle the bottom edge, with a narrow reflected highlight.
  return [31,187].map(x=>`<g transform="translate(${x} 75)">
    <rect x="-1" y="0" width="9" height="11" rx="2.5" fill="#06060d" opacity=".8"/>
    <rect width="7" height="10" rx="2" fill="#343649"/>
    <path d="M1 2h5" stroke="#a7a5b8"/><path d="M1 8h5" stroke="#141520"/>
  </g>`).join('')
}
