use std::io::Write;
use std::process::{Command, Output, Stdio};

fn pipe(args: &[&str], source: &str) -> Output {
    let mut child = Command::new(env!("CARGO_BIN_EXE_braki"))
        .args(args)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .unwrap();
    child.stdin.take().unwrap().write_all(source.as_bytes()).unwrap();
    child.wait_with_output().unwrap()
}

#[test]
fn standalone_svg_preserves_the_diagram_but_drops_active_links() {
    let source = "[Shop](https://example.org) > [Order]";
    let plain = pipe(&["-", "-o", "-"], source);
    assert!(String::from_utf8(plain.stdout).unwrap().contains("<a href="));
    let preview = pipe(&["-", "--safe", "-o", "-"], source);
    assert!(preview.status.success());
    let svg = String::from_utf8(preview.stdout).unwrap();
    assert!(svg.starts_with("<svg") && svg.contains("Shop") && svg.contains("Order"));
    assert!(!svg.contains("href="));
}

#[test]
fn previews_and_checks_reject_imports_with_stdin_positions() {
    for args in [&["-", "--safe"][..], &["check", "-", "--safe"]] {
        let result = pipe(args, "[Box]\nuse(\"./examples/checkout.braki\")");
        assert!(!result.status.success());
        assert!(result.stdout.is_empty());
        let errors = String::from_utf8(result.stderr).unwrap();
        assert!(errors.contains("stdin:2:") && errors.contains("not available"), "{errors}");
    }
}

#[test]
fn previews_cannot_opt_into_execution() {
    for args in [["run", "missing.braki"], ["-", "--allow-code"]] {
        let result = Command::new(env!("CARGO_BIN_EXE_braki")).args(args).arg("--safe").output().unwrap();
        assert_eq!(result.status.code(), Some(2));
        assert!(String::from_utf8(result.stderr).unwrap().contains("--safe"));
    }
}
