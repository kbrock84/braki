// A fresh ticket worktree has no generated CLI assets.
import './assets.mjs'
import { spawnSync } from 'node:child_process'

const result = spawnSync('blood', ['--frozen', 'test'], {
  cwd: new URL('.', import.meta.url), stdio: 'inherit',
})
if (result.error) throw result.error
process.exitCode = result.status ?? 1
