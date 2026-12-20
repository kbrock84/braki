//! Clipped terminal cells. Only changed rows are sent to the terminal.
use super::scene::{Graph, Layout};
use std::fmt::Write;
use unicode_segmentation::UnicodeSegmentation;
use unicode_width::UnicodeWidthStr;

pub const INK: u8 = 255;
pub const DIM: u8 = 245;
pub const ACCENT: u8 = 87;

#[derive(Clone, Default)]
struct Cell {
    text: String,
    color: u8,
    mask: u8,
    continuation: bool,
}
pub struct Grid {
    pub w: i32,
    pub h: i32,
    rows: Vec<Vec<Cell>>,
}

impl Grid {
    pub fn new(w: i32, h: i32) -> Self {
        Self { w, h, rows: vec![vec![Cell::default(); w as usize]; h as usize] }
    }
    pub fn put(&mut self, mut x: i32, y: i32, limit: i32, text: &str, color: u8) {
        let Some(row) = self.rows.get_mut(y as usize) else { return };
        let end = (x + limit).min(self.w);
        for s in text.graphemes(true) {
            let n = s.width() as i32;
            if n == 0 {
                continue;
            }
            if x + n > end {
                break;
            }
            if x >= 0 {
                let c = &mut row[x as usize];
                c.text.clear();
                c.text.push_str(s);
                c.color = color;
                c.continuation = false;
                for j in x + 1..x + n {
                    row[j as usize].continuation = true
                }
            }
            x += n;
        }
    }
    fn wire(&mut self, a: (i32, i32), b: (i32, i32), color: u8) {
        let ((x, y), (u, v)) = (a, b);
        if a == b {
            return;
        }
        for row in y.min(v).max(0)..=y.max(v).min(self.h - 1) {
            for col in x.min(u).max(0)..=x.max(u).min(self.w - 1) {
                let c = &mut self.rows[row as usize][col as usize];
                if col > x.min(u) {
                    c.mask |= 1
                }
                if col < x.max(u) {
                    c.mask |= 2
                }
                if row > y.min(v) {
                    c.mask |= 4
                }
                if row < y.max(v) {
                    c.mask |= 8
                }
                if c.color == 0 || color != DIM {
                    c.color = color
                }
            }
        }
    }
    pub fn lines(&self, color: bool) -> Vec<String> {
        self.rows
            .iter()
            .map(|row| {
                let mut line = String::new();
                let mut last = 0;
                for c in row {
                    if c.continuation {
                        continue;
                    }
                    if !c.text.is_empty() || c.mask != 0 {
                        if color && last != c.color {
                            let _ = write!(line, "\x1b[38;5;{}m", c.color);
                            last = c.color;
                        }
                        if c.text.is_empty() {
                            line.push(
                                [' ', '─', '─', '─', '│', '╯', '╰', '┴', '│', '╮', '╭', '┬', '│', '┤', '├', '┼']
                                    [c.mask as usize],
                            );
                        } else {
                            line.push_str(&c.text)
                        }
                    } else {
                        line.push(' ')
                    }
                }
                line.truncate(line.trim_end().len());
                if color && last != 0 {
                    line.push_str("\x1b[0m")
                }
                line
            })
            .collect()
    }

    pub fn draw(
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
        let mut lane = l.h - 2 + origin.1;
        for &(a, b, k) in &l.edges {
            let edge = &g.links[k];
            let (x, y) = pos(a);
            let (u, v) = pos(b);
            let tint = if active.get(k) == Some(&true) {
                84
            } else if focus == Some(a) || focus == Some(b) {
                g.nodes[a].color
            } else {
                DIM
            };
            let left = x + l.width;
            let right = u - 1;
            // Keep opposite diagonals in separate tracks in the same gutter.
            let mid = left + if y < v { 2 } else { 3 };
            let mut points = vec![(left, y + 1), (mid, y + 1)];
            if u - x != l.pitch {
                let turn = right - 2;
                points.extend([(mid, lane), (turn, lane), (turn, v + 1)]);
                let room = (mid - turn).abs() - 1;
                if !edge.label.is_empty() && room > 0 {
                    self.put(mid.min(turn) + 1, lane - 1, room, &clip(&edge.label, room as usize), tint)
                }
                lane -= 2;
            } else {
                points.push((mid, v + 1))
            }
            points.push((right, v + 1));
            for pair in points.windows(2) {
                self.wire(pair[0], pair[1], tint)
            }
            if edge.forward {
                self.put(right, v + 1, 1, "▶", tint)
            }
            if edge.back {
                self.put(left, y + 1, 1, "◀", tint)
            }
            if !edge.label.is_empty() && x + l.pitch == u {
                let room = l.pitch - l.width - 1;
                self.put(left + 1, v, room, &clip(&edge.label, room as usize), tint)
            }
        }
        for &i in &l.cards {
            let (x, y) = pos(i);
            if x >= self.w || x + l.width <= 0 || y >= self.h || y + 4 <= 0 {
                continue;
            }
            let n = &g.nodes[i];
            let selected = focus == Some(i);
            let state = status.get(i).map(String::as_str).unwrap_or("");
            let tint = match state {
                "running" => 221,
                "failed" => 210,
                "done" => 84,
                _ => n.color,
            };
            let (a, b, c, d, side, line) = if selected {
                ("╔", "╗", "╚", "╝", "║", "═")
            } else {
                ("╭", "╮", "╰", "╯", "│", "─")
            };
            let bar = line.repeat((l.width - 2) as usize);
            self.put(x, y, l.width, &format!("{a}{bar}{b}"), tint);
            self.put(x, y + 3, l.width, &format!("{c}{bar}{d}"), tint);
            for r in [1, 2] {
                self.put(x, y + r, 1, side, tint);
                self.put(x + l.width - 1, y + r, 1, side, tint)
            }
            let pad = if l.width < 19 { 1 } else { 2 };
            let room = l.width - pad * 2;
            self.put(x + pad, y + 1, room, &clip(&n.title, room as usize), INK);
            let sub = if !state.is_empty() {
                format!("● {state}")
            } else if n.group {
                format!("▸ {} items", g.nodes.iter().filter(|m| m.parent == Some(i)).count())
            } else {
                format!("· {}", n.kind)
            };
            self.put(x + pad, y + 2, room, &clip(&sub, room as usize), tint);
        }
    }
}

pub fn clip(s: &str, width: usize) -> String {
    if s.width() <= width {
        return s.to_string();
    }
    let mut len = 0;
    let mut out = String::new();
    for c in s.graphemes(true) {
        len += c.width();
        if len >= width {
            break;
        }
        out.push_str(c)
    }
    if width > 0 {
        out.push('…')
    }
    out
}
