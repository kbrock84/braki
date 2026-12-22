//! Share the web editor's center coordinates. Layout stays in cells and
//! only the moved node is written back to the source.
use super::{Graph, Grid, Layout, theme::*};
use std::{collections::HashMap, ops::Range};
pub(super) const X: i32 = 10;
pub(super) const Y: i32 = 26;

type Hint = ((i32, i32), Range<usize>);
fn hints(source: &str) -> HashMap<&str, Hint> {
    let mut pins = HashMap::new();
    let mut end = source.len();
    // Restrict recognition to the trailing metadata block. A quoted workflow
    // prompt can itself contain a diagram with position comments.
    for line in source.split_inclusive('\n').rev() {
        let start = end - line.len();
        if !line.trim().is_empty() && !line.trim_start().starts_with("//") {
            break;
        }
        if let Some(raw) = line.strip_prefix("// @position ") {
            let mut fields = raw.split_whitespace();
            if let (Some(id), Some(a), Some(b), None) = (fields.next(), fields.next(), fields.next(), fields.next())
                && let (Ok(x), Ok(y)) = (a.parse::<i32>(), b.parse::<i32>())
            {
                pins.entry(id).or_insert(((x, y), start..end));
            }
        }
        end = start;
    }
    pins
}

pub(super) fn update(source: &str, ids: &[&str], point: Option<(i32, i32)>) -> String {
    let mut result = source.to_owned();
    let pins = hints(source);
    let mut ranges = ids.iter().filter_map(|id| pins.get(id).map(|(_, range)| range.clone())).collect::<Vec<_>>();
    ranges.sort_by_key(|r| std::cmp::Reverse(r.start));
    for range in ranges {
        result.replace_range(range, "")
    }
    if let Some((x, y)) = point {
        let end = if source.contains("\r\n") { "\r\n" } else { "\n" };
        if !result.ends_with('\n') {
            result.push_str(end)
        }
        result.push_str(&format!("// @position {} {x} {y}{end}", ids[0]));
    }
    result
}

impl Graph {
    pub fn with_positions(mut self, source: &str) -> Self {
        let hints = hints(source);
        for n in &mut self.nodes {
            n.pin = hints
                .get(n.id.as_str())
                .map(|&(point, _)| point)
                .filter(|(x, y)| x.unsigned_abs() < 1_000_000 && y.unsigned_abs() < 1_000_000);
        }
        self
    }
}

impl Layout {
    pub fn anchor(&self) -> (i32, i32) {
        if self.vertical { ((self.w - self.card_w) / 2, 0) } else { (2, (self.h - self.card_h) / 2) }
    }
    pub fn place(&mut self, graph: &Graph) {
        let (a, b) = self.anchor();
        for &id in &self.cards {
            if let Some((x, y)) = graph.nodes[id].pin {
                self.manual.insert(id);
                self.pos.insert(id, (a + x / X, b + y / Y));
            }
        }
    }
}

impl Grid {
    pub(super) fn route_placed(
        &mut self,
        g: &Graph,
        l: &Layout,
        offset: (i32, i32),
        focus: Option<usize>,
        active: &[bool],
    ) {
        let (w, h) = (l.card_w, l.card_h);
        let center = |i| {
            let (x, y) = l.pos[&i];
            (x + w / 2 + offset.0, y + h / 2 + offset.1)
        };
        for &(a, b, k) in &l.edges {
            if !l.manual.contains(&a) && !l.manual.contains(&b) {
                continue;
            }
            let edge = &g.links[k];
            let tint = if active.get(k) == Some(&true) {
                OK
            } else if focus == Some(a) || focus == Some(b) {
                g.nodes[a].color
            } else {
                WIRE
            };
            let ((x, y), (u, v)) = (center(a), center(b));
            let dx = (u - x).abs() - w;
            let dy = (v - y).abs() - h;
            let (p, q, arrows, horizontal) = if dx >= 2 && (dy < 2 || dx * h >= dy * w) {
                if u > x {
                    ((x + w - w / 2, y), (u - w / 2 - 1, v), ("◀", "▶"), true)
                } else {
                    ((x - w / 2 - 1, y), (u + w - w / 2, v), ("▶", "◀"), true)
                }
            } else if v > y {
                ((x, y + h - h / 2), (u, v - h / 2 - 1), ("▲", "▼"), false)
            } else {
                ((x, y - h / 2 - 1), (u, v + h - h / 2), ("▼", "▲"), false)
            };
            let (i, j) = if horizontal {
                let mid = (p.0 + q.0) / 2;
                ((mid, p.1), (mid, q.1))
            } else {
                let mid = (p.1 + q.1) / 2;
                ((p.0, mid), (q.0, mid))
            };
            self.wire(p, i, tint);
            self.wire(i, j, tint);
            self.wire(j, q, tint);
            if edge.back {
                self.put(p.0, p.1, 1, arrows.0, tint)
            }
            if edge.forward {
                self.put(q.0, q.1, 1, arrows.1, tint)
            }
            if horizontal {
                self.caption(p.0.min(q.0), q.1 - 1, dx, &edge.label, tint)
            } else {
                self.caption(q.0 + 2, q.1, w, &edge.label, tint)
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn moves_preserve_prompt_examples_and_other_positions() {
        let source = "a = ask(\"Go?\", \"example\n// @position a 2 3\n\")\n// @position b 1 2\n// @studio {}\n";
        let moved = update(source, &["a"], Some((-80, 52)));
        assert_eq!(hints(&moved)["a"].0, (-80, 52));
        assert_eq!(update(&moved, &["a"], None), source);
    }
}
