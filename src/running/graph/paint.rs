//! Clipped terminal cells. Only changed rows are sent to the terminal.
use super::scene::{COL, Graph, Layout, WIDTH};
use super::theme::*;
use unicode_segmentation::UnicodeSegmentation;
use unicode_width::UnicodeWidthStr;

#[derive(Clone, Default)]
struct Cell {
    text: String,
    color: u8,
    background: u8,
    light: (u8, u8),
    mask: u8,
    continuation: bool,
}
#[derive(Clone)]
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
    pub(super) fn wire(&mut self, a: (i32, i32), b: (i32, i32), color: u8) {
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
                if c.color == 0 || color != WIRE {
                    c.color = color
                }
            }
        }
    }
    pub fn shade(&mut self, x: i32, y: i32, w: i32, h: i32, background: u8) {
        self.surface((x, y, w, h), background, (0, 0));
    }
    pub fn surface(&mut self, (x, y, w, h): (i32, i32, i32, i32), background: u8, light: (u8, u8)) {
        for row in y.max(0)..(y + h).min(self.h) {
            for col in x.max(0)..(x + w).min(self.w) {
                self.rows[row as usize][col as usize].background = background;
                self.rows[row as usize][col as usize].light = light;
            }
        }
    }
    pub fn lines(&self, theme: Option<&Theme>) -> Vec<String> {
        self.rows
            .iter()
            .enumerate()
            .map(|(y, row)| {
                let mut line = String::new();
                let (mut last, mut bg) = (None, None);
                for (x, c) in row.iter().enumerate() {
                    if c.continuation {
                        continue;
                    }
                    let empty = c.text.is_empty() && c.mask == 0;
                    let mark = theme.and_then(|t| t.mark).filter(|_| {
                        empty
                            && c.background == CANVAS
                            && x % 8 == 4
                            && y % 4 == 2
                            && row[x - 1..(x + 2).min(row.len())]
                                .iter()
                                .all(|n| n.text.is_empty() && n.mask == 0 && !n.continuation)
                    });
                    if let Some(t) = theme {
                        let surface = (c.background, c.light);
                        if bg != Some(surface) {
                            line.push_str(&t.surface(c.background, c.light));
                            bg = Some(surface);
                        }
                        let fg = if mark.is_some() { DOT } else { c.color };
                        if (!empty || mark.is_some()) && last != Some(fg) {
                            line.push_str(&t.fg[fg as usize]);
                            last = Some(fg)
                        }
                    }
                    if !empty {
                        if c.text.is_empty() {
                            line.push(
                                [' ', '─', '─', '─', '│', '╯', '╰', '┴', '│', '╮', '╭', '┬', '│', '┤', '├', '┼']
                                    [c.mask as usize],
                            );
                        } else {
                            line.push_str(&c.text)
                        }
                    } else {
                        line.push(mark.unwrap_or(' '))
                    }
                }
                if theme.is_none() {
                    line.truncate(line.trim_end().len());
                } else {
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
        if let Some(i) = focus {
            let (cx, cy) = l.pos[&i];
            let (x, y) = (origin.0 + cx, origin.1 + cy);
            for dy in -4..l.card_h + 4 {
                for dx in -9..l.card_w + 9 {
                    let a = (dx - dx.clamp(0, l.card_w - 1)).abs();
                    let b = (dy - dy.clamp(0, l.card_h - 1)).abs() * 2;
                    let strength = (10 - a.max(b) - a.min(b) / 2).max(0) as u8;
                    if strength > 0 {
                        self.surface((x + dx, y + dy, 1, 1), CANVAS, (g.nodes[i].color, strength));
                    }
                }
            }
        }
        if !l.manual.is_empty() {
            self.route_placed(g, l, origin, focus, active);
        }
        if l.vertical {
            return self.draw_down(g, l, origin, focus, status, active);
        }
        let pos = |i| {
            let (x, y) = l.pos[&i];
            (x + origin.0, y + origin.1)
        };
        let mut lane = l.h - 2 + origin.1;
        for &(a, b, k) in &l.edges {
            if l.manual.contains(&a) || l.manual.contains(&b) {
                continue;
            }
            let edge = &g.links[k];
            let (x, y) = pos(a);
            let (u, v) = pos(b);
            let tint = if active.get(k) == Some(&true) {
                OK
            } else if focus == Some(a) || focus == Some(b) {
                g.nodes[a].color
            } else {
                WIRE
            };
            let left = x + WIDTH;
            let right = u - 1;
            // Keep opposite diagonals in separate tracks in the same gutter.
            let mid = left + if y < v { 2 } else { 3 };
            let mut points = vec![(left, y + 1), (mid, y + 1)];
            if u - x != COL {
                let turn = right - 2;
                points.extend([(mid, lane), (turn, lane), (turn, v + 1)]);
                let room = (mid - turn).abs() - 1;
                if !edge.label.is_empty() && room > 0 {
                    self.caption(mid.min(turn) + 1, lane - 1, room, &edge.label, tint)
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
            if !edge.label.is_empty() && x + COL == u {
                self.caption(right - 6, v, 7, &edge.label, tint)
            }
        }
        self.cards(g, l, origin, focus, status);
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
