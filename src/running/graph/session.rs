//! A local consumer of the same events and one-shot questions as the live browser.
use super::{
    Graph, Layout,
    screen::Terminal,
    ui::{Explorer, dimensions, panel},
};
use crate::running::{server::Hub, words::clean};
use crossterm::event::{self, Event, KeyCode::*, KeyEventKind, KeyModifiers};
use serde_json::{Value, json};
use std::{
    io,
    process::ExitCode,
    sync::Arc,
    time::{Duration, Instant},
};

pub fn drive(
    graph: Graph,
    plan: &str,
    run: impl FnOnce(Arc<Hub>) -> Result<ExitCode, String> + Send,
) -> Result<ExitCode, String> {
    let layout = Layout::new(&graph, None);
    if layout.cards.is_empty() {
        return Err("nothing to display".into());
    }
    let hub = Arc::new(Hub::default());
    let signals = hub.clone();
    ctrlc::set_handler(move || {
        signals.interrupt_local();
        super::restore();
        std::process::exit(130);
    })
    .map_err(|e| format!("can't listen for Ctrl+C: {e}"))?;
    let mut screen = Terminal::open().map_err(|e| e.to_string())?;
    let explorer = Explorer::new(graph, layout);
    std::thread::scope(|scope| {
        let messages = hub.clone();
        let worker = scope.spawn(move || run(messages));
        let mut session = Session::new(explorer, hub, plan);
        let result = session.listen(&mut screen, || worker.is_finished());
        if result.is_err() && !worker.is_finished() {
            session.hub.interrupt_local()
        }
        let code = worker.join().map_err(|_| "workflow stopped unexpectedly".to_string())?;
        drop(screen);
        result.map_err(|e| e.to_string())?;
        if let Some((_, said)) = session.finished {
            eprintln!("{said}")
        }
        code
    })
}

// Discard type-ahead from the previous prompt, but never lose a stop.
fn queued_stop(mut next: impl FnMut() -> io::Result<Option<Event>>) -> io::Result<bool> {
    while let Some(event) = next()? {
        if let Event::Key(k) = event
            && k.kind != KeyEventKind::Release
            && k.code == Char('c')
            && k.modifiers.contains(KeyModifiers::CONTROL)
        {
            return Ok(true);
        }
    }
    Ok(false)
}

fn early_enter(code: event::KeyCode, now: Instant, accept_enter: &mut Instant) -> bool {
    if code != Enter || now >= *accept_enter {
        return false;
    }
    *accept_enter = now + Duration::from_millis(400);
    true
}

struct Session<'a> {
    view: Explorer,
    hub: Arc<Hub>,
    plan: &'a str,
    question: Value,
    answer: String,
    inspecting: bool,
    follow: bool,
    finished: Option<(bool, String)>,
    scroll: usize,
    last: String,
}

fn text(v: &Value) -> &str {
    v.as_str().unwrap_or("")
}

impl<'a> Session<'a> {
    fn new(view: Explorer, hub: Arc<Hub>, plan: &'a str) -> Self {
        Self {
            view,
            hub,
            plan,
            question: Value::Null,
            answer: String::new(),
            inspecting: false,
            follow: true,
            finished: None,
            scroll: 0,
            last: String::new(),
        }
    }

