mod movement;
mod studio;
use super::expand::Direction;
use super::screen::Terminal;
use super::theme::{ACCENT, DIM, FOCUS, INK, PANEL};
use super::{Graph, Grid, Layout};
use crossterm::{
    event::{self, Event, KeyCode::*, KeyEventKind, KeyModifiers, MouseButton, MouseEventKind},
    terminal,
};
pub(super) use movement::{Drag, Move};
use std::collections::HashSet;
use std::io;
use unicode_segmentation::UnicodeSegmentation;
use unicode_width::UnicodeWidthStr;

pub struct Explorer {
    pub graph: Graph,
    scope: Option<usize>,
    layout: Layout,
    pub selected: usize,
    offset: (i32, i32),
    viewport: (i32, i32),
    pub details: bool,
    pub scroll: usize,
    pub(super) search: Option<String>,
    pub status: Vec<String>,
    pub active: Vec<bool>,
    pub output: Vec<String>,
    jumps: Vec<(std::ops::Range<i32>, usize)>,
    hide_panel: bool,
    expanded: HashSet<usize>,
    direction: Direction,
}
impl Explorer {
    pub fn new(graph: Graph, layout: Layout) -> Self {
        let n = graph.nodes.len();
        Self {
            selected: layout.cards[0],
            scope: None,
            layout,
            offset: (0, 0),
            viewport: (0, 0),
            details: false,
            scroll: 0,
            search: None,
            status: vec![String::new(); n],
            output: vec![String::new(); n],
            active: vec![false; graph.links.len()],
            jumps: vec![],
            hide_panel: false,
            expanded: HashSet::new(),
            direction: Direction::Auto,
            graph,
        }
    }
    pub fn select(&mut self, i: usize) {
        let parent = self.graph.nodes[i].parent;
        if self.scope != parent && !parent.is_some_and(|p| self.layout.frames.contains_key(&p)) {
            self.scope = parent;
            self.expanded.clear();
            self.reflow();
        }
        self.selected = i;
        self.scroll = 0;
    }
    pub(super) fn restore_view(&mut self, old: Self) {
        self.hide_panel = old.hide_panel;
        self.viewport = old.viewport;
        let locate = |i: usize| self.graph.nodes.iter().position(|n| n.group && n.id == old.graph.nodes[i].id);
        self.scope = old.scope.and_then(locate);
        self.expanded =
            old.expanded.into_iter().filter_map(locate).filter(|&i| self.graph.nodes[i].parent == self.scope).collect();
        self.reflow();
    }
    fn reflow(&mut self) {
        self.layout = Layout::arrange(&self.graph, self.scope, self.viewport, self.direction, &self.expanded);
        if self.expanded.is_empty() && self.direction == Direction::Auto {
            self.layout.place(&self.graph);
        }
    }
    fn expand(&mut self, all: bool) {
        let parent = self.graph.nodes[self.selected].parent.filter(|id| self.expanded.contains(id));
        let id = parent.unwrap_or(self.selected);
        if all && self.expanded.is_empty() {
            self.expanded.extend(self.layout.cards.iter().copied().filter(|&i| self.graph.nodes[i].group));
        } else if all || self.expanded.contains(&id) {
            self.selected = id;
            if all {
                self.expanded.clear()
            } else {
                self.expanded.remove(&id);
            }
        } else if self.graph.nodes[id].group {
            self.expanded.insert(id);
        } else {
            return;
        }
        self.reflow();
    }
    fn open(&mut self) {
        if let Some(i) = self.graph.nodes.iter().position(|n| n.parent == Some(self.selected)) {
            self.scope = Some(self.selected);
            self.expanded.clear();
            self.reflow();
            self.select(i);
        } else {
            self.details = !self.details;
            self.scroll = 0;
        }
    }
    fn step(&mut self, dx: i32, dy: i32) {
        let l = &self.layout;
        let (x, y) = l.pos[&self.selected];
        let nearest = l
            .cards
            .iter()
            .filter_map(|i| {
                let (a, b) = l.pos[i];
                let distance = (a - x) * dx + (b - y) * dy;
                let cross = ((b - y) * dx - (a - x) * dy).abs();
                let score = if l.vertical {
                    (if dx == 0 { distance } else { cross }, cross + distance)
                } else {
                    (distance + cross * 2, 0)
                };
                (distance > 0).then_some((score, *i))
            })
            .min();
        if let Some((_, i)) = nearest {
            self.select(i)
        }
    }
    fn info(&self) -> String {
        let n = &self.graph.nodes[self.selected];
        let mut info = format!("{}   /   {}\n{}", n.title, n.kind, n.detail);
        for e in &self.graph.links {
            let parent = self.graph.nodes[self.selected].parent;
            let source = self.graph.child(e.from, parent) == Some(self.selected);
            let target = self.graph.child(e.to, parent) == Some(self.selected);
            if source == target {
                continue;
            }
            let other = if source { e.to } else { e.from };
            let arrow = if source { "→" } else { "←" };
            info.push_str(&format!("\n{arrow} {}  {}", self.graph.nodes[other].title, e.label));
        }
        if !self.output[self.selected].is_empty() {
            info.push_str("\n\n");
            info.push_str(&self.output[self.selected]);
        }
        info
    }
    pub fn draw(&mut self, w: i32, h: i32, mode: &str, mouse: bool) -> Grid {
        let compact = h < 19 && (mode.contains("VIEW") || mode.contains("EDIT"));
        let top = if compact { 1 } else { 2 };
        let footer = if compact { 2 } else { 4 };
        let height = (h - top - footer).max(1);
        let can_dock = w >= 118 && h >= 21;
        let width = if can_dock && !self.hide_panel { w - (w / 4).clamp(31, 42) } else { w };
        if self.viewport != (width, height) {
            self.viewport = (width, height);
            self.reflow();
        }
        let l = &self.layout;
        let (cx, cy) = l.pos[&self.selected];
        let (cw, ch) = l.size(self.selected);
        let mut grid = Grid::new(w, h);
        let center = |size: i32, window: i32, c: i32| {
            if size <= window { (window - size) / 2 } else { (window / 2 - c).clamp(window - size, 0) }
        };
        self.offset = (center(l.w, width, cx + cw / 2), center(l.h, height, cy + ch.min(height) / 2) + top);
        if !l.manual.is_empty() {
            self.offset.0 = self.offset.0.clamp(-cx, (width - cx - cw).max(-cx));
            self.offset.1 = self.offset.1.clamp(top - cy, (top + height - cy - ch).max(top - cy));
        }
        grid.draw(&self.graph, l, self.offset, Some(self.selected), &self.status, &self.active);
        let mut path = vec![];
        let mut next = self.scope;
        while let Some(i) = next {
            path.push(self.graph.nodes[i].title.clone());
            next = self.graph.nodes[i].parent
        }
        path.push(self.graph.title.clone());
        path.reverse();
        let blank = " ".repeat(w as usize);
        for y in (0..top).chain(h - footer..h) {
            grid.put(0, y, w, &blank, INK)
        }
        grid.shade(0, 0, w, 1, PANEL);
        grid.shade(0, 0, 9, 1, FOCUS);
        grid.shade(0, h - footer, w, footer, super::theme::CANVAS);
        grid.shade(0, h - footer.min(3), w, footer.min(3), PANEL);
        grid.put(1, 0, 9, "[braki]", ACCENT);
        grid.put(2, 0, 5, "braki", INK);
        let stats = format!(
            "{}   {} nodes   {} links",
            if l.vertical { "↓ Down" } else { "→ Right" },
            l.cards.len(),
            l.edges.len()
        );
        let reserve = if w >= 80 { stats.len() as i32 + 4 } else { 0 };
        if reserve > 0 {
            grid.put(w - reserve - 14, 0, reserve, &stats, DIM)
        }
        while path.len() > 1 && path.join(" › ").width() as i32 > w - 25 - reserve {
            path.remove(0);
        }
        grid.put(11, 0, w - 26 - reserve, &path.join(" › "), INK);
        grid.shade(w - 16, 0, 16, 1, FOCUS);
        grid.put(w - 14, 0, 14, mode, ACCENT);
        if !compact {
            grid.put(0, 1, w, &"─".repeat(w as usize), super::theme::DOT);
        }
        let n = &self.graph.nodes[self.selected];
        let ordinal = l.cards.iter().position(|&i| i == self.selected).unwrap() + 1;
        let count = format!("{ordinal:02} / {:02}", l.cards.len());
        let row = if compact { h - 2 } else { h - 3 };
        grid.put(1, row, w - 12, &format!("{}   /   {}    {}", n.title, n.kind, self.status[self.selected]), n.color);
        grid.put(w - count.len() as i32 - 2, row, count.len() as i32, &count, DIM);
        if !compact {
            let links = l
                .edges
                .iter()
                .filter(|(a, _, _)| *a == self.selected)
                .map(|(_, b, k)| {
                    let label = &self.graph.links[*k].label;
                    let name = &self.graph.nodes[*b].title;
                    if label.is_empty() { name.clone() } else { format!("{label} → {name}") }
                })
                .collect::<Vec<_>>()
                .join("   ·   ");
            let summary =
                self.output[self.selected].lines().last().or_else(|| n.detail.lines().next()).unwrap_or(&links);
            grid.put(1, h - 2, w - 2, summary, DIM);
        }
        self.inspector(&mut grid, h - footer);
        grid.shortcuts(mouse, can_dock);
        if self.details {
            panel(&mut grid, &self.info(), &mut self.scroll, "↑↓ scroll    Esc close")
        }
        if let Some(q) = &self.search {
            grid.put(0, h - 1, w, &blank, INK);
            grid.put(1, h - 1, w - 2, &format!("Find  /  {q}▏"), ACCENT);
        }
        grid
    }
    fn find(&mut self, again: bool) {
        let Some(q) = &self.search else { return };
        if q.is_empty() {
            return;
        }
        let q = q.to_lowercase();
        let count = self.graph.nodes.len();
        let start = if again { self.selected + 1 } else { 0 };
        if let Some(i) =
            (start..start + count).map(|i| i % count).find(|i| self.graph.nodes[*i].title.to_lowercase().contains(&q))
        {
            self.select(i)
        }
    }
    pub fn event(&mut self, event: Event, screen: &mut Terminal) -> io::Result<bool> {
        if self.search.is_none() && screen.preview(&event) {
            return Ok(false);
        }
        if let Event::Mouse(m) = event {
            match m.kind {
                MouseEventKind::Down(MouseButton::Left) => {
                    let (x, y) = (i32::from(m.column) - self.offset.0, i32::from(m.row) - self.offset.1);
                    if self.details {
                        self.details = false
                    } else if i32::from(m.column) >= self.viewport.0 {
                        let row = i32::from(m.row);
                        if let Some(&(_, i)) = self.jumps.iter().find(|(rows, _)| rows.contains(&row)) {
                            self.select(i)
                        } else if row == 3 {
                            self.hide_panel = true;
                        }
                    } else if let Some((&i, _)) = self.layout.pos.iter().find(|(i, p)| {
                        let (w, h) = self.layout.size(**i);
                        (0..w).contains(&(x - p.0))
                            && (0..if self.layout.frames.contains_key(i) { 1 } else { h }).contains(&(y - p.1))
                    }) {
                        if self.layout.frames.contains_key(&i)
                            || self.graph.nodes[i].group && x - self.layout.pos[&i].0 >= self.layout.card_w - 3
                        {
                            self.select(i);
                            self.expand(false)
                        } else if i == self.selected {
                            self.open()
                        } else {
                            self.select(i)
                        }
                    }
                }
                MouseEventKind::Down(MouseButton::Right) => self.back(),
                MouseEventKind::ScrollDown if self.details => self.scroll += 3,
                MouseEventKind::ScrollUp if self.details => self.scroll = self.scroll.saturating_sub(3),
                MouseEventKind::ScrollUp => self.cycle(-1),
                MouseEventKind::ScrollDown => self.cycle(1),
                _ => {}
            }
        }
        let Event::Key(k) = event else { return Ok(false) };
        if k.kind == KeyEventKind::Release {
            return Ok(false);
        }
        if k.code == Char('c') && k.modifiers.contains(KeyModifiers::CONTROL) {
            return Ok(true);
        }
        if let Some(q) = &mut self.search {
            match k.code {
                Enter | Esc => self.search = None,
                Tab => self.find(true),
                Char(c) if !c.is_control() => {
                    q.push(c);
                    self.find(false)
                }
                Backspace => {
                    q.pop();
                    self.find(false)
                }
                _ => {}
            }
            return Ok(false);
        }
        match k.code {
            Char('q') => return Ok(true),
            Char('x') => self.expand(false),
            Char('X') => self.expand(true),
            Char('L') => {
                self.direction = self.direction.cycle();
                self.reflow()
            }
            Char('p') => self.hide_panel = !self.hide_panel,
            Char(d @ '1'..='9') if !self.details => {
                if let Some(&(_, id)) = self.jumps.get(d as usize - '1' as usize) {
                    self.select(id)
                }
            }
            Char('m') => screen.toggle_mouse()?,
            Char('/') => {
                self.details = false;
                self.search = Some(String::new())
            }
            Char('i') => {
                self.scroll = 0;
                self.details = !self.details
            }
            Esc | Backspace => self.back(),
            Up | Char('k') if self.details => self.scroll = self.scroll.saturating_sub(1),
            Down | Char('j') if self.details => self.scroll += 1,
            PageUp => self.scroll = self.scroll.saturating_sub(8),
            PageDown => self.scroll += 8,
            Left | Char('h') => self.step(-1, 0),
            Right | Char('l') => self.step(1, 0),
            Up | Char('k') => self.step(0, -1),
            Down | Char('j') => self.step(0, 1),
            Enter | Char(' ') => self.open(),
            Tab => self.cycle(1),
            BackTab => self.cycle(-1),
            _ => {}
        }
        Ok(false)
    }
    fn back(&mut self) {
        if self.details {
            self.details = false
        } else if !self.expanded.is_empty() {
            self.expand(true)
        } else if let Some(i) = self.scope {
            self.select(i)
        }
    }
    fn cycle(&mut self, delta: i32) {
        let cards = &self.layout.cards;
        let index = cards.iter().position(|i| *i == self.selected).unwrap() as i32;
        self.select(cards[(index + delta).rem_euclid(cards.len() as i32) as usize])
    }
}

