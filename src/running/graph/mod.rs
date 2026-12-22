mod card;
mod down;
pub mod edit;
mod expand;
mod paint;
mod position;
mod scene;
mod screen;
mod session;
pub mod theme;
mod ui;
pub use screen::restore;
pub use session::drive;

use paint::Grid;
pub use scene::Graph;
use scene::Layout;
use std::io::{self, IsTerminal, Write};

pub fn view(d: &braki::Diagram, source: &str, plain: bool) -> io::Result<()> {
    let g = Graph::new(d).with_positions(source);
    let l = Layout::new(&g, None);
    if l.cards.is_empty() {
        return Err(io::Error::other("this diagram is empty"));
    }
    if !plain && io::stdin().is_terminal() && io::stdout().is_terminal() {
        ctrlc::set_handler(|| {
            restore();
            std::process::exit(130);
        })
        .map_err(io::Error::other)?;
        return ui::explore(g, l);
    }
    let size = io::stdout().is_terminal().then(|| crossterm::terminal::size().unwrap_or((80, 24)));
    let (width, height) =
        size.map(|(w, h)| (i32::from(w).saturating_sub(1).max(1), i32::from(h) - 4)).unwrap_or((i32::MAX, i32::MAX));
    let l = l.fit(&g, width, height);
    if l.w.saturating_mul(l.h) > 1_000_000 {
        return Err(io::Error::other("diagram too large for a plain snapshot"));
    }
    let mut grid = Grid::new(l.w, l.h);
    grid.draw(&g, &l, (0, 0), None, &[], &[]);
    let mut out = io::stdout().lock();
    match snapshot(&mut out, &g, &l, grid, width) {
        Err(e) if e.kind() == io::ErrorKind::BrokenPipe => Ok(()),
        result => result,
    }
}

fn snapshot(out: &mut impl Write, g: &Graph, l: &Layout, grid: Grid, width: i32) -> io::Result<()> {
    let columns = width as usize;
    writeln!(out, "{}", paint::clip(&format!("[braki]  {}", g.title), columns))?;
    if l.w <= width {
        for line in grid.lines(None) {
            writeln!(out, "{line}")?
        }
    } else {
        // An entire fan-out may be wider than the console even at minimum size.
        for &i in &l.cards {
            wrapped(out, &format!("• {}", g.nodes[i].title), columns)?;
        }
    }
    // Shared terminal cells cannot distinguish a crossing from a junction.
    // Keep simple chains compact and spell out every ambiguous connection.
    let mut sources = std::collections::HashSet::new();
    let mut targets = std::collections::HashSet::new();
    if l.w > width
        || l.edges.iter().any(|&(a, b, k)| {
            let ((x, y), (u, v)) = (l.pos[&a], l.pos[&b]);
            let direct = if l.vertical { x == u && v > y } else { y == v && u > x };
            !direct || !sources.insert(a) || !targets.insert(b) || !g.links[k].label.is_empty()
        })
    {
        wrapped(out, "Connections", columns)?;
        for &(a, b, k) in &l.edges {
            let edge = &g.links[k];
            let arrow = match (edge.back, edge.forward) {
                (true, true) => "↔",
                (true, false) => "←",
                (false, true) => "→",
                _ => "─",
            };
            let mut line = format!("  {} {arrow} {}", g.nodes[a].title, g.nodes[b].title);
            if !edge.label.is_empty() {
                line.push_str(&format!("  [{}]", edge.label));
            }
            wrapped(out, &line, columns)?;
        }
    }
    Ok(())
}

fn wrapped(out: &mut impl Write, line: &str, width: usize) -> io::Result<()> {
    use unicode_segmentation::UnicodeSegmentation;
    use unicode_width::UnicodeWidthStr;
    let mut used = 0;
    for word in line.split_inclusive(' ') {
        if used > 0 && used + word.trim_end().width() > width {
            writeln!(out)?;
            used = 0;
        }
        for c in word.graphemes(true) {
            let n = c.width();
            if n > width {
                continue;
            }
            if used + n > width {
                if c == " " {
                    continue;
                }
                writeln!(out)?;
                used = 0;
            }
            write!(out, "{c}")?;
            used += n;
        }
    }
    writeln!(out)
}

#[cfg(test)]
mod responsive {
    use super::*;
    use unicode_width::UnicodeWidthStr;

    #[test]
    fn an_explicit_gray_edge_keeps_the_default_route_style() {
        let (d, _) = braki::diagram("a = [A]\n{a} > [B]\n{a} >(gray) [C]", &Default::default());
        assert_eq!(d.edges[0].look, d.edges[1].look);
    }

    #[test]
    fn only_inherited_colors_follow_the_terminal_palette() {
        let (d, _) = braki::diagram("if[Ready?] > [Next](red) > [Done](#00abcc)", &Default::default());
        let graph = Graph::new(&d);
        assert_eq!(graph.nodes[0].color, theme::WAIT);
        assert!(graph.nodes[1].color >= 16);
        assert!(graph.nodes[2].color >= 16);
        assert_ne!(graph.nodes[1].color, graph.nodes[2].color);
    }

    #[test]
    fn checkout_fits_a_split_terminal_and_keeps_the_retry_path() {
        let (d, _) = braki::diagram(include_str!("../../../examples/checkout.braki"), &braki::Options::default());
        let graph = Graph::new(&d);
        for width in [36, 60, 80, 95, 144] {
            let layout = Layout::new(&graph, None).fit(&graph, width, 18);
            let mut grid = Grid::new(layout.w, layout.h);
            grid.draw(&graph, &layout, (0, 0), None, &[], &[]);
            let mut bytes = Vec::new();
            snapshot(&mut bytes, &graph, &layout, grid, width).unwrap();
            let output = String::from_utf8(bytes).unwrap();
            assert!(output.lines().all(|line| line.width() <= width as usize));
            if width >= 80 {
                let diagram = output.split("Connections").next().unwrap();
                for label in ["yes place order", "try again", "Show what's wrong", "Retries 3 times"] {
                    assert!(diagram.contains(label), "{diagram}");
                }
                assert!(diagram.lines().any(|l| l.contains("Retries") && l.contains("Backend")));
            }
        }
    }
}
