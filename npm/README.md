# @braki/cli

Draw flowcharts, sequence diagrams and system architectures in plain text.
Commit the source alongside your code, render it to SVG or HTML, or run a
workflow one step at a time.

[![An order flows through a gateway, an order service and three event consumers](https://raw.githubusercontent.com/kbrock84/braki/main/examples/orders.svg)](https://github.com/kbrock84/braki/blob/main/examples/orders.braki)

## Install the beta

```sh
npm install -g @braki/cli@beta
braki --version
```

Requires Node.js 18 or newer. npm installs the native binary for Windows,
macOS or Linux on x64 or ARM64. Keep optional dependencies enabled.

## Draw a diagram

Run this in a terminal and open `orders.svg` in your browser.

```sh
echo 'user[Shopper] > api[Orders] > db[Postgres]' | braki - -o orders.svg
```

The text in brackets labels each node. The word before it chooses the shape.
Use `>` to connect nodes, or label the arrow with `-save>`.

## Run a workflow

Save this as `review.braki`. It asks one question and follows your answer.
You can try it without an AI account or a project checkout.

```braki
diagram[Review](right)

review = ask("Ready to ship?")
{review:yes} > ok[Approved]
{review:no}  > end[Revise]
```

```sh
braki check review.braki
braki review.braki -o review.html
braki run review.braki --plan
braki run review.braki --live
```

Rendering creates an HTML diagram. `--plan` previews the steps. `--live`
opens the workflow viewer bundled with the CLI so you can answer in your
browser. Workflows can also call scripts and installed agent CLIs such as
Claude Code, Codex and Grok. Review the plan before running unfamiliar files.

## Edit visually

The full diagram editor runs separately. [Start the editor locally](https://github.com/kbrock84/braki#run-the-site-locally)
and follow the pairing instructions there to edit a folder of `.braki` files
with `braki edit`.

Run `braki guide` for the language reference, or browse the
[guide](https://github.com/kbrock84/braki/blob/main/docs/guide.md) and
[examples](https://github.com/kbrock84/braki/tree/main/examples) on GitHub.
