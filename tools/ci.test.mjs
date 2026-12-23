import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const launcher = fileURLToPath(new URL('../.github/ci.mjs', import.meta.url))

test('CI rejects failures, unapproved commands and skipped checks', t => {
  const cwd = mkdtempSync(join(tmpdir(), 'braki-test-ci-'))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  mkdirSync(join(cwd, '.github'))
  mkdirSync(join(cwd, 'tools'))
  const build = process.platform === 'linux' ? 'target/blood' : 'target/debug'
  mkdirSync(join(cwd, build), { recursive: true })
  const exe = process.platform === 'win32' ? 'braki.exe' : 'braki'
  copyFileSync(process.env.BRAKI_BIN || join(build, exe), join(cwd, build, exe))
  writeFileSync(join(cwd, 'tools/markdown.test.mjs'), 'console.log("failed preview"); process.exit(42)')

  writeFileSync(join(cwd, 'tools/ci.test.mjs'), '')
  writeFileSync(join(cwd, 'tools/pr-previews.test.mjs'), '')

  const env = { ...process.env, CARGO_TARGET_DIR: 'target', GITHUB_STEP_SUMMARY: '', TEMP: cwd, TMPDIR: cwd }
  delete env.NODE_TEST_CONTEXT // Allow the fixture's nested test runner to execute.
  function reject(source, message) {
    writeFileSync(join(cwd, '.github/ci.braki'), source)
    const result = spawnSync(process.execPath, [launcher], {
      cwd, encoding: 'utf8',
      env,
    })
    assert.equal(result.status, 1, result.stderr)
    assert.match(result.stderr, message)
    assert.doesNotMatch(result.stderr, /^> Later$/m)
  }
  const later = ' > run("Later", "node -p process.platform")'
  reject('run("Preview", "node --test tools/markdown.test.mjs tools/ci.test.mjs tools/pr-previews.test.mjs")' + later, /failed preview/)
  reject('run("Denied", "node --version")' + later, /nobody is here to allow/)
  reject('os = run("Platform", "node -p process.platform")', /CI did not complete tests/)
})
