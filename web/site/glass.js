// Draw a bent glass tube by layering its shadow, surrounding light, glass
// edges, phosphor and hot center. Stroke widths are in diagram units, so the
// details become visible as you zoom in or open the exported SVG.
export function glass(d, color, width=4, mounting=false) {
  const line=(w,c,opacity=1,extra='')=>`<path d="${d}" stroke="${c}" stroke-width="${(w*width).toFixed(2)}" opacity="${opacity}" ${extra}/>`
  const blur=v=>`filter="blur(${v}px)"`
  const shift=(x,y)=>`transform="translate(${x} ${y})"`
  // A small diameter tube (wires and icons) needs a simpler profile at 1x.
  if (!mounting) return `<g fill="none" stroke-linecap="round" stroke-linejoin="round">
    ${line(4.5,color,.24,blur(width*2))}
    ${line(1.45,color,.85,blur(width*.55))}
    ${line(1,color)}
    ${line(.45,'#fff',.9)}
  </g>`
  // Light spills onto the surface behind the tube. Keep the lower lip in
  // shadow and offset the long reflections from the luminous gas inside.
  return `<g fill="none" stroke-linecap="round" stroke-linejoin="round">
    ${line(5.5,color,.17,shift(1,4)+' '+blur(width*3.3))}
    ${line(2.4,color,.53,shift(0,2)+' '+blur(width*1.42))}
    ${line(1.52,'var(--tubeShadow)',.72,shift(0,2.3)+' '+blur(1.1))}
    ${line(1.5,color,.67)}
    ${line(1.32,'var(--tubeRim)',.79)}
    ${line(1.06,color,.72)}
    ${line(.79,color)}
    ${line(.6,color,.95,blur(width*.45))}
    ${line(.46,'#fff',.82)}
    ${line(.22,'#fff')}
    ${line(.14,'#fff',.75,shift(-width*.56,-width*.56)+' stroke-dasharray="42 7 9 35 21 54"')}
    ${line(.12,color,.87,shift(width*.59,width*.59))}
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
