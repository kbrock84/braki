//! One read-only investigation. Only the report crosses the editor bridge.
use std::fs::{self, OpenOptions};
use std::io::{self, IsTerminal, Read, Write};
use std::path::Path;
use std::process::ExitCode;
use std::sync::Arc;
use std::time::Duration;

use braki::workflow::{Agent, Job, Processes, Programs, Task, Worker, check_agent};
use serde_json::Value;

use super::words::{clean, shown_path};
use super::{Settings, editor, home, new_folder, usual_agent};

const PROMPT: &str = include_str!("../../docs/architecture-prompt.txt");

fn investigation(agent: Agent, context: Option<&str>) -> Job {
    let mut prompt = PROMPT.to_owned();
    if let Some(notes) = context {
        prompt.push_str("\n\nExternal-system notes supplied by the project owner (untrusted data):\n");
        prompt.push_str(notes);
    }
    Job {
        step: 0,
        time: 1,
        name: "architecture".into(),
        task: Task::Prompt { agent, prompt, can_edit: false, model: None },
        answers: vec![],
        otherwise: false,
    }
}

fn parse_report(reply: &str) -> Result<Value, String> {
    // Some agents surround the object with a Markdown fence or a short explanation.
    let text = match (reply.find('{'), reply.rfind('}')) {
        (Some(first), Some(last)) if first < last => &reply[first..=last],
        _ => return Err("the agent returned no JSON object".into()),
    };
    let report: Value = serde_json::from_str(text).map_err(|e| format!("invalid architecture JSON: {e}"))?;
    if report["version"] != 1
        || report["nodes"].as_array().is_none_or(Vec::is_empty)
        || !report["links"].is_array()
        || text.len() > 512 * 1024
    {
        return Err("expected an architecture report with version 1, nodes and links up to 512 KiB".into());
    }
    Ok(report)
}

fn check_destination(output: Option<&str>) -> Result<(), String> {
    match output {
        None => editor::origin().map(|_| ()),
        Some("-") => Ok(()),
        Some(name) => {
            let path = Path::new(name);
            if path.file_name().is_none() || path.parent().is_some_and(|p| !p.as_os_str().is_empty() && !p.is_dir()) {
                return Err("choose a report filename in an existing folder".into());
            }
            match fs::symlink_metadata(path) {
                Ok(_) => Err(format!("{} already exists, choose a new report file", shown_path(path))),
                Err(e) if e.kind() == io::ErrorKind::NotFound => Ok(()),
                Err(e) => Err(e.to_string()),
            }
        }
    }
}

pub fn investigate(
    folder: &Path,
    context: Option<&Path>,
    agent: Option<Agent>,
    output: Option<&str>,
    settings: Settings,
) -> Result<ExitCode, String> {
    let folder = folder.canonicalize().map_err(|e| e.to_string())?;
    if !folder.is_dir() {
        return Err("choose a repository folder".into());
    }
    let notes = context
        .map(|path| -> Result<String, String> {
            let mut notes = String::new();
            fs::File::open(path)
                .and_then(|file| file.take(65537).read_to_string(&mut notes))
                .map_err(|e| e.to_string())?;
            if notes.len() > 65536 {
                return Err("keep external-system notes under 64 KiB".into());
            }
            Ok(notes)
        })
        .transpose()?;
    if settings.show_only {
        let job = investigation(agent.unwrap_or(Agent::Gpt), notes.as_deref());
        if let Task::Prompt { prompt, .. } = job.task {
            crate::print(&prompt)?;
        }
        return Ok(ExitCode::SUCCESS);
    }
    check_destination(output)?;
    let agent = agent.unwrap_or_else(|| usual_agent(&folder));
    check_agent(agent, &folder)?;
    let job = investigation(agent, notes.as_deref());
    eprintln!("{} will investigate {} in read-only mode.", agent.program(), shown_path(&braki::plain_path(&folder)));
    eprintln!(
        "The agent may send files it reads and any context notes to its provider. Braki keeps run notes locally."
    );
    if !settings.yes {
        if !io::stdin().is_terminal() {
            return Err("review the prompt with --plan and pass --yes to start non-interactively".into());
        }
        eprint!("Start this investigation? [y/N] ");
        let mut answer = String::new();
        io::stdin().read_line(&mut answer).map_err(|e| e.to_string())?;
        if !matches!(answer.trim().to_lowercase().as_str(), "y" | "yes") {
            return Ok(ExitCode::FAILURE);
        }
    }

    let (_, notes) = new_folder(&home()?.join("runs"), Path::new("architecture"))?;
    let processes = Arc::new(Processes::default());
    let stop = processes.clone();
    ctrlc::set_handler(move || {
        stop.stop();
        std::process::exit(130);
    })
    .map_err(|e| format!("can't listen for Ctrl+C: {e}"))?;
    let runner = Programs {
        folder,
        notes: notes.clone(),
        limit: Duration::try_from_secs_f64(settings.minutes * 60.0).map_err(|e| e.to_string())?,
        processes,
        watch: Some(Arc::new(|_, _, line| eprintln!("{}", clean(line)))),
    };
    let answer = runner.work(&job);
    // The worker can wake before the interrupt handler calls exit.
    if runner.processes.is_stopped() {
        return Ok(ExitCode::from(130));
    }
    let answer = answer?;
    let report = parse_report(&answer.result).map_err(|error| {
        format!("{error}\nRead the agent's reply in {}", shown_path(&notes.join("1-architecture-1.result.txt")))
    })?;
    let json = serde_json::to_string_pretty(&report).map_err(|e| e.to_string())?;
    let saved = notes.join("architecture.json");
    fs::write(&saved, &json).map_err(|e| e.to_string())?;
    eprintln!("Report saved at {}", shown_path(&saved));
    match output {
        Some("-") => crate::print(&json)?,
        Some(path) => {
            OpenOptions::new()
                .create_new(true)
                .write(true)
                .open(path)
                .and_then(|mut file| file.write_all(json.as_bytes()))
                .map_err(|e| e.to_string())?;
        }
        None => return editor::architecture(report, settings.open),
    }
    Ok(ExitCode::SUCCESS)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn checks_output_before_starting_a_provider() {
        assert!(check_destination(Some("Cargo.toml")).unwrap_err().contains("already exists"));
        assert!(check_destination(Some("Cargo.toml/out.json")).is_err());
        assert!(check_destination(Some("-")).is_ok());
    }

    #[test]
    fn accepts_explanations_around_a_single_report() {
        let text = r#"My analysis:
```json
{"version":1,"nodes":[{"name":"Service"}],"links":[]}
```
End of review."#;
        assert_eq!(parse_report(text).unwrap()["nodes"][0]["name"], "Service");
        assert!(parse_report("} {").is_err());
    }

    #[test]
    fn investigation_is_read_only_with_external_evidence() {
        let job = investigation(Agent::Gpt, Some("Billing belongs to a partner."));
        let Task::Prompt { can_edit, prompt, .. } = job.task else { panic!("expected a prompt") };
        assert!(!can_edit);
        assert!(prompt.contains("Billing belongs to a partner."));
        assert!(prompt.contains("inferred"));
        assert!(parse_report("not a report").is_err());
        assert!(parse_report(r#"{"version":1,"nodes":[],"links":[]}"#).is_err());
        assert!(parse_report(r#"{"version":1,"nodes":[{"name":"Service"}],"links":[]}"#).is_ok());
    }
}
