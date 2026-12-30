# Writing braki

Braki describes diagrams with brackets. Each bracket has one job:

| Write   | It means             | Example            |
| ------- | -------------------- | ------------------ |
| `[ ]`   | what it says         | `[Web app]`        |
| `{ }`   | which one            | `{web}`            |
| `( )`   | how it looks         | `(blue dashed)`    |
| `" "`   | text, word for word  | `"a [b] > c"`      |
| `-  >`  | an arrow             | `{a} -saves> {b}`  |

```braki
diagram[Checkout](down)

web    = [Web app | Next.js]
valid  = if[cart valid?]
orders = db[Orders]

user[Shopper] -clicks buy> {web} > {valid}
{valid:yes} -save> {orders}
{valid:no} > err[Show what's wrong]
```

One statement per line. Order doesn't matter: a node can be used above the line that defines it.

## Nodes

- `[label]` is a plain node. `type[label]` is a typed one.
- `name = type[label]` names it, and `{name}` refers to it afterward.
- **Every `type[label]` makes a new node.** To connect one node twice, name it.
- `[label | detail | detail]` adds small text under the label, or rows in a `table`.

Names use letters, digits and `_`. Labels are free text; quote one that contains an unmatched bracket or a `|`.

## Types

| For                       | Types |
| ------------------------- | ----- |
| Steps                     | `start` `end` `if` `ok` `err` `io` `process` `approve` `wait` `timer` `goal` |
| Steps that can run        | `input` `prompt` `claude` `gpt` `grok` `opencode` `agy` `run` `ask` |
| Writing                   | `note` `text` `table` |
| People and places         | `user` `team` `bot` `store` `office` `home` `place` `truck` |
| Devices                   | `phone` `tablet` `laptop` `desktop` `watch` `tv` `printer` `camera` `sensor` `device` |
| What people see and do    | `screen` `browser` `app` `web` `form` `click` `login` `search` `cart` `payment` `edit` `upload` `download` `settings` `review` `calendar` `help` `image` `video` |
| Reaching people           | `email` `chat` `call` `alert` |
| What runs                 | `api` `server` `service` `container` `cluster` `function` `worker` `gateway` `balancer` `network` `ai` `cloud` |
| Messages between programs | `queue` `event` `topic` `stream` `webhook` |
| Data                      | `db` `cache` `bucket` `warehouse` `doc` `docs` `file` `folder` `log` `chart` |
| Keeping things safe       | `lock` `key` `shield` `firewall` |
| Building software         | `code` `terminal` `repo` `pipeline` `package` `deploy` `test` `bug` `monitor` |

```braki
phone  = phone[Mobile app]
orders = service[Orders]
{phone} > {orders} ~order placed~> queue[Jobs] > worker[Mailer]
```

A type's name is also a look, so anything can have its icon and color: `db[Passwords](lock)`, `if[too late?](timer yellow)`, `group[Our network](network blue)`.

## Arrows

| Write                 | It draws                        |
| --------------------- | ------------------------------- |
| `{a} > {b}`           | an arrow                        |
| `{a} -label> {b}`     | a labeled arrow                |
| `{a} <label- {b}`     | a labeled arrow from b to a    |
| `{a} <label> {b}`     | an arrow both ways              |
| `{a} -label- {b}`     | a line without arrowheads       |
| `{a} ~label~> {b}`    | dashed: use `~` instead of `-`  |
| `{a} >(red) {b}`      | an arrow with a look            |
| `{a}, {b} > {c}, {d}` | every combination               |

The label goes **before** the arrowhead. Arrows chain: `{a} > {b} > {c}`. A line that starts with an arrow continues the one above.

`{decision:outcome}` labels the arrow that leaves a decision:

```braki
ok = if[in stock?]
{ok:yes} > [ship it]
{ok:no} -notify> [buyer]
```

## Looks

Looks are plain words, in any order. Later words win. There are no `property: value` pairs.

- Colors: `gray` `red` `orange` `yellow` `green` `teal` `blue` `purple` `pink`, or `#5b21b6`
- Shapes: `box` `round` `pill` `circle` `diamond` `triangle` `hexagon` `octagon` `slant` `cylinder` `tube` `page` `pages` `window` `bubble` `frame` `cloud` `person` `badge` `table` `plain`
- Style: `solid` `outline` `soft` `dashed` `thick` `faded`
- Icons: the name of any type that has one, such as `server` or `lock`
- Minimum size: `220x90`
- Link: `https://example.com`

