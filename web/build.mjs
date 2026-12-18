import { execFileSync } from 'node:child_process'
import { copyFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

process.chdir(fileURLToPath(new URL('../', import.meta.url)))
execFileSync('cargo', ['rustc', '--lib', '--locked', '--release', '--target', 'wasm32-unknown-unknown', '--crate-type', 'cdylib'], { stdio: 'inherit' })
const target = process.env.CARGO_TARGET_DIR || 'target'
copyFileSync(`${target}/wasm32-unknown-unknown/release/braki.wasm`, 'web/public/braki.wasm')
copyFileSync('docs/guide.md', 'web/public/guide.md')
copyFileSync('docs/architecture-prompt.txt', 'web/public/architecture-prompt.txt')
