// Transform only top-level Braki fences. Preserve the author's source and line endings.
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'

const limit = 4
const branch = 'codex/braki-previews'
const marker = '<!-- braki-preview -->'
const failed = '_Braki preview unavailable. Check this block with `braki check - --safe`._'
const skipped = '_Only the first four Braki diagrams in a post are rendered._'
const tooLarge = '_Braki preview exceeded a size or time limit. Try a smaller diagram._'
const summary = '<details><summary>Braki source</summary>'
const closing = '</details><!-- /braki-preview -->'
const digest = svg => createHash('sha256').update(svg).digest('hex')

function preview(url, index, nl, error = failed) {
  const anchor = 'braki-source-' + index
  const link = url ? '[![Braki diagram](' + url + ')](#' + anchor + ')' : error
  return [marker, link, '', '<a name="' + anchor + '"></a>', '', ''].join(nl)
}

// Remove only an exact generated prefix. A pasted marker cannot consume arbitrary prose.
function generated(lines, i, root) {
  const link = lines[i + 1] || ''
  const url = link.match(/https:\/\/raw\.githubusercontent\.com\/[A-Za-z0-9_.\/-]+\/[a-f0-9]{64}\.svg/)?.[0]
  if (url && !url.startsWith(root)) return false
  const index = lines[i + 3]?.match(/name="braki-source-((?:[pc]\d+-)?\d+)"/)?.[1]
  const nl = lines[i].endsWith('\r\n') ? '\r\n' : '\n'
  const error = [skipped, tooLarge].find(message => link.trimEnd() === message)
  return index && lines.slice(i, i + 5).join('') === preview(url, index, nl, error)
}

export function render(source) {
  if (Buffer.byteLength(source) > 32768) return { error: tooLarge }
  // No shell, workflow execution, inherited GitHub credentials or file imports.
  const exe = process.env.BRAKI_BIN || 'braki'
  const args = ['-', '--safe', '-o', '-']
  const linux = process.platform === 'linux'
  // Bound address space as well as output and elapsed time for each Linux subprocess.
  const result = spawnSync(linux ? 'prlimit' : exe,
    linux ? ['--as=1073741824', '--', exe, ...args] : args, {
      input: source, encoding: 'utf8', timeout: 10000, maxBuffer: 512 * 1024,
      env: { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot },
    })
  if (result.error?.code === 'ENOENT') throw result.error
  if (result.status === 2) throw Error('Braki could not start the preview renderer')
  if (result.error || result.signal || result.stderr?.includes('diagram too large to preview')) {
    return { error: tooLarge }
  }
  if (result.status === 0 && result.stdout.startsWith('<svg ')) return { svg: result.stdout }
  return { error: failed }
}

export function insertPreviews(body, repo, draw = render, prefix = '') {
  const root = 'https://raw.githubusercontent.com/' + repo + '/refs/heads/' + branch + '/'
  const lines = body.split(/(?<=\n)/)
  const images = new Map()
  const output = []
  let count = 0
  let inDetails = false
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].startsWith(marker) && generated(lines, i, root)) {
      i += 4
      inDetails = lines[i + 1]?.trimEnd() === summary && !lines[i + 2]?.trim()
      if (inDetails) i += 2
      continue
    }
    if (inDetails && lines[i].trimEnd() === closing) {
      inDetails = false
      if (!output.at(-1)?.trim()) output.pop()
      if (!lines[i].endsWith('\n') && output.length) output[output.length - 1] = output.at(-1).replace(/\r?\n$/, '')
      continue
    }
    if (/^ {0,3}<!--/.test(lines[i])) {
      const start = i
      while (i < lines.length && !lines[i].includes('-->')) i++
      output.push(...lines.slice(start, i + 1))
      continue
    }
    const open = lines[i].match(/^ {0,3}(`{3,}|~{3,})(.*)/)
    if (!open) {
      output.push(lines[i])
      continue
    }
    const end = new RegExp('^ {0,3}' + open[1][0] + '{' + open[1].length + ',}\\s*$')
    const start = i
    while (++i < lines.length && !end.test(lines[i])) {}
    const info = open[2].trim().toLowerCase()
    if (i < lines.length && /^(?:js\s+)?braki(?:\s+compact)?$/.test(info)) {
      const { svg, error } = ++count <= limit ? draw(lines.slice(start + 1, i).join('')) || {} : { error: skipped }
      const file = svg && digest(svg) + '.svg'
      if (file) images.set(file, svg)
      const nl = lines[start].endsWith('\r\n') ? '\r\n' : '\n'
      output.push(preview(file && root + file, prefix + count, nl, error))
      if (file && info.endsWith('compact')) {
        output.push(summary + nl + nl, ...lines.slice(start, i + 1))
        const terminated = lines[i].endsWith('\n')
        output.push(terminated ? nl : nl + nl, closing + (terminated ? nl : ''))
        continue
      }
    }
    output.push(...lines.slice(start, i + 1))
  }
  const updated = output.join('')
  if (updated.length > 65536) throw Error('No space for previews in this post')
  return { updated, images }
}

// Store only generated SVGs on a separate branch. Content-addressed names keep
// browser caches correct and let identical diagrams share a single image.
async function publish(api, images) {
  const ref = 'heads/' + branch
  const tree = Array.from(images, ([path, content]) => ({ path, content, mode: '100644', type: 'blob' }))
  for (let attempt = 0; ; attempt++) {
    const tip = await api('GET', 'git/ref/' + ref).catch(error => {
      if (error.status !== 404) throw error
    })
    const parent = tip?.object.sha
    const base = parent && (await api('GET', 'git/commits/' + parent)).tree.sha
    const next = await api('POST', 'git/trees', { base_tree: base, tree })
    if (next.sha === base) return
    const commit = await api('POST', 'git/commits', {
      message: 'Render Braki diagrams', tree: next.sha, parents: parent ? [parent] : [],
    })
    try {
      if (parent) await api('PATCH', 'git/refs/' + ref, { sha: commit.sha, force: false })
      else await api('POST', 'git/refs', { ref: 'refs/' + ref, sha: commit.sha })
      return
    } catch (error) {
      // Concurrent edits on another PR can advance the image branch.
      if (attempt >= 2 || ![409, 422].includes(error.status)) throw error
    }
  }
}

export async function updatePost(event, repo, api, draw = render) {
  const comment = event.issue?.pull_request && event.comment?.id
  const pr = event.pull_request?.number
  if (!Number.isSafeInteger(comment || pr)) return
  const path = comment ? 'issues/comments/' + comment : 'pulls/' + pr
  const original = (await api('GET', path)).body || ''
  const prefix = (comment ? 'c' + comment : 'p' + pr) + '-'
  const { updated, images } = insertPreviews(original, repo, draw, prefix)
  if (updated === original) return
  if (images.size) await publish(api, images)
  // GitHub's body update replaces the entire post. Skip a stale event if the
  // author edited it while rendering. The new edit has its own workflow run.
  if ((await api('GET', path)).body !== original) return
  await api('PATCH', path, { body: updated })
}
