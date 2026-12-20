//! Own the terminal for the lifetime of one session. A frame is flushed once.
use crossterm::{cursor, event, execute, queue, terminal};
use std::io::{self, Write};

pub struct Terminal {
    previous: Vec<String>,
    color: bool,
    pub mouse: bool,
}

impl Terminal {
    pub fn open() -> io::Result<Self> {
        terminal::enable_raw_mode()?;
        let screen = Self { previous: Vec::new(), color: std::env::var_os("NO_COLOR").is_none(), mouse: true };
        execute!(
            io::stdout(),
            terminal::EnterAlternateScreen,
            cursor::Hide,
            terminal::DisableLineWrap,
            event::EnableMouseCapture
        )?;
        Ok(screen)
    }
    pub fn toggle_mouse(&mut self) -> io::Result<()> {
        self.mouse = !self.mouse;
        if self.mouse {
            execute!(io::stdout(), event::EnableMouseCapture)
        } else {
            execute!(io::stdout(), event::DisableMouseCapture)
        }
    }
    pub fn paint(&mut self, grid: &super::Grid) -> io::Result<()> {
        let lines = grid.lines(self.color);
        let mut out = io::BufWriter::new(io::stdout().lock());
        if lines.len() != self.previous.len() {
            queue!(out, terminal::Clear(terminal::ClearType::All))?;
            self.previous.clear();
        }
        for (i, line) in lines.iter().enumerate() {
            if self.previous.get(i) == Some(line) {
                continue;
            }
            queue!(out, cursor::MoveTo(0, i as u16), terminal::Clear(terminal::ClearType::CurrentLine))?;
            out.write_all(line.as_bytes())?;
        }
        out.flush()?;
        self.previous = lines;
        Ok(())
    }
}

pub fn restore() {
    let _ = execute!(
        io::stdout(),
        event::DisableMouseCapture,
        terminal::EnableLineWrap,
        cursor::Show,
        terminal::LeaveAlternateScreen
    );
    let _ = terminal::disable_raw_mode();
}
impl Drop for Terminal {
    fn drop(&mut self) {
        restore()
    }
}
