mod paint;
mod scene;
mod screen;
mod session;
mod ui;
pub use screen::restore;
pub use session::drive;

use paint::Grid;
pub use scene::Graph;
use scene::Layout;
use std::io::{self, IsTerminal, Write};

pub fn view(d: &braki::Diagram, plain: bool) -> io::Result<()> {
    let g = Graph::new(d);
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
    if l.w.saturating_mul(l.h) > 1_000_000 {
        return Err(io::Error::other("diagram too large for a plain snapshot"));
    }
    let mut grid = Grid::new(l.w, l.h);
    grid.draw(&g, &l, (0, 0), None, &[], &[]);
    let mut out = io::stdout().lock();
    match snapshot(&mut out, &g, &l, grid) {
        Err(e) if e.kind() == io::ErrorKind::BrokenPipe => Ok(()),
        result => result,
    }
}

fn snapshot(out: &mut impl Write, g: &Graph, l: &Layout, grid: Grid) -> io::Result<()> {
    writeln!(out, "[braki]  {}", g.title)?;
    for line in grid.lines(false) {
        writeln!(out, "{line}")?
    }
    // Shared terminal cells cannot distinguish a crossing from a junction.
    // Keep simple chains compact and spell out every ambiguous connection.
    let mut sources = std::collections::HashSet::new();
    let mut targets = std::collections::HashSet::new();
    if l.edges.iter().any(|&(a, b, k)| {
        !sources.insert(a)
            || !targets.insert(b)
            || l.pos[&b].0 <= l.pos[&a].0
            || l.pos[&a].1 != l.pos[&b].1
            || !g.links[k].label.is_empty()
    }) {
        writeln!(out, "Connections")?;
        for &(a, b, k) in &l.edges {
            let edge = &g.links[k];
            let arrow = match (edge.back, edge.forward) {
                (true, true) => "↔",
                (true, false) => "←",
                (false, true) => "→",
                _ => "─",
            };
            write!(out, "  {} {arrow} {}", g.nodes[a].title, g.nodes[b].title)?;
            if !edge.label.is_empty() {
                write!(out, "  [{}]", edge.label)?;
            }
            writeln!(out)?;
        }
    }
    Ok(())
}
