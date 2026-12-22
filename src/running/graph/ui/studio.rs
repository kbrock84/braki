//! The inspector is a projection of the same visible edges as the canvas.
use super::Explorer;
use crate::running::graph::{Grid, paint::clip, theme::*};
use unicode_width::UnicodeWidthStr;

impl Explorer {
    pub(super) fn inspector(&mut self, grid: &mut Grid, bottom: i32) {
        let x = self.viewport.0;
        let w = grid.w - x;
        self.jumps.clear();
        if w == 0 {
            return;
        }
        grid.shade(x, 2, w, bottom - 2, PANEL);
        for y in 2..bottom {
            grid.put(x, y, w, &" ".repeat(w as usize), INK);
            grid.put(x, y, 1, "│", DOT);
        }
        let n = &self.graph.nodes[self.selected];
        let room = w - 4;
        grid.put(x + 2, 3, room, "INSPECTOR", DIM);
        grid.put(x + w - 5, 3, 4, "p ×", DIM);
        grid.surface((x + 2, 5, 3, 1), PANEL, (n.color, 21));
        grid.put(x + 3, 5, 2, n.symbol(), n.color);
        grid.put(x + 6, 5, room - 4, &clip(&n.title, (room - 4) as usize), INK);
        grid.put(x + 6, 6, room - 4, &format!("{}  {}", n.role(), self.status[self.selected]), n.color);
        let mut y = 8;
        if let Some(detail) = self.output[self.selected].lines().last().or_else(|| n.detail.lines().next()) {
            grid.put(x + 2, y, room, &clip(detail, room as usize), DIM);
            y += 2;
        }
        let mut inside = Vec::new();
        if n.group {
            for (i, child) in self.graph.nodes.iter().enumerate() {
                if child.parent == Some(self.selected) {
                    inside.push((i, ""))
                }
            }
        }
        let (mut inputs, mut outputs, mut related) = (Vec::new(), Vec::new(), Vec::new());
        for &(a, b, k) in &self.layout.edges {
            if a != self.selected && b != self.selected {
                continue;
            }
            let e = &self.graph.links[k];
            let other = if a == self.selected { b } else { a };
            let row = (other, e.label.as_str());
            if !e.forward && !e.back {
                related.push(row)
            }
            if (e.forward && a == self.selected) || (e.back && b == self.selected) {
                outputs.push(row)
            }
            if (e.forward && b == self.selected) || (e.back && a == self.selected) {
                inputs.push(row)
            }
        }
        for (heading, items) in [("Inside", inside), ("Outgoing", outputs), ("Incoming", inputs), ("Related", related)]
        {
            if items.is_empty() {
                continue;
            }
            if y + 2 >= bottom - 1 {
                break;
            }
            grid.put(x + 2, y, room, &format!("{}  {}", heading.to_uppercase(), items.len()), DIM);
            y += 1;
            for (id, label) in items {
                if y >= bottom - 2 || self.jumps.len() == 9 {
                    break;
                }
                let other = &self.graph.nodes[id];
                let key = self.jumps.len() + 1;
                let start = y;
                grid.surface((x + 2, y, 3, 1), PANEL, (other.color, 15));
                grid.put(x + 3, y, 1, &key.to_string(), other.color);
                grid.put(x + 6, y, room - 4, &clip(&other.title, (room - 4) as usize), INK);
                y += 1;
                if !label.is_empty() && y < bottom - 2 {
                    grid.put(x + 6, y, room - 4, &clip(label, (room - 4) as usize), other.color);
                    y += 1
                }
                self.jumps.push((start..y, id));
            }
            y += 1;
        }
        let count = self.jumps.len();
        let hint = match count {
            0 => "i  Open details".to_string(),
            1 => "1  Jump to node".into(),
            _ => format!("1–{count}  Jump to node"),
        };
        grid.put(x + 2, bottom - 1, room, &hint, ACCENT);
    }
}

impl Grid {
    pub(super) fn shortcuts(&mut self, mouse: bool, show_panel: bool) {
        let mut x = 1;
        let w = self.w;
        let y = self.h - 1;
        let mut key = |k: &str, label: &str| {
            let size = k.width() as i32 + 2;
            if x + size + label.len() as i32 + 1 > w {
                return;
            }
            self.shade(x, y, size, 1, FOCUS);
            self.put(x + 1, y, size - 2, k, ACCENT);
            self.put(x + size + 1, y, w - x - size - 1, label, INK);
            x += size + label.len() as i32 + 3;
        };
        if w >= 53 {
            key("↔↕", "Move");
            key("Enter", "Open")
        }
        key("x", "Expand");
        key("L", "Layout");
        key("t", "Theme");
        key("/", "Find");
        key("q", "Quit");
        key("i", "Info");
        if show_panel {
            key("p", "Inspector")
        }
        key("Esc", "Back");
        key("m", if mouse { "Mouse on" } else { "Mouse off" });
    }
}
