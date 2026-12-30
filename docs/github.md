# Braki in GitHub Markdown

GitHub [renders several diagram languages](https://docs.github.com/en/get-started/writing-on-github/working-with-advanced-formatting/creating-diagrams) directly. For Braki, commit an SVG next to the source and use a [relative image link](https://docs.github.com/en/get-started/writing-on-github/getting-started-with-writing-and-formatting-on-github/basic-writing-and-formatting-syntax#images). Readers need only GitHub or a Markdown viewer.

## Link the diagram to its Braki source

Copy [tools/markdown.mjs](../tools/markdown.mjs) into your repository. Install Node 22+ and a pinned version of Braki that supports `--safe`. The script takes `braki` from your PATH or an absolute executable path in `BRAKI_BIN`.

For a standalone file, wrap the image in a link to the matching `.braki` file. Clicking the diagram opens the source. The SVG file's **Code** tab shows the generated XML.

```markdown
[![Checkout queues a receipt](receipt.braki.svg)](receipt.braki)
```

For inline source, paste the following into `README.md`. Clicking the image jumps to the heading above the code block. Use a unique heading with simple words so the link matches its GitHub anchor.

````markdown
[![Checkout queues a receipt for the worker](receipt.braki.svg)](#receipt-source)

### Receipt source

```braki
[Checkout] > queue[Receipts] > [Worker]
```
````

Run these commands from the repository root. Commit both `README.md` and `receipt.braki.svg`.

```sh
node tools/markdown.mjs --update README.md
node tools/markdown.mjs --check README.md
```

Here's the result. Click the diagram to see the source.

[![Checkout queues a receipt for the worker](receipt.braki.svg)](#receipt-source)

### Receipt source

```braki
[Checkout] > queue[Receipts] > [Worker]
```

Use a distinct name ending in `.braki.svg` for each preview. Keep the image, heading and fence on separate lines with only blank lines between them. Simple images followed by a Braki fence or a matching source link also work. Use file names with letters, digits, hyphens or underscores. Subfolders are relative to the Markdown file and must already exist. Parent paths and symlinks are refused.

Pass multiple Markdown paths to check more pages. Each listed page must have at least one preview. Other images and ordinary code examples are left alone. The script never rewrites Markdown. It sends source text to `braki - --safe -o -`, which renders built-in diagrams without loading files or running workflow steps.

Use `--check` in CI to catch missing or stale images without writing files. Try changing `Worker` above, then run the check. Regenerate with `--update` and review the SVG diff. For untrusted contributions, use a trusted copy of the script and renderer on a disposable runner with read-only contents and no secrets.

## Paste a diagram into a pull request

Put [the preview workflow](../.github/workflows/braki-previews.yml) on your default branch. When copying it to another repository, pin the Braki checkout to a reviewed commit that contains the workflow and renderer. GitHub Actions builds the Blood CLI on Linux. There is no service to deploy or API key to configure.

On an open PR, a repository owner, member or collaborator can paste this block into a **Conversation** comment and save. For branches in the same repository, previews also work directly in the PR description. For a PR from a fork, use a comment. The workflow checks the post author's association with the repository before it starts a job with write access.

````markdown
```braki
[Checkout] > queue[Receipts] > [Worker]
```
````

After the job finishes, the image appears above the original code in the same post. The built-in **Preview** tab does not run Actions. GitHub records the edit under the Actions identity. The workflow skips ordinary issues, inline diff reviews and examples inside longer fences.

Use `braki compact` on the opening fence to show the diagram with a collapsed **Braki source** section. Choose **Edit** on the post, change the original code inside the fence and save to refresh. Remove `compact` to show the source again, or delete the fence to clear its preview. Failed previews keep the source visible.

For approximate syntax highlighting, prefix the fence language with `js`. GitHub colors strings, comments and operators using its JavaScript grammar. Braki still reads the block as diagram text. Plain JavaScript fences are ignored. This example combines both options.

````markdown
```js braki compact
approve = ask("Ship?", "Review release")
{approve:yes} > ok[Release]
{approve:no} > end[Hold]
```
````

For repository Markdown, the generator leaves your text unchanged. To show just the image and a disclosure, put `<details><summary>Braki source</summary>` between the image and the fence and `</details>` after the fence. Leave a blank line on each side of the `braki` or `js braki` fence.

The workflow uses `pull-requests: write` to edit the post and `contents: write` to store SVGs on the separate `codex/braki-previews` branch. **Images remain in Git history after edits or deletion.** Only post diagrams suitable for the repository's readers. The raw image links are intended for public repositories.

The runner checks out trusted Braki code only. Never change this job to build a PR head or execute the contents of the post. It passes up to four standalone blocks through `braki - --safe` with a 32 KiB source limit, a 512 KiB output limit and a ten-second timeout per diagram. A failed preview leaves the source intact.

## Try image URLs locally

For agents that can generate a complete image URL, the [local renderer](../preview/README.md) serves static SVGs and an authoring guide at `/llms.txt`. The URL contains the full diagram, so use public examples only. GitHub cannot fetch a loopback URL. The pull request workflow above works independently of this prototype.

## Run this repository's checks

[GitHub Actions](../.github/workflows/release.yml) prepares each runner and builds the CLI. [The launcher](../.github/ci.mjs) then runs the [workflow shown in the README](../.github/ci.braki) with a fresh approval directory, `--yes` and one exact `--allow` per command. A failed command stops the graph. The launcher checks the JSON events for every required step and groups the logs by step.

Linux x64 runs the full graph against the static Blood CLI. The release workflow also checks the other five binaries natively and installs the packaged CLI on Linux before any tag can publish.

To reproduce the graph, use Linux or WSL with Python 3, Git, Node 22.12+, [the pinned Blood compiler](../blood/workspace.blood), Clang and LLD. Review the graph in a trusted checkout first.

```sh
npm --prefix examples ci
node blood/assets.mjs
mkdir -p target/blood
(cd blood && blood pkg fetch && blood check && blood --frozen build braki_cli.main --release -o ../target/blood/braki)
target/blood/braki run .github/ci.braki --plan
node .github/ci.mjs
```

Use the same Blood build as Linux CI to refresh the repository previews.

```sh
export BRAKI_BIN="$PWD/target/blood/braki"
node tools/markdown.mjs --update README.md docs/github.md
node tools/markdown.mjs --check README.md docs/github.md
```

## Publish change diagrams

The [diagram action](../tools/diagrams/action.yml) builds this revision of the Blood renderer. Use [the workflow](../.github/workflows/diagrams.yml) with full Git history and read-only repository access. In another repository replace the local action path with `kbrock84/braki/tools/diagrams@COMMIT`, using a reviewed full commit ID.

Keep a [gallery](diagrams/README.md) at `docs/diagrams/README.md`. Each standalone `name.braki` has a linked `name.braki.svg`. The action checks the previews, then reports missing gallery links. Reviewers still check whether the diagram explains the implementation.

The `braki-change` artifact contains a standalone Braki file and SVG for the diff. Pull requests use the merge base. Pushes use the previous tip, or the default branch for a new branch. A force push with an unavailable base reports a warning and counts the whole tree. Renames count both paths. Each map shows at most ten groups. Names are shortened and normalized. No file contents, commit messages or PR text are included.

To inspect a change locally with Braki on PATH, run `node tools/diagrams/change.mjs HEAD^ HEAD /tmp/braki-change`. The full diagram source and output are in that directory.
