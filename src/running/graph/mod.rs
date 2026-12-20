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
    writeln!(out, "[braki]  {}", g.title)?;
    for line in grid.lines(false) {
        writeln!(out, "{line}")?
    }
    Ok(())
}
