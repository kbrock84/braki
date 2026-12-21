//! The browser uses the real grammar, renderer and planner. Keep source ranges in
//! UTF-16 units so that changing one card leaves surrounding code untouched.
use super::*;
use crate::parse::{NodeExpr, Part, Statement, StatementKind, Text, parse};
use serde_json::{Value, json};

fn literal(text: &Text) -> String {
    text.parts
        .iter()
        .map(|part| match part {
            Part::Literal(s) => s.replace("${", "\\${"),
            Part::Var { name, .. } => format!("${{{name}}}"),
        })
        .collect()
}

struct Ranges {
    offsets: Vec<usize>,
    node_names: Vec<[usize; 2]>,
    literals: HashMap<usize, Value>,
    links: HashMap<usize, Value>,
    title: Option<[usize; 2]>,
}

impl Ranges {
    fn new(text: &str) -> Self {
        let mut offsets = vec![0; text.len() + 1];
        let mut index = 0;
        for (byte, ch) in text.char_indices() {
            offsets[byte] = index;
            index += ch.len_utf16();
        }
        offsets[text.len()] = index;
        Self { offsets, node_names: Vec::new(), literals: HashMap::new(), links: HashMap::new(), title: None }
    }

    fn range(&self, span: Span) -> [usize; 2] {
        [self.offsets[span.start], self.offsets[span.end]]
    }

    fn visit(&mut self, statements: &[Statement], source: &str) {
        for statement in statements {
            if let StatementKind::Diagram { title: Some(t), .. } = &statement.kind {
                self.title = Some(self.range(t.span));
            }
            let StatementKind::Chain(chain) = &statement.kind else { continue };
            let single = chain.stops.iter().all(|s| s.len() == 1);
            let line = self.range(statement.span);
            // Only node bindings and references can be renamed together.
            // Labels, comments, text variables and type names are independent.
            if let Some(name) = &chain.name {
                self.node_names.push([line[0], line[0] + name.len()]);
            }
            for expr in chain.stops.iter().flatten() {
                if let NodeExpr::Ref(reference) = expr {
                    let span = reference.span;
                    if let Some(at) = source[span.start..span.end].find(&reference.name) {
                        let start = self.offsets[span.start + at];
                        self.node_names.push([start, start + reference.name.len()]);
                    }
                }
                let NodeExpr::Literal(node) = expr else { continue };
                let words: Vec<_> = node.looks.iter().map(|w| &w.value).collect();
                let details: Vec<_> = node.details.iter().map(literal).collect();
                self.literals.insert(
                    node.span.start,
                    json!({
                        "range": self.range(node.span), "line": line,
                        "alone": single && chain.links.is_empty(),
                        "label": literal(&node.label), "labelRange": self.range(node.label.span),
                        "details": details, "looks": words,
                        "step": node.step.is_some(),
                        "work": node.step.as_ref().and_then(|s| s.0.as_ref()).map(literal),
                    }),
                );
                if let Some(body) = &node.body {
                    self.visit(body, source);
                }
            }
            for (i, link) in chain.links.iter().enumerate() {
                let pair = matches!((&chain.stops[i][..], &chain.stops[i+1][..]),
                    ([NodeExpr::Ref(a)], [NodeExpr::Ref(b)]) if a.looks.is_empty() && b.looks.is_empty() && b.outcome.is_none());
                let simple = pair && chain.links.len() == 1 && link.looks.is_empty() && !link.left && link.right;
                self.links.insert(link.start, json!({ "line": line, "simple": simple }));
            }
        }
    }
}

fn inspect(request: &Value) -> Value {
    if request["catalog"] == true {
        return json!({"icons": BUILT_IN_ICONS, "types": resolve::BUILT_IN_TYPES});
    }
    let name = request["name"].as_str().unwrap_or("diagram.braki");
    let text = request["source"].as_str().unwrap_or_default();
    let options = Options {
        name: name.to_string(),
        dark: request["dark"] == true,
        open: Box::new(|path, from| {
            let relative = path.strip_prefix("./").unwrap_or(path);
            if relative.ends_with(".braki")
                && !relative.contains('\\')
                && relative.split('/').all(|part| !matches!(part, "" | "." | ".."))
            {
                let file = match from.name.rsplit_once('/') {
                    Some((folder, _)) => format!("{folder}/{relative}"),
                    None => relative.to_owned(),
                };
                if let Some(text) = request["files"][&file].as_str() {
                    return Ok(Template::Braki(Source { name: file, text: text.to_string() }));
                }
                return Err(format!("add {file} to this workspace first"));
            }
            Err("the editor opens only .braki files in this workspace".into())
        }),
        ..Options::default()
    };
    let entry = Rc::new(Source { name: options.name.clone(), text: text.to_string() });
    let mut reporter = Reporter::default();
    let engine = Engine::new(&options);
    let diagram = resolve(entry.clone(), &mut reporter, &engine.vocabulary, engine.open, &HashMap::new());
    let mut ranges = Ranges::new(text);
    ranges.visit(&parse(&entry, &mut Reporter::default()), text);
    let mut nodes = Vec::new();
    for n in diagram.nodes.iter().chain(&diagram.inputs) {
        let file = match n.look.template.as_deref() {
            Some(Template::Braki(file)) => Some(&file.name),
            _ => None,
        };
        nodes.push(json!({
            "id": n.id, "kind": n.kind, "text": n.label, "group": n.group, "file": file,
            "color": n.look.color.map(|c| c.to_string()), "source": ranges.literals[&n.span.start],
        }));
    }
    for g in &diagram.groups {
        nodes.push(json!({
            "id": g.id, "kind": if g.visible { "group" } else { "layout" },
            "text": g.label, "group": g.group, "source": ranges.literals[&g.span.start],
        }));
    }
    let edges: Vec<_> = diagram
        .edges
        .iter()
        .map(|edge| {
            json!({
                "from": edge.from, "to": edge.to, "label": edge.label, "outcome": edge.outcome,
                "back": edge.arrow_start, "arrow": edge.arrow_end, "dashed": edge.look.dashed,
                "source": ranges.links[&edge.start],
            })
        })
        .collect();

    let has_steps = diagram.nodes.iter().chain(&diagram.inputs).any(|n| n.step.is_some());
    let mut plan = Reporter::default();
    if has_steps && !reporter.failed() {
        workflow::plan(&diagram, &entry, &mut plan, workflow::Agent::Claude);
    }
    let svg = if reporter.failed() {
        None
    } else {
        let result = render(text, &options);
        reporter.diagnostics = result.diagnostics;
        result.output
    };
    let issues: Vec<_> = reporter
        .diagnostics
        .iter()
        .chain(&plan.diagnostics)
        .map(|d| {
            json!({
                "file": d.file, "line": d.line, "column": d.column, "error": d.severity == Severity::Error,
                "message": d.message, "hint": d.hint,
            })
        })
        .collect();
    json!({
        "title": diagram.title, "titleRange": ranges.title, "nodeNames": ranges.node_names, "nodes": nodes, "edges": edges,
        "direction": format!("{:?}", diagram.placing.direction.unwrap_or_default()),
        "svg": svg, "issues": issues, "hasSteps": has_steps,
        "valid": !reporter.failed(), "runnable": has_steps && !reporter.failed() && !plan.failed(),
    })
}