    fn receive(&mut self, v: &Value) {
        let step = v["step"].as_u64().map(|i| i as usize);
        let kind = text(&v["type"]);
        match kind {
            "question" => {
                self.question = v.clone();
                self.answer.clear();
                self.inspecting = false;
                self.scroll = 0;
                if let Some(i) = step {
                    self.view.select(i)
                }
            }
            "ended" => {
                let ok = v["worked"] == true;
                if !ok {
                    self.last = clean(text(&v["said"]).lines().next().unwrap_or("stopped"));
                }
                self.finished = Some((ok, clean(text(&v["said"]))));
                self.question = Value::Null;
                for state in &mut self.view.status {
                    if state == "running" {
                        *state = "stopped".into()
                    }
                }
            }
            _ => {}
        }
        let Some(i) = step else { return };
        let view = &mut self.view;
        let out = &mut view.output[i];
        let title = &view.graph.nodes[i].title;
        match kind {
            "started" => {
                view.status[i] = "running".into();
                self.last = format!("Running   {title}   /   attempt {}", v["time"]);
                if !out.is_empty() {
                    out.push_str("\n\n")
                }
                out.push_str(&format!("Attempt {}\n", v["time"]));
                for (index, e) in view.graph.links.iter().enumerate() {
                    if e.from == i {
                        view.active[index] = false
                    }
                }
                if self.follow && self.question.is_null() {
                    view.select(i)
                }
            }
            "line" => {
                if out.len() < 65536 {
                    out.push_str(text(&v["text"]));
                    out.push('\n')
                }
                self.last = format!("{title}   {}", text(&v["text"]));
            }
            "input" => {
                view.status[i] = "done".into();
                *out = clean(text(&v["value"]))
            }
            "finished" => {
                let failed = v["code"].as_i64().is_some_and(|c| c != 0);
                view.status[i] = if failed { "failed" } else { "done" }.into();
                let mut summary = format!("{:.2}s", v["seconds"].as_f64().unwrap_or_default());
                if let Some(c) = v["code"].as_i64() {
                    summary += &format!("   exit {c}")
                }
                if let Some(t) = v["tokens"].as_u64().filter(|t| *t > 0) {
                    summary += &format!("   {t} tokens")
                }
                for key in ["result", "errors"] {
                    let data = text(&v[key]).trim();
                    if !data.is_empty() && !out.trim_end().ends_with(data) {
                        out.push_str(data);
                        out.push('\n')
                    }
                }
                out.push_str(&format!("\n{summary}"));
                self.last = format!("{title}   {summary}");
            }
            "failed" => {
                view.status[i] = "failed".into();
                self.last = clean(text(&v["message"]));
                out.push_str(&self.last);
            }
            "left" => {
                if view.status[i] != "failed" {
                    view.status[i] = "done".into()
                }
                if let Some(steps) = v["arrows"].as_array() {
                    for edge in steps {
                        if let Some(k) = edge.as_u64() {
                            view.active[k as usize] = true
                        }
                    }
                }
                if let Some(answer) = v["answer"].as_str() {
                    out.push_str(&format!("\n→ {}", clean(answer)))
                }
                if self.follow && self.question.is_null() {
                    view.select(i)
                }
            }
            _ => return,
        }
        let mut p = view.graph.nodes[i].parent;
        while let Some(j) = p {
            let mut states = view
                .graph
                .nodes
                .iter()
                .enumerate()
                .filter(|(_, n)| n.parent == Some(j))
                .map(|(k, _)| view.status[k].as_str());
            let state = if states.clone().any(|s| s == "running") {
                "running"
            } else if states.any(|s| s == "failed") {
                "failed"
            } else {
                "done"
            };
            view.status[j] = state.into();
            p = view.graph.nodes[j].parent;
        }
    }
    fn prompt(&mut self, grid: &mut super::Grid) {
        let q = &self.question;
        let kind = text(&q["kind"]);
        let mut body = Vec::new();
        if kind == "permission" && q["step"].is_null() {
            body.push(self.plan.to_string());
        }
        for key in ["about", "command", "question", "details"] {
            let part = text(&q[key]);
            if !part.is_empty() {
                body.push(part.to_string())
            }
        }
        if let Some(value) = q["default"].as_str() {
            body.push(format!("Default: {}", clean(value)))
        }
        if let Some(choices) = q["answers"].as_array() {
            for (i, c) in choices.iter().enumerate() {
                body.push(format!("  {}. {}", i + 1, text(&c["label"])))
            }
        }
        let hint = if kind == "permission" {
            let action =
                if self.answer == "yes" { "Enter to allow once · Esc cancel" } else { "y + Enter to allow once" };
            format!("{}   {action}   n decline   ↑↓ scroll   Tab graph   Ctrl+C stop", text(&q["question"]))
        } else {
            format!(
                "{}  ›  {}▏",
                if kind == "value" { "Type value · Enter" } else { "Choice number · Enter" },
                self.answer
            )
        };
        panel(grid, &body.join("\n\n"), &mut self.scroll, &hint)
    }

