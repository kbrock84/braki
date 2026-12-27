# Braki frontend

The editor ships as a static site. The browser and native Blood CLI share the [Braki package](../blood/README.md). Editing a diagram must never start a workflow.

## How Braki works

[![How Braki works](diagrams/how-braki-works.braki.svg)](diagrams/how-braki-works.braki)

Open **Codebase map → Explore Braki** on [braki.dev](https://braki.dev/) for the
[interactive example](public/braki-architecture.json). Choose **Architecture overview**
to trace a browser edit, an AI step or a local script.

## Link to a built-in diagram

[Open the Neoblood architecture in Braki](https://braki.dev/#example=neoblood)
or [view its SVG](diagrams/neoblood-stack.braki.svg). Use `#example=` followed
by the sample name without `.braki`. Only bundled examples are available.
A link opens the original even when a visitor has edited their own copy.
The Neoblood link previews the dark Neoblood theme without saving it.
Switching diagrams restores the visitor's usual theme.
Keep [the source](diagrams/neoblood-stack.braki) in sync with
`web/public/stack.braki` in Neoblood.

## Local checks

Use Node 22.12+, Clang, LLD and [Blood 0.0.20](https://github.com/anomalyco/blood/releases/tag/v0.0.20).
On Windows, use Ubuntu in WSL for the entire build. On Ubuntu install
`clang` and `lld` through apt. Download the matching Blood release archive,
verify it against the release checksums and extract it into its own directory.
Add that directory to `PATH` so `blood` can find the adjacent standard library.
CI pins the Linux x86-64 archive by digest. Building the Rust CLI alone
does not require Blood.

Run from the repository root.

```sh
(cd blood && blood pkg fetch)
npm --prefix web ci
npm --prefix web run dev
```

Open http://127.0.0.1:4173/ or set `PORT` before starting the server.
Restart it after changing Blood, the icon catalog, the guide or the investigation prompt.
`npm --prefix web test` checks types, builds the site and exercises the
editor with both compiled WebAssembly modules. Deploy only `web/dist`.

For a browser check, open `/tests/header.html` on the Vite dev server. It
uses the built Blood module to verify that Run status changes leave the
Appearance controls intact. The page should report PASS.

## Structure plan

Use [the merged editor](https://github.com/kbrock84/braki/tree/42c622e7ccc4f7cd90c1dacfc3bfe7bb3e6dae7d/web/site)
as a visual and behavior reference. Each migration removes the old owner
of that behavior. Keep one editor, one save path and one undo history.

| Location | Responsibility |
| --- | --- |
| `index.html`, `public/` | Entry page and files with stable URLs, including the compiler and help |
| `blood/` | Blood views for the shell, header, sidebar, forms, menus and canvas controls |
| `src/renderer.js`, `src/blood.js` | WASM buffers, browser startup and batched view updates |
| `src/app.js` | Temporary coordinator for opening a file, applying edits and refreshing the view |
| `src/diagram/` | Source edits, history, compiler results and editor metadata |
| `src/canvas/` | Pointer interaction, layout, routing and SVG rendering |
| `src/features/` | Controls grouped by user task, such as choosing blocks or reviewing changes |
| `src/ui/` | Shared controls, icons and styles used by multiple features |
| `src/storage/` | Browser drafts, CLI requests, save conflicts and line endings |
| `tests/`, `bench/` | Behavioral tests and repeatable layout measurements |

## How an edit travels

The build compiles `blood/bridge.blood` and its sibling modules to WebAssembly.
The same renderer produces the initial page shell at build time and renders
interactive views at runtime. The browser host sends each view its data as
UTF-8 JSON. Escape diagram text and attributes in Blood. The host supplies
SVG artwork for cards and icons, and keeps focus, scrolling, pointer events
and native form controls in the browser.

The JavaScript and TypeScript modules still own editor state, source changes,
layout, routing, storage, CLI pairing and some dialogs. The language compiler runs in its own WebAssembly module built from `blood/wasm` and `blood/braki` at the repository root.

For example, choosing a block calls `addBlock` with the intended placement.
The editor validates the proposed source through WebAssembly before applying
it. Typing also changes the source but allows incomplete syntax. Both paths
use [the same history](src/diagram/history.ts) and save logic. The editor
passes the new compiler result to the canvas and updates the relevant UI
state. Components never save a second copy of the document.

## Next slices

1. Keep the inspector data contract typed. Keep validation and pending disk
   changes together so applying an old form cannot overwrite an agent edit.
2. Move the remaining menus and dialogs by task. Replace each delegated
   action with a direct callback and remove the global click dispatcher
   when its last caller moves.
3. Consolidate the component mounts into one shell. Keep layout, routing
   and file operations independent of the view renderer. Measure large diagrams before
   moving work off the UI thread.

## Reviewing a slice

Keep renames separate from behavior changes. Prefer a small test of a real
editing outcome over snapshots of markup or tests for individual buttons.
Try the affected workflow in a browser with a disposable draft. Check
keyboard focus, a narrow window and a reload when those affect the change.
For canvas changes, also try dragging a connected block and expanding a
group. Use `node web/bench/layout.mjs` after the test build for layout work.

## Neoblood theme

Choose **Appearance → Neoblood** on [braki.dev](https://braki.dev) to use the Blood palette. The browser remembers the selected mode and tint independently of the CLI. For the matching [Neoblood](https://neoblood.dev) palette in a terminal, run `braki theme neoblood`.

[![Theme preview, preferences and SVG export](diagrams/neoblood.braki.svg)](diagrams/neoblood.braki)
