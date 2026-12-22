# @braki/cli

**Write a workflow as a diagram and run it from your terminal.** Braki runs
scripts and AI agents in parallel, passes results between steps, and pauses for
your decisions. Use `--live` to watch the graph light up and answer questions
in your browser.

## Install the beta

```sh
npm install -g "@braki/cli@beta"
braki --version
```

Requires Node.js 18 or newer. npm installs the native binary for Windows,
macOS or Linux on x64 or ARM64. Keep optional dependencies enabled.

## Run your first workflow

Save this as `release.braki` in an empty folder. It checks your local runtime
and asks whether to approve a release. You can try both paths without an AI
account, a repository or a deployment target.

```braki
diagram[Release check](right)

version  = input("Release version", "1.2.0")
runtime  = run("Check Node", "node --version")
platform = run("Check platform", "node -p process.platform")
approve  = ask("Approve release?", "Version ${version} on ${platform} with Node ${runtime}")

{version} > {runtime}  > {approve}
{version} > {platform} > {approve}
{approve:yes} > ok[Approved]
{approve:no}  > end[On hold]
```

Preview the plan, then run it in your terminal. The first command runs no steps.

```sh
braki run release.braki --plan
braki run release.braki
```

Approve the plan, accept the default version and allow the two Node commands.
Both checks feed the same decision, so Braki waits for both results. `${runtime}` inserts the
output of `node --version`. Choose **yes** to reach **Approved** or **no** to
reach **On hold**. Neither path publishes anything.

To watch the other path, run the same file in the bundled browser viewer.

```sh
braki run release.braki --live
```

## Run tests and an AI review in parallel

In a Git project that uses Node's built-in test runner, save this as
`review.braki`. Start from the project root with changes to tracked files.

```braki
diagram[Pre-merge review](right)

changes = run("List changes", "git diff --stat HEAD")
tests   = run("Run tests", "node --test")
review  = prompt("Review changes", "
  Inspect git diff HEAD. Report up to three risks and cite the files.
  Changed files: ${changes}
")
decide  = ask("Ready to merge?", "Tests passed. Review findings: ${review}")

{changes} > {tests}  > {decide}
{changes} > {review} > {decide}
{decide:yes} > ok[Ready]
{decide:no}  > end[Needs work]
```

Choose an installed, signed-in agent CLI with `--agent`. Use `claude` for
Claude Code, `gpt` for Codex or `grok` for Grok.

```sh
braki run review.braki --agent claude --plan
braki run review.braki --agent claude --live
```

A failing test command stops this run. Once both steps succeed, Braki
shows the agent's findings before you decide. The workflow leaves the merge to you.

Review the plan before starting. Scripts run with your permissions and agents
can read project files. Only run an agent on code you can share with its provider.

## Useful commands

| Command | What it does |
| --- | --- |
| `braki check release.braki` | Validate the workflow without running it. |
| `braki run release.braki --set version=2.0.0` | Supply the version and answer the approval question interactively. |
| `braki run release.braki --json` | Write run events as JSON lines on stdout. |
| `braki release.braki -o release.html` | Render a shareable diagram without executing steps. |
| `braki guide` | Print the language reference. |

## Edit visually

Run `braki edit` to build diagrams in the terminal, or `braki edit flow.braki` to
open a specific workflow. Press `e` for source, Ctrl+G to apply and Ctrl+S to save.

Run `braki edit --browser` in a dedicated workflow folder to open [braki.dev](https://braki.dev)
and edit local `.braki` files. Keep the private connection link secret.
Stop the CLI with Ctrl+C to disconnect. The editor is hosted separately from
the live run viewer bundled with the CLI.

## Draw diagrams without running them

Use the same language for flowcharts, sequence diagrams and system
architectures. Try this in a terminal and open `orders.svg` in your browser.

```sh
echo 'user[Shopper] > api[Orders] > db[Postgres]' | braki - -o orders.svg
```

[![An order flows through a gateway, an order service and three event consumers](https://raw.githubusercontent.com/kbrock84/braki/main/examples/orders.svg)](https://github.com/kbrock84/braki/blob/main/examples/orders.braki)

Explore [runnable steps](https://github.com/kbrock84/braki/blob/main/docs/guide.md#steps-that-run)
and more [examples](https://github.com/kbrock84/braki/tree/main/examples).
