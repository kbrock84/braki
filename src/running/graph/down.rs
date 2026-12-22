//! Reuse the compiler projection and ranks, rotating the flow for narrow terminals.
use super::scene::COL;
use super::theme::*;
use super::{Graph, Grid, Layout};

impl Layout {
    pub fn fit(self, g: &Graph, width: i32, height: i32) -> Self {
        self.flow(g, width, height, false, None)
    }
    pub(super) fn flow(mut self, g: &Graph, width: i32, height: i32, force: bool, fixed: Option<(i32, i32)>) -> Self {
        if self.cards.is_empty() || !force && !g.down && self.w <= width && self.h <= height {
            return self;
        }
        let mut levels = vec![0; g.nodes.len()];
        let mut degree = vec![0; g.nodes.len()];
        for &i in &self.cards {
            levels[i] = self.pos[&i].0 / COL;
        }
        for &(a, b, _) in &self.edges {
            degree[a] += 1;
            degree[b] += 1;
        }
        // A note attached by a single undirected edge belongs beside its subject.
        let mut notes = vec![None; g.nodes.len()];
        for &(a, b, k) in &self.edges {
            let e = &g.links[k];
            if e.back || e.forward {
                continue;
            }
            for (i, subject) in [(a, b), (b, a)] {
                if degree[i] == 1 && g.nodes[i].kind == "note" {
                    levels[i] = levels[subject];
                    notes[i] = Some(subject);
                }
            }
        }
        self.cards.sort_by_key(|&i| (levels[i], notes[i].unwrap_or(i), notes[i].is_some()));
        let mut rows: Vec<Vec<usize>> = Vec::new();
        for &i in &self.cards {
            if rows.last().is_none_or(|row| levels[row[0]] != levels[i]) {
                rows.push(Vec::new());
            }
            rows.last_mut().unwrap().push(i);
        }
        let count = rows.len() as i32;
        let across = rows.iter().map(Vec::len).max().unwrap() as i32;
        let margin = 3;
        let gap = 4;
        let card_w = ((width - 2 * margin + gap) / across - gap).clamp(10, 24);
        let new_w = across * (card_w + gap) - gap + 2 * margin;
        if !force && new_w > width && self.w <= width {
            return self;
        }
        self.vertical = true;
        self.card_h = (height.saturating_add(2) / count).clamp(3, 5) - 2;
        let (card_w, card_h) = fixed.unwrap_or((card_w, self.card_h));
        self.card_h = card_h;
        self.card_w = card_w;
        self.w = across * (card_w + gap) - gap + 2 * margin;
        self.h = count * (self.card_h + 2) - 2;
        for (level, row) in rows.iter().enumerate() {
            let left = (self.w - row.len() as i32 * (card_w + gap) + gap) / 2;
            for (col, &i) in row.iter().enumerate() {
                self.ranks.insert(i, level);
                self.pos.insert(i, (left + col as i32 * (card_w + gap), level as i32 * (self.card_h + 2)));
            }
        }
        self
    }
}

impl Grid {
    pub(super) fn draw_down(
        &mut self,
        g: &Graph,
        l: &Layout,
        origin: (i32, i32),
        focus: Option<usize>,
        status: &[String],
        active: &[bool],
    ) {
        let pos = |i| {
            let (x, y) = l.pos[&i];
            (x + origin.0, y + origin.1)
        };
        for (&i, &size) in &l.frames {
            self.frame(pos(i), size, &g.nodes[i].title, g.nodes[i].color, focus == Some(i));
        }
        for &(a, b, k) in &l.edges {
            if l.manual.contains(&a) || l.manual.contains(&b) {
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
            let ((x, y), (u, v)) = (pos(a), pos(b));
            let (w, h) = l.size(a);
            let (tw, th) = l.size(b);
            let (cx, tx) = (x + w / 2, u + tw / 2);
            if l.ranks[&b] == l.ranks[&a] + 1 {
                let bend = l.bends.get(&a).map_or(y + h, |b| origin.1 + b);
                self.wire((cx, y + h - 1), (cx, bend), tint);
                self.wire((cx, bend), (tx, bend), tint);
                self.wire((tx, bend), (tx, v), tint);
                if edge.forward {
                    self.put(tx, v - 1, 1, "▼", tint)
                }
                if edge.back {
                    self.put(cx, bend, 1, "▲", tint)
                }
                let right = g.nodes[a]
                    .parent
                    .filter(|i| l.frames.contains_key(i))
                    .map_or(origin.0 + l.w, |i| pos(i).0 + l.size(i).0 - 1);
                let room = (right - tx - 2).min(l.card_w + 1).max(0);
                self.caption(tx + 2, v - 1, room, &edge.label, tint);
            } else if l.ranks[&b] == l.ranks[&a] && x != u {
                let (sx, ex, arrow, reverse) =
                    if x < u { (x + w, u - 1, "▶", "◀") } else { (x - 1, u + tw, "◀", "▶") };
                self.wire((sx, y + h / 2), (ex, v + th / 2), tint);
                if edge.forward {
                    self.put(ex, v + th / 2, 1, arrow, tint)
                }
                if edge.back {
                    self.put(sx, y + h / 2, 1, reverse, tint)
                }
            } else {
                // Feedback returns along the outside rail rather than crossing the main path.
                let (start, width) = g.nodes[a]
                    .parent
                    .filter(|i| l.frames.contains_key(i))
                    .map_or((origin.0, l.w), |i| (pos(i).0 + 1, l.size(i).0 - 2));
                let left = cx + tx <= 2 * start + width;
                let (sx, ex, rail, arrow, reverse) = if left {
                    (x - 1, u - 1, start, "▶", "◀")
                } else {
                    (x + w, u + tw, start + width - 1, "◀", "▶")
                };
                let (sy, ey) = (y + h / 2, v + th / 2);
                self.wire((sx, sy), (rail, sy), tint);
                self.wire((rail, sy), (rail, ey), tint);
                self.wire((rail, ey), (ex, ey), tint);
                if edge.forward {
                    self.put(ex, ey, 1, arrow, tint)
                }
                if edge.back {
                    self.put(sx, sy, 1, reverse, tint)
                }
                let room = ((ex - rail).abs() - 2).max(0);
                self.caption(ex.min(rail) + 1, ey - 1, room, &edge.label, tint);
            }
        }
        self.cards(g, l, origin, focus, status);
    }
}
