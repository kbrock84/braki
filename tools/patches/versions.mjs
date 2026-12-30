// A tag is eligible only on the current major, minor and release channel.
function version(tag) {
  const match = /^v((?:0|[1-9]\d*)\.(?:0|[1-9]\d*))\.(0|[1-9]\d*)(-dev)?$/.exec(tag)
  if (match) return { line: match[1], patch: BigInt(match[2]), channel: match[3] }
}

export function latest(current, tags) {
  const floor = version(current)
  if (!floor) throw Error('Invalid pinned release ' + current)
  let best = current
  for (const tag of tags) {
    const next = version(tag)
    if (next && next.line === floor.line && next.channel === floor.channel &&
        next.patch > version(best).patch) best = tag
  }
  return best
}

export function releases(output) {
  const tags = new Map()
  for (const line of output.split('\n')) {
    const match = /^([0-9a-f]{40})\s+refs\/tags\/([^\s^]+)(\^\{\})?$/.exec(line)
    if (match && (match[3] || !tags.has(match[2]))) tags.set(match[2], match[1])
  }
  return tags
}

export function choose(current, sha, tags) {
  if (!tags.has(current) || (sha && tags.get(current) !== sha))
    throw Error('Missing or moved release ' + current)
  const tag = latest(current, tags.keys())
  return { tag, commit: tags.get(tag) }
}
