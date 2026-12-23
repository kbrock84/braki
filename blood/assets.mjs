// Generate embedded documentation and the local workflow viewer from the same
// files as the release. Run from any directory with node blood/assets.mjs.
import { readFileSync, writeFileSync } from 'node:fs'
const root = new URL('../',import.meta.url)
const read = file => readFileSync(new URL(file,root),'utf8').replaceAll('\r\n','\n')
const assets = {
  usage: read('blood/usage.txt'),
  version: 'braki '+read('blood/cli/package.blood').match(/version: "([^"]+)"/)[1]+'\n',
  components: read('src/components.js'),
  guide: read('docs/guide.md'),
  investigation: read('docs/architecture-prompt.txt'),
  viewer: read('src/running/page/index.html'),
  style: read('src/running/page/page.css'),
  script: read('src/running/page/page.js'),
}
let body = 'namespace braki_cli\n'
for (const [name,value] of Object.entries(assets)) {
  body += '\npub fn cli_'+name+'()->str { '+JSON.stringify(value).replaceAll('$',()=> '$$')+' }\n'
}
writeFileSync(new URL('cli/assets.blood',import.meta.url),body)
