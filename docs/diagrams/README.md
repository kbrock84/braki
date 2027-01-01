# Braki diagrams

Select a diagram to open its editable Braki source. Each full-size SVG is also available separately.

## Workflow step SDK

[![Braki passes previous results to a standalone step](sdk.braki.svg)](sdk.braki)

## From brackets to output

The Blood library receives file contents from its caller. Rendering, workflow validation and actual execution have separate entry points. The [Blood package](../../blood/README.md) describes the split.

[![The native CLI and browser send text and supplied files to the Blood library. The CLI owns side effects and access to the host.](architecture.braki.svg)](architecture.braki)

[Full-size SVG](architecture.braki.svg)

## Workflow settings

[![The author inspects local choices and verifies the draft before running approved steps.](harnesses.braki.svg)](harnesses.braki)

[Full-size SVG](harnesses.braki.svg)

## Attached execution

[Attached execution](https://github.com/kbrock84/braki/pull/76) ends on host disconnect. A separate durable service would need a checkpoint to resume this work.

[![The host exchanges JSON lines with the Braki process. The runner interleaves child input and output while watching for cancellation.](stdio.braki.svg)](stdio.braki)

[Full-size SVG](stdio.braki.svg)

## Distribution

[![Blood compiles two Linux binaries and emits IR for four native linkers. All six targets must pass before the development patch is tagged. npm publication requires approval.](release.braki.svg)](release.braki)

[Full-size SVG](release.braki.svg) · [Release instructions](../../CONTRIBUTING.md)

## Updating diagrams

For each change, review the affected diagram. Update the source when ownership, data flow, behavior or recovery changes. Cover new paths here and link the relevant diagram in the pull request. Describe a proposed integration separately from a working one.

The **Braki diagrams** check publishes a downloadable SVG and its source for each push and pull request. This map counts changed files by directory. Renames count as a removal and an addition. It complements the manually maintained behavior diagrams above.

Regenerate from the repository root with the Blood build of [Braki](https://github.com/kbrock84/braki/blob/main/blood/README.md).

```sh
for f in docs/diagrams/*.braki; do
  braki - --safe -o - < "$f" > "$f.svg" || exit 1
done
```

## Change graph

[![Explore a patch in the browser or use the local change graph in another tool.](review.braki.svg)](review.braki)

## Live workflow review

[![The CLI validates decisions locally and replays accepted answers on reconnect.](live.braki.svg)](live.braki)
