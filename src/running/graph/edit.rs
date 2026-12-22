//! Source is authoritative. Only explicit Save writes to the project.
mod actions;
mod menu;
mod text;
use super::{
    Graph, Grid, Layout,
    screen::Terminal,
    theme::*,
    ui::{Explorer, dimensions},
};
use crate::running::{editor::local::Project, words::clean};
use crossterm::event::{self, Event, KeyCode::*, KeyEventKind, KeyModifiers, MouseEventKind};
use std::{
    io::{self, IsTerminal},
    path::Path,
    process::ExitCode,
};
use text::input;

fn next() -> io::Result<Event> {
    loop {
        match event::read()? {
            Event::Key(k) if k.kind == KeyEventKind::Release => continue,
            Event::Mouse(m) if m.kind == MouseEventKind::Moved => continue,
            ev => return Ok(ev),
        }
    }
}

pub fn start(target: Option<&Path>, recursive: bool) -> Result<ExitCode, String> {
    if !io::stdin().is_terminal() || !io::stdout().is_terminal() {
        return Err("braki edit needs an interactive terminal. Use braki edit --browser to connect braki.dev".into());
    }
    let mut project = Project::open(target, recursive)?;
    let mut screen = Terminal::editing().map_err(|e| e.to_string())?;
    loop {
        let name = if let Some(name) = &project.name {
            name.clone()
        } else {
            let Some(name) = choose(&project, &mut screen).map_err(|e| e.to_string())? else { break };
            name
        };
        let before = project.load(&name)?;
        edit(&mut project, &name, before, &mut screen).map_err(|e| e.to_string())?;
        if project.name.is_some() {
            break;
        }
    }
    Ok(ExitCode::SUCCESS)
}

fn choose(project: &Project, screen: &mut Terminal) -> io::Result<Option<String>> {
    let files = project.list();
    let mut index = 0usize;
    let mut notice = String::new();
    loop {
        let (w, h) = dimensions()?;
        let mut grid = Grid::new(w, h);
        grid.shade(0, 0, w, 1, PANEL);
        grid.put(1, 0, w - 2, "[braki]   Diagrams", ACCENT);
        let height = (h - 6).max(1) as usize;
        let first = (index + 1).saturating_sub(height);
        for (i, file) in files.iter().map(String::as_str).chain(["+ New diagram"]).enumerate().skip(first).take(height)
        {
            let y = 3 + (i - first) as i32;
            if i == index {
                grid.shade(1, y, w - 2, 1, FOCUS);
                grid.put(2, y, 1, "▸", ACCENT)
            }
            grid.put(5, y, w - 7, &clean(file), if i == index { ACCENT } else { INK });
        }
        grid.put(1, h - 2, w - 2, &notice, ERROR);
        grid.put(1, h - 1, w - 2, "↑↓ Select   Enter Open   n New diagram   q Quit", ACCENT);
        screen.paint(&mut grid)?;
        let ev = next()?;
        let code = match ev {
            Event::Key(k) if k.modifiers.contains(KeyModifiers::CONTROL) && k.code == Char('c') => Esc,
            Event::Key(k) => k.code,
            Event::Mouse(m)
                if matches!(m.kind, MouseEventKind::Down(event::MouseButton::Left))
                    && m.row >= 3
                    && (m.row as usize) < 3 + height =>
            {
                let hit = first + m.row as usize - 3;
                if hit > files.len() {
                    continue;
                }
                index = hit;
                Enter
            }
            _ => continue,
        };
        match code {
            Up | Char('k') => index = index.saturating_sub(1),
            Down | Char('j') => index = (index + 1).min(files.len()),
            Esc | Char('q') => return Ok(None),
            Enter if index < files.len() => return Ok(Some(files[index].clone())),
            Enter | Char('n') => {
                if let Some(name) = input(screen, Some(&grid), "New diagram name", String::new(), 0)? {
                    match project.new_name(&name) {
                        Ok(file) if !files.contains(&file) => return Ok(Some(file)),
                        Ok(_) => notice = "That file already exists".into(),
                        Err(e) => notice = e,
                    }
                }
            }
            _ => {}
        }
    }
}