```braki
service = (hexagon purple)      // a new type
db(green)                       // change a type everywhere
urgent = (red thick)            // types work as words too

api = service[Orders](urgent)   // change one node
{api} >(urgent) db[Orders]
```

## Groups

A group holds the nodes created inside it, and any listed on a line of their own. Arrows can point at a group.

```braki
web = [Web]
backend = group[Backend](blue) {
  api = api[API]
  {api} > db[Data]
}
{web} > {backend}
```

A named group defines an inline sub-diagram. Inside and outside the group, use the same name in braces. Here `{backend}` addresses the whole group and `{api}` addresses the nested block. Keep internal arrows with their group and put connections between groups in the enclosing scope.

For a sub-diagram in a separate file, write `worker_sdk = open("./sdk.braki")[Worker SDK]`. This creates one named card. Connect to it with `{worker_sdk}`. The child is a drawing and its steps do not run with the parent. For several instances use the reusable type form under **Text and files**.

When generating diagrams, choose stable, descriptive names such as `workflow_sdk` and `task_poller`. Prefer a responsibility to a position or ordinal. Keep names unique across the diagram and reuse them when editing. Keep the editor's `// @studio` and `// @position` comments intact. They preserve notes, traces, expansion, positions and routing while the CLI reads the diagram itself from the statements.

## Position

Left alone, nodes follow the arrows and line up with what they connect to. A `note` goes beside the one thing it is about. To decide yourself, list nodes inside a `row`, `column` or `grid`:

```braki
shop  = user[Shopper]
web   = [Web app]
api   = api[API]
queue = queue[Jobs]
data  = db[Data]

grid {
  {shop}, {web},   .
  .,      {api},   {data}
  .,      {queue}, .
}

{shop} > {web} > {api} > {data}
{api} ~later~> {queue}
```

- `row { {a}, {b} }` puts things side by side, with their middles in line.
- `column { {a}, {b} }` stacks them, with their centers in line.
- `grid { ... }` makes each line a row, and lines up the columns too. `.` is an empty cell.

These positions are exact: arrows go around them, and never move them. Rows, columns and grids aren't drawn. They nest, and can hold groups. A name works too, and an arrow to a row goes to everything in it: `top = row { {a}, {b} }`.

Words in parentheses adjust them:

| Word                     | It means                                        | Works in        |
| ------------------------ | ----------------------------------------------- | --------------- |
| `top` `middle` `bottom`  | which edges line up                             | `row` `grid`    |
| `left` `center` `right`  | which edges line up                             | `column` `grid` |
| `gap 40` `gap 40x20`     | least space between things, or across and down  | all             |
| `compact` `roomy`        | less or more space                              | all             |
| `equal`                  | everything directly inside gets the same size   | all             |

A group takes the same words, and so does `diagram`. A group can also have its own direction for arrows to follow:

```braki
group[Services](blue row equal gap 30) { [Orders], [Payments], [Mail] }
group[Steps](right) { [Read] > [Check] > [Write] }
```

A node has one place, so put a row inside the group that holds its nodes. To line things up both ways, use a grid.

## The whole diagram

`diagram[Title](words)`, with any of:

- direction: `down` (default) `right` `left` `up`, or `row` `column` `grid`
- theme: `light` `dark`
- spacing: `compact` `roomy` `gap 40`
- layout: `flow` (default) or `sequence`

In a `sequence`, nodes stand across the top and arrows happen in the order written. Groups frame a stretch of the conversation. A `row` sets the order of the nodes.

```braki
diagram[Log in](sequence)
user = user[User]
app  = [App]

{user} -password> {app}
{app} -check> {app}
group[it matches](green) {
  {app} ~welcome~> {user}
}
```

## Steps that run

With `" "` in parentheses instead of `[ ]`, a step does something. `braki flow.braki` still only draws it; `braki run flow.braki` runs it, after showing what it does, and `braki run flow.braki --live` does that on a page where the diagram lights up as it goes.

```braki
ticket = input("Which ticket?")
find   = claude("Investigate", "Investigate ticket ${ticket} and summarize the cause")
fix    = gpt("Fix it", "Fix only this: ${find}")(can edit)
tests  = run("Run the tests", "blood test")

{find} > {fix} > {tests}
{tests:ok} > ask("Ship it?")
{tests:failed} > {fix}
```

