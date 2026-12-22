//! Expand one visible layer. Keep external ports on the group and its internal
//! links inside the frame. All positions use the same canvas coordinate system.
use super::{Graph, Grid, Layout, paint::clip, theme::*};
use std::collections::{BTreeMap, HashSet};

#[derive(Clone, Copy, Default, PartialEq)]
pub(super) enum Direction {
    #[default]
    Auto,
    Down,
    Right,
}
impl Direction {
    pub fn cycle(self) -> Self {
        match self {
            Self::Auto => Self::Down,
            Self::Down => Self::Right,
            Self::Right => Self::Auto,
        }
    }
}

impl Layout {
    pub fn size(&self, i: usize) -> (i32, i32) {
        self.frames.get(&i).copied().unwrap_or((self.card_w, self.card_h))
    }
    pub(super) fn arrange(
        g: &Graph,
        scope: Option<usize>,
        (w, h): (i32, i32),
        direction: Direction,
        expanded: &HashSet<usize>,
    ) -> Self {
        let base = Self::new(g, scope);
        if expanded.is_empty() {
            return match direction {
                Direction::Auto => base.fit(g, w, h),
                Direction::Down => base.flow(g, w, h, true, None),
                Direction::Right => base,
            };
        }
        let mut outer = base.flow(g, w, h, true, None);
        let mut children = BTreeMap::new();
        let mut rows = BTreeMap::<usize, Vec<usize>>::new();
        for &i in &outer.cards {
            rows.entry(outer.ranks[&i]).or_default().push(i);
            if !expanded.contains(&i) {
                continue;
            }
            let inner = Self::new(g, Some(i));
            if inner.cards.is_empty() {
                continue;
            }
            children.insert(i, inner);
        }
        if children.is_empty() {
            return outer;
        }
        // Try smaller cards before asking the user to pan a tall expanded flow.
        let mut fitted = BTreeMap::new();
        loop {
            for (&i, inner) in &children {
                let child = inner.clone().flow(g, w, h, true, Some((outer.card_w, outer.card_h)));
                outer.frames.insert(i, (child.w + 2, child.h + 3));
                fitted.insert(i, child);
            }
            let height =
                rows.values().map(|row| row.iter().map(|&i| outer.size(i).1).max().unwrap() + 2).sum::<i32>() - 2;
            if height <= h || outer.card_h == 1 || direction == Direction::Down {
                break;
            }
            outer.card_h -= 1;
        }
        let row_width = |row: &Vec<usize>| row.iter().map(|&i| outer.size(i).0 + 4).sum::<i32>() - 4;
        let widths: Vec<_> = rows.values().map(row_width).collect();
        outer.w = widths.iter().max().copied().unwrap_or_default() + 6;
        let mut top = 0;
        for (row, width) in rows.values().zip(widths) {
            let height = row.iter().map(|&i| outer.size(i).1).max().unwrap();
            let mut x = (outer.w - width) / 2;
            for &i in row {
                let (width, child_height) = outer.size(i);
                outer.pos.insert(i, (x, top + height / 2 - child_height / 2));
                outer.bends.insert(i, top + height);
                x += width + 4;
            }
            top += height + 2;
        }
        outer.h = top - 2;
        for (group, inner) in fitted {
            let (x, y) = outer.pos[&group];
            for id in inner.cards {
                let (u, v) = inner.pos[&id];
                outer.pos.insert(id, (x + 1 + u, y + 2 + v));
                outer.ranks.insert(id, inner.ranks[&id]);
                outer.cards.push(id);
            }
            outer.edges.extend(inner.edges);
        }
        outer
    }
}

impl Grid {
    pub(super) fn frame(&mut self, (x, y): (i32, i32), (w, h): (i32, i32), name: &str, tint: u8, selected: bool) {
        if x >= self.w || x + w <= 0 || y >= self.h || y + h <= 0 {
            return;
        }
        let border = if selected { tint } else { WIRE };
        self.surface((x, y, w, h), CANVAS, (tint, 4));
        self.surface((x, y, w, 1), PANEL, (tint, if selected { 22 } else { 10 }));
        let span = (w - 2).min(self.w);
        let start = (x + 1).max(0);
        let end = (x + w - 1).min(self.w);
        self.put(start, y, end - start, &" ".repeat(span as usize), INK);
        self.put(x, y, 1, "┌", border);
        self.put(x + 1, y, w - 2, &format!(" ▾  {}", clip(name, (w - 7) as usize)), tint);
        self.put(x + w - 1, y, 1, "┐", border);
        for line in (y + 1).max(0)..(y + h - 1).min(self.h) {
            self.put(x, line, 1, "│", border);
            self.put(x + w - 1, line, 1, "│", border);
        }
        self.put(x, y + h - 1, 1, "└", border);
        self.put(start, y + h - 1, end - start, &"─".repeat(span as usize), border);
        self.put(x + w - 1, y + h - 1, 1, "┘", border);
    }
}
