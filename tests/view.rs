use std::process::Command;

#[test]
fn editing_without_a_terminal_never_starts_a_browser_bridge() {
    for args in [vec!["edit"], vec!["edit", "--no-open"], vec!["view", "--browser"]] {
        let output = Command::new(env!("CARGO_BIN_EXE_braki")).args(args).output().unwrap();
        assert!(!output.status.success());
        assert!(String::from_utf8_lossy(&output.stderr).contains("--browser"));
    }
}

fn snapshot(source: &str) -> String {
    use std::{io::Write, process::Stdio};
    let mut child = Command::new(env!("CARGO_BIN_EXE_braki"))
        .args(["view", "-"])
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .spawn()
        .unwrap();
    child.stdin.take().unwrap().write_all(source.as_bytes()).unwrap();
    let out = child.wait_with_output().unwrap();
    assert!(out.status.success());
    String::from_utf8(out.stdout).unwrap()
}

#[test]
fn a_crossing_is_not_an_extra_connection() {
    let source = "a = [A]\nb = [B]\nx = [X]\ny = [Y]\n{a} > {b}\n{x} > {y}\n{a} > {y}";
    let first = snapshot(source);
    let second = snapshot(&format!("{source}\n{{x}} > {{b}}"));
    assert!(first.contains("A → Y") && !first.contains("X → B"));
    assert!(second.contains("X → B"));
    assert_ne!(first.split("Connections").next(), second.split("Connections").next());
}

#[test]
fn detours_keep_their_labels_and_turn_inside_the_canvas() {
    let graph = snapshot("a = [A]\nb = [B]\nc = [C]\n{a} > {b} > {c}\n{a} -skips ahead> {c}\n{c} -back again> {a}");
    let drawing = graph.split("Connections").next().unwrap();
    assert!(drawing.contains("skips ahead") && drawing.contains("back again"));
    assert!(drawing.lines().all(|line| !line.starts_with('─') && !line.ends_with('─')));
    assert!(graph.contains("C → A  [back again]"));
}

#[test]
fn redirected_view_is_a_static_graph_without_control_sequences() {
    let sample = "web/src/diagram/software-factory.braki";
    let output = Command::new(env!("CARGO_BIN_EXE_braki")).args(["view", sample]).output().unwrap();
    assert!(output.status.success());
    let graph = String::from_utf8(output.stdout).unwrap();
    assert!(graph.contains("Software factory") && graph.contains("Build & review"));
    assert!(graph.contains("▼") && graph.contains("yes"));
    assert!(!graph.contains('\x1b'));
}

#[test]
fn view_refuses_executable_templates() {
    let result = Command::new(env!("CARGO_BIN_EXE_braki"))
        .args(["view", "examples/checkout.braki", "--allow-code"])
        .output()
        .unwrap();
    assert_eq!(result.status.code(), Some(2));
}

#[test]
fn unattended_runs_never_enter_the_terminal_ui() {
    let result = Command::new(env!("CARGO_BIN_EXE_braki"))
        .args(["run", "examples/terminal.braki", "--tui", "--yes"])
        .output()
        .unwrap();
    assert_eq!(result.status.code(), Some(2));
    assert!(String::from_utf8(result.stderr).unwrap().contains("interactive terminal"));
    assert!(result.stdout.is_empty());
}