| Step                             | What it does                                                         |
| -------------------------------- | -------------------------------------------------------------------- |
| `input("Question?", "default")`  | asks for a value before anything runs; the default is optional       |
| `claude("Label", "what to do")`  | asks Claude; `gpt` and `grok` ask those, and `prompt` the usual one  |
| `agy("Label", "what to do")` | asks Gemini via the locally installed Antigravity CLI |
| `opencode("Label", "what to do")` | asks OpenCode v2 using its configured provider and model              |
| `run("Label", "command")`        | runs a program, after asking                                         |
| `ask("Question?", "details")`    | lets a person choose; `yes` or `no` unless the arrows say otherwise  |

- The first text is the label and the second is the work. One text is both.
- `{find}` is the step and `${find}` is what it returned, which is empty until it has run. `[find]` is only a box.
- **Arrows set the order.** Two arrows out of a step start both at once, and a step waits for everything on its way to it.
- **Outcomes decide.** `{tests:ok}` is followed only if that was the answer, and a plain `{tests} >` means otherwise. An agent or a person has to pick one of the outcomes you wrote. Labels on arrows decide nothing.
- Words after a step: `can edit` lets an agent change files, `model gpt-6-luna` picks a model, and `up to 5` allows that many rounds of a loop instead of 3. Looks work too: `(can edit, red)`.

### Choosing a harness, model and effort

When drafting a workflow for someone, start with `braki harnesses --json`.
Select an installed agent. `gpt` runs Codex, `claude` runs Claude Code,
`grok` runs Grok, `opencode` runs OpenCode v2 and `agy` runs Antigravity. Ask which to use if
the requested program is missing. Keep the agent writing the workflow
independent of the agents in its steps.

To use a CLI's defaults, omit both `model` and `effort`. For explicit
choices, match an exact ID and one of **that model's** listed efforts.
Never guess IDs or silently substitute a model.

For Cursor Unified, run `braki harnesses --sync-grok --json`. Braki reads
`grok models` without sending a prompt. Choose `grok` for **every** step
routed through Cursor Unified, including Gemini, GPT and Claude models.
Use the exact model ID listed under `grok` for each step. The CLI lists IDs
without effort levels. Refresh after switching accounts. A failed refresh
keeps the previous `grok-models.json`. A manual `grok` list in `models.json`
takes priority, including an empty list (`grokOverride` is true).

For Codex, run `braki harnesses --sync-codex --json` to refresh the visible
models and reasoning levels. Braki starts `codex app-server` on standard
input and output and requests `model/list`. Codex may contact its service.
Discovery sends no prompt and starts no thread. The snapshot contains only
model IDs and effort levels in `~/.braki/codex-models.json`. Refresh again
after switching accounts or updating Codex. A failed refresh keeps the
previous snapshot. Ordinary inventory and model checks use local files.

For example, if `gpt-6-luna` lists `high`, assign Luna to a `gpt` step.

```braki
review = gpt("Review", "Check the changed tests")(model gpt-6-luna, effort high)
```

Manual choices take precedence per agent. A `gpt` list, even an empty one,
replaces the Codex snapshot until you remove that key. On a successful
`braki harnesses --sync-codex --json`, the top-level `codexOverride` boolean
shows whether this override is active. Plain inventory stays offline. Put manual choices in
`~/.braki/models.json` (or `$BRAKI_HOME/models.json` with an absolute
`BRAKI_HOME`). The snapshot uses that same folder. Replace the sample ID with one available to your account.

```json
{
  "gpt": [{"id": "my-model", "efforts": ["medium", "high"]}],
  "opencode": [{"id": "provider/model", "efforts": ["high"]}]
}
```

```braki
scan = gpt("Inspect", "Find a failing test")(model my-model, effort medium)
fix = opencode("Fix", "Address ${scan}")(model provider/model, effort high, can edit)
{scan} > {fix}
```

`effort` requires `model`. It sets `model_reasoning_effort` for Codex exec,
`--effort` for Claude, `--reasoning-effort` for Grok and the `#variant`
suffix for OpenCode.
Each provider decides which levels are available. A model can omit
`efforts` if you only want to select its ID.

Before handing off a draft, run `braki run file.braki --plan --verify`
in its intended folder. Correct missing programs or mismatched settings
and repeat after revisions. Braki checks local program availability,
agent startup with `--version`, editing prerequisites and your catalog.
Relative executable paths are checked against `HEAD` for runs in a fresh worktree
and against the current directory for in-place runs. Verification sends no
prompt, executes no workflow step and cannot verify account
access. Ordinary `--plan` and direct runs do not require a catalog.

### Gemini via agy

