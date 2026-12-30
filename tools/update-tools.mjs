// The examples declare ranges. The lockfile determines the patch line.
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

function packages(file) {
  return JSON.parse(readFileSync(file, 'utf8'))
}

export function directPackages(pkg) {
  return Object.keys({ ...pkg.dependencies, ...pkg.devDependencies })
}

export function update(latest) {
  const paths = []
  for (const dir of ['examples', 'web']) {
    const file = dir+'/package.json'
    const lock = dir+'/package-lock.json'
    const pkg = packages(file)
    const current = packages(lock).packages
    const upgrades = []
    for (const name of directPackages(pkg)) {
      const pin = 'v'+current['node_modules/'+name].version
      const versions = JSON.parse(execFileSync('npm', ['view', name, 'versions', '--json'], { encoding:'utf8' }))
      const next = latest(pin, versions.map(v => 'v'+v))
      if (next !== pin) upgrades.push(name+'@'+next.slice(1))
    }
    if (!upgrades.length) continue
    execFileSync('npm', ['install','--package-lock-only','--ignore-scripts','--no-audit','--no-fund',
      '--save-exact', ...upgrades], { cwd: dir, stdio: 'inherit' })
    const updated = packages(lock).packages
    for (const key of new Set([...Object.keys(current), ...Object.keys(updated)])) {
      if (!key) continue
      const prev = current[key], next = updated[key]
      if (prev?.version === next?.version && prev?.integrity === next?.integrity) continue
      if (!prev || !next || prev.version === next.version ||
          latest('v'+prev.version, ['v'+next.version]) !== 'v'+next.version)
        throw Error('Dependency graph change needs review: '+key)
    }
    paths.push(file,lock)
  }
  return paths
}
