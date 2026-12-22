//! Reuse the compiler projection and ranks, rotating the flow for narrow terminals.
use super::paint::clip;
use super::scene::COL;
use super::theme::*;
use super::{Graph, Grid, Layout};
use unicode_width::UnicodeWidthStr;

impl Layout {
    pub fn fit(mut self, g: &Graph, width: i32, height: i32) -> Self {
        if self.cards.is_empty() || !g.down && self.w <= width && self.h <= height {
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
        if new_w > width && self.w <= width {
            return self;
        }
        self.vertical = true;
        self.card_h = if count * 5 - 2 <= height { 3 } else { 1 };
        self.card_w = card_w;
        self.w = new_w;
        self.h = count * (self.card_h + 2) - 2;
        for (level, row) in rows.iter().enumerate() {
            let left = (self.w - row.len() as i32 * (card_w + gap) + gap) / 2;
            for (col, &i) in row.iter().enumerate() {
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
        let (w, h) = (l.card_w, l.card_h);
        let pos = |i| {
            let (x, y) = l.pos[&i];
            (x + origin.0, y + origin.1)
        };
        for &(a, b, k) in &l.edges {
            let edge = &g.links[k];
            let tint = if active.get(k) == Some(&true) {
                OK
            } else if focus == Some(a) || focus == Some(b) {
                g.nodes[a].color
            } else {
                WIRE
            };
            let ((x, y), (u, v)) = (pos(a), pos(b));
            let (cx, tx) = (x + w / 2, u + w / 2);
            if v == y + h + 2 {
                let bend = y + h;
                self.wire((cx, bend - 1), (cx, bend), tint);
                self.wire((cx, bend), (tx, bend), tint);
                self.wire((tx, bend), (tx, v), tint);
                if edge.forward {
                    self.put(tx, v - 1, 1, "▼", tint)
                }
                if edge.back {
                    self.put(cx, bend, 1, "▲", tint)
                }
                let room = (origin.0 + l.w - tx - 2).min(w + 1).max(0);
                self.put(tx + 2, v - 1, room, &clip(&edge.label, room as usize), tint);
            } else if y == v && x != u {
                let (sx, ex, arrow, reverse) =
                    if x < u { (x + w, u - 1, "▶", "◀") } else { (x - 1, u + w, "◀", "▶") };
                self.wire((sx, y + h / 2), (ex, v + h / 2), tint);
                if edge.forward {
                    self.put(ex, v + h / 2, 1, arrow, tint)
                }
                if edge.back {
                    self.put(sx, y + h / 2, 1, reverse, tint)
                }
            } else {
                // Feedback returns along the outside rail rather than crossing the main path.
                let left = cx + tx <= 2 * origin.0 + l.w;
                let (sx, ex, rail, arrow, reverse) = if left {
                    (x - 1, u - 1, origin.0, "▶", "◀")
                } else {
                    (x + w, u + w, origin.0 + l.w - 1, "◀", "▶")
                };
                let (sy, ey) = (y + h / 2, v + h / 2);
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
                self.put(ex.min(rail) + 1, ey - 1, room, &clip(&edge.label, room as usize), tint);
            }
        }
        for &i in &l.cards {
            let (x, y) = pos(i);
            let n = &g.nodes[i];
            let selected = focus == Some(i);
            let state = status.get(i).map(String::as_str).unwrap_or("");
            let tint = match state {
                "running" => WAIT,
                "done" => OK,
                "failed" => ERROR,
                _ => n.color,
            };
            let mark = if !state.is_empty() {
                match state {
                    "done" => "✓ ",
                    "failed" => "× ",
                    "running" => "● ",
                    _ => "◌ ",
                }
            } else if n.group {
                "▸ "
            } else {
                ""
            };
            let label = clip(&format!("{mark}{}", n.title), (w - 2) as usize);
            let mid = y + h / 2;
            self.shade(x, y, w, h, if selected { FOCUS } else { CARD });
            if h == 3 {
                let (a, b, c, d, bar) =
                    if selected { ("╔", "╗", "╚", "╝", "═") } else { ("╭", "╮", "╰", "╯", "─") };
                let bar = bar.repeat((w - 2) as usize);
                self.put(x, y, w, &format!("{a}{bar}{b}"), tint);
                self.put(x, y + 2, w, &format!("{c}{bar}{d}"), tint);
            }
            let (a, b) = match (h, selected) {
                (1, true) => ("┃", "┃"),
                (1, false) => ("[", "]"),
                (_, true) => ("║", "║"),
                _ => ("│", "│"),
            };
            self.put(x, mid, w, &format!("{a}{}{b}", " ".repeat((w - 2) as usize)), tint);
            self.put(x + (w - label.width() as i32) / 2, mid, w - 2, &label, if selected { INK } else { tint });
        }
    }
}
