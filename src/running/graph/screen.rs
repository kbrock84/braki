//! Own the terminal for the lifetime of one session. A frame is flushed once.
use super::theme::{ACCENT, FOCUS, Picker, Theme};
use crossterm::{cursor, event, execute, queue, terminal};
use event::{Event, KeyCode, KeyEventKind, KeyModifiers};
use std::io::{self, Write};

pub struct Terminal {
    paste: bool,
    previous: Vec<String>,
    color: bool,
    pub mouse: bool,
    theme: Theme,
    picker: Option<Picker>,
}

impl Terminal {
    pub fn open() -> io::Result<Self> {
        let screen = Self {
            paste: false,
            previous: Vec::new(),
            color: std::env::var_os("NO_COLOR").is_none(),
            mouse: true,
            theme: Theme::current(),
            picker: None,
        };
        screen.enter()?;
        Ok(screen)
    }
    fn enter(&self) -> io::Result<()> {
        terminal::enable_raw_mode()?;
        execute!(
            io::stdout(),
            terminal::EnterAlternateScreen,
            cursor::Hide,
            terminal::DisableLineWrap,
            event::EnableMouseCapture
        )?;
        if !self.mouse {
            execute!(io::stdout(), event::DisableMouseCapture)?;
        }
        if self.paste {
            execute!(io::stdout(), event::EnableBracketedPaste)?;
        }
        Ok(())
    }
    pub fn run(&mut self, path: &std::path::Path) -> io::Result<String> {
        use std::process::{Command, Stdio};
        let exe = std::env::current_exe()?;
        execute!(io::stdout(), event::DisableBracketedPaste)?;
        restore();
        // The runner owns raw mode, signals and approval prompts until it exits.
        let run = Command::new(exe)
            .arg("run")
            .arg(path)
            .arg("--tui")
            .stdin(Stdio::inherit())
            .stdout(Stdio::inherit())
            .stderr(Stdio::piped())
            .output();
        self.previous.clear();
        self.theme = Theme::current();
        self.enter()?;
        Ok(match run {
            Ok(output) => {
                let message = String::from_utf8_lossy(&output.stderr);
                let fallback = if output.status.success() { "Run ended" } else { "Run interrupted" };
                message.lines().find(|s| !s.is_empty()).unwrap_or(fallback).to_owned()
            }
            Err(e) => e.to_string(),
        })
    }
    pub fn toggle_mouse(&mut self) -> io::Result<()> {
        self.mouse = !self.mouse;
        if self.mouse {
            execute!(io::stdout(), event::EnableMouseCapture)
        } else {
            execute!(io::stdout(), event::DisableMouseCapture)
        }
    }
    pub fn editing() -> io::Result<Self> {
        let mut screen = Self::open()?;
        execute!(io::stdout(), event::EnableBracketedPaste)?;
        screen.paste = true;
        Ok(screen)
    }
    pub fn cancel_preview(&mut self) {
        if let Some(mut picker) = self.picker.take() {
            picker.input(KeyCode::Esc, &mut self.theme);
        }
    }
    pub fn preview(&mut self, event: &Event) -> bool {
        let Event::Key(key) = event else { return self.picker.is_some() };
        if key.modifiers.contains(KeyModifiers::CONTROL) {
            return false;
        }
        if key.kind != KeyEventKind::Press {
            return self.picker.is_some();
        }
        if let Some(picker) = &mut self.picker {
            if picker.input(key.code, &mut self.theme) {
                self.picker = None
            }
            return true;
        }
        if key.code == KeyCode::Char('t') {
            self.picker = Some(Picker::start(&self.theme));
            return true;
        }
        false
    }
    pub fn paint(&mut self, grid: &mut super::Grid) -> io::Result<()> {
        if let Some(picker) = &self.picker {
            let (w, h) = (grid.w, grid.h);
            let bar = " ".repeat(w as usize);
            grid.shade(0, h - 2, w, 2, FOCUS);
            for row in [h - 2, h - 1] {
                grid.put(0, row, w, &bar, ACCENT)
            }
            grid.put(1, h - 2, w - 2, &format!("◀  {}  ▶  {}", self.theme.name, picker.message), ACCENT);
            grid.put(1, h - 1, w - 2, "← → preview  Enter save  Esc cancel  r reload", ACCENT);
        }
        let lines = grid.lines(self.color.then_some(&self.theme));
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
        if self.paste {
            let _ = execute!(io::stdout(), event::DisableBracketedPaste);
        }
        restore()
    }
}
