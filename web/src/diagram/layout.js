// A scope is the diagram or a group opened on its own canvas.
const methods = ['auto', 'layered', 'compact', 'grid']
export const directions = ['Right', 'Down', 'Left', 'Up']

export function layoutOptions(data, scope) {
  const value = data.layoutOptions?.[JSON.stringify([scope])]
  return {
    method: methods.includes(value?.method) ? value.method : 'auto',
    direction: directions.includes(value?.direction) ? value.direction : 'source',
  }
}

export function setLayoutOptions(data, scope, {method, direction}) {
  const key = JSON.stringify([scope])
  if (method === 'auto' && direction === 'source') {
    delete data.layoutOptions?.[key]
    if (!Object.keys(data.layoutOptions || {}).length) delete data.layoutOptions
    return
  }
  data.layoutOptions ??= {}
  data.layoutOptions[key] = {method, direction}
}

// A marker outside the identifier alphabet keeps view keys compatible with
// existing rename and delete operations. Preserve the original keys for Auto.
export function layoutView(scope, opened, {method, direction}) {
  const ids = [...opened]
  const separate = method !== 'auto' || direction !== 'source'
  if (separate) ids.push('@' + method + '/' + direction)
  const portKey = JSON.stringify([scope, ...ids.sort()])
  return { portKey, layoutKey: separate || opened.size ? portKey : null, separate }
}

// Older files keep the initial anchors in the shared wire style.
export function editableDocks(data, key) {
  if (!key?.includes('"@')) return data.docks?.[key]
  data.docks ??= {}
  return data.docks[key] ??= {}
}