pub fn panel(grid: &mut Grid, text: &str, scroll: &mut usize, hint: &str) {
    let (w, h) = (grid.w, grid.h);
    let width = (w - 6).max(1) as usize;
    let mut rows = Vec::new();
    for line in text.lines() {
        let mut len = 0;
        let mut start = 0;
        for (i, c) in line.grapheme_indices(true) {
            if len + c.width() > width {
                rows.push(&line[start..i]);
                start = i;
                len = 0
            }
            len += c.width();
        }
        rows.push(&line[start..])
    }
    let height = (h - 5).max(1) as usize;
    *scroll = (*scroll).min(rows.len().saturating_sub(height));
    let start = (h - 4 - rows.len() as i32).max(2);
    if start > 2 {
        grid.put(0, start - 1, w, &"─".repeat(w as usize), DIM)
    }
    for y in start..h {
        grid.put(0, y, w, &" ".repeat(w as usize), INK);
        if y < h - 3
            && let Some(row) = rows.get(*scroll + (y - start) as usize)
        {
            grid.put(3, y, w - 5, row, INK)
        }
    }
    grid.put(2, h - 3, w - 4, &format!("{}–{} / {}", *scroll + 1, (*scroll + height).min(rows.len()), rows.len()), DIM);
    grid.put(2, h - 2, w - 3, hint, ACCENT);
}

