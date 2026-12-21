import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const script = fileURLToPath(new URL('markdown.mjs', import.meta.url))

function workspace(t) {
  const cwd = mkdtempSync(join(tmpdir(), 'Braki docs '))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  mkdirSync(join(cwd, 'docs'))
  function run(mode, error) {
    const result = spawnSync(process.execPath, [script, mode, 'docs/README.md'], { cwd, encoding: 'utf8' })
    assert.equal(result.status, error ? 1 : 0, result.stderr)
    if (error) assert.match(result.stderr, error)
  }
  return {
    cwd, run,
    write: (file, text) => writeFileSync(join(cwd, 'docs', file), text),
    read: file => readFileSync(join(cwd, 'docs', file), 'utf8'),
  }
}

const pair = '![Queue and worker](jobs.braki.svg)\n\n```braki\n[Queue] > [Worker]\n```\n'

test('check and update nested fences and linked workflows without running them', t => {
  const { cwd, run, write, read } = workspace(t)
  const md = ('````markdown\n' + pair + '````\n\n' + pair +
    '\n![Build](build.braki.svg)\n\n[Build source](build.braki)\n').replaceAll('\n', '\r\n')
  write('README.md', md)
  write('build.braki', 'run("Build", "node build.js")')
  write('build.js', 'require("fs").writeFileSync("ran", "yes")')
  writeFileSync(join(cwd, 'build.js'), read('build.js'))
  run('--check', /missing preview/)
  assert.ok(!existsSync(join(cwd, 'docs/jobs.braki.svg')))
  run('--update')
  assert.equal(read('README.md'), md)
  assert.match(read('jobs.braki.svg'), /Worker/)
  assert.match(read('build.braki.svg'), /Build/)
  assert.ok(!existsSync(join(cwd, 'ran')) && !existsSync(join(cwd, 'docs/ran')))
  write('jobs.braki.svg', read('jobs.braki.svg').replaceAll('\n', '\r\n'))
  run('--check')
  write('README.md', md.replaceAll('Worker', '通知'))
  run('--check', /stale preview/)
  assert.match(read('jobs.braki.svg'), /Worker/)
  run('--update')
  assert.match(read('jobs.braki.svg'), /通知/)
  run('--check')
})

test('clickable diagrams point to the file or heading used to generate them', t => {
  const { run, write, read } = workspace(t)
  const file = '[![Build](build.braki.svg)](build.braki)'
  const inline = pair.replace('![Queue and worker](jobs.braki.svg)',
    '[![Jobs](jobs.braki.svg)](#jobs-source)\n\n### Jobs source')
  write('build.braki', '[Compile] > [Test]')
  write('README.md', file + '\n\n' + inline)
  run('--update')
  assert.match(read('build.braki.svg'), /Compile/)
  assert.match(read('jobs.braki.svg'), /Worker/)
  run('--check')
  write('README.md', inline.replace('```braki', '```js braki'))
  run('--check')
  write('README.md', pair.replace('```braki', '<details><summary>Source</summary>\n\n```js braki') + '\n</details>')
  run('--check')
  write('README.md', file.replace('](build.braki)', '](other.braki)'))
  run('--check', /link the preview to build.braki/)
  write('README.md', inline.replace('#jobs-source', '#wrong'))
  run('--check', /heading above its Braki code/)
  write('README.md', '## Jobs source\n\n' + inline)
  run('--check', /heading above its Braki code/)
  write('README.md', '## Jobs source\n\n' + inline.replace('#jobs-source', '#jobs-source-1'))
  run('--check')
})

test('ignore examples quoted in prose, code and comments', t => {
  const { run, write } = workspace(t)
  const sample = '![Flow](flow.braki.svg)'
  write('README.md', [pair, 'Write `' + sample + '` above the fence.', '    ' + sample,
    '<!-- ' + sample + ' -->', '<!--', sample, '-->'].join('\n'))
  run('--update')
  run('--check')
})

test('reject ambiguous or unsafe previews', t => {
  const { cwd, run, write } = workspace(t)
  for (const [md, error] of [
    [pair + pair, /duplicate/],
    [pair + '![Other](other.braki.svg "A title")', /README.md:6: put the preview/],
    [pair + '![Inline](inline.braki.svg) trailing text', /README.md:6: put the preview/],
    [pair.replace('jobs.', '../jobs.'), /relative name/],
    [pair.replace('jobs.', 'https:\/\/example.com/jobs.'), /relative name/],
    [pair.slice(0, -4), /unclosed/],
    [pair.replace('braki\n', 'js\n'), /expected a braki fence/],
    [pair.replace('[Worker]', 'open("data.braki")'), /invalid diagram/],
    ['plain text', /no .* previews/],
  ]) {
    write('README.md', md)
    run('--update', error)
  }
  mkdirSync(join(cwd, 'other'))
  symlinkSync(join(cwd, 'other'), join(cwd, 'docs/alias'), 'junction')
  write('README.md', pair.replace('jobs.', 'alias/jobs.'))
  run('--update', /unsafe path/)
  assert.ok(!existsSync(join(cwd, 'other/jobs.braki.svg')))
})
