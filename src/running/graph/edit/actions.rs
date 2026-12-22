use super::menu::pick;
use super::*;
use braki::{Diagram, Span, editing::index};

pub(super) const ACTIONS: &[&str] = &[
    "a  Add a block",
    "b  Add a connected block",
    "g  Create a group",
    "r  Rename",
    "v  Change color",
    "c  Connect",
    "w  Edit or remove a connection",
    "f  Edit step instructions",
    "R  Run saved workflow",
    "d  Delete",
    "L  Save layout direction",
    "x  Expand or collapse",
    "X  Toggle all groups",
    "e  Edit source",
    ":  Insert Braki statement",
    "u  Undo",
    "U  Redo",
    "t  Theme",
];

const TYPES: &[(&str, &str)] = &[
    ("Step", ""),
    ("Decision", "if"),
    ("Note", "note"),
    ("Service", "api"),
    ("Database", "db"),
    ("Queue", "queue"),
    ("Person", "user"),
    ("Cloud", "cloud"),
    ("End", "end"),
    ("Input", "input"),
    ("Script", "run"),
    ("Human approval", "ask"),
    ("Claude", "claude"),
    ("GPT", "gpt"),
    ("Grok", "grok"),
    ("Agent", "prompt"),
];

pub(super) struct Target<'a> {
    pub id: &'a str,
    pub span: Span,
    pub group: Option<&'a str>,
    label: &'a str,
}
pub(super) fn targets(d: &Diagram) -> Vec<Target<'_>> {
    d.nodes
        .iter()
        .chain(&d.inputs)
        .map(|n| Target { id: &n.id, span: n.span, group: n.group.as_deref(), label: &n.label })
        .chain(d.groups.iter().filter(|g| g.visible).map(|g| Target {
            id: &g.id,
            span: g.span,
            group: g.group.as_deref(),
            label: &g.label,
        }))
        .collect()
}

fn branch(screen: &mut Terminal, grid: &Grid, d: &Diagram, id: &str) -> io::Result<Option<String>> {
    let Some(n) = d.nodes.iter().find(|n| n.id == id) else { return Ok(Some(String::new())) };
    let choices = match n.kind.as_str() {
        "ask" | "if" => ["Always", "yes", "no", "Custom"],
        "run" | "claude" | "gpt" | "grok" | "prompt" => ["Always", "ok", "failed", "Custom"],
        _ => return Ok(Some(String::new())),
    };
    let Some(i) = pick(screen, grid, "Follow which outcome?", &choices)? else { return Ok(None) };
    match i {
        0 => Ok(Some(String::new())),
        3 => Ok(input(screen, Some(grid), "Outcome", String::new(), 0)?
            .filter(|s| !s.trim().is_empty() && !s.contains('}'))
            .map(|s| format!(":{}", s.trim()))),
        _ => Ok(Some(format!(":{}", choices[i]))),
    }
}

fn escape(s: &str) -> String {
    s.replace('\\', "\\\\").replace('"', "\\\"").replace('\n', "\\n")
}

fn identifier(label: &str, source: &str) -> String {
    let words = label.split(|c: char| !c.is_ascii_alphanumeric()).filter(|s| !s.is_empty()).take(5).collect::<Vec<_>>();
    let mut stem = words.join("_").to_ascii_lowercase();
    if !stem.starts_with(|c: char| c.is_ascii_alphabetic()) {
        stem.insert_str(0, "step_")
    }
    if matches!(stem.as_str(), "diagram" | "use" | "open" | "group" | "grid" | "column" | "row") {
        stem.push_str("_step")
    }
    let names =
        source.split(|c: char| !c.is_ascii_alphanumeric() && c != '_').collect::<std::collections::HashSet<_>>();
    let mut name = stem.clone();
    let mut i = 1;
    while names.contains(name.as_str()) {
        i += 1;
        name = format!("{stem}_{i}")
    }
    name
}

fn append(source: &str, parent: Option<Span>, statement: &str) -> String {
    let eol = if source.contains("\r\n") { "\r\n" } else { "\n" };
    let mut at = source.len();
    let mut indent = String::new();
    let mut prefix = String::new();
    if let Some(group) = parent {
        at = group.end - 1;
        prefix = source[..group.start].rsplit('\n').next().unwrap().chars().take_while(|c| c.is_whitespace()).collect();
        indent = format!("{prefix}  ");
    } else {
        // Only move across trailing metadata. A multiline step can contain
        // example comments that look like hints.
        for line in source.split_inclusive('\n').rev() {
            if line.trim().is_empty() || line.starts_with("// @studio ") || line.starts_with("// @position ") {
                at -= line.len();
            } else {
                break;
            }
        }
    }
    let lines = statement.lines().map(|s| format!("{indent}{s}{eol}")).collect::<String>();
    format!("{}{eol}{lines}{prefix}{}", source[..at].trim_end(), &source[at..])
}