pub fn dimensions() -> io::Result<(i32, i32)> {
    let (w, h) = terminal::size()?;
    Ok((i32::from(w.clamp(1, 600)), i32::from(h.clamp(1, 200))))
}

pub fn explore(g: Graph, l: Layout) -> io::Result<()> {
    let mut view = Explorer::new(g, l);
    let mut screen = Terminal::open()?;
    loop {
        let (w, h) = dimensions()?;
        screen.paint(&mut view.draw(w, h, "◇  VIEW", screen.mouse))?;
        let input = loop {
            let input = event::read()?;
            if !matches!(input, Event::Mouse(m) if m.kind==MouseEventKind::Moved) {
                break input;
            }
        };
        if view.event(input, &mut screen)? {
            return Ok(());
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn expand_in_place_keeps_external_edges_and_restores_focus() {
        let (d, _) = braki::diagram(include_str!("../../../examples/checkout.braki"), &Default::default());
        let graph = Graph::new(&d);
        let layout = Layout::new(&graph, None);
        let mut view = Explorer::new(graph, layout);
        view.draw(120, 36, "VIEW", true);
        let id = view.graph.nodes.iter().position(|n| n.group).unwrap();
        view.select(id);
        view.expand(false);
        assert_eq!(view.layout.cards.len(), 11);
        assert!(view.layout.edges.iter().any(|(_, b, _)| *b == id));
        let child = view.graph.nodes.iter().position(|n| n.parent == Some(id)).unwrap();
        view.select(child);
        assert_eq!(view.scope, None);
        assert!(view.draw(92, 26, "VIEW", true).lines(None).join("\n").contains("Orders API"));
        view.expand(true);
        assert_eq!(view.selected, id);
        assert_eq!(view.layout.cards.len(), 7);
    }

    #[test]
    fn inspector_uses_the_visible_endpoints_and_closes_on_resize() {
        let (d, _) = braki::diagram(include_str!("../../../examples/checkout.braki"), &Default::default());
        let graph = Graph::new(&d);
        let layout = Layout::new(&graph, None);
        let mut view = Explorer::new(graph, layout);
        view.select(view.graph.nodes.iter().position(|n| n.kind == "if").unwrap());
        view.draw(132, 32, "VIEW", true);
        assert_eq!(view.jumps.len(), 3);
        assert!(view.jumps.iter().any(|(rows, _)| rows.len() == 2));
        assert!(view.jumps.iter().any(|(_, i)| view.graph.nodes[*i].title == "Backend"));
        view.draw(80, 24, "VIEW", true);
        assert!(view.jumps.is_empty());
    }

    #[test]
    fn resizing_keeps_the_selected_card_and_moves_in_screen_order() {
        let (d, _) = braki::diagram(include_str!("../../../examples/checkout.braki"), &braki::Options::default());
        let graph = Graph::new(&d);
        let layout = Layout::new(&graph, None);
        let mut view = Explorer::new(graph, layout);
        view.draw(95, 24, "VIEW", true);
        view.step(0, 1);
        assert_eq!(view.graph.nodes[view.selected].title, "Web app");
        for (w, h) in [(60, 16), (140, 36), (95, 24)] {
            let rows = view.draw(w, h, "VIEW", true).lines(None);
            assert!(rows[2..h as usize - 4].iter().any(|line| line.contains("Web app")));
            assert!(rows.iter().all(|s| s.width() <= w as usize));
        }
    }

    #[test]
    fn find_and_enter_a_nested_group_then_return_to_the_parent() {
        let (d, errors) =
            braki::diagram(include_str!("../../../web/src/diagram/software-factory.braki"), &braki::Options::default());
        assert!(errors.is_empty());
        let graph = Graph::new(&d);
        let layout = Layout::new(&graph, None);
        let mut view = Explorer::new(graph, layout);
        view.search = Some("CI checks".into());
        view.find(false);
        let group = view.selected;
        view.search = Some(String::new());
        view.find(false);
        assert_eq!(view.selected, group);
        view.open();
        assert_eq!(view.scope, Some(group));
        assert_eq!(view.layout.cards.len(), 4);
        view.back();
        assert_eq!(view.selected, group);
        assert!(view.draw(80, 24, "VIEW", true).lines(None).iter().any(|l| l.contains("CI checks")));
    }
}
