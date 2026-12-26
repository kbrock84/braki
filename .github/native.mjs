// Use the exact executable running this graph for the second pass over
// the CLI integration tests. Keep ordinary cargo tests on their Rust binary.
import { execFileSync } from 'node:child_process'
import { isAbsolute } from 'node:path'

const cli = process.env.BRAKI_BIN
if (!cli || !isAbsolute(cli)) throw Error('Set BRAKI_BIN to the absolute path of the Blood CLI')
execFileSync('blood', ['test'], { cwd: 'blood', stdio: 'inherit' })
execFileSync('python3', ['tests/lsp.py', cli], { stdio: 'inherit' })
execFileSync('python3', ['tests/run_stdio.py', cli], { stdio: 'inherit' })
execFileSync('cargo', [
  'test', '--locked', '--test', 'preview', '--test', 'run',
  '--', '--include-ignored', '--test-threads=1',
], { stdio: 'inherit', env: { ...process.env, BRAKI_TEST_BIN: cli } })

// Compile the terminal tests against the same Blood executable as the run tests.
const suite = 'target/blood/view-tests'
execFileSync('rustc', ['--edition', '2024', '--test', 'tests/terminal/view.rs', '-o', suite], {
  stdio: 'inherit', env: { ...process.env, BRAKI_TEST_BIN: cli },
})
execFileSync(suite, [], { stdio: 'inherit' })
execFileSync('python3', ['tests/terminal/render.py', cli], { stdio: 'inherit' })