fn compile(project: &Project, name: &str, source: &str) -> Result<braki::Diagram, String> {
    let path = project.path(name);
    let files = braki::FileOpener::new(path.parent().unwrap(), false);
    let options = braki::Options {
        name: path.to_string_lossy().into_owned(),
        open: Box::new(|file, from| files.open(file, from)),
        ..Default::default()
    };
    let (d, diagnostics) = braki::diagram(source, &options);
    if let Some(e) = diagnostics.iter().find(|e| e.severity == braki::Severity::Error) {
        return Err(format!("Line {}  {}", e.line, clean(&e.message)));
    }
    Ok(d)
}

fn edit(project: &mut Project, name: &str, mut before: Option<String>, screen: &mut Terminal) -> io::Result<()> {
    let mut source = before.clone().unwrap_or_else(|| {
        let title = Path::new(name).file_stem().unwrap_or_default().to_string_lossy().replace(['_', '-'], " ");
        format!("diagram[{title}](down)\n\n")
    });
    let mut undo = Vec::new();
    let mut redo = Vec::new();
    let mut message = String::new();
    let mut selection = 0;
    let mut focus = None::<String>;
    let mut previous = None;
    'rebuild: loop {
        let result = compile(project, name, &source);
        let mut drag = super::ui::Drag::default();
        let mut view = result.as_ref().ok().and_then(|d| {
            let graph = Graph::new(d).with_positions(&source);
            let layout = Layout::new(&graph, None);
            if layout.cards.is_empty() {
                return None;
            }
            let mut v = Explorer::new(graph, layout);
            if let Some(id) = focus.take()
                && let Some(i) = actions::targets(d).iter().position(|t| t.id == id)
            {
                selection = i
            }
            if let Some(old) = previous.take() {
                v.restore_view(old);
            }
            v.select(selection.min(v.graph.nodes.len() - 1));
            Some(v)
        });
        loop {
            let dirty = before.as_ref() != Some(&source);
            let (w, h) = dimensions()?;
            let mut grid = if let Some(v) = &mut view {
                selection = v.selected;
                v.draw(w, h, if dirty { "● EDIT *" } else { "● EDIT" }, screen.mouse)
            } else {
                let mut grid = Grid::new(w, h);
                grid.put(1, 0, w - 2, &format!("[braki]   {}", clean(name)), ACCENT);
                grid.put(
                    2,
                    3,
                    w - 4,
                    result.as_ref().err().map_or("Add a node or edit the source to start.", String::as_str),
                    INK,
                );
                grid
            };
            let navigating = view.as_ref().is_none_or(|v| !v.details && v.search.is_none());
            let buttons = if navigating { menu::toolbar(&mut grid) } else { vec![] };
            if navigating && !message.is_empty() {
                grid.shade(0, h - 2, w, 1, FOCUS);
                grid.put(0, h - 2, w, &" ".repeat(w as usize), INK);
                grid.put(1, h - 2, w - 2, &clean(&message), INK);
            }
            screen.paint(&mut grid)?;
            let mut ev = next()?;
            if navigating && screen.preview(&ev) {
                continue;
            }
            if navigating && let Some(v) = &mut view {
                use super::ui::Move;
                match v.movement(&ev, &mut drag, &source) {
                    Move::Ignore => {}
                    Move::Preview => continue,
                    Move::Notice(note) => {
                        message = note.into();
                        continue;
                    }
                    Move::Apply(next) => {
                        selection = v.selected;
                        if next != source {
                            if undo.len() == 64 {
                                undo.remove(0);
                            }
                            undo.push(source);
                            redo.clear();
                            source = next;
                            previous = view.take();
                            message = "Moved   ·   Shift+L to auto-layout".into();
                            continue 'rebuild;
                        }
                        continue;
                    }
                }
            }
            if let Event::Mouse(m) = ev
                && m.kind == MouseEventKind::Down(event::MouseButton::Left)
                && m.row as i32 == h - 1
                && let Some((_, key)) = buttons.iter().find(|(range, _)| range.contains(&i32::from(m.column)))
            {
                ev = Event::Key(*key);
            }
            if navigating
                && matches!(ev,Event::Key(k) if k.code==Char(' ') || k.code==Char('?') || k.code==Char('p') && k.modifiers.contains(KeyModifiers::CONTROL))
            {
                let Some(i) = menu::pick(screen, &grid, "Graph actions", actions::ACTIONS)? else { continue };
                ev = Event::Key(event::KeyEvent::from(Char(actions::ACTIONS[i].chars().next().unwrap())));
            }
            if navigating && screen.preview(&ev) {
                continue;
            }
            if let Event::Key(k) = ev {
                let ctrl = k.modifiers.contains(KeyModifiers::CONTROL);
                let quit = ctrl && k.code == Char('c') || navigating && k.code == Char('q');
                if quit {
                    if !dirty
                        || input(screen, Some(&grid), "Unsaved changes. Type discard to close.", String::new(), 0)?
                            .as_deref()
                            == Some("discard")
                    {
                        return Ok(());
                    }
                    continue;
                }
                if navigating {
                    message.clear();
                    let code = if k.code == Delete { Char('d') } else { k.code };
                    let mut change = None;
                    match code {
                        Char('R') | Char('r') if ctrl || code == Char('R') => {
                            message = if dirty {
                                "Save with Ctrl+S before running".into()
                            } else if project.load(name).ok().flatten() != before {
                                "File changed on disk. Reopen before running.".into()
                            } else {
                                screen.run(&project.path(name))?
                            };
                            continue;
                        }
                        Char('s') if ctrl => {
                            message = match &result {
                                Err(e) => e.clone(),
                                Ok(_) => match project.save(name, before.as_deref(), &source) {
                                    Ok(()) => {
                                        before = Some(source.clone());
                                        format!("Saved {name}")
                                    }
                                    Err(e) => e,
                                },
                            };
                            continue;
                        }
                        Char('u') | Char('z') if k.code == Char('u') || ctrl => {
                            if let Some(prev) = undo.pop() {
                                redo.push(source);
                                source = prev;
                                continue 'rebuild;
                            }
                            continue;
                        }
                        Char('U') | Char('y') if k.code == Char('U') || ctrl => {
                            if let Some(next) = redo.pop() {
                                undo.push(source);
                                source = next;
                                continue 'rebuild;
                            }
                            continue;
                        }
                        Char('e') => {
                            let at = result
                                .as_ref()
                                .ok()
                                .and_then(|d| {
                                    d.nodes
                                        .iter()
                                        .chain(&d.inputs)
                                        .map(|n| n.span.start)
                                        .chain(d.groups.iter().filter(|g| g.visible).map(|g| g.span.start))
                                        .nth(selection)
                                })
                                .unwrap_or(0);
                            change = input(
                                screen,
                                None,
                                &format!("[braki]   {}   /   Source", clean(name)),
                                source.clone(),
                                at,
                            )?;
                        }
                        Char(':') => {
                            if let Some(line) = input(
                                screen,
                                Some(&grid),
                                "Add a Braki statement    e.g.  start = [Start]",
                                String::new(),
                                0,
                            )? && !line.trim().is_empty()
                            {
                                let eol = if source.contains("\r\n") { "\r\n" } else { "\n" };
                                change = Some(format!("{source}{eol}{line}{eol}"));
                            }
                        }
                        Char(key @ ('a' | 'b' | 'g' | 'r' | 'v' | 'c' | 'd' | 'L' | 'w' | 'f')) if !ctrl => {
                            let Ok(d) = &result else {
                                message = "Fix the source with e before editing the canvas".into();
                                continue;
                            };
                            let mut action = actions::Actions {
                                screen,
                                grid: &grid,
                                source: &source,
                                document: d,
                                selected: selection,
                                notice: String::new(),
                                focus: None,
                            };
                            if let Some(mut next) = action.apply(key)? {
                                if key == 'L'
                                    && let Some(v) = &view
                                {
                                    next = v.reset_positions(&next)
                                }
                                if key == 'd'
                                    && let Some(n) = actions::targets(d).get(selection)
                                {
                                    next = super::position::update(&next, &[n.id], None);
                                }
                                match compile(project, name, &next) {
                                    Ok(_) => {
                                        change = Some(next);
                                        focus = action
                                            .focus
                                            .or_else(|| actions::targets(d).get(selection).map(|n| n.id.to_owned()));
                                    }
                                    Err(e) => message = format!("Unchanged   {e}"),
                                }
                            } else {
                                message = action.notice;
                            }
                        }
                        _ => {}
                    }
                    if let Some(next) = change.filter(|s| *s != source) {
                        previous = view.take();
                        if undo.len() == 64 {
                            undo.remove(0);
                        }
                        redo.clear();
                        undo.push(source);
                        source = next;
                        continue 'rebuild;
                    }
                }
            }
            if let Some(v) = &mut view {
                v.event(ev, screen)?;
            }
        }
    }
}