fn rename(source: &str, label: Span, value: &str) -> String {
    let mut result = source.to_owned();
    let mut escaped = escape(value);
    if !source[..label.start].ends_with('"') {
        escaped = format!("\"{escaped}\"")
    }
    result.replace_range(label.start..label.end, &escaped);
    result
}

pub(super) struct Actions<'a> {
    pub screen: &'a mut Terminal,
    pub grid: &'a Grid,
    pub source: &'a str,
    pub document: &'a Diagram,
    pub selected: usize,
    pub focus: Option<String>,
    pub notice: String,
}

impl Actions<'_> {
    pub fn apply(&mut self, key: char) -> io::Result<Option<String>> {
        let source = self.source;
        let mut result = source.to_string();
        let nodes = targets(self.document);
        let selected = nodes.get(self.selected);
        let edits = index(source);
        let screen = &mut *self.screen;
        let grid = self.grid;
        macro_rules! some {
            ($value:expr) => {
                match $value {
                    Some(v) => v,
                    None => return Ok(None),
                }
            };
        }
        macro_rules! ask {
            ($prompt:expr) => {
                some!(input(screen, Some(grid), $prompt, String::new(), 0)?)
            };
        }
        macro_rules! stop {
            ($msg:expr) => {{
                self.notice = $msg.into();
                return Ok(None);
            }};
        }
        if key == 'L' {
            let i = some!(pick(screen, grid, "Save auto-layout direction", &["Down", "Right"])?);
            let direction = ["down", "right"][i];
            if let Some(word) = edits.direction {
                result.replace_range(word.start..word.end, direction)
            } else if let Some(head) = edits.heading {
                let end = source[..head.end].trim_end().len();
                if source[..end].ends_with(')') {
                    result.insert_str(end - 1, &format!(" {direction}"))
                } else {
                    result.insert_str(end, &format!("({direction})"))
                }
            } else {
                result.insert_str(0, &format!("diagram({direction})\n"));
            }
            return Ok(Some(result));
        }
        if matches!(key, 'a' | 'b' | 'g') {
            let kind = if key == 'g' {
                "group"
            } else {
                let labels = TYPES.iter().map(|x| x.0).collect::<Vec<_>>();
                TYPES[some!(pick(screen, grid, "Add a block", &labels)?)].1
            };
            let label = ask!("Block name");
            if label.trim().is_empty() {
                return Ok(None);
            }
            let id = identifier(&label, source);
            let name = escape(&label);
            let block = match kind {
                "group" => format!("group[\"{name}\"] {{\n  {id}_start = start[Start]\n}}"),
                "run" | "ask" | "input" | "claude" | "gpt" | "grok" | "prompt" => {
                    let work = ask!(match kind {
                        "run" => "Command to run",
                        "input" => "Default value",
                        "ask" => "Question",
                        _ => "Agent instructions",
                    });
                    if work.is_empty() && kind != "input" {
                        stop!("Enter instructions for a runnable step")
                    }
                    format!("{kind}(\"{name}\", \"{}\")", escape(&work))
                }
                _ => format!("{kind}[\"{name}\"]"),
            };
            let parent = selected
                .and_then(|n| n.group)
                .and_then(|id| self.document.groups.iter().find(|g| g.id == id))
                .map(|g| g.span);
            let mut statement = format!("{id} = {block}");
            if key == 'b' {
                let n = some!(selected);
                if n.id.starts_with('#') {
                    stop!("Name this node in Source before connecting it")
                }
                let outcome = some!(branch(screen, grid, self.document, n.id)?);
                statement.push_str(&format!("\n{{{}{outcome}}} > {{{id}}}", n.id))
            }
            self.focus = Some(id);
            return Ok(Some(append(source, parent, &statement)));
        }
        let n = some!(selected);
        let point = some!(edits.nodes.get(&n.span.start));
        match key {
            'r' => {
                let value = ask!(&format!("Rename  ·  {}", clean(n.label)));
                if !value.trim().is_empty() {
                    return Ok(Some(rename(source, point.label, &value)));
                }
            }
            'v' => {
                let colors =
                    ["teal", "blue", "purple", "pink", "red", "orange", "yellow", "green", "gray", "Custom hex"];
                let color = colors[some!(pick(screen, grid, "Node color", &colors)?)];
                let value = if color == "Custom hex" {
                    let value = ask!("Color   #RRGGBB");
                    if value.len() != 7 || !value.starts_with('#') || !value[1..].bytes().all(|b| b.is_ascii_hexdigit())
                    {
                        stop!("Use a color such as #3db8ff")
                    }
                    value
                } else {
                    color.to_string()
                };
                if let Some(span) = point.color {
                    result.replace_range(span.start..span.end, &value)
                } else if point.has_style {
                    result.insert_str(point.end - 1, &format!(" {value}"))
                } else {
                    result.insert_str(point.end, &format!("({value})"))
                }
            }
            'c' => {
                if n.id.starts_with('#') {
                    stop!("Name this node in Source before connecting it")
                }
                let destinations = nodes.iter().filter(|t| t.id != n.id && !t.id.starts_with('#')).collect::<Vec<_>>();
                if destinations.is_empty() {
                    stop!("Use b to add a connected node")
                }
                let names = destinations.iter().map(|n| format!("{}   {}", n.label, n.id)).collect::<Vec<_>>();
                let labels = names.iter().map(String::as_str).collect::<Vec<_>>();
                let target = destinations[some!(pick(screen, grid, "Connect to", &labels)?)];
                let outcome = some!(branch(screen, grid, self.document, n.id)?);
                let label = ask!("Connection label   ·   Enter for none");
                let arrow = if label.is_empty() { ">".into() } else { format!("-\"{}\">", escape(&label)) };
                result = append(source, None, &format!("{{{}{outcome}}} {arrow} {{{}}}", n.id, target.id));
            }
            'f' => {
                let Some(work) = point.work else { stop!("Use Source to add instructions to this block") };
                let old = source[work.start..work.end].to_owned();
                let value = some!(input(
                    screen,
                    None,
                    "Step instructions   ·   Braki string contents",
                    old.clone(),
                    old.len()
                )?);
                result.replace_range(work.start..work.end, &value);
            }
            'w' => {
                let links = edits
                    .links
                    .iter()
                    .filter(|(a, b, _)| a == n.id || b == n.id)
                    .map(|(_, _, s)| *s)
                    .collect::<Vec<_>>();
                if links.is_empty() {
                    stop!("No individual links here. Use Source for chained arrows.")
                }
                let options = links.iter().map(|s| source[s.start..s.end].trim()).collect::<Vec<_>>();
                let i = some!(pick(screen, grid, "Choose connection", &options)?);
                let span = links[i];
                let old = options[i];
                let choice = some!(pick(
                    screen,
                    grid,
                    "Connection",
                    &["Edit endpoints, outcome or style", "Remove connection"]
                )?);
                let replacement = if choice == 0 {
                    some!(input(screen, None, "Connection   ·   {from:outcome} -label> {to}", old.into(), old.len())?)
                } else {
                    String::new()
                };
                result.replace_range(
                    span.start..span.start + source[span.start..span.end].trim_end().len(),
                    &replacement,
                );
            }
            'd' => {
                if !point.standalone {
                    stop!("Edit this chain in Source to keep its other steps")
                }
                let mut spans = vec![point.statement];
                for (a, b, s) in edits.links {
                    if (a == n.id || b == n.id) && !(s.start >= point.statement.start && s.end <= point.statement.end) {
                        spans.push(s)
                    }
                }
                if some!(pick(screen, grid, "Delete block, contents and links?", &["Cancel", "Delete"])?) == 0 {
                    return Ok(None);
                }
                spans.sort_by_key(|s| std::cmp::Reverse(s.start));
                for s in spans {
                    result.replace_range(s.start..s.end, "")
                }
            }
            _ => return Ok(None),
        }
        Ok(Some(result))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn rename_preserves_work_comments_and_styles() {
        let source = "build = run(\"Build\", \"echo red\")(blue) // keep";
        let edits = index(source);
        let point = edits.nodes.values().next().unwrap();
        assert_eq!(rename(source, point.label, "Test"), "build = run(\"Test\", \"echo red\")(blue) // keep");
        let color = point.color.unwrap();
        assert_eq!(&source[color.start..color.end], "blue");
    }
}
