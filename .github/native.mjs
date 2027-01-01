import { execFileSync } from 'node:child_process'
import { isAbsolute } from 'node:path'

const cli = process.env.BRAKI_BIN
if (!cli || !isAbsolute(cli)) throw Error('Set BRAKI_BIN to the absolute path of the Blood CLI')
execFileSync('blood', ['test'], { cwd: 'blood', stdio: 'inherit' })
for (const suite of ['live', 'lsp', 'run_stdio', 'terminal/render']) {
  execFileSync('python3', [`tests/${suite}.py`, cli], { stdio: 'inherit' })
}
execFileSync('bash', ['tests/sdk.sh', cli], { stdio: 'inherit' })