Install the [Antigravity CLI](https://antigravity.google/docs/cli/headless/),
run `agy login` and try `braki run examples/agy.braki --plan`.
Use `agy()` directly or select `--agent agy` for generic `prompt()` steps.
With no model specified the CLI chooses its default, which can be another
model family. To choose Gemini explicitly, run `braki harnesses --sync-agy`
and use a model and effort from the list for your account.

```braki
review = agy("Review", "Read the tests. What is missing?")(model gemini-4-neon, effort low)
```

The sync reads `agy models` and saves `agy-models.json` beside `models.json`.
A manual `agy` entry in `models.json` takes precedence. Run
`braki harnesses --sync-agy --json` to see `agyOverride`. Plain inventory and
model verification use the saved list without signing in or sending a prompt.

Each step sends one JSON message on stdin. Decision steps request structured
answers. Braki sets Antigravity permission rules that deny shell, URL, MCP
and file write tools. Add `(can edit)` to permit file changes in the Braki
working copy. These are CLI permissions. Use trusted projects and
configuration. The CLI can send file contents to its provider, keep local
history and use your account quota.

### OpenCode

Install OpenCode v2 and sign in to your provider with `opencode`. Use
`opencode("Review", "Read the tests and flag a missing case.")` for its default
model or choose a model per step using the ID from `opencode models`.

```braki
look = opencode("Review", "Find one missing test.")(model provider/model)
approve = ask("Add the test?", "${look}")
add = opencode("Add test", "Write only this test: ${look}")(can edit, model provider/model)
{look} > {approve}
{approve:yes} > {add}
{approve:no} > end[No changes]
```

Replace `provider/model` with a configured ID or omit `model` and its value
to use your default. Each step can select a different model. In the browser,
open block properties, choose **OpenCode**, enter a **Model** if needed
and check **Allow agent to edit files** on the steps that should write.

From a trusted Braki checkout, preview a change with
`braki run examples/opencode-edit.braki --plan`. Omit `--plan` to run it.
You can decline the proposal before the edit step starts.
`examples/opencode.braki` keeps the default permissions for both reviewers.

For steps written as `prompt`, run `braki run file.braki --agent opencode`.
A named step always keeps its agent.

Braki sends the prompt over stdin to a standalone OpenCode process. By default
the plan agent can read and search files. `(can edit)` selects the build agent
and enables OpenCode's edit permission in the usual Braki working copy.
Braki disables project configuration and supplies its own `OPENCODE_CONFIG_CONTENT`
for the child. Keep provider configuration in your user settings. Use trusted
settings and plugins. Tool permissions provide no OS isolation. OpenCode v2.6.7
also advertises a worktree removal tool when edit permission is enabled.
OpenCode can send file contents to its provider, incur charges and keep local
session history. For branches, Braki asks for JSON and checks the decision
before following an arrow.

### Scripts

A `run` step starts one program with its arguments, and never goes through a shell. So `|`, `&&` and `>` don't work, and neither do commands that only exist inside a shell. Anything longer goes in a script file, in any language:

```braki
look  = run("Look it up", "node lookup.js")
check = run("Check", "python check.py ${look.owner.name}")

{look} > {check}
{check:ok} > [Carry on]
{check:failed} > claude("Explain", "It ended with ${check.code}: ${check.err}")
```

| Write                 | It means                                                               |
| --------------------- | ---------------------------------------------------------------------- |
| `${check}`            | what it printed, also as `${check.out}`                                |
| `${check.err}`        | what it printed as errors                                              |
| `${check.code}`       | the number it ended with; 0 means it worked                            |
| `${look.owner.name}`  | a field, if it printed JSON; `${look.tags.0}` is the first in a list   |
| `{check:ok}`          | it worked                                                              |
| `{check:failed}`      | it didn't; without this arrow, the whole run stops                     |
| `{check:anything}`    | it worked, and `anything` was the last line it printed                 |

A script also gets every result so far as JSON on stdin, such as `{"ticket": "T-1", "look": {"owner": {"name": "Ana"}}}`. What a step returned is always handed over as one argument, and never becomes part of a command.

## Text and files

```braki
env = "production"
[Running in ${env}]
card = open("./custom-nodes/anotherNode.html")
card[Invoices | 30 days]
```

- `name = open("./file")` makes a type from an `.html`, `.svg`, `.tsx`, image or other `.braki` file.
- `use("./kit.braki")` brings in another file's types, text and looks.
- `//` starts a comment. `\` escapes a character, and `\n` breaks a line.
