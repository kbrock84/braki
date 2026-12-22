import { W, H, visual } from './model.js'

// Braki's native WxH look accepts up to four digits per side.
export const isNoteSize = word => /^\d{1,4}x\d{1,4}$/.test(word)
export const minNote = { w:112, h:52 }
export const maxSide = 9999
export function noteBounds(w,h) {
  const side=(value,min)=>Math.max(min,Math.min(maxSide,Math.round(value)))
  return {w:side(w,minNote.w),h:side(h,minNote.h)}
}

export function noteSize(node) {
  const size=node.source.looks.findLast(visual(isNoteSize))
  return size ? noteBounds(...size.split('x').map(Number)) : {w:W,h:H}
}

export function sizeLook({w,h}) {
  return w===W && h===H ? '' : w+'x'+h
}

// Only family names, never a CSS expression or a URL, come from a diagram.
export const familyName = value => typeof value==='string' &&
  /^[\p{L}\p{M}\p{N} _.'+&()-]{1,100}$/u.test(value) && !!value.trim()
export const genericFonts = ['system-ui','sans-serif','serif','monospace','cursive','fantasy']
export const fontSize = {min:8,max:96}
export const fontStyles = ['bold','italic','underline','strike']
export function noteFont(raw={}) {
  const font={}
  if(familyName(raw?.family))font.family=raw.family.trim()
  if(Number.isInteger(raw?.size)&&raw.size>=fontSize.min&&raw.size<=fontSize.max)font.size=raw.size
  if(typeof raw?.color==='string'&&/^#[\da-f]{6}$/i.test(raw.color))font.color=raw.color
  if(['center','right'].includes(raw?.align))font.align=raw.align
  for(const key of fontStyles)if(raw?.[key]===true)font[key]=true
  return font
}

export function setNoteFont(data,id,font) {
  const entries={...data.noteFonts}
  if(Object.keys(font).length)data.noteFonts={...entries,[id]:font}
  else {
    delete entries[id]
    if(Object.keys(entries).length)data.noteFonts=entries
    else delete data.noteFonts
  }
}
