// Run the reviewed graph with a fresh approval store. Use a copy so cargo test
// can rebuild target/debug/braki.exe on Windows while the graph is running.
import { spawnSync } from 'node:child_process'
import { appendFileSync, copyFileSync, existsSync, mkdtempSync, readdirSync, readFileSync, unlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const home = mkdtempSync(join(tmpdir(), 'braki-ci-'))
const exe = process.platform === 'win32' ? 'braki.exe' : 'braki'
const cli = join(home, exe)
const linux = process.platform === 'linux'
const build = linux ? 'target/blood' : join(process.env.CARGO_TARGET_DIR || 'target', 'debug')
copyFileSync(join(build, exe), cli)

const commands = {
  tests: 'cargo test --locked -- --include-ignored',
  markdown: 'node --test tools/markdown.test.mjs tools/ci.test.mjs tools/pr-previews.test.mjs',
  os: 'node -p process.platform',
  bench: 'cargo bench --locked',
}
if (linux) {
  commands.previews = 'node tools/markdown.mjs --check README.md docs/github.md'
  commands.native = 'node .github/native.mjs'
  commands.image = 'node preview/build.mjs'
  commands.urls = 'node preview/test.mjs --in-process'
  commands.install = 'npm --prefix web ci'
  commands.editor = 'npm --prefix web test'
}

const allow = Object.values(commands).flatMap(command => ['--allow', command])
const env = { ...process.env, BRAKI_HOME: home, BRAKI_BIN: cli }
delete env.BRAKI_TEST_BIN
const result = spawnSync(cli, ['run', '.github/ci.braki', '--yes', '--json', ...allow], {
  env,
  encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'], maxBuffer: 64 * 1024 * 1024,
})
unlinkSync(cli)
if (result.error) throw result.error
// Keep complete test results available even when the terminal summary is abbreviated.
const runs = join(home, 'runs')
for (const run of existsSync(runs) ? readdirSync(runs) : []) {
  const dir = join(runs, run)
  for (const name of readdirSync(dir)) {
    const log = readFileSync(join(dir, name), 'utf8')
    if (!log) continue
    console.error(`::group::${name}`)
    console.error(log.replace(/^/gm, '| '))
    console.error('::endgroup::')
  }
}
if (result.status !== 0) process.exit(result.status ?? 1)

// A graph edit that accidentally disconnects a check must fail the job too.
const passed = new Set()
for (const line of result.stdout.trim().split('\n')) {
  const event = JSON.parse(line)
  if (event.event === 'finished' && event.code === 0 && Object.hasOwn(commands, event.step)) {
    passed.add(event.step)
    if (process.env.GITHUB_STEP_SUMMARY) {
      appendFileSync(process.env.GITHUB_STEP_SUMMARY, `- ✅ \`${commands[event.step]}\` (${event.seconds.toFixed(1)}s)\n`)
    }
  }
}
for (const step of Object.keys(commands)) {
  if (!passed.has(step)) throw Error(`CI did not complete ${step}`)
}
