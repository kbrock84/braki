import { typeColor } from './color.js'

const vectors = new Map()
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
const alias={claude:'prompt',gpt:'prompt',grok:'prompt',opencode:'prompt',agy:'prompt',if:'ask',ok:'end',io:'input',terminal:'run'}

export function registerIcons(icons) {
  for (const [type, path] of icons) vectors.set(type,path)
}

export function sprite(type, size = 32, ink = typeColor(type)) {
  const d=drawings[alias[type]||type]||vectors.get(type)||drawings.node
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="-4 -4 32 32" aria-hidden="true">
    <path d="${d}" fill="none" stroke="${ink}" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.65"/>
  </svg>`
}