    fn respond(&mut self, k: event::KeyCode) {
        let q = &self.question;
        let kind = text(&q["kind"]);
        let answer = match k {
            Up => {
                self.scroll = self.scroll.saturating_sub(1);
                return;
            }
            Down => {
                self.scroll += 1;
                return;
            }
            PageUp => {
                self.scroll = self.scroll.saturating_sub(8);
                return;
            }
            PageDown => {
                self.scroll += 8;
                return;
            }
            Char('n') if kind == "permission" => "no",
            // Many terminals report auto-repeat as ordinary presses. Holding a
            // single key must never grant permission for successive commands.
            Char('y') if kind == "permission" => {
                self.answer = "yes".into();
                return;
            }
            Esc if kind == "permission" => {
                self.answer.clear();
                return;
            }
            Enter if kind == "permission" && self.answer == "yes" => "yes",
            Char(c) if !c.is_control() && (kind == "value" || kind == "choice" && c.is_ascii_digit()) => {
                self.answer.push(c);
                return;
            }
            Backspace => {
                self.answer.pop();
                return;
            }
            Enter if kind == "value" => &self.answer,
            Enter if kind == "choice" => {
                let Some(i) = self.answer.parse::<usize>().ok().and_then(|i| i.checked_sub(1)) else { return };
                let Some(value) = q["answers"][i]["value"].as_str() else { return };
                value
            }
            _ => return,
        };
        if self.hub.answer(&json!({"id":q["id"],"answer":answer})) {
            self.question = Value::Null;
            self.answer.clear();
            self.inspecting = false;
        }
    }

