import { $, esc, modal } from '../../ui/ui.js'

export const shortcuts = [
  ['Ctrl K','Search loaded diagrams'],['Ctrl P','Search editor actions'],
  ['V','Select and move'],['B','Browse every block'],['C','Connect two blocks'],['H / Space','Pan the canvas'],
  ['T / N','Place text or a note'],['F','Fit the whole diagram'],['+ / −','Zoom in or out'],
  ['/','Search blocks'],['Shift / Ctrl + click','Toggle block selection'],['Enter','Open the selected sub-diagram'],['Delete','Remove selection'],
  ['Ctrl Z','Undo'],['Ctrl Shift Z','Redo'],['Ctrl S','Save now'],['Esc','Cancel or go up a level'],['?','Keyboard shortcuts']
]
export const keys = () => shortcuts.map(([key,name])=>`<div class="key"><span>${name}</span><kbd>${key}</kbd></div>`).join('')
// A local preview can only pair with a CLI started for that exact origin.
const origin = globalThis.location?.origin
export const previewOrigin = /^http:\/\/127\.0\.0\.1:\d+$/.test(origin) ? origin : ''

const articles = {
  'First diagram': `Start with **+** beside Diagrams. Name the drawing and choose a blank canvas or an editable example. The name in the header opens the diagram menu.

## Find diagrams and actions
Press **Ctrl K** to search loaded browser drafts and connected CLI diagrams by title, file name or path. Press **Ctrl P** for editor actions. On a Mac, use **Command** instead of **Ctrl**. You can also open either list from the diagram name in the header.

Use the arrow keys to move, **Enter** to select and **Esc** to close. To print, search actions for **Print page**.

## Explore Software factory
Choose **Software factory** under **Start with** to make a fresh copy. Expand **Build & review**, then **CI checks**, to see four tests run in parallel. Follow the **Canary rollback** trace from approval to the incident note. You can explore and edit this example without running it.

## Connect a few blocks
1. Add an Input. Type “Subject” and press Enter. Open **…** to see the permanent reference in braces.
2. Pick AI agent. Open **…** and enter ¦Summarize \${input} in one sentence.¦ in Instructions. Use a result chip to insert the exact reference and choose **Apply**.
3. Press ¦C¦, then choose the input and the agent in order. You can also drag the little + on a card onto another card.
4. Add a Decision and connect the agent to it. Add two End blocks. Select each outgoing wire from the decision and set its outcome to ¦yes¦ or ¦no¦.
5. Open Code to see the program. Choose Run to check it before giving the CLI any work.

## Sketch first
Use Step, Text and Note to think out loud. A Step is just a waypoint. Agents, scripts and questions do work. Drag a block from the library to put it exactly where you want. Double-click empty space for the library at that point. Drag the background to pan, scroll to zoom and press F to fit.

Click a block to edit its label on the canvas. **Enter** or clicking away saves it. **Esc** cancels. In a note, **Shift+Enter** starts a new line. Hover over a block or focus it with Tab and choose **…** for properties, including colors and workflow instructions.

Hold **Shift**, **Ctrl** or **Cmd** while clicking to add or remove blocks from a selection. **Esc** clears the selection. **Delete** removes selected blocks and their connections together. Undo restores them in one step.

Drag the lower-right corner of a note to resize it. Press Esc during a drag to cancel. For an exact size, open **…**, enter **Width** and **Height** and choose **Apply**. In Code, ¦note[Ideas](320x160)¦ makes a note 320 pixels wide and 160 pixels tall.

Unconnected notes keep their canvas positions during auto layout, including when you switch layout methods. A note inside a group moves with that group. Connect a note with a wire to arrange it with the other blocks.

Under **Font**, choose a family, size, alignment and emphasis. **Auto** picks a high-contrast shade of the note border for the current color mode. Pick a text color or enter its hex value to keep it fixed. Choose **Apply** to save, or **Reset font** and then **Apply** to restore theme defaults.

**Load installed fonts** asks the browser for a list of families when supported. You can also type a name under **Custom family**. The diagram and exported SVG store the family name. If another device lacks that font, its browser uses a fallback. No font files are uploaded.

Use the arrow beside **Auto layout** to choose a layout for this graph. **Auto** adapts to workflows, architecture diagrams and file maps. **Layered** follows dependency levels without wrapping. **Compact** wraps long chains into shorter rows or columns. **Grid** follows source order. Use **Source** to follow the diagram’s direction or choose an arrow to override it on the canvas.

Each combination remembers its own positions, pins and bends. Switch back to **Auto** and **Source** to see your original layout. Open a sub-diagram to change its own layout independently. On a dense file map choose **All links** first. Press the main layout button to reset the current view. The editor saves these settings in ¦// @studio¦ and keeps the original collapsed positions in ¦// @position¦ comments. Braki's own SVG renderer lays out from the language, including rows, columns and grids. Use Export → Canvas SVG for the illustrated view, or Braki SVG for that renderer's precise placement, sequence diagrams and shapes.`,
  'Services and traces': `## Sketch an architecture
In Appearance turn on **Studio mode** for compact cards. Select **Service**, give it a name and use its + button to add blocks. You can also drag a block from the library into a frame. A service is a native Braki group. The service boundary has no execution cost.

## See inside a service
A **layers tab** above a block marks a sub-diagram. The number counts blocks directly inside the group. Click the tab to expand it in place, or select the group and choose **Expand in view**. Use the up chevron in its header to collapse it. **Expand all** opens one level. Click a nested tab to reveal just that branch. Double-click a group to work inside it and use the breadcrumb to return.

Drag the header, border or empty part of a frame to move it with its contents. Choose **−** or **Collapse all** to return to the compact layout. Braki remembers your manual spacing for each combination of expanded groups. Opening A then B restores the same positions as opening B then A. **Auto layout** resets positions, line bends and pinned endpoints in the current view. It favors nearby sides with clear paths and fewer crossings. Your other layouts keep their positions and pins. Busy blocks grow to make room for incoming and outgoing arrows.

## Draw a path
Click the + at the edge of a block to choose the next block. Drag it onto another block to connect, or drop it on empty space for a connected block at that location. Select a wire and drag either endpoint to a block edge. In a diagram, drop on a service border or header to connect the whole service. In a runnable workflow, choose a step inside the group. Dropping + on empty space inside a frame opens the block picker. Expand groups before reconnecting a wire. The inspector also has side, color, stroke, routing and arrow controls for simple connections.

## Follow a story
Choose **Trace**, name a feature and pick a color. Select each wire and choose **Add to trace**. Creating a connected block with + also extends the active trace. A wire can belong to several stories. Click the trace chip to return to the whole drawing.

To start from an existing flow, select a block and choose **Upstream** or **Downstream**. Open Trace to save those highlighted connections. Export Canvas SVG to capture the current view. Position and Studio comments travel in the .braki source. Preserve them when editing with an agent. If you rename a block identifier by hand, update references in those comments too.`,
  'Codebase maps': `## Investigate an architecture
Open **Codebase map** and choose **Explore Braki** to try an investigation of this editor. Choose **Architecture overview** for the system’s purpose, responsibilities, open questions and flows. Select **Run an AI step** to follow a request across process boundaries. **Validate a diagram** opens the two components inside the editor.

## Generate a report
Run these commands at the repository root. The first prints the instructions. The second asks before starting an installed agent. Choose ¦gpt¦ for Codex, ¦claude¦, ¦grok¦, ¦opencode¦ or ¦agy¦ for Gemini.

~~~sh
braki architecture . --agent gpt --plan
braki architecture . --agent gpt
~~~

The agent examines entry points, calls, configuration, tests and documentation. It distinguishes independently owned systems from components in the repository. Use an optional text file for systems it cannot inspect. For example, list the team that owns a queue, which service consumes its messages and how environments differ. Label sections so the agent can cite them. Leave out credentials. Context can be up to 64 KiB.

~~~sh
braki architecture . --agent gpt --context systems.md -o report.json
~~~

With ¦-o¦, choose a new file and open it with **Import report**. Without ¦-o¦ the CLI opens a one-use local link to the report. Use ¦--no-open¦ to print that link instead. The agent runs with read-only tools and may send repository content and notes to its provider. Braki keeps the prompt, result and report in its local runs folder. Review them before sharing.

Without the CLI, expand **Use another agent**. Give the investigation prompt to an agent with repository access and import its JSON report. Braki accepts version 1 reports up to 512 KiB. It turns the report into an editable drawing with no executable steps. Every import creates a separate draft.

## Read and refine the map
Select a card for its responsibility and sources. Select an arrow for the action, protocol and evidence. **Repository evidence** cites a location in code or configuration. **Supplied context** cites your notes. **Inferred** marks a claim to investigate and uses a dashed outline or connection. These are the agent’s assessments. Check references against the revision you asked it to inspect.

Click the **layers tab** to expand a system in place or double-click to work inside it. **Expand all** shows one level of components across the architecture. Hover over a line or select it to see the action. Active traces keep their labels visible. Pick an architecture block from the sidebar, then edit the role, responsibility and color in its inspector. Changing a role or responsibility marks it as your design. Reconnecting a wire removes the old evidence. The overview, references, questions and named traces travel with the exported ¦.braki¦ file.

## How the code links together
Use **Code** to read or edit the drawing. Each name on the left of ¦=¦ identifies one block across the file. Braces point to it. A group defines a sub-diagram in the same file. You can connect to the group or to a specific block inside it.

~~~braki
workflow_sdk = group[Workflow SDK] {
  poller = worker[Poller]
  replay = code[Replay]
  {poller} -activates> {replay}
}
task_queue = queue[Tasks]
{task_queue} -leases> {poller}
~~~

To reuse a separate file, choose **Embed diagram** from the title menu. The short form ¦worker_sdk = open("./sdk.braki")[Worker SDK]¦ links one card to that file. Import both files in the same workspace. Expanding the card previews the child. Double-click it to edit the original.

Use stable names such as ¦workflow_sdk¦ and ¦task_queue¦ in agent reports. Older architecture imports with numbered names offer **Name blocks** in Code. It updates declarations, references and editor settings together. Undo restores the old names.

## What the editor saves
The CLI reads the groups, block types, labels and arrows directly. The ¦// @studio¦ comment carries the investigation notes, roles, evidence, traces, wire styles, expanded groups and layouts for each view. Base positions use ¦// @position¦. Keep those comments when an agent edits the file. Removing them leaves the source diagram but loses those editor details.

## Map a local folder
Choose **Codebase map** then **Browse files** to scan imports locally. Choose a folder or try the example. Each folder is a sub-diagram. Expand a folder to see its files alongside neighboring services or double-click to focus on it. Search the canvas by path. A bundled arrow between folders represents one or more imports. Click it to see the files on both ends.

## Read a busy folder
Dense maps start with an overview. A folder of files is grouped by change status in reviews or by dependency role in codebase maps. Select a file to isolate its direct connections, including files in sibling packages. Incoming arrows show its importers and outgoing arrows show what it imports. Choose **Overview** or press Esc to return. Choose **All links** to see every connection and position cards freely. Hover over a file on a busy map to follow its direct links without moving the cards. Hover over one line to dim the others. **Auto layout** groups related files, opens space for busy routes and resets manual paths in this view. A compact count such as **×10** represents ten connections between the same pair of groups.

Arrows run from importer to dependency. Select a file to see its direct imports and importers, including files outside the open folder. Use the two trace buttons to follow transitive paths. Cycles are visited once.

## Coverage
This is a snapshot. Local static analysis recognizes common relative JS and TS imports, Python module paths and Rust module declarations and crate paths. It can miss aliases, generated modules, dynamic loading and framework conventions. Text in comments can produce extra links. A blank result does not prove independence.

Select up to 400 supported files and 16 MiB of source. Common dependency and build folders are skipped. File names, folder structure and relationships are stored in a browser draft. Braki does not execute the selected files or save their source. Review paths and annotations before sharing a map.`,
  'Change graphs': `## Prepare a review
Choose **Change graph** and paste a Git or unified diff or select a patch. Tools that write paired ¦---¦ and ¦+++¦ file headers with relative paths can use the same viewer. With the Braki CLI you can pipe a single comparison straight into the editor.

~~~sh
git -c core.quotePath=false diff main...HEAD | braki review -
~~~

The review link allows the editor to read only the patch. It expires after one transfer. To save a patch for later, run this from the repository root.

~~~sh
git -c core.quotePath=false diff --find-renames --output=review.diff main...HEAD
~~~

Include the matching repository folder for an impact estimate. Without it, the graph shows only files in the patch. Use a single UTF-8 comparison up to 8 MiB. Git headers use standard a/ and b/ prefixes. Combined merge diffs and quoted paths are unsupported.

## Inspect changed lines
Select **Open diff** on a changed file or beside its row in the review guide. The two number columns track the old and new file. Switch files at the top, enable wrapping for long lines or jump back to the graph. Binary changes and pure renames show metadata. You can reopen a saved patch with ¦braki review review.diff¦.

The browser keeps patch text in this tab’s memory. After a reload, Open diff asks for the original patch and checks its fingerprint. Older diagrams use file names and change statistics, which cannot confirm the exact revision.

## Review in context
**Changed** files come directly from the diff. **Potential impact** counts unchanged files that import a changed file directly (one hop) or through other files (two or more hops). Follow the via link for the shortest known path. This estimate cannot establish runtime impact. In particular, removed imports may be absent in the new tree. Use **Full map** to inspect the surrounding code.

Open **Review** to jump to a changed file, inspect added and removed line counts and the start of each hunk (up to 30), and leave a note. Check Reviewed and save. Download the guide as plain text, or export the .braki file for an editable handoff. Review status is local to that drawing. It does not post comments or approve a pull request. The patch body stays out of the drawing.`,
  'Shapes and color': `## Change the whole canvas
Open **Appearance** in the header. Choose **Cards** to see illustrations and step types or **Flowchart** to use conventional symbols. A decision becomes a diamond, input a parallelogram, a database a cylinder and a sub-diagram a subprocess.

The editor follows your system appearance until you choose a theme or color mode. Light starts in **Draft** and dark starts in **Black Glass**. Open the **Appearance** gear and hover over a theme to preview it. Click a theme or mode to save the pair in this browser. Try **CRT Terminal** for monospaced lettering, glowing outlines and a faint reflection on the glass.

Choose **Neoblood** for a near-black canvas, red accents and clipped corners on workflow cards. Switch to **Light** for dark red ink on warm paper. The matching terminal palette is available with ¦braki theme neoblood¦.

In CRT Terminal, each note looks like a miniature monitor. The ¦>¦ prompt follows the last visible line as you type or resize the note. Use Shift+Enter for a new line. The prompt is part of the theme and stays out of your text.

Choose **Plotter** and **Light** for a warm drafting sheet, colored card edges and folded paper notes. Switching to Dark gives the same drawing a navy background. Use **Ink color** to change the accent. Reset restores Cobalt.

Choose **Draft** and **Light** for graphite on graph paper. **Pencil color** changes the construction lines and controls. Blocks and arrows keep their task colors. On wide canvases the rulers show diagram coordinates and adjust as you zoom. Set **Grid visibility** to Off to hide the grid and rulers together. SVG exports include the grid and leave out the rulers and paper smudges.

Every theme supports Light and Dark across the editor, canvas and exported Canvas SVG. **Studio mode** gives you smaller controls, a single-column block list and compact cards. Switch it off for a roomier workspace. Flowchart symbols keep their shape, size and icons. Named colors adapt to the mode. Custom hex colors stay exact.

Use **Appearance → Grid visibility** to adjust the grid in either mode. Set it to 0% to hide it or choose Reset to restore 45%. This browser remembers the setting and applies it to Canvas SVG exports. Dots scale with the diagram and fade at the widest views.

Use **Glass color** in Black Glass, Neoblood or CRT Terminal to choose a preset or a custom color for the logo, controls and dark-mode light. This browser remembers a separate accent for each theme. Reset restores Violet for Black Glass and Phosphor for CRT Terminal. Light mode keeps the white light and uses a darker accent.

**Light intensity** applies across themes and ranges from 0% (off) to 150%. Reset restores 50%. Hovering over the header, logo, sidebar or a menu temporarily boosts the light there by 10%. Canvas SVG exports and reduced-motion mode use fixed reflections.

## Follow a connection
Hover over a line to follow its direction. Hover over a block to see all its connections. Lights follow the arrowheads, reverse on two-way connections and pulse in place on lines without arrows. These cues work even when the workflow is idle.

Open **Appearance → Connection effects** to preview the animation. You can enable line and node hover separately and choose how much to dim other connections for each. Tune the fade, speed, size, color, brightness and pulse. Auto spaces the lights by line length. Busy blocks may show fewer lights per line to keep the canvas responsive. Set brightness to zero for dimming alone. Reset restores the defaults. This browser remembers your choices across both modes.

Turn on **Appearance → Reduced motion** for fixed reflections and instant connection highlights without moving lights or pulses. The editor starts with motion enabled. This browser remembers the switch across themes, independently of your system settings.

Automatic lines use the source block’s task type or architecture role. Picking a color for that block changes its automatic outgoing lines too. Select a connection to set a specific line color or switch back to **Auto**. Traces temporarily highlight the path in the story color. Change graphs highlight change impact.

Automatic routing leaves space for other connections and arrowheads. Straight and curved lines detour when a card blocks the path. To pin a connection, select it and drag either endpoint to a block edge. Choose Auto in the From or To control to release that end.

Drag any horizontal or vertical part of a line to move it sideways without reconnecting either end. Drag a straight line to make a detour, then adjust each segment. Dragging a curve or diagonal turns it into an elbow path. Click the line to see grips or choose **Reset path** to restore automatic routing for just that line. The preview follows your drag through open space in a group header. If a block is in the way, Braki tries a detour or the nearest clear position. Other automatic lines reroute around the saved path. Press **Esc** to cancel or use **Undo** after dropping. Each expansion remembers its own paths.

A small arc at a crossing means the lines pass over one another without connecting. Toggle **Line jumps** in **Appearance**. The setting also applies to exported canvas SVGs.

## Make one step stand out
Open a block’s **…** menu and choose a swatch or open the color picker. You can paste a three- or six-digit hex value such as ¦#df347b¦ and press Enter. Custom colors on other blocks appear under **In this diagram**, including colors from nested groups. Use **Reset** to restore the default.

Choose **Shape** to override a single block even in Cards. **Automatic** returns it to the canvas setting.

Colors and shapes apply immediately. Undo reverses the last change. Use **Apply** for text and command edits. The block's explicit style travels with the .braki file. For example, this command stays a script even when drawn as a hexagon.

~~~braki
tests = run("Run tests", "npm test")(hexagon #df347b)
~~~

Export **Canvas SVG** to share the current colors, shapes and positions. Export **Braki source** to let someone edit the diagram.`,
  'Sub-diagrams': `A sub-diagram can keep ten related steps under one card. Double-click the card, use the sidebar tree, or choose Open in its inspector. Use the breadcrumb to come back.

## Steps in one workflow
A Sub-diagram block creates a named ¦group¦ with Start and End inside it. Join your new steps between those two blocks and remove the direct Start → End wire. A new connection to a collapsed group goes to the first block inside. A connection from it starts at the last block. Expand the group to choose another step.

When a group is collapsed, **Ok ×4** means four matching connections lead to steps inside it when the source succeeds. Select the line to see each pair of steps. Expand the group to move the lines separately.

~~~braki
prepare = group[Prepare] {
  read = input("Topic")
  plan = prompt("Outline", "Plan a talk on \${read}")
  {read} > {plan}
}
review = ask("Approve?", "\${plan}")
{plan} > {review}
~~~

Run always uses the entire active file, including steps in groups. Names are unique across that file. Wires across a boundary are shown in the parent view. A wire pointing at a group itself cannot be executed.

## Reuse a drawing
Use the title menu to embed a second drawing in the same workspace. That writes a named link such as ¦part = open("./part.braki")[Part]¦. Expand the card to preview the linked drawing in place. The preview is read-only and shows only its top level. Double-click to edit the original and return from the sidebar. Save or import both files together. An embedded file supplies an illustration. Its steps never execute from the parent. Use a group for that. Recursive embeds are rejected.`,
  'Storage and agents': `## Browser drafts
Braki saves edits to IndexedDB in this browser profile. No sign-in or cloud upload is involved. Private windows and clearing site data can erase drafts. Export a .braki file to keep a portable copy. Import opens an independent draft. Files with the same name get a numbered copy.

## Work on disk
Open a terminal in your project folder. ${previewOrigin ? 'For this local preview, set ¦BRAKI_EDITOR_ORIGIN¦ to ¦' + previewOrigin + '¦ in that terminal first. ' : ''}Open a connected tab by running

~~~sh
braki edit --browser
~~~

Leave the terminal open. It keeps the folder connected until you press **Ctrl+C**. Use another terminal for other commands. Allow local network access if the browser asks. A connected tab can read and save .braki files in the connected folders and request runs. Workflows start in the folder you connected.

## Choose your folders
¦braki edit --browser¦ lists diagrams directly in the project root, ¦.braki/¦ and ¦diagrams/¦. Expand a folder in the sidebar to see its files. **New diagram** defaults to ¦.braki/¦, created on first save. Use **Save in** to choose a different location. Existing files stay where they are.

Use ¦braki edit --browser .¦ for just the current folder or ¦braki edit --browser diagrams¦ for just that folder.

Use ¦braki edit --browser --discover¦ to scan subfolders too. This skips linked folders, hidden folders except ¦.braki/¦ and common dependency and build folders. It includes diagrams ignored by Git. Known folders update automatically. Choose **Rescan** to find new folders. Scans cover up to 4,096 subfolders and 16 levels. If the scan is partial, connect a smaller folder with ¦braki edit --browser docs --discover¦. Relative links can embed drawings in the same folder or a subfolder.

To stay in this tab, run ¦braki edit --browser --no-open¦ and paste the private link into **Connect CLI**. Keep the link secret. The terminal prints a separate link for each live run with this option.

## Check your CLI
Run ¦braki --help¦ and look for ¦edit¦. If you see “can't read edit”, an older CLI may be treating the command as a filename. In PowerShell, use ¦Get-Command braki -All¦ to see installed copies. To run an executable in the current folder, use ¦.\\braki.exe edit¦.

To build from source, follow the [Blood CLI instructions](https://github.com/kbrock84/braki/blob/main/blood/README.md).

## Move a browser draft
Browser drafts and the connected folder appear separately. To move a draft, select it, click the title and choose Save copy to CLI. The original stays in this browser. Open a file in the CLI folder to save edits directly there. Names use letters, numbers, spaces, hyphens, underscores and dots. Files are limited to 512 KiB. Use the CLI directly for custom HTML, images and code templates.

## Hand off to an agent
Give an agent access to the same folder and a small request such as this one.

~~~text
Read braki guide. Edit release-pipeline.braki to add a manual
approval before the build. Keep existing step names. Run
braki check release-pipeline.braki and fix any errors.
~~~

External edits appear automatically. If a block or connection panel is open, **Changed on disk** lets you finish reading or editing. Close the panel to load the latest version, or use **Apply to copy** to keep your edits in a separate browser draft. If an unsaved change already conflicts with a disk edit, saving pauses. Save your version as a new draft before reloading. The session link stays in this tab's session storage until you disconnect or close the tab.`,
  'Running workflows': `## Run Software factory
This example uses Node.js and Claude Haiku through a signed-in Claude CLI. Agent calls use your account and can read files in the working folder. Start ¦braki edit --browser¦ in an empty folder. Open **Software factory**, choose **Run**, then **Save copy to CLI**. Review the commands and prompts on the live page.

Keep the default cap of **30** seconds and approve the canary. The six delays add up to 90 seconds, inside the 100-second delivery budget. Try **60** to exceed the budget and follow the rollback to the incident note. Decline approval to put the change on hold. All deliveries and releases are simulated. Nothing is published.

## Try a run without an agent
Open Issue triage, connect the CLI and save a copy to its folder. Click Run, review the steps, then open the local run. Approve the plan in the separate live page and answer the questions there. That page can stop the workflow and display results. Check the terminal for the private live link or missing programs.

## Choose a model and file access
Open the properties of an agent block and choose OpenCode, Claude, Codex, Grok, Gemini (agy) or the default AI agent. Leave **Model** empty for the configured default or enter a model ID. OpenCode v2 accepts IDs from ¦opencode models¦. Enable **Allow agent to edit files** for individual steps and choose **Apply**. A plan and a review can stay read-only while the implementation step writes files.

## Branches and results
Multiple plain outgoing arrows run in parallel. When paths meet, Braki waits for the incoming work. Outcomes such as ¦ok¦ or ¦failed¦ choose branches. A label describes a wire without changing execution. A plain arrow beside outcomes is the fallback.

Use ¦\${name}¦ to insert a result into another step. For scripts, ¦\${check.err}¦, ¦\${check.code}¦ and JSON fields such as ¦\${check.owner}¦ are available. Wire results upstream of their consumers. An input can also supply a value without an arrow.

## Before approving
Every run requested by the editor asks **Start?** on its own live page, even if you previously approved the plan in the CLI. After you start, remembered approvals for individual commands still apply.

Prompts go to an installed, signed-in agent. Agents can read beyond the workspace and may send what they read to their provider. Allow editing only when necessary. Editable agents normally work on a separate Git copy made from the last commit.

Scripts run with your permissions. Read each command before accepting. The release example uses npm scripts and a publish dry run, which can still run package hooks. Use a trusted project. Never put secrets in a diagram. Run logs live in ¦~/.braki/runs¦. An “always” approval is stored in ¦~/.braki/approved¦.`,
  'Keyboard shortcuts': '',
}

