use super::*;
use crate::running::graph::position::{self, X, Y};

#[derive(Default)]
pub(in crate::running::graph) struct Drag {
    start: Option<(usize, i32, i32)>,
    origin: (i32, i32),
}

pub(in crate::running::graph) enum Move {
    Ignore,
    Preview,
    Apply(String),
    Notice(&'static str),
}

impl Explorer {
    pub(in crate::running::graph) fn reset_positions(&self, source: &str) -> String {
        let ids = self
            .graph
            .nodes
            .iter()
            .filter(|n| n.parent == self.scope && n.kind != "note")
            .map(|n| n.id.as_str())
            .collect::<Vec<_>>();
        position::update(source, &ids, None)
    }

    pub(in crate::running::graph) fn movement(&mut self, ev: &Event, drag: &mut Drag, source: &str) -> Move {
        let l = &self.layout;
        let (id, dx, dy, preview) =
            match ev {
                Event::Key(k) if k.modifiers.contains(KeyModifiers::SHIFT) => {
                    let (dx, dy) = match k.code {
                        Left => (-1, 0),
                        Right => (1, 0),
                        Up => (0, -1),
                        Down => (0, 1),
                        _ => return Move::Ignore,
                    };
                    (self.selected, dx, dy, false)
                }
                Event::Mouse(m) => {
                    let (x, y) = (m.column as i32, m.row as i32);
                    match m.kind {
                        MouseEventKind::Down(MouseButton::Left) => {
                            drag.start = None;
                            if x >= self.viewport.0 || !self.expanded.is_empty() {
                                return Move::Ignore;
                            }
                            let (u, v) = (x - self.offset.0, y - self.offset.1);
                            let Some((&i, &(a, _))) = l.pos.iter().find(|(_, p)| {
                                (0..l.card_w).contains(&(u - p.0)) && (0..l.card_h).contains(&(v - p.1))
                            }) else {
                                return Move::Ignore;
                            };
                            if self.graph.nodes[i].group && u - a >= l.card_w - 3 {
                                return Move::Ignore;
                            }
                            drag.start = Some((i, x, y));
                            drag.origin = l.pos[&i];
                            return Move::Preview;
                        }
                        MouseEventKind::Drag(MouseButton::Left) | MouseEventKind::Up(MouseButton::Left) => {
                            let Some((i, a, b)) = drag.start else { return Move::Ignore };
                            let preview = matches!(m.kind, MouseEventKind::Drag(_));
                            if !preview {
                                drag.start = None;
                                self.reflow();
                                if (a, b) == (x, y) {
                                    if self.selected == i {
                                        self.open()
                                    } else {
                                        self.select(i)
                                    }
                                    return Move::Preview;
                                }
                            }
                            (i, x - a, y - b, preview)
                        }
                        _ => return Move::Ignore,
                    }
                }
                _ => {
                    if drag.start.take().is_some() {
                        self.reflow()
                    }
                    return Move::Ignore;
                }
            };
        if !self.expanded.is_empty() {
            return Move::Notice("Collapse frames or open the group before moving a block");
        }
        let n = &self.graph.nodes[id];
        if n.id.starts_with('#') && n.kind != "note" {
            return Move::Notice("Give this block a name in Source before moving it");
        }
        let name = n.id.clone();
        self.selected = id;
        let l = &mut self.layout;
        let (a, b) = l.anchor();
        let (x, y) = if preview { drag.origin } else { l.pos[&id] };
        let next = (x + dx, y + dy);
        if preview {
            l.manual.insert(id);
            l.pos.insert(id, next);
            return Move::Preview;
        }
        let point = ((next.0 - a) * X, (next.1 - b) * Y);
        Move::Apply(position::update(source, &[&name], Some(point)))
    }
}
