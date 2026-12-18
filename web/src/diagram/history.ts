// Keep full source snapshots so one undo restores both the diagram and its
// layout metadata. Saving and rendering belong to the caller.
interface DocumentHistory {
  source: string
  undo: string[]
  redo: string[]
  lastTypedAt?: number
}

const maxEntries = 100
const typingWindow = 700

export function endTyping(file: DocumentHistory) {
  file.lastTypedAt = undefined
}

export function editSource(
  file: DocumentHistory,
  source: string,
  kind: 'command' | 'typing' = 'command',
  now = Date.now(),
): boolean {
  if (source === file.source) return false

  const continuing = kind === 'typing' && file.lastTypedAt !== undefined
    && now - file.lastTypedAt <= typingWindow
  if (!continuing) {
    file.undo.push(file.source)
    if (file.undo.length > maxEntries) file.undo.shift()
  }
  file.lastTypedAt = kind === 'typing' ? now : undefined
  file.redo.length = 0
  file.source = source
  return true
}

export function moveHistory(file: DocumentHistory, direction: 'undo' | 'redo'): boolean {
  const source = file[direction].pop()
  if (source === undefined) return false
  const destination = direction === 'undo' ? file.redo : file.undo
  destination.push(file.source)
  file.source = source
  endTyping(file)
  return true
}
