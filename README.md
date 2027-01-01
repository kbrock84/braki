# braki

Diagrams from brackets. Easy to read, easy to write, and easy for an LLM to get right.

```braki
diagram[Checkout]

web    = [Web app]
valid  = if[cart valid?]
orders = db[Orders]

user[Shopper] -clicks buy> {web} > {valid}
{valid:yes} -save> {orders}
{valid:no} > err[Show what's wrong]
```

`[ ]` is what it says, `{ }` is which one, `( )` is how it looks. That's most of the language; [the guide](docs/guide.md) is the rest.

<img src="examples/checkout.svg" alt="A checkout flowchart" height="520"> <img src="examples/login.svg" alt="A login sequence" height="520">

Those two are [checkout.braki](examples/checkout.braki) and [login.braki](examples/login.braki).

[Architecture and flow diagrams](docs/diagrams/README.md)

<details>
<summary>View the architecture in Braki</summary>

[![Architecture and data flow](docs/diagrams/architecture.braki.svg)](docs/diagrams/architecture.braki)

</details>

## Put things where you want them

Nodes line up by themselves. When you want a say, list them in a `row`, `column` or `grid`, and they go exactly there:

```braki
shop = user[Shopper]
web  = [Web app]
api  = api[API]
data = db[Data]

grid {
  {shop}, {web}
  .,      {api}, {data}
}

{shop} > {web} > {api} > {data}
```

<img src="examples/services.svg" alt="An order platform, with services in a grid" width="720">

