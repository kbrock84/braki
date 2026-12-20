//! Project the compiler graph into visible cards, retaining original step and edge indices.
use super::super::words::clean;
use braki::Diagram;
use std::collections::{BTreeSet, HashMap, HashSet};

pub struct Node {
    pub title: String,
    pub kind: String,
    pub detail: String,
    pub parent: Option<usize>,
    pub color: u8,
    pub group: bool,
}

pub struct Link {
    pub from: usize,
    pub to: usize,
    pub label: String,
    pub forward: bool,
    pub back: bool,
}
pub struct Graph {
    pub title: String,
    pub nodes: Vec<Node>,
    pub links: Vec<Link>,
}

fn name(s: &str) -> String {
    clean(s).split_whitespace().collect::<Vec<_>>().join(" ")
}
fn tint(color: Option<braki::Color>, kind: &str) -> u8 {
    if let Some(braki::Color([r, g, b])) = color {
        let level = |c: u8| 1 + (c as u16 * 4 / 255) as u8;
        return 16 + 36 * level(r) + 6 * level(g) + level(b);
    }
    match kind {
        "run" | "api" => 75,
        "ask" | "if" | "input" => 221,
        "claude" | "prompt" | "gpt" | "grok" => 177,
        "err" => 210,
        "ok" | "end" => 84,
        "group" => 81,
        _ => 110,
    }
}

impl Graph {
    pub fn new(d: &Diagram) -> Self {
        let steps = || d.nodes.iter().chain(&d.inputs);
        let groups = || d.groups.iter().filter(|g| g.visible);
        let ids: HashMap<_, _> =
            steps().map(|n| &n.id).chain(groups().map(|g| &g.id)).enumerate().map(|(i, k)| (k, i)).collect();
        let containers: HashMap<_, _> = d.groups.iter().map(|g| (&g.id, &g.group)).collect();
        let parent = |group: &Option<String>| {
            let mut next = group;
            while let Some(id) = next {
                if let Some(i) = ids.get(id) {
                    return Some(*i);
                }
                next = containers.get(id)?;
            }
            None
        };
        let mut nodes = Vec::new();
        for n in steps() {
            let title = name(&n.label);
            let kind = if n.kind.is_empty() { "step" } else { &n.kind };
            let info = n
                .step
                .as_ref()
                .filter(|s| s.has_text)
                .map(|s| super::super::words::shown_text(&s.text))
                .unwrap_or_else(|| n.details.join("\n"));
            nodes.push(Node {
                title: if title.is_empty() { name(&n.id) } else { title },
                kind: name(kind),
                detail: clean(&info),
                color: tint(n.look.color, kind),
                parent: parent(&n.group),
                group: false,
            });
        }
        for g in groups() {
            nodes.push(Node {
                title: name(&g.label),
                kind: "group".into(),
                detail: String::new(),
                color: tint(g.look.color, "group"),
                parent: parent(&g.group),
                group: true,
            });
        }
        let links = d
            .edges
            .iter()
            .map(|e| Link {
                from: ids[&e.from],
                to: ids[&e.to],
                label: name(&[e.outcome.as_str(), e.label.as_str()].join(" ")),
                forward: e.arrow_end,
                back: e.arrow_start,
            })
            .collect();
        Self { title: name(&d.title), nodes, links }
    }

    pub fn child(&self, mut i: usize, scope: Option<usize>) -> Option<usize> {
        while self.nodes[i].parent != scope {
            i = self.nodes[i].parent?
        }
        Some(i)
    }
}

#[derive(Default)]
pub struct Layout {
    pub cards: Vec<usize>,
    pub pos: HashMap<usize, (i32, i32)>,
    pub edges: Vec<(usize, usize, usize)>,
    pub w: i32,
    pub h: i32,
    pub pitch: i32,
    pub width: i32,
    margin: i32,
}

pub const WIDTH: i32 = 20;
pub const COL: i32 = 28;
pub const ROW: i32 = 7;

impl Layout {
    pub fn new(g: &Graph, scope: Option<usize>) -> Self {
        let mut cards: Vec<_> = (0..g.nodes.len()).filter(|&i| g.nodes[i].parent == scope).collect();
        let mut edges = Vec::new();
        let mut seen = HashSet::new();
        let mut indegree = vec![0; g.nodes.len()];
        let mut targets = vec![Vec::new(); g.nodes.len()];
        for (k, e) in g.links.iter().enumerate() {
            let (Some(a), Some(b)) = (g.child(e.from, scope), g.child(e.to, scope)) else { continue };
            if a == b && e.from != e.to || !seen.insert((a, b, &e.label, e.forward, e.back)) {
                continue;
            }
            edges.push((a, b, k));
            if a != b {
                indegree[b] += 1;
                targets[a].push(b)
            }
        }
        // Layer the DAG. A retry loop resumes with the least constrained node.
        let mut rank = vec![0; g.nodes.len()];
        let mut pending: BTreeSet<_> = cards.iter().map(|&i| (indegree[i], i)).collect();
        let mut total = HashMap::new();
        while let Some((_, i)) = pending.pop_first() {
            *total.entry(rank[i]).or_insert(0) += 1;
            indegree[i] = usize::MAX;
            for &j in &targets[i] {
                if pending.remove(&(indegree[j], j)) {
                    rank[j] = rank[j].max(rank[i] + 1);
                    indegree[j] -= 1;
                    pending.insert((indegree[j], j));
                }
            }
        }
        cards.sort_by_key(|i| rank[*i]);
        let rows = *total.values().max().unwrap_or(&1);
        let detours = edges.iter().filter(|&&(a, b, _)| rank[b] != rank[a] + 1).count() as i32;
        let margin = if detours == 0 { 2 } else { 5 };
        let mut pos = HashMap::new();
        let mut counts = HashMap::new();
        for &i in &cards {
            let col = rank[i];
            let row = counts.entry(col).or_insert(0);
            pos.insert(i, (margin + col * COL, 2 + (rows - total[&col]) * ROW / 2 + *row * ROW));
            *row += 1;
        }
        let w = (total.len() as i32 - 1) * COL + WIDTH + 2 * margin;
        Self { cards, edges, pos, w, h: rows * ROW + 1 + detours * 2, pitch: COL, width: WIDTH, margin }
    }

    // Reuse the same ranks on resize. Tighten gutters before clipping titles.
    pub fn fit_width(&mut self, available: i32) {
        let cols = (self.w + self.pitch - self.width - 2 * self.margin) / self.pitch;
        let pitch = ((available + 6 - 2 * self.margin) / cols.max(1)).clamp(21, COL);
        if pitch == self.pitch {
            return;
        }
        for (x, _) in self.pos.values_mut() {
            *x = self.margin + (*x - self.margin) / self.pitch * pitch;
        }
        self.pitch = pitch;
        self.width = (pitch - 6).min(WIDTH);
        self.w = (cols - 1) * pitch + self.width + 2 * self.margin;
    }
}
