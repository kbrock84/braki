# Braki frontend

The editor ships as a static site. The browser and CLI use the same Rust
compiler. Editing a diagram must never start a workflow.

## Local checks

Use Node 22.12+ and Rust. Run from the repository root.

```sh
rustup target add wasm32-unknown-unknown
npm --prefix web ci
npm --prefix web run dev
```

Open http://127.0.0.1:4173/ or set `PORT` before starting the server.
Restart it after changing Rust, the guide or the investigation prompt.
`npm --prefix web test` checks types, builds the site and exercises the
editor with the compiled WebAssembly module. Deploy only `web/dist`.

## Structure plan

Use [the merged editor](https://github.com/kbrock84/braki/tree/42c622e7ccc4f7cd90c1dacfc3bfe7bb3e6dae7d/web/site)
as a visual and behavior reference. Each migration removes the old owner
of that behavior. Keep one editor, one save path and one undo history.

| Location | Responsibility |
| --- | --- |
| `index.html`, `public/` | Entry page and files with stable URLs, including the compiler and help |
| `src/app.js` | Temporary coordinator for opening a file, applying edits and refreshing the view |
| `src/diagram/` | Source edits, history, compiler results and editor metadata |
| `src/canvas/` | Pointer interaction, layout, routing and SVG rendering |
| `src/features/` | Controls grouped by user task, such as choosing blocks or reviewing changes |
| `src/ui/` | Shared controls, icons and styles used by multiple features |
| `src/storage/` | Browser drafts, CLI requests, save conflicts and line endings |
| `tests/`, `bench/` | Behavioral tests and repeatable layout measurements |

## How an edit travels

The header, workspace, block picker and source pane use Svelte 5. Their
`mount*.svelte.ts` files connect typed props and callbacks to the existing
editor. Keep transient state such as a search query in the control.

For example, choosing a block calls `addBlock` with the intended placement.
The editor validates the proposed source through WebAssembly before applying
it. Typing also changes the source but allows incomplete syntax. Both paths
use [the same history](src/diagram/history.ts) and save logic. The editor
passes the new compiler result to the canvas and updates the relevant UI
state. Components never save a second copy of the document.

## Next slices

1. Move the inspector into typed forms. Keep validation and pending disk
   changes together so applying an old form cannot overwrite an agent edit.
2. Move the remaining menus and dialogs by task. Replace each delegated
   action with a direct callback and remove the global click dispatcher
   when its last caller moves.
3. Consolidate the component mounts into one shell. Keep layout, routing
   and file operations independent of Svelte. Measure large diagrams before
   moving work off the UI thread.

## Reviewing a slice

Keep renames separate from behavior changes. Prefer a small test of a real
editing outcome over snapshots of markup or tests for individual buttons.
Try the affected workflow in a browser with a disposable draft. Check
keyboard focus, a narrow window and a reload when those affect the change.
For canvas changes, also try dragging a connected block and expanding a
group. Use `node web/bench/layout.mjs` after the test build for layout work.