    fn listen(&mut self, screen: &mut Terminal, done: impl Fn() -> bool) -> io::Result<()> {
        let start = Instant::now();
        let mut last_draw = Instant::now();
        let mut accept_enter = Instant::now();
        let mut dirty = true;
        loop {
            let finished = done();
            let mut new_question = false;
            for line in self.hub.drain_local() {
                let event: Value = serde_json::from_str(&line)?;
                new_question |= event["type"] == "question";
                self.receive(&event);
                dirty = true;
            }
            if finished && self.finished.is_none() {
                return Err(io::Error::other("the workflow stopped unexpectedly"));
            }
            let pending = !self.question.is_null();
            if pending && new_question && queued_stop(|| event::poll(Duration::ZERO)?.then(event::read).transpose())? {
                self.hub.interrupt_local();
                return Ok(());
            }
            if dirty || self.finished.is_none() && last_draw.elapsed() >= Duration::from_secs(1) {
                let (w, h) = dimensions()?;
                let mode = match &self.finished {
                    Some((true, _)) => "✓  DONE".to_string(),
                    Some((false, _)) => "×  STOPPED".to_string(),
                    None if pending => "◆  WAITING".to_string(),
                    None => format!("●  LIVE  {}s", start.elapsed().as_secs()),
                };
                let mut grid = self.view.draw(w, h, &mode, screen.mouse);
                if pending && !self.inspecting {
                    screen.cancel_preview();
                    self.prompt(&mut grid);
                } else if !self.view.details && self.view.search.is_none() {
                    let tip = if pending {
                        "Tab answer   ↑↓←→ explore   i info   Ctrl+C stop"
                    } else if self.finished.is_some() {
                        "↑↓←→ explore  Enter open  Esc back  i info  t theme  q quit"
                    } else if w < 74 {
                        "↑↓←→ move  f follow  t theme  Ctrl+C stop"
                    } else if self.follow {
                        "Following  ↑↓←→ explore  i info  f pause follow  t theme  Ctrl+C stop"
                    } else {
                        "↑↓←→ explore  i info  f resume follow  t theme  Ctrl+C stop"
                    };
                    grid.shade(0, h - 1, w, 1, super::theme::PANEL);
                    grid.put(0, h - 1, w, &" ".repeat(w as usize), super::theme::ACCENT);
                    grid.put(1, h - 1, w - 1, tip, super::theme::ACCENT);
                    grid.put(1, h - 4, w - 2, &self.last, super::theme::DIM);
                }
                screen.paint(&mut grid)?;
                dirty = false;
                last_draw = Instant::now();
                if new_question {
                    accept_enter = last_draw + Duration::from_millis(400);
                }
            }
            if !event::poll(Duration::from_millis(if finished { 500 } else { 40 }))? {
                continue;
            }
            let ev = event::read()?;
            if let Event::Key(k) = ev {
                if k.kind == KeyEventKind::Release {
                    continue;
                }
                if k.code == Char('c') && k.modifiers.contains(KeyModifiers::CONTROL) {
                    if !finished {
                        self.hub.interrupt_local()
                    }
                    return Ok(());
                }
                if k.code == Tab && pending {
                    if self.question["kind"] == "permission" {
                        self.answer.clear();
                    }
                    self.inspecting = !self.inspecting;
                    dirty = true;
                    continue;
                }
                if pending && !self.inspecting {
                    if early_enter(k.code, Instant::now(), &mut accept_enter) {
                        continue;
                    }
                    if k.kind == KeyEventKind::Press || matches!(k.code, Up | Down | Backspace | PageUp | PageDown) {
                        self.respond(k.code)
                    }
                    dirty = true;
                    continue;
                }
                if self.view.search.is_none() && screen.preview(&ev) {
                    dirty = true;
                    continue;
                }
                if k.code == Char('f') && !pending && self.view.search.is_none() {
                    self.follow = !self.follow;
                    dirty = true;
                    continue;
                }
            }
            if pending && !self.inspecting {
                dirty = true;
                continue;
            }
            if matches!(ev, Event::Mouse(m) if m.kind==event::MouseEventKind::Moved) {
                continue;
            }
            if matches!(ev, Event::Key(_) | Event::Mouse(_)) {
                self.follow = false
            }
            if self.view.event(ev, screen)? && self.finished.is_some() {
                return Ok(());
            }
            dirty = true;
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn new_questions_discard_queued_answers_and_ignore_repeated_enter() {
        let key = |code| Event::Key(event::KeyEvent::new(code, KeyModifiers::NONE));
        let mut queued = [key(Char('y')), key(Enter)].into_iter();
        assert!(!queued_stop(|| Ok(queued.next())).unwrap());
        assert!(queued.next().is_none());
        let stop = Event::Key(event::KeyEvent::new(Char('c'), KeyModifiers::CONTROL));
        let mut queued = [key(Char('y')), stop].into_iter();
        assert!(queued_stop(|| Ok(queued.next())).unwrap());

        let start = Instant::now();
        let mut accept = start + Duration::from_millis(400);
        assert!(early_enter(Enter, start + Duration::from_millis(300), &mut accept));
        assert!(early_enter(Enter, start + Duration::from_millis(550), &mut accept));
        assert!(!early_enter(Enter, start + Duration::from_secs(1), &mut accept));
    }

    #[test]
    fn permission_is_specific_to_one_prompt_and_failures_reach_the_group() {
        let (d, _) = braki::diagram("group[Build] { [Compile] }", &braki::Options::default());
        let graph = Graph::new(&d);
        let layout = Layout::new(&graph, None);
        let mut s = Session::new(Explorer::new(graph, layout), Arc::default(), "");
        let group = s.view.graph.nodes[0].parent.unwrap();
        s.receive(&json!({"type":"failed","step":0,"message":"failed"}));
        assert_eq!(s.view.status[group], "failed");

        let hub = s.hub.clone();
        let worker = std::thread::spawn(move || {
            for expected in ["yes", "no"] {
                let reply = hub.ask(json!({"kind":"permission"}), Some(vec!["yes".into(), "no".into()])).unwrap();
                assert_eq!(reply, expected);
            }
        });
        for id in 1..=2 {
            let start = Instant::now();
            while s.question.is_null() {
                for line in s.hub.drain_local() {
                    s.receive(&serde_json::from_str(&line).unwrap());
                }
                assert!(start.elapsed() < Duration::from_secs(3));
                std::thread::yield_now();
            }
            s.respond(Enter);
            assert_eq!(s.question["id"], id);
            s.respond(Char('y'));
            s.respond(Esc);
            s.respond(Enter);
            assert_eq!(s.question["id"], id);
            s.respond(Char('y'));
            s.respond(Char('y'));
            assert_eq!(s.question["id"], id);
            s.respond(if id == 1 { Enter } else { Char('n') });
            assert!(s.question.is_null());
        }
        worker.join().unwrap();
    }
}
