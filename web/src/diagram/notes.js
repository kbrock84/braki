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
