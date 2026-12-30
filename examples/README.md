# Examples

Draw any of these with `braki <file>`, which writes an `.svg` next to it.

| File                                 | What it shows                                                               |
| ------------------------------------ | --------------------------------------------------------------------------- |
| [checkout.braki](checkout.braki)     | a flowchart with a decision; a good one to start with                       |
| [login.braki](login.braki)           | a sequence diagram                                                          |
| [signup.braki](signup.braki)         | a user flow: what someone sees, does and decides                            |
| [orders.braki](orders.braki)         | an event-driven backend                                                     |
| [platform.braki](platform.braki)     | groups, shared looks and nodes from templates; needs `--allow-code`          |
| [services.braki](services.braki)     | placing things yourself, with a column and a grid                           |
| [shop-tables.braki](shop-tables.braki) | database tables and how they relate                                      |
| [elements.braki](elements.braki)     | every built-in element                                                      |
| [kit.braki](kit.braki)               | types and looks for other diagrams to share, with `use("./kit.braki")`      |
| [sketch.braki](sketch.braki)         | the sketch that braki grew from; its templates need `--allow-code`          |

## Ones that run

These also do what they show. Each asks before starting work.

| File                               | What it does                                                             | What it needs                                                                   |
| ---------------------------------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------- |
| [agy.braki](agy.braki) | two Gemini reviews feed an automated decision ([diagram](agy.svg)) | Antigravity CLI with `agy login` |
| [opencode.braki](opencode.braki) | two read-only reviews join at a human decision ([diagram](opencode.svg)) | OpenCode v2 with a configured model |
| [opencode-edit.braki](opencode-edit.braki) | plan, [approve a change](opencode-edit.svg), edit and review the result | OpenCode v2 with a configured model and a Git checkout |
| [first-run.braki](first-run.braki) | an agent describes the folder you're in, and you say if that's right      | `claude`, `codex`, `grok`, `opencode` or `agy`                                                     |
| [ticket.braki](ticket.braki)       | investigates a ticket, fixes it, tests it, reviews it, and asks you      | `claude`, `codex`, `grok` and a Braki checkout with Node and Blood  |
| [editor-review.braki](editor-review.braki) | reviews editing, file integrity and run permissions in parallel, then asks for a decision | the Braki repository and one supported agent |

```sh
braki run first-run.braki --live
```

`--live` shows it on a page in your browser. Agents use your own accounts, so a run counts toward your usage.

For a ticket, follow the [Blood setup](../blood/README.md#build-the-native-cli) and run `braki run examples/ticket.braki --plan` from the repository root. Omit `--plan` to start. When copying the example to another repository, replace `node blood/test.mjs` with that project's test command.

For an editor review, start in the repository root on the branch under review. Use `braki run examples/editor-review.braki --plan --agent gpt` to inspect the steps. With `--live` in place of `--plan`, enter `main` for the whole editor or `codex/braki-studio` for just the follow-up. Choose a trusted local branch or tag. The workflow combines the three reports for a human decision. It has no publishing or merge step.

## Templates

[custom-nodes](custom-nodes) has nodes made from HTML, TSX and another diagram. Only the TSX one needs anything installed: run `npm ci` in this folder, then draw with `--allow-code`.