// One owned buffer per instance. JS borrows it only between calls.
#[cfg(target_arch = "wasm32")]
mod wasm {
    use super::*;
    use std::cell::RefCell;

    thread_local!(static BUFFER: RefCell<Vec<u8>> = const { RefCell::new(Vec::new()) });

    #[unsafe(no_mangle)]
    pub extern "C" fn reserve(size: usize) -> *mut u8 {
        BUFFER.with_borrow_mut(|buf| {
            buf.resize(size, 0);
            buf.as_mut_ptr()
        })
    }

    // Positive byte counts are SVGs, negative counts are plain-text diagnostics.
    #[cfg(feature = "url-preview")]
    #[unsafe(no_mangle)]
    pub extern "C" fn preview_source(dark: bool) -> i32 {
        BUFFER.with_borrow_mut(|buf| {
            let Ok(source) = std::str::from_utf8(buf) else {
                return 0;
            };
            let rendered = crate::preview(source, "diagram", dark);
            if let Some(svg) = rendered.output {
                *buf = svg.into_bytes();
                buf.len() as i32
            } else {
                let errors = rendered.diagnostics.iter().map(ToString::to_string).collect::<Vec<_>>();
                *buf = errors.join("\n").into_bytes();
                -(buf.len() as i32)
            }
        })
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn inspect_source() -> usize {
        BUFFER.with_borrow_mut(|buf| {
            let request = serde_json::from_slice(buf).unwrap_or_default();
            *buf = inspect(&request).to_string().into_bytes();
            buf.len()
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn keeps_utf16_ranges_and_the_original_expressions() {
        let result = inspect(
            &json!({"source": "// 🌍\na = input(\"Name\")\nb = group[B] { c = ask(\"Hello\", \"${a}\") }\n{a} > {c}"}),
        );
        assert_eq!(result["nodes"][0]["source"]["range"], json!([10, 23]));
        assert_eq!(result["nodes"][1]["source"]["work"], "${a}");
        assert_eq!(result["edges"][0]["source"]["simple"], true);
        assert_eq!(result["runnable"], true, "{result}");
    }

    #[test]
    fn discovered_diagrams_resolve_links_beside_the_referring_file() {
        let result = inspect(&json!({
            "name":"services/shop.braki", "source":"child = open(\"./part.braki\")[Detail]",
            "files":{"part.braki":"[Wrong]", "services/part.braki":"[Inventory]"}
        }));
        assert_eq!(result["nodes"][0]["file"], "services/part.braki");
        assert!(result["svg"].as_str().unwrap().contains("Inventory"));
    }

    #[test]
    fn embeds_only_workspace_diagrams() {
        let mut req =
            json!({"source": "child = open(\"./part.braki\")\nchild[Detail]", "files": {"part.braki":"[Inner]"}});
        assert!(inspect(&req)["svg"].as_str().unwrap().contains("Inner"));
        req["source"] = "sdk = open(\"./part.braki\")[Worker SDK](blue)\n{sdk} > [Next]".into();
        let linked = inspect(&req);
        assert_eq!(linked["valid"], true, "{linked}");
        assert_eq!(linked["nodes"][0]["file"], "part.braki");
        assert_eq!(linked["edges"][0]["from"], "sdk");
        assert!(linked["svg"].as_str().unwrap().contains("Inner"));
        req["source"] = "sdk = open(\"../part.braki\")[Worker SDK]".into();
        assert_eq!(inspect(&req)["valid"], false);
        req["source"] = "child = open(\"../part.braki\")\nchild[Detail]".into();
        assert_eq!(inspect(&req)["valid"], false);
    }
}
