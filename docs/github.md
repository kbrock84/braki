# Braki in GitHub Markdown

GitHub [renders several diagram languages](https://docs.github.com/en/get-started/writing-on-github/working-with-advanced-formatting/creating-diagrams) directly. For Braki, commit an SVG next to the source and use a [relative image link](https://docs.github.com/en/get-started/writing-on-github/getting-started-with-writing-and-formatting-on-github/basic-writing-and-formatting-syntax#images). Readers need only GitHub or a Markdown viewer.

## Put a preview in your README

Copy [tools/markdown.mjs](../tools/markdown.mjs) into your repository. Install Node 22+ and a pinned version of Braki that supports `--safe`. The script takes `braki` from your PATH or an absolute executable path in `BRAKI_BIN`.

Paste the following into `README.md`.

````markdown
![Checkout queues a receipt for the worker](receipt.braki.svg)

```braki
[Checkout] > queue[Receipts] > [Worker]
```
````

Run these commands from the repository root. Commit both `README.md` and `receipt.braki.svg`.

```sh
node tools/markdown.mjs --update README.md
node tools/markdown.mjs --check README.md
```

Here's the result.

![Checkout queues a receipt for the worker](receipt.braki.svg)

```braki
[Checkout] > queue[Receipts] > [Worker]
```

If you already have `receipt.braki`, replace the fenced block with `[Edit the source](receipt.braki)`. Changes to that file will update the same image. Use one image per source with a distinct name ending in `.braki.svg`. Keep the image and source at the start of their own lines, separated only by blank lines. Use simple file names with letters, digits, hyphens or underscores. Subfolders are relative to the Markdown file and must already exist. Parent paths and symlinks are refused.

Pass multiple Markdown paths to check more pages. Each listed page must have at least one preview. Other images and ordinary code examples are left alone. The script never rewrites Markdown. It sends source text to `braki - --safe -o -`, which renders built-in diagrams without loading files or running workflow steps.

Use `--check` in CI to catch missing or stale images without writing files. Try changing `Worker` above, then run the check. Regenerate with `--update` and review the SVG diff. For untrusted contributions, use a trusted copy of the script and renderer on a disposable runner with read-only contents and no secrets.

## Run this repository's checks

[GitHub Actions](../.github/workflows/release.yml) supplies the OS matrix, Node and example dependencies. It checks licenses on Linux and builds Braki. Then [the launcher](../.github/ci.mjs) runs [the same diagram you see in the README](../.github/ci.braki). The graph orders tests and benchmarks and adds the editor checks on Linux. Packaging and publishing remain separate Actions jobs.

To reproduce the graph locally, use a trusted checkout with Rust and Node 22.12+ installed. Run from the repository root.

```sh
npm --prefix examples ci
cargo build --locked
cargo run --locked -- run .github/ci.braki --plan
node .github/ci.mjs
```

Review the plan and the programs it calls before that last command. It runs unattended with `--yes`, a fresh approval directory and one exact `--allow` per program and argument list. On Linux this also installs Rust's WebAssembly target and the editor dependencies. A failed command stops the graph. The launcher checks the `--json` events so skipping a required step also fails the job.

After changing the graph or this page, refresh both previews with `node tools/markdown.mjs --update README.md docs/github.md`. To use the local debug build, set `BRAKI_BIN` to its absolute path, for example `export BRAKI_BIN="$PWD/target/debug/braki"` in Bash or `$env:BRAKI_BIN = (Resolve-Path target/debug/braki.exe).Path` in PowerShell.
