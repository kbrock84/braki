use super::*;
use crate::running::graph::paint::clip;

// A short, scrollable command list with the same hit targets for keys and mouse.
pub(super) fn pick(screen: &mut Terminal, base: &Grid, heading: &str, options: &[&str]) -> io::Result<Option<usize>> {
    if options.is_empty() {
        return Ok(None);
    }
    let mut selected = 0usize;
    loop {
        let (width, height) = dimensions()?;
        let mut grid = if (width, height) == (base.w, base.h) { base.clone() } else { Grid::new(width, height) };
        let w = width.min(46);
        let visible = (height - 5).max(1).min(options.len() as i32);
        let x = (width - w) / 2;
        let y = (height - visible - 4) / 2;
        let first = (selected as i32 - visible / 2).clamp(0, options.len() as i32 - visible) as usize;
        for line in y..y + visible + 4 {
            grid.shade(x, line, w, 1, PANEL);
            grid.put(x, line, w, &" ".repeat(w as usize), INK)
        }
        grid.put(x + 2, y, w - 4, heading, ACCENT);
        for (index, label) in options.iter().enumerate().skip(first).take(visible as usize) {
            let row = y + 2 + (index - first) as i32;
            if index == selected {
                grid.shade(x, row, w, 1, FOCUS);
                grid.put(x + 1, row, 1, "▸", ACCENT);
            }
            let text = clip(&clean(label), (w - 5).max(0) as usize);
            grid.put(x + 3, row, w - 5, &text, if index == selected { ACCENT } else { INK });
        }
        grid.put(x + 2, y + visible + 3, w - 4, "↑↓ Select   Enter Apply   Esc Cancel", DIM);
        screen.paint(&mut grid)?;
        let code = match next()? {
            Event::Key(k) if k.modifiers.contains(KeyModifiers::CONTROL) => Esc,
            Event::Key(k) => k.code,
            Event::Mouse(m) if m.kind == MouseEventKind::ScrollDown => Down,
            Event::Mouse(m) if m.kind == MouseEventKind::ScrollUp => Up,
            Event::Mouse(m) if m.kind == MouseEventKind::Down(event::MouseButton::Left) => {
                let row = m.row as i32 - y - 2;
                if !(0..visible).contains(&row) || !(x..x + w).contains(&(m.column as i32)) {
                    return Ok(None);
                }
                selected = first + row as usize;
                Enter
            }
            _ => continue,
        };
        match code {
            Esc | Char('q') => return Ok(None),
            Enter => return Ok(Some(selected)),
            Up | Char('k') => selected = (selected + options.len() - 1) % options.len(),
            Down | Char('j') | Tab => selected = (selected + 1) % options.len(),
            Home => selected = 0,
            End => selected = options.len() - 1,
            Char(c) => {
                if let Some(i) = options.iter().position(|value| value.starts_with(&format!("{c}  "))) {
                    return Ok(Some(i));
                }
            }
            _ => {}
        }
    }
}
