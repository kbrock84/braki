import { basics, title } from '../../diagram/model.js'
import { roles } from '../architecture/architecture.js'

export interface Catalog {
  kinds: string[]
  architecture: boolean
  style: string
}

export function blockTypes(builtins: string) {
  const kinds = new Set(basics)
  for (const line of builtins.split('\n')) {
    const name = line.match(/^(\w+)\s*=/)?.[1]
    if (name && name !== 'edge') kinds.add(name)
  }
  return [...kinds]
}

const architectureKinds = Object.values(roles).map(([, kind]) => kind)
export const roleFor = (kind: string) => Object.entries(roles).find(([, role]) => role[1] === kind)

export function matchingBlocks(catalog: Catalog, search: string, all: boolean) {
  const query = search.trim().toLowerCase()
  const common = catalog.architecture ? architectureKinds : basics
  const kinds = all || query ? catalog.kinds : common
  return kinds.map(kind => {
    const role = catalog.architecture ? roleFor(kind) : undefined
    return { kind, label: role?.[1][0] ?? title(kind) }
  }).filter(({ kind, label }) => (label + ' ' + kind).toLowerCase().includes(query))
}