function inline(s) {
  return esc(s).replace(/\x60([^\x60]+)\x60/g,'<code>$1</code>').replace(/\*\*(.+?)\*\*/g,'<strong>$1</strong>')
}
function markdown(source) {
  return source.replaceAll('¦','`').replaceAll('~~~','```').split('```').map((part,i)=>{
    if (i%2) return `<pre>${esc(part.split('\n').slice(1).join('\n').trim())}</pre>`
    return part.trim().split(/\r?\n\s*\r?\n/).map(chunk=>{
      const lines=chunk.split(/\r?\n/)
      if (chunk.startsWith('|')) return '<div class="table"><table>'+lines.filter((_,i)=>i!==1).map(row=>
        '<tr>'+row.split('|').slice(1,-1).map(c=>'<td>'+inline(c)+'</td>').join('')+'</tr>').join('')+'</table></div>'
      return lines.map(line=>{
        if (line.startsWith('#')) return '<h2>'+inline(line.replace(/^#+ /,''))+'</h2>'
        return '<p>'+inline(line.replace(/^- /,'• '))+'</p>'
      }).join('')
    }).join('')
  }).join('')
}
let chapters
export async function docs(initial='First diagram') {
  if (!chapters) {
    const source=await fetch('guide.md').then(r=>r.text())
    chapters={...articles, 'Language reference':source.split('\n## ')[0]}
    for (const chapter of source.split('\n## ').slice(1)) {
      const title=chapter.split('\n')[0].trim()
      chapters[title]=chapter.slice(title.length)
    }
  }
  const dialog=modal('Braki docs',`<div class="reader"><nav>${Object.keys(chapters).map(key=>
    `<button data-page="${esc(key)}">${esc(key)}</button>`).join('')}</nav><article></article></div>`,'docs')
  function page(key) {
    for (const el of dialog.querySelectorAll('[data-page]')) el.classList.toggle('chosen',el.dataset.page===key)
    const article=dialog.querySelector('article')
    article.innerHTML=`<h1>${esc(key)}</h1>`+(key==='Keyboard shortcuts'?keys():markdown(chapters[key]))
    article.scrollTop=0
  }
  $('.reader nav').onclick=e=>{if(e.target.dataset.page) page(e.target.dataset.page)}
  page(initial)
}