[services.braki](examples/services.braki) uses a column, a grid of equal sizes, and a group that is a column. [The guide](docs/guide.md#position) covers alignment, gaps and nesting.

## Use it

Build the [Blood CLI](blood/README.md) from this checkout. Add `target/blood` to your PATH for the examples below. The language and library may change during the beta.

Once the beta is published, install the prebuilt CLI from npm:

```sh
npm install -g "@braki/cli@beta"
braki --version
```

Explore a diagram with `braki view examples/checkout.braki` in a terminal.
Use the arrows or Tab to move, Enter to open a group, Esc to return, and
`/` to search inside groups. Press `i` for details, `m` to toggle mouse capture
and `q` to quit. Viewing never starts a workflow. Use `--plain` for a static
snapshot. Redirected output and piped input already use that mode.

In the text and compact layouts of `view` and `edit`, scroll with the wheel or Page Up/Down. On a graph
that only overflows sideways, those controls move horizontally. Ctrl+arrows
pan in either direction. Home centers the selection again. Scrolling keeps
the selected block and the diagram layout intact.

Wide terminals also show an inspector with connected nodes and the contents of
the selected group. Click a numbered row or press its number to jump there.
Use `p` to hide or show the inspector and `i` for the full details.

Press `x` on a group or click its triangle to expand it in place. Select a
child and press `x` to collapse back to its group. `X` expands or collapses
the current layer. Enter still opens a group on its own canvas. Use Shift+L
to cycle automatic, downward and rightward layout. Expanded frames reflow
downward while open. These controls leave the source file untouched.

#### Terminal graphics

In Kitty, run `braki edit examples/checkout.braki`. If you previously saved a
different theme, run `braki theme glass` first. Glass uses
[render.blood](https://github.com/kbrock84/render.blood) for the whole canvas,
including labels, icons, animated connections and controls.

- Drag a block to move it. Click its **+** to add a connected block. Press
  **1–8** to add a block by type, or **Space** for all editor actions.
- Scroll or press **+** or **−** to zoom. Drag the background or use
  **Ctrl+arrows** to pan. Press **F** to fit, **0** for 100%, **M** for motion.
- Press **p** for the compact inspector layout. **i** shows block details.
  Use **e** for source and **Ctrl+S** to save.

Try 128 columns by 38 rows for the sidebar and minimap. At narrow sizes the
controls condense. Small windows, sequence diagrams and labels outside the
bundled font use terminal text. The picker and the workflow status view keep
native text with graphical highlights for selections and active steps.

Braki recognizes Kitty and Ghostty sessions. WezTerm, other terminals, Neovim
splits, tmux and screen use text by default. Set `BRAKI_RENDERER=text` to
force text or `BRAKI_RENDERER=kitty` for a terminal that passes Kitty graphics
commands directly. `NO_COLOR=1` disables graphics. Plain snapshots and redirected
output stay text-only.

#### Terminal themes

Press `t` while viewing or editing a diagram. Use ← and → to
preview **CRT**, **Glass**, **Draft**, **Amber**, **Neoblood** and your local themes
on the current graph. Enter saves your choice across sessions. Esc cancels.
Glass is the default in graphics terminals and CRT is the default elsewhere.
[Neoblood](https://github.com/kbrock84/neoblood) carries its black canvas,
crimson accents, gold prompts and mint checks into `braki run --tui` as well.
Set `NO_COLOR=1` for a monochrome view.

```sh
braki theme              # list themes and print the configuration folder
braki theme neoblood     # switch from the shell
braki theme new mint     # copy the active palette to mint.json
braki theme mint         # select it after editing the file
```

Use the generated file as a reference for all 16 colors, or start small
by inheriting a built-in palette. For example, try this in `mint.json`.

```json
{ "extends": "crt", "accent": "#84ffcf", "focus": "#104135", "pattern": "cross" }
```

Use `#RRGGBB` colors and a pattern of `dots`, `cross` or `none`. Press `r` in
the picker to reload the displayed theme after editing it. Share the JSON
file by copying it into the folder printed by `braki theme`. Theme preferences
stay on your computer and travel across projects.

#### Other CLI commands

```sh
braki examples/checkout.braki              # writes examples/checkout.svg
braki examples/checkout.braki -o out.html
braki check examples/checkout.braki        # only report mistakes
braki guide                                # print the guide, e.g. for a prompt
```

For editors and Markdown previews, pipe one standalone diagram to `braki - --safe -o -`.
It writes SVG to stdout and diagnostics to stderr. Use `braki check - --safe` for diagnostics alone.
Both commands reject `open()` and `use()`. Preview images omit clickable links.
The flag also works with a named diagram. It cannot be combined with HTML, `--allow-code`,
`--root` or workflow execution. Previews allow up to 512 nodes and groups combined
and 1,024 arrows before merging duplicates. For untrusted input, also set a time
limit and an output size limit on the process. A small source can produce a large image.

Embed the [Blood library](blood/README.md) to compile and render diagrams in your own application.

## Edit visually

Open [braki.dev](https://braki.dev/) and choose a sample or start a blank diagram. Connect blocks on the canvas, double-click a group to work inside it, and switch to **Code** to edit the same Braki source. **Docs** includes a walkthrough and the language reference.

Browser drafts save in IndexedDB. Export the `.braki` source to keep a portable copy.

With the [Blood CLI](blood/README.md), `braki edit` opens the terminal builder. Choose a file, press `Ctrl-N` to create one,
or go straight to `braki edit diagrams/checkout.braki`. Space opens graph actions.

| Key | Action |
| --- | --- |
| `a`, `b` | Add a block or branch from the selection |
| `g`, Enter | Create a group, then enter it to add children |
| `r`, `v`, `d` | Rename, recolor or delete the selection |
| `c` | Connect named blocks |
| Drag or Shift+arrow | Move a named block or a note in the current diagram |
| `w` | Change or remove an individual connection, including its outcome |
| `f` | Edit a step's instructions |
| Shift+R | Run the saved workflow with the same prompts as `braki run --tui` |
| Shift+L | Save the layout direction in the diagram |
| `e`, `:` | Edit source at the selected block or insert a statement |
| Ctrl+G, Esc | Apply or cancel source changes |
| `u`, `U` | Undo or redo |
| Ctrl+S, `q` | Save to disk or close |

Use Source to edit compound chains and unnamed endpoints. Direct edits preserve
the surrounding source. The editor checks for changes on disk before saving.
Running opens the compact step list. Review the plan before approving it. Press `q`
after completion to return to the builder.

Moving a block writes the same `// @position` hint used by the web editor.
Open a group with Enter to position its contents. Inline expansion uses a
temporary layout. Shift+L releases manual positions in the current scope and
keeps notes in place.

In the Blood CLI, run `braki edit --browser` to open a connected tab on [braki.dev](https://braki.dev/).
Keep the terminal open while editing. Press Ctrl+C to disconnect.
Use these folder choices when connecting to the site.

| Command | What the editor lists |
| --- | --- |
| `braki edit --browser` | Diagrams directly in the current folder, `.braki/` and `diagrams/` |
| `braki edit --browser .` | Only the current folder |
| `braki edit --browser diagrams` | Only the named folder |
| `braki edit --browser --discover` | Diagrams throughout the project |
| `braki edit --browser docs --discover` | Diagrams throughout the named subtree |

In the browser, project mode groups files by folder. **New diagram** suggests `.braki/` and lets you pick another listed folder or a browser draft. The first save there creates `.braki/`. Existing files stay in place. Workflows run from the connected root. Embed files in the same folder or below it with relative links such as `open("./components/store.braki")`.

Discovery includes Git-ignored diagrams. It skips links, hidden folders except `.braki/`, and common dependency and output folders such as `venv`, `out`, `bin` and `obj`. Share only a trusted tree.
Recursive scans visit up to 4,096 subfolders and 16 levels on connection or **Rescan**. Narrow a partial scan with `braki edit --browser <folder> --discover`. Known folders refresh automatically.

To connect an existing tab, run `braki edit --browser --no-open` and paste the private link into **Connect CLI**. Keep the link secret. You can also [run the editor locally](#run-the-site-locally). The editor can read and write regular `.braki` files in connected folders. Choose **Save copy to CLI** to put a browser draft there. If a save conflicts with another edit, keep a copy before reloading. **Run** opens a separate page for review and approval. Code templates stay disabled in the editor.

### Explore architecture and changes

Choose **Codebase map → Explore Braki** for a working architecture example. Select a card or connection to inspect its evidence, expand a service to see its components, or follow a named flow. **Browse files** runs the local import scanner.

```sh
braki architecture . --agent gpt --plan
braki architecture . --agent gpt
braki architecture . --agent gpt --context systems.md -o report.json
git diff main...HEAD | braki review -
```

The first command previews the [investigation prompt](docs/architecture-prompt.txt). The next asks an installed agent to investigate the repository in read-only mode. Choose `gpt`, `claude`, `grok` or `opencode`. Optional context notes can explain external ownership and integrations. The agent can send files and notes to its provider. Braki saves run notes locally. Use `-o` for a new JSON file to import later or omit it to open the report in the editor.

**Change graph** accepts Git and unified patches. Select **Open diff** in a changed file or the review guide. The graph retains paths, change counts, a patch fingerprint and annotations. Patch bodies stay in tab memory. Reopen the matching patch to see lines after reloading. Add a matching source folder to estimate potential impact on importers.

For a [local change graph](docs/diagrams/review.braki.svg), run `git -c core.quotePath=false diff main...HEAD | braki review - --json`. This reads a Git patch without opening files from it, contacting an agent or starting a browser. The version 1 report contains `files` in patch order, `symbols` and `links`. Every `file` and `to` is a zero-based file index. Lines are one-based. A link joins a changed call at `file/line` to a possible declaration at `to/target` on the same side (`LEFT` before, `RIGHT` after). Use both anchors to inspect the evidence.

The scanner matches ASCII names immediately before `(` or `{` against visible declarations such as `fn`, `def` and `class`. It skips ambiguous names and separates language families. Python calls also need a matching module qualifier or a simple import in the patch. Comments can match and definitions outside the patch are unknown. Input needs unquoted Git headers, at most 3,000 files and 8 MiB. `limited` indicates skipped long lines or a symbol, call or link limit. No source bodies are included in the report.

The interactive review and architecture commands each offer one snapshot through a private, single-use link. Neither grants filesystem access or permission to start a workflow. Use `--no-open` to print the link without launching a browser.

### Build with Blood

The [Blood package and native CLI](blood/README.md) share the diagram engine with the browser. See the package guide to import Braki with `blood pkg add`, build the CLI and compare it with the current release.

### Run the site locally

The editor uses Node 22.12+ and [the pinned Blood compiler](blood/workspace.blood) with Clang and LLD. On Windows, build the editor inside WSL. See [web setup](web/README.md#local-checks) for details. From the repository root, run

```sh
(cd blood && blood pkg fetch)
npm --prefix web ci
npm --prefix web run dev
```

Visit [the local editor](http://127.0.0.1:4173/). To pair with that preview, set `BRAKI_EDITOR_ORIGIN` to `http://127.0.0.1:4173` in a second terminal before running `target/blood/braki edit --browser path/to/folder`. The URL must match the preview exactly.

`npm --prefix web test` builds both WebAssembly modules and tests the editor. `npm --prefix web run build` creates the static site in `web/dist`. Serve the directory at the site root with `application/wasm` for `.wasm` files. The [editor review workflow](examples/editor-review.braki) checks usability, file integrity and run permissions. [See the review instructions](examples/README.md#ones-that-run).

## What's in the box

Over 90 ready-made elements for engineering diagrams and user flows: queues, events, servers, documents, devices, screens, payments and more. Each name is a type, as in `server[Orders]`, and also a look, as in `db[Passwords](lock)`.

<img src="examples/elements.svg" alt="Every built-in element, by kind" width="820">

[orders.braki](examples/orders.braki) is an event-driven backend and [signup.braki](examples/signup.braki) is a user flow.

<img src="examples/orders.svg" alt="An event-driven backend" width="720">

## Run it

A diagram can also do what it shows. Steps in `("...")` call agents, run scripts or ask you, and arrows decide what comes next:

```braki
ticket      = input("Which ticket?")
investigate = claude("Investigate", "Investigate ticket ${ticket} and summarize the cause")
fix         = gpt("Fix it", "Fix only this: ${investigate}")(can edit)
tests       = run("Run the tests", "blood test")

{investigate} > {fix} > {tests}
{tests:ok} > ask("Ship it?")
{tests:failed} > {fix}
```

```sh
braki run examples/first-run.braki --live    # a small one to try first, on a page in your browser
braki run examples/terminal.braki --tui      # watch a local rehearsal in the terminal
braki run examples/ticket.braki --plan       # preview the ticket workflow
```

After [setting up Blood](blood/README.md#build-the-native-cli), run
`braki run examples/ticket.braki` from the repository root. Claude Code,
Codex and Grok work on the ticket in a separate Git worktree. The
[test script](blood/test.mjs) rebuilds the CLI assets there and runs the
Blood tests in `blood/`. For another project, replace `node blood/test.mjs`
with its test command.

Try the [release rehearsal](examples/terminal.braki) with Node.js installed. It checks
the runtime and computes a checksum in parallel. It never publishes anything.
In `--tui` or the terminal editor, enter any requested inputs first. Review
the folder, step prompts, commands and limits. Press **y**, then **Enter**,
to approve the whole run once, or **n** to cancel. This covers every listed
branch and retry, including arguments filled from inputs and earlier results.
The review shows supplied values alongside templates. It hides values with
sensitive names such as `token` or `password`. Other values may be visible.

A change to a checked script file stops the run for a fresh review.
For common data readers such as `wc` and `cat`, file contents can change
between steps so one step can read a report generated by another.

An explicit `ask` step still pauses for your decision. Enter the number and
press **Enter**. **Tab** shows the workflow while a question is open.

Follow the lines on the left from top to bottom. A fork splits work across
lanes. A join brings the lanes back together. Decisions use a diamond and
show the answer beside each outcome. A return arrow (↶) marks a retry.
Short terminals compress the lines. If the graph is too wide, numbered
dependencies replace the lanes. Press **i** to see dependencies with output.

Running steps have a cyan spinner. A brief pulse settles into a green check
or a red failure marker. Set `BRAKI_REDUCED_MOTION=1` for static icons or
`NO_COLOR=1` for monochrome.

Dim previews show new script stdout and assistant text as it arrives. Some
providers deliver a whole message at once. In that case the spinner runs
until the first message arrives. Tool events and reasoning stay hidden.

For incremental GPT text, run `braki run FILE --stream`. It opens the terminal
viewer and uses a local Codex app-server over stdio for read-only GPT text
steps. This mode loads local Codex settings. Braki requests an ephemeral
read-only thread with approvals set to never and disables configured MCP
servers for that thread. Editing and structured decisions keep using
`codex exec`. A failed stream stops the step to avoid a duplicate request.

Use `BRAKI_CODEX_STREAM=1` with `--tui` or the terminal editor for the same
behavior. Plain `--tui` uses `codex exec --json`, which can deliver only a
completed message.

- **Enter** opens the active step's output. Click a step to inspect it directly.
  **←** and **→** switch steps. **Esc** returns to the graph.
- **i** toggles inline output for every step. The viewer shows up to 64 KiB
  per attempt. Full saved results are in the run folder.
- Scroll with the mouse wheel, arrows or Page Up/Down. **Home** jumps to
  the top. **End** follows the active step or the latest line of open output.
- While answering a question, press **Tab** first to view the graph.

**Ctrl+C** stops the run.
Press **q** after it ends to return to your shell. Use a separate invocation
for browser mode (`--live`), an automation log (`--json`) or a plan (`--plan`).

In Vim with terminal support, open a ten-row split from the repository root.

```vim
:botright terminal ++rows=10 braki run examples/terminal.braki --tui
```

Other editors can start the same command in a terminal pane. Connect both
stdin and stdout to the pane's PTY and forward resizes. Leave approvals to
the person in the pane.

The first only needs one of the agents. The ticket example needs all three, and a git repository, because one of its steps changes files. Braki checks that before it starts, and lists what's missing.

<img src="examples/ticket.svg" alt="An agent workflow that investigates, fixes, tests and reviews" height="620">

Braki uses the installed `claude`, `codex`, `grok`, `opencode` (v2) and `agy` CLIs.
Each agent step can [choose its own model, effort and edit permission](docs/guide.md#choosing-a-harness-model-and-effort).
For Cursor Unified, run `braki harnesses --sync-grok`. Use `grok(...)` for
all models listed there, even when mixing providers in a single workflow.
Set `(model exact-id)` on each step using the IDs returned by `grok models`.

Refresh Codex models with `braki harnesses --sync-codex`. List local
choices with `braki harnesses --json`, then check a draft with
`braki run flow.braki --plan --verify` before sending any prompts.
For [Gemini via Antigravity](examples/agy.braki), sign in with `agy login`.
Run `braki harnesses --sync-agy` to see available models and efforts.
See [Gemini workflow settings](docs/guide.md#gemini-via-agy).

Try the OpenCode [parallel review](examples/opencode.braki) or
[approve a change](examples/opencode-edit.braki) in a separate Git worktree.
[The guide](docs/guide.md#steps-that-run) covers the steps and what a script can return.

### Watch it live

With `--live`, the diagram opens in your browser and lights up as the run moves through it. You see what each agent and script is doing while it works, and you answer questions, allow scripts or stop the run with a click. Reloading the page is fine: the run carries on, and the page catches up. `--no-open` only prints the address, for another browser.

The page is for you alone. It's served on this computer only, on a new port with a new key for each run, and both are gone once the run ends. Scripts in a diagram's HTML templates don't run there, so they can't press the buttons.

### What keeps it safe

- **Drawing never runs anything.** Only `braki run` does, and it first shows every prompt, command and permission in full.
- **The terminal status view asks once per run.** Plain runs and the browser ask about individual scripts with the arguments filled in. Choose yes, no or always. Always covers that command in that folder, as long as the script files it names stay the same. Delete `~/.braki/approved` to forget them all.
- **Agents can only read**, unless a step says `can edit`. Those work in a separate copy of your repository, on a branch of its own, so your files stay as they are. Each agent's own limits keep it in there, though some can still write to your temp folder. `--here` edits your files directly instead.
- **What a step returns is only ever data.** It's one argument or part of a prompt, never a command, and can't turn into an option.
- **Everything has a limit**: 3 rounds for a loop, 30 minutes for a step, and 5 million tokens, after which no new agent starts. Ctrl+C ends everything that's running.

Know what it doesn't do:

- A script you allow can do anything you can. Braki asks; it doesn't sandbox. "Always" also doesn't notice changes in files that a script loads by itself, so `npm test` may run something new tomorrow.
- Agents can read files outside the folder, and send what they read to their provider.
- An agent can be talked into things by what it reads. Keep an `ask` in front of anything you can't undo.
- Codex is held to its permissions by the operating system. Claude, OpenCode, agy, and Grok on Windows, are held to them only by the tools they're given.

Without anyone there to answer, such as in CI, pass `--yes` for the plan and `--allow "blood test"` for each script. `--json` prints what happens as JSON lines. Everything the steps said is kept in `~/.braki/runs`.

### Braki on GitHub

GitHub Actions runs this workflow with the Linux Blood CLI. It checks the CLI and GitHub tools, verifies SVG previews, runs the Blood and host tests, tests the image renderer and editor, then measures rendering speed. The [release workflow](docs/diagrams/release.braki.svg) also exercises every supported binary on its native host.

[![CLI and GitHub tests join before platform checks and benchmarks](.github/ci.braki.svg)](.github/ci.braki)

[View Braki source](.github/ci.braki) · [Add a diagram to your README or run the checks locally](docs/github.md)

## With an LLM

Put `braki guide` in the prompt, run `braki check` on what comes back, and return any complaints. Messages point at the spot and say what to write instead:

```
flow.braki:4:13 error: there is no node called 'ordrs'
  4 | {valid:yes}>{ordrs}
                  ^^^^^^^
  hint: did you mean {orders}?
```

Likely slips that still draw, such as a node that nothing connects to, are warnings.

## Extend it

**Workflow steps.** Write a standalone command with the [Blood step SDK](docs/step-sdk.md) or use JSON over standard input in your own language.

**In braki.** A type is just a name for some looks, and the built-in types are written the same way. Put shared ones in a file and load it with `use("./kit.braki")`.

```braki
service = (hexagon purple)
if(triangle)
service[Orders] > if[paid?]
```

**With a template.** `name = open("./file")` turns a file into a type:

| File            | What it gets                                                                                   |
| --------------- | ---------------------------------------------------------------------------------------------- |
| `.html`, `.svg` | `${label}` `${details}` `${name}` `${type}` and the colors `${fill}` `${stroke}` `${text}`     |
| `.tsx`, `.jsx`  | the same as props, with `details` as an array; the default export is drawn once, as static HTML |
| `.braki`        | `${label}` and `${details}`; the whole diagram is drawn inside the node                         |
| images          | nothing; the label goes underneath                                                             |

Set the size with `data-size="200x64"` in HTML, `export const size = [200, 64]` in TSX, or a look such as `(200x64)`. HTML that ends up in an `.svg` file has to be well-formed XML.

TSX runs in your own Node.js, with the `react`, `react-dom` and `esbuild` installed next to your diagrams; [examples/package.json](examples/package.json) has all three. Nothing else needs Node.

**In Blood.** Register shapes, icons, layouts, types and colors with [Plugin](blood/braki/plugin.blood). Pass the plugin explicitly to `compile_custom` and `render_custom`.

## Opening files safely

A diagram can only open files inside its own folder, or inside `--root`. `.tsx` and `.jsx` templates are programs, so they run only with `--allow-code`. HTML and SVG templates are copied into the output as they are, scripts included, so treat them like any other code you publish. Labels are always escaped.

## Speed

Run `python3 benches/speed.py` against the optimized CLI to measure 14 deterministic diagrams, including a 3,000-node chain. Use `BRAKI_BIN` to select a different executable.

## Contributing

[CONTRIBUTING.md](CONTRIBUTING.md) covers how the code is laid out, how to test it, and how releases work.

## License

[Apache 2.0](LICENSE). Everything braki is built from has a permissive license too.
