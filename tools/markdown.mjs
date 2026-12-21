// Generate only explicitly linked *.braki.svg images. Never edit the Markdown.
import { spawnSync } from 'node:child_process'
import { lstatSync, readFileSync, writeFileSync } from 'node:fs'
import { delimiter, dirname, isAbsolute, join, sep } from 'node:path'

const [mode, ...files] = process.argv.slice(2)
const outputs = new Map()
const lf = text => text.replaceAll('\r\n', '\n')

// Check each component before descending, including on Windows (junctions).
function regular(file, optional = false) {
  if (isAbsolute(file) || file.includes(':')) throw Error(`expected a relative path: ${file}`)
  let path = ''
  for (const part of file.split(sep)) {
    if (!part || part === '.' || part === '..') throw Error(`unsafe path: ${file}`)
    path = join(path, part)
    const stat = lstatSync(path, { throwIfNoEntry: false })
    if (optional && path === file && !stat) return false
    if (path === file ? !stat?.isFile() || stat.nlink !== 1 : !stat?.isDirectory()) {
      throw Error(`missing or unsafe path: ${path}`)
    }
  }
  return true
}

function read(file) {
  regular(file)
  return lf(readFileSync(file, 'utf8'))
}

// Skip fenced examples of the convention, including those in longer fences.
function fenceEnd(lines, i) {
  const marker = lines[i].trimStart().match(/^(`+|~+)/)[0]
  const end = new RegExp('^ {0,3}' + marker[0] + '{' + marker.length + ',}\\s*$')
  while (++i < lines.length && !end.test(lines[i])) {}
  return i
}

function collect(file) {
  const lines = read(file).split('\n')
  const before = outputs.size
  const anchors = new Set()
  function heading(line) {
    const title = line?.match(/^ {0,3}#{1,6}\s+([A-Za-z0-9 -]+)$/)?.[1]?.trim()
    if (!title) return
    const base = '#' + title.toLowerCase().replaceAll(' ', '-')
    let id = base
    for (let n = 1; anchors.has(id); n++) id = base + '-' + n
    anchors.add(id)
    return id
  }
  for (let i = 0; i < lines.length; i++) {
    if (/^( {4}|\t)/.test(lines[i])) continue
    if (/^ {0,3}<!--/.test(lines[i])) {
      while (i < lines.length && !lines[i].includes('-->')) i++
      continue
    }
    if (/^ {0,3}(`{3,}|~{3,})/.test(lines[i])) {
      i = fenceEnd(lines, i)
      continue
    }
    heading(lines[i])
    const wrapped = lines[i].match(/^\[(!\[[^\]]*\]\([^)]*\.braki\.svg\))\]\(([^)]+)\)\s*$/)
    const image = (wrapped?.[1] ?? lines[i]).match(/^!\[([^\]]*)\]\((.*\.braki\.svg)\)\s*$/)
    const where = `${file}:${i + 1}`
    if (!image) {
      const prose = lines[i].replace(/(`+).*?\1|<!--.*?-->/g, '')
      if (/!\[[^\]]*\]\([^)]*\.braki\.svg(?=[\s)>])/.test(prose)) {
        throw Error(`${where}: put the preview on its own line without a title, like ![Flow](flow.braki.svg)`)
      }
      continue
    }
    const [, alt, link] = image
    if (!alt.trim() || !/^(?:[\w.-]+\/)*[\w-]+\.braki\.svg$/.test(link) || link.split('/').includes('..')) {
      throw Error(`${where}: use alt text and a relative name like flow.braki.svg`)
    }
    const output = join(dirname(file), link)
    const key = output.toLowerCase()
    if (outputs.has(key)) throw Error(`${where}: duplicate preview ${output}`)

    const sourcePath = link.slice(0, -4)
    const destination = wrapped?.[2]
    if (destination === sourcePath) {
      outputs.set(key, { output, source: read(join(dirname(file), sourcePath)), where })
      continue
    }

    while (++i < lines.length && !lines[i].trim()) {}
    if (wrapped) {
      // Inline diagrams link to a simple Markdown heading above their source.
      if (destination !== heading(lines[i])) {
        throw Error(`${where}: link the preview to ${sourcePath} or the heading above its Braki code`)
      }
      while (++i < lines.length && !lines[i].trim()) {}
    }
    const folded = /^<details><summary>[^<]+<\/summary>\s*$/.test(lines[i])
    if (folded) while (++i < lines.length && !lines[i].trim()) {}
    const linked = lines[i]?.match(/^\[[^\]]+\]\((.+)\)\s*$/)
    let source
    if (!folded && !wrapped && linked && linked[1] === sourcePath) {
      source = read(join(dirname(file), linked[1]))
    } else if (/^(`{3,}|~{3,})(?:js\s+)?braki\s*$/.test(lines[i])) {
      const start = i + 1
      i = fenceEnd(lines, i)
      if (i === lines.length) throw Error(`${where}: unclosed braki fence`)
      source = lines.slice(start, i).join('\n')
    } else {
      throw Error(`${where}: expected a braki fence or a link to ${link.slice(0, -4)}`)
    }
    outputs.set(key, { output, source, where })
  }
  if (outputs.size === before) throw Error(`${file}: no *.braki.svg previews found`)
}

// Windows also searches the current folder for executables. Only use PATH.
function binary() {
  if (process.env.BRAKI_BIN) {
    if (!isAbsolute(process.env.BRAKI_BIN)) throw Error('BRAKI_BIN must be absolute')
    return process.env.BRAKI_BIN
  }
  if (process.platform !== 'win32') return 'braki'
  for (const dir of process.env.PATH.split(delimiter).filter(isAbsolute)) {
    const file = join(dir, 'braki.exe')
    if (lstatSync(file, { throwIfNoEntry: false })?.isFile()) return file
  }
  throw Error('Set BRAKI_BIN to the absolute path of braki.exe')
}

function render({ output, source, where }) {
  const exists = regular(output, true)
  const result = spawnSync(binary(), ['-', '--safe', '-o', '-'], {
    input: source, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024, timeout: 30000,
  })
  if (result.error) throw Error(`${where}: could not render ${output}: ${result.error.message}`)
  if (result.status !== 0 || !result.stdout.startsWith('<svg ')) {
    throw Error(`${where}: invalid diagram for ${output}\n${result.stderr}`)
  }
  const svg = lf(result.stdout)
  if (exists && read(output) === svg) return
  if (mode === '--check') {
    console.error(`${where}: ${exists ? 'stale' : 'missing'} preview ${output}`)
    process.exitCode = 1
  } else {
    writeFileSync(output, svg)
    console.log(`wrote ${output}`)
  }
}

try {
  if (!['--check', '--update'].includes(mode) || !files.length) {
    throw Error('usage: node tools/markdown.mjs --check|--update README.md [more.md ...]')
  }
  for (const file of files) collect(file.replace(/^\.[\\/]/, '').split('/').join(sep))
  for (const preview of outputs.values()) render(preview)
  if (process.exitCode) console.error(`Run node tools/markdown.mjs --update ${files.join(' ')}`)
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
