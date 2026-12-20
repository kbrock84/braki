use std::process::Command;

#[test]
fn redirected_view_is_a_static_graph_without_control_sequences() {
    let sample = "web/src/diagram/software-factory.braki";
    let output = Command::new(env!("CARGO_BIN_EXE_braki")).args(["view", sample]).output().unwrap();
    assert!(output.status.success());
    let graph = String::from_utf8(output.stdout).unwrap();
    assert!(graph.contains("Software factory") && graph.contains("Build & review"));
    assert!(graph.contains("▶") && graph.contains("yes"));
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
