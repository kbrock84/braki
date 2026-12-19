import { mount, unmount } from 'svelte'
import { modal } from '../../ui/ui.js'
import BlockPicker from './BlockPicker.svelte'
import type { Catalog } from './catalog.ts'

export function openPicker(title: string, catalog: Catalog, choose: (kind: string) => void) {
  const dialog = modal(title, '', 'catalog')
  const picker = mount(BlockPicker, {
    target: dialog,
    props: {
      catalog,
      onchoose(kind) {
        dialog.close()
        choose(kind)
      },
    },
  })
  dialog.addEventListener('close', () => unmount(picker), { once: true })
}
