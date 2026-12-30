// Run only in the read-only resolver job. The prepared version is already staged.
// Export the unstaged pin delta so every build and the writer see identical bytes.
import { execFileSync } from 'node:child_process'
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { choose, releases, latest } from './versions.mjs'

const read = file => readFileSync(file, 'utf8')
const run = (cmd, args, cwd = '.') => execFileSync(cmd, args, { encoding: 'utf8', cwd }).trim()
function field(text, pattern) {
  const match = pattern.exec(text)
  if (!match) throw Error('Missing pin ' + pattern)
  return match[1]
}
function replace(file, before, after) {
  const text = read(file)
  if (text.split(before).length !== 2) throw Error('Expected one pin in ' + file)
  writeFileSync(file, text.replace(before, () => after))
}
function upgrade(repo, current, sha) {
  const line = current.slice(0, current.lastIndexOf('.'))
  const tags = run('git', ['ls-remote', '--tags', 'https://github.com/'+repo+'.git', 'refs/tags/'+line+'.*'])
  const release = choose(current, sha, releases(tags))
  console.log(repo, current, '->', release.tag)
  return release
}

const braki = existsSync('blood/workspace.blood')
const root = braki ? 'blood' : '.'
const manifest = braki ? 'blood/cli/package.blood' : 'package.blood'
const workspace = existsSync(root+'/workspace.blood') ? root+'/workspace.blood' : manifest
const lock = root+'/package.lock'
const compiler = field(read(workspace), /toolchain: "([\d.]+)"/)
const blood = upgrade('anomalyco/blood', 'v'+compiler,
  field(read(lock), /url: "https:\/\/github.com\/anomalyco\/blood.git"[^}]*?commit: "([a-f0-9]{40})"/))
const next = blood.tag.slice(1)
const checksums = 'tools/blood.sha256'
const bundled = 'tools/bundled.lock'
const allowed = new Set([manifest, workspace, lock, checksums])
const platforms = [...read(checksums).matchAll(/  blood-[\d.]+-([\w-]+)\.tar\.gz$/gm)].map(m => m[1])
const needed = new Set([next])
let render
if (read(manifest).includes('github.com/kbrock84/render.blood.git')) {
  const tag = field(read(manifest), /render\.blood\.git", tag: "([^"]+)"/)
  const sha = field(read(lock), /name: "render.blood"[^}]*?commit: "([a-f0-9]{40})"/)
  render = upgrade('kbrock84/render.blood', tag, sha)
  if (tag !== render.tag) replace(manifest, 'tag: "'+tag+'"', 'tag: "'+render.tag+'"')
}
if (existsSync(bundled)) {
  allowed.add(bundled)
  for (const line of read(bundled).trim().split('\n')) {
    const [repo, tag, sha, version] = line.split(' ')
    if (!['braki','drip.blood'].includes(repo)) throw Error('Unexpected CLI')
    const release = upgrade('kbrock84/'+repo, tag, sha)
    let pin = version
    if (tag !== release.tag) {
      const path = repo === 'braki' ? 'blood/workspace.blood' : 'package.blood'
      const body = run('curl', ['-fsSL','--retry','3','https://raw.githubusercontent.com/kbrock84/'+repo+'/'+release.commit+'/'+path])
      pin = field(body, /toolchain: "(\d+\.\d+\.\d+)"/)
      if (pin.split('.').slice(0,2).join('.') !== next.split('.').slice(0,2).join('.'))
        throw Error('Bundled CLI needs a different Blood line')
      replace(bundled, line, [repo, release.tag, release.commit, pin].join(' '))
    }
    needed.add(pin)
  }
}

const archives = []
for (const version of needed) {
  let release
  for (const platform of new Set(platforms)) {
    const name = 'blood-'+version+'-'+platform+'.tar.gz'
    const known = read(checksums).split('\n').find(line => line.endsWith('  '+name))
    if (known) { archives.push(known); continue }
    release ??= JSON.parse(run('gh', ['api','repos/anomalyco/blood/releases/tags/v'+version]))
    const digest = release.assets.find(a => a.name === name)?.digest
    if (release.draft || release.prerelease || !/^sha256:[0-9a-f]{64}$/.test(digest))
      throw Error('Missing verified release asset '+name)
    archives.push(digest.slice(7)+'  '+name)
  }
}
writeFileSync(checksums, archives.join('\n')+'\n')
const worker = 'experiments/worker'
if (compiler !== next) {
  replace(workspace, 'toolchain: "'+compiler+'"', 'toolchain: "'+next+'"')
  if (existsSync(worker+'/package.blood')) {
    allowed.add(worker+'/package.blood')
    allowed.add(worker+'/package.lock')
    replace(worker+'/package.blood', 'toolchain: "'+compiler+'"', 'toolchain: "'+next+'"')
  }
}
if (run('git', ['diff','--name-only','--',manifest,workspace])) {
  const bin = existsSync(bundled) ? run('bash', ['tools/toolchain.sh',next]) :
    resolve(run('bash', ['tools/install-blood.sh']), 'blood')
  run(bin, ['pkg','update'], root)
  if (compiler !== next && existsSync(worker+'/package.blood')) run(bin, ['pkg','update'], worker)
  if (render && field(read(lock), /name: "render.blood"[^}]*?commit: "([a-f0-9]{40})"/) !== render.commit)
    throw Error('Resolved a different render.blood commit')
  const locks = [lock]
  if (allowed.has(worker+'/package.lock')) locks.push(worker+'/package.lock')
  for (const dep of locks.flatMap(path => read(path).split('LockedDep {').slice(1))) {
    if (dep.includes('github.com/anomalyco/blood.git') && !dep.includes('commit: "'+blood.commit+'"'))
      throw Error('Unexpected Blood dependency revision')
  }
}
// Optional editor binaries and client packages stay owned by the editor.
if (existsSync('tools/update-tools.mjs')) {
  const { update } = await import(resolve('tools/update-tools.mjs'))
  for (const path of await update(latest)) allowed.add(path)
}
const diff = execFileSync('git', ['diff','--no-ext-diff','--no-color','--',...allowed])
if (diff.length > 64000) throw Error('Patch too large for automatic updates')
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, 'patch='+diff.toString('base64')+'\n')
console.log(diff.length ? 'Ready for CI' : 'Already current')
