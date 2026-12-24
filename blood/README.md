# Braki for Blood

The `braki` package compiles diagram text, validates workflow graphs and renders SVG or HTML. It has no external dependencies and requests no host capabilities. Its callers supply any referenced files in memory. The CLI owns file access, process execution, workflow permissions, agent adapters and loopback servers. Only the WebAssembly adapter exports the browser ABI.

## Add the library

With Blood 0.0.20, use the full commit ID of a revision containing this directory. Run this in the consuming package, replacing `COMMIT` with that 40-character ID.

```sh
blood pkg add github:kbrock84/braki@COMMIT --path=blood/braki
blood pkg info braki
```

Commit the generated `package.lock` alongside your manifest. Use `blood pkg fetch` to populate a fresh checkout. A tag can replace the commit once a release containing the package exists.

```blood
namespace demo

pub fn main() {
    provide { std.sys.Host } {
        let files=Map.new<str,str>()
        let graph=braki.compile("[Order] > [Invoice]","order.braki",files,true)
        for issue in graph.diagnostics {
            std.sys.Stdio.eprintln(issue.message)
            if !issue.warning {return}
        }
        std.sys.Stdio.write_out(braki.render(graph,false,false,false,true)) ?? return
    }
}
```

The final argument of each call enables the standalone safe mode. Render options before it select dark mode, HTML and source markers in order. For trusted customization see [Plugin](braki/plugin.blood), `compile_custom` and `render_custom`.

## Build the native CLI

Use [Blood 0.0.20](https://github.com/anomalyco/blood/releases/tag/v0.0.20), Clang, LLD and Node 22.12+ in Linux or WSL. Start in the repository root.

```sh
node blood/assets.mjs
mkdir -p target/blood
(cd blood && blood pkg fetch && blood check && blood --frozen test && blood --frozen build braki_cli.main -o ../target/blood/braki)
target/blood/braki check examples/checkout.braki
target/blood/braki view examples/checkout.braki --plain
target/blood/braki run examples/first-run.braki --plan
target/blood/braki examples/login.braki -o target/blood/login.svg
```

The CLI pins render.blood in `blood/package.lock`. The first fetch needs
network access. Only the CLI depends on the native renderer. On Linux,
run `python3 tests/terminal/render.py target/blood/braki` to verify interactive
frames and fallback behavior in a pseudo-terminal.

The build embeds the guide, CLI help, investigation prompt, TSX helper and live viewer. Regenerate these after changing their sources. Only executable templates need Node at runtime.

## Edit .braki files

Point the editor's language client at the Blood binary built above with the single argument `lsp`. For example, from the repository root run `target/blood/braki lsp`. The server exchanges LSP messages over standard input and output. The Rust release binary does not include this command.

Use language ID `braki` for `*.braki` and send full document text on open and change. The server reports versioned diagnostics using UTF-16 positions, lists inputs and nodes via `textDocument/documentSymbol`, and clears diagnostics on close. Workflow errors without a source span appear at the beginning of the document.

Checks use the standalone compiler on the editor's buffer. They never open files, resolve imports, evaluate templates, launch commands or contact agents. A diagram that depends on other files can therefore report a standalone preview error. Standalone previews are limited to 512 nodes. Each incoming message is limited to 8 MiB.

Run `python3 tests/lsp.py target/blood/braki` to exercise the protocol against the built binary.

## Compare with the existing release

The Rust implementation remains the compatibility reference and supplies current release binaries. The Blood CLI and WebAssembly builds compile without Rust. With the Rust test toolchain installed, run the same end-to-end tests against the Blood binary.

```sh
npm --prefix examples ci
BRAKI_TEST_BIN="$PWD/target/blood/braki" cargo test --locked --test preview --test run -- --include-ignored --test-threads=1
npm --prefix web ci
npm --prefix web test
```

The CLI tests use fake agents. Layout coordinates can differ on complex diagrams. Invalid sources can stop at the first fatal diagnostic. Saved command approvals may require confirmation again. Agent output reaches the live view at step boundaries. Keep the release matrix on the existing binaries until all native targets pass their platform checks.
