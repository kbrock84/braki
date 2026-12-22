use super::*;
use unicode_segmentation::UnicodeSegmentation;
use unicode_width::UnicodeWidthStr;

fn vertical(text: &str, at: usize, down: bool) -> usize {
    let start = text[..at].rfind('\n').map_or(0, |i| i + 1);
    let col = text[start..at].graphemes(true).count();
    let other = if down {
        let Some(n) = text[at..].find('\n') else { return at };
        at + n + 1
    } else {
        if start == 0 {
            return at;
        }
        text[..start - 1].rfind('\n').map_or(0, |i| i + 1)
    };
    let line = text[other..].split(['\r', '\n']).next().unwrap();
    other + line.grapheme_indices(true).nth(col).map_or(line.len(), |(i, _)| i)
}

fn field(grid: &mut Grid, y: i32, text: &str, at: usize) {
    let left = clean(&text[..at]);
    let available = (grid.w - 5).max(1) as usize;
    let mut offset = 0;
    let mut visible = left.width();
    for g in left.graphemes(true) {
        if visible < available {
            break;
        }
        offset += g.len();
        visible -= g.width();
    }
    grid.shade(0, y, grid.w, 1, FOCUS);
    grid.put(2, y, grid.w - 2, &left[offset..], INK);
    let x = 2 + visible as i32;
    grid.put(x, y, 1, "▏", ACCENT);
    grid.put(x + 1, y, grid.w - x - 1, &clean(&text[at..]), INK)
}

// A single line prompt floats over the graph. Source mode uses the whole
// window. Escape always discards the working buffer, never the on-disk file.
pub(super) fn input(
    screen: &mut Terminal,
    base: Option<&Grid>,
    title: &str,
    mut text: String,
    mut at: usize,
) -> io::Result<Option<String>> {
    let multi = base.is_none();
    let eol = if text.contains("\r\n") { "\r\n" } else { "\n" };
    loop {
        let (w, h) = dimensions()?;
        let mut grid = base.filter(|g| g.w == w && g.h == h).cloned().unwrap_or_else(|| Grid::new(w, h));
        let head = if multi { 0 } else { h - 3 };
        for y in head..h {
            grid.put(0, y, w, &" ".repeat(w as usize), INK)
        }
        grid.shade(0, head, w, 1, PANEL);
        grid.put(1, head, w - 2, title, ACCENT);
        if multi {
            let line = text[..at].matches('\n').count();
            let col = text[..at].rfind('\n').map_or(at, |i| at - i - 1);
            let start = line.saturating_sub((h / 2 - 2).max(0) as usize);
            for (row, s) in text.split('\n').skip(start).take((h - 2).max(0) as usize).enumerate() {
                let y = row as i32 + 1;
                let s = s.strip_suffix('\r').unwrap_or(s);
                if start + row == line {
                    field(&mut grid, y, s, col.min(s.len()))
                } else {
                    grid.put(2, y, w - 3, &clean(s), if s.trim_start().starts_with("//") { DIM } else { INK })
                }
            }
        } else {
            field(&mut grid, h - 2, &text, at)
        }
        grid.shade(0, h - 1, w, 1, PANEL);
        grid.put(
            1,
            h - 1,
            w - 1,
            if multi { "Ctrl+G Apply   Esc Cancel   Arrows Move   Home / End" } else { "Enter Apply   Esc Cancel" },
            ACCENT,
        );
        screen.paint(&mut grid)?;
        let event = next()?;
        if let Event::Paste(paste) = event {
            let p = paste.replace("\r\n", "\n").replace('\r', "\n").replace('\n', if multi { eol } else { " " });
            if text.len() + p.len() <= 512 * 1024 {
                text.insert_str(at, &p);
                at += p.len()
            }
            continue;
        }
        let Event::Key(k) = event else { continue };
        if k.modifiers.contains(KeyModifiers::CONTROL) {
            match k.code {
                Char('g') => return Ok(Some(text)),
                Char('c') => return Ok(None),
                Home => at = 0,
                End => at = text.len(),
                _ => {}
            }
            continue;
        }
        let prev = || text[..at].grapheme_indices(true).next_back().map_or(0, |(i, _)| i);
        let after = || at + text[at..].graphemes(true).next().map_or(0, str::len);
        match k.code {
            Esc => return Ok(None),
            Enter if !multi => return Ok(Some(text)),
            Enter => {
                text.insert_str(at, eol);
                at += eol.len()
            }
            Char(c) if !c.is_control() => {
                text.insert(at, c);
                at += c.len_utf8()
            }
            Left => at = prev(),
            Right => at = after(),
            Home => at = text[..at].rfind('\n').map_or(0, |i| i + 1),
            End => at += text[at..].split(['\r', '\n']).next().unwrap().len(),
            Up | Down => at = vertical(&text, at, k.code == Down),
            Backspace => {
                let p = prev();
                text.drain(p..at);
                at = p
            }
            Delete => {
                text.drain(at..after());
            }
            Tab => {
                text.insert_str(at, "  ");
                at += 2
            }
            _ => {}
        }
    }
}
