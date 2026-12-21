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
    let source = "store = (https://example.org)\ngroup[Sales](/team) { store[Shop] >(./cart) [Order] }";
    let plain = pipe(&["-", "-o", "-"], source);
    assert!(String::from_utf8(plain.stdout).unwrap().contains("<a href="));
    let preview = pipe(&["-", "--safe", "-o", "-"], source);
    assert!(preview.status.success());
    let svg = String::from_utf8(preview.stdout).unwrap();
    assert!(svg.starts_with("<svg") && svg.contains("Shop") && svg.contains("Order"));
    assert!(!svg.contains("href="));
}

#[test]
fn preview_limits_include_branch_products_inside_groups() {
    let side = vec!["[Item]"; 33].join(", ");
    for source in [
        format!("group[Orders] {{ {side} > {side} }}"),
        format!("a = row {{ {side} }}\nb = row {{ {side} }}\n{{a}} > {{b}}"),
        format!("row {{ row {{ {side} }} }} > row {{ {side} }}"),
        format!("row {{ {side} }} > row {{ {} }}\n[A] > [B] > [C]", vec!["[Item]"; 31].join(", ")),
    ] {
        for args in [&["-", "--safe"][..], &["check", "-", "--safe"]] {
            let result = pipe(args, &source);
            assert!(!result.status.success() && result.stdout.is_empty());
            assert!(String::from_utf8(result.stderr).unwrap().contains("too large to preview"));
        }
    }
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
