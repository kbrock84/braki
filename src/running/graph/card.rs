//! Shared card anatomy for horizontal and vertical layouts.
use super::{Graph, Grid, Layout, paint::clip, scene::Node, theme::*};
use unicode_width::UnicodeWidthStr;

impl Node {
    pub(super) fn symbol(&self) -> &'static str {
        match self.kind.as_str() {
            "group" => "▤",
            "if" | "ask" | "approve" => "◇",
            "user" | "team" => "@",
            "run" | "api" => "›_",
            "claude" | "gpt" | "prompt" | "grok" => "✦",
            "input" => "⇥",
            "note" => "▧",
            "timer" | "wait" => "◷",
            "db" | "store" => "≡",
            "cloud" => "⇅",
            "err" => "×",
            "ok" | "end" => "✓",
            _ => "▣",
        }
    }
    pub(super) fn role(&self) -> &str {
        match self.kind.as_str() {
            "group" => "Sub-diagram",
            "if" => "Decision",
            "err" => "Error",
            "run" => "Script",
            "node" | "step" => "Step",
            "ask" => "Question",
            "db" => "Database",
            "user" => "User",
            "note" => "Note",
            "cloud" => "Cloud",
            _ => &self.kind,
        }
    }
}

impl Grid {
    pub(super) fn cards(&mut self, g: &Graph, l: &Layout, origin: (i32, i32), focus: Option<usize>, status: &[String]) {
        let (w, h) = (l.card_w, l.card_h);
        for &i in &l.cards {
            if l.frames.contains_key(&i) {
                continue;
            }
            let (a, b) = l.pos[&i];
            let (x, y) = (a + origin.0, b + origin.1);
            if x >= self.w || x + w <= 0 || y >= self.h || y + h <= 0 {
                continue;
            }
            let n = &g.nodes[i];
            let selected = focus == Some(i);
            let state = status.get(i).map(String::as_str).unwrap_or("");
            let (tint, icon) = match state {
                "running" => (WAIT, "●"),
                "done" => (OK, "✓"),
                "failed" => (ERROR, "×"),
                "" => (n.color, n.symbol()),
                _ => (n.color, "◌"),
            };
            let base = if selected { FOCUS } else { CARD };
            self.surface((x, y, w, h), base, (tint, if selected { 15 } else { 5 }));
            for row in y..y + h {
                self.put(x, row, w, &" ".repeat(w as usize), INK);
            }
            let title_row = y + if h >= 3 { 1 } else { 0 };
            let side = if selected { "┃" } else { "│" };
            if h >= 3 {
                let bar = if selected { "━" } else { "─" }.repeat((w - 2) as usize);
                let (tl, tr, bl, br) =
                    if selected { ("┏", "┓", "┗", "┛") } else { ("╭", "╮", "╰", "╯") };
                self.put(x, y, w, &format!("{tl}{bar}{tr}"), tint);
                self.put(x, y + h - 1, w, &format!("{bl}{bar}{br}"), tint);
            }
            let pad = i32::from(h >= 3);
            for row in y + pad..y + h - pad {
                self.put(x, row, 1, side, tint);
                self.put(x + w - 1, row, 1, side, tint);
            }
            let wide = w >= 16 && (n.title.width() as i32 <= w - 6 || n.group || !state.is_empty());
            let inset = if wide { 5 } else { 1 };
            let available = w - inset - 1;
            if wide {
                self.surface((x + 1, title_row, 3, 1), base, (tint, if selected { 36 } else { 19 }));
                self.put(x + 2, title_row, 2, icon, tint);
            }
            let mark = if n.group { " ▸" } else { "" };
            let label = clip(&n.title, (available - mark.width() as i32).max(0) as usize);
            let left = if wide { x + inset } else { x + (w - (label.width() + mark.width()) as i32) / 2 };
            self.put(left, title_row, available, &label, INK);
            self.put(x + w - 3, title_row, 2, mark, tint);
            if h == 2 || h == 4 {
                let sub = if !state.is_empty() {
                    state.to_string()
                } else if n.group {
                    format!("{} items", g.nodes.iter().filter(|m| m.parent == Some(i)).count())
                } else {
                    n.detail.lines().next().unwrap_or(n.role()).to_owned()
                };
                self.put(x + 2, title_row + 1, w - 4, &clip(&sub, (w - 4) as usize), tint);
            }
        }
    }

    pub(super) fn caption(&mut self, x: i32, y: i32, room: i32, text: &str, color: u8) {
        if room <= 0 || text.is_empty() {
            return;
        }
        let label = clip(text, room as usize);
        let width = label.width() as i32;
        self.surface((x - 1, y, width + 2, 1), PANEL, (color, 10));
        self.put(x, y, width, &label, color);
    }
}
