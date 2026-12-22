import type { Result } from './results.ts'

interface Context {
  code: boolean
  disk: boolean
  connected: boolean
  rescan: boolean
  valid: boolean
  undo: boolean
  redo: boolean
  expand: boolean
  collapse: boolean
  nested: boolean
  issues: boolean
  dark: boolean
}

export function commands(state: Context, run: (action: string) => void): Result[] {
  const items: Result[] = []
  function add(group: string, action: string, label: string, icon: Result['icon'], shortcut = '', keywords = '') {
    items.push({ group, label, icon, shortcut, keywords, choose: () => run(action) })
  }

  add('Diagram', 'new', 'New diagram', 'plus', '', 'create')
  add('Diagram', 'import', 'Import diagrams', 'folder', '', 'open file')
  if (state.valid) {
    add('Edit', 'browse', 'Add a block', 'box', 'B', 'insert node')
    add('View', 'find', 'Find in diagram', 'search', '', 'search block node')
  }
  add('Workflow', 'run', 'Run workflow', 'play', '', 'execute')
  if (state.code) add('View', 'canvas', 'Show canvas', 'canvas')
  else add('View', 'code', 'Show code', 'code', '', 'source')
  if (state.valid) {
    add('Layout', 'arrange', 'Auto layout', 'arrange', '', 'arrange')
    add('Layout', 'layoutOptions', 'Layout options', 'grid', '', 'direction compact layered grid')
    add('Layout', 'fit', 'Fit diagram', 'fit', 'F', 'zoom')
    add('Layout', 'in', 'Zoom in', 'plus', '+')
    add('Layout', 'out', 'Zoom out', 'minus', '−')
    add('Layout', 'actual', 'Actual size', 'fit', '', 'zoom 100%')
    if (state.expand) add('View', 'expandAll', 'Expand all sub-diagrams', 'layers')
    if (state.collapse) add('View', 'collapseAll', 'Collapse all sub-diagrams', 'minus')
    if (state.nested) add('View', 'root', 'Go to root diagram', 'flow')
    add('Edit', 'service', 'Add a service', 'layers', '', 'group')
    add('Edit', 'trace', 'Feature traces', 'connect')
    add('Edit', 'embed', 'Embed diagram', 'layers', '', 'sub-diagram')
  }
  if (state.undo) add('Edit', 'undo', 'Undo', 'undo', 'Ctrl Z')
  if (state.redo) add('Edit', 'redo', 'Redo', 'redo', 'Ctrl Shift Z')
  if (state.issues) add('Code', 'issues', 'Show issues', 'warn', '', 'errors')
  add('Diagram', 'rename', 'Rename diagram', 'edit')
  add('Diagram', 'duplicate', 'Duplicate diagram', 'copy')
  add('Export', 'download', 'Download Braki source', 'download', '', 'file')
  add('Export', 'copy', 'Copy source', 'copy', '', 'clipboard')
  if (state.valid) {
    add('Export', 'art', 'Download canvas SVG', 'canvas')
    add('Export', 'svg', 'Download Braki SVG', 'code')
    add('View', 'preview', 'Preview Braki SVG', 'open')
  }
  add('Project', 'codebase', 'Codebase map', 'folder', '', 'architecture')
  add('Project', 'changes', 'Change graph', 'flow', '', 'diff review')
  add('Storage', 'connect', state.connected ? 'Manage CLI connection' : 'Connect CLI', 'terminal')
  if (state.rescan) add('Storage', 'rescan', 'Rescan project folders', 'folder', '', 'refresh discover')
  add('Storage', 'storage', 'Storage details', 'saved')
  if (state.connected && !state.disk) add('Storage', 'toDisk', 'Save copy to CLI', 'download')
  add('View', 'sidebar', 'Toggle sidebar', 'sidebar')
  add('Appearance', 'appearance', 'Choose theme', 'gear', '', 'colors settings')
  add('Appearance', 'theme', state.dark ? 'Switch to light mode' : 'Switch to dark mode', state.dark ? 'sun' : 'moon')
  add('Appearance', 'studio', 'Toggle Studio mode', 'grid', '', 'compact')
  add('Appearance', 'flow', 'Use flowchart shapes', 'flow')
  add('Appearance', 'cards', 'Use card shapes', 'box')
  add('Appearance', 'jumps', 'Toggle line jumps', 'connect')
  add('Help', 'keys', 'Keyboard shortcuts', 'keyboard', '?')
  add('Help', 'docs', 'Documentation', 'book', '', 'docs')
  add('Help', 'runDocs', 'Running workflows', 'book')
  add('Browser', 'print', 'Print page', 'export')
  if (!state.disk) add('Diagram', 'delete', 'Delete draft', 'trash')
  return items
}
