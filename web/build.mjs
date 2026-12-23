import { createRenderer } from './src/renderer.js'
import { execFileSync } from 'node:child_process'
import { icons } from './src/ui/ui.js'
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

process.chdir(fileURLToPath(new URL('../', import.meta.url)))
execFileSync('cargo', ['rustc', '--lib', '--locked', '--release', '--target', 'wasm32-unknown-unknown', '--crate-type', 'cdylib'], { stdio: 'inherit' })
const target = process.env.CARGO_TARGET_DIR || 'target'
copyFileSync(`${target}/wasm32-unknown-unknown/release/braki.wasm`, 'web/public/braki.wasm')
copyFileSync('docs/guide.md', 'web/public/guide.md')
copyFileSync('docs/architecture-prompt.txt', 'web/public/architecture-prompt.txt')

// Generate the shared SVG path table from the existing editor catalog.
const generated = 'web/.generated'
mkdirSync(generated, { recursive: true })
const paths = Object.entries(icons).map(([key, path]) =>
  `        "${key}" => "${path}",`).join('\n')
writeFileSync('web/blood/icons.blood', `namespace braki_web

fn icon_path(key:str)->str {
    match key {
${paths}
        _ => ""
    }
}
`)
execFileSync('blood', [
  'build', 'braki_web', '--target', 'wasm32-unknown-unknown', '--emit', 'cdylib',
  '-o', '../.generated/blood-ui.wasm',
], { cwd: 'web/blood', stdio: 'inherit' })

// Have the same module serve the initial HTML and subsequent UI updates.
// This lets the browser lay out the toolbar while the JS host is loading.
const { instance } = await WebAssembly.instantiate(readFileSync(`${generated}/blood-ui.wasm`))
const shell = createRenderer(instance)('shell')
if (!shell) throw Error('Could not render the editor shell')
writeFileSync(`${generated}/shell.html`, shell)
