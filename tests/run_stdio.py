"""Exercise the attached runner with a real fork, join, question and refusal."""
import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path

cli = Path(sys.argv[1]).resolve()
# Isolate all notes and approvals from the developer's account.
home = tempfile.TemporaryDirectory()
os.environ["BRAKI_HOME"] = home.name
with tempfile.TemporaryDirectory() as folder:
    root = Path(folder)
    (root / "job.braki").write_text("""diagram[Parallel](down)
a = run("Left", "echo left")
b = run("Right", "echo right")
join = run("Join", "echo joined")
{a} > {join}
{b} > {join}
""")

    def run(*answers):
        proc = subprocess.run([cli, "run", "job.braki", "--stdio", "--allow", "echo left",
                               "--allow", "echo right"], cwd=root, capture_output=True, text=True,
                              timeout=10, input="".join(json.dumps(dict(id=i, answer=a)) + "\n"
                                                        for i, a in answers))
        events = [json.loads(line) for line in proc.stdout.splitlines()]
        assert events[0] == {"type": "hello", "version": 1}
        assert events[1]["edges"] == [[0, 2], [1, 2]]
        assert events[2]["kind"] == "permission" and not events[2]["always"]
        return proc.returncode, events

    yes = (1, "yes")
    code, events = run(yes, yes, (2, "yes"))
    assert code == 0 and events[-1]["worked"]
    assert any(e["type"] == "rejected" and e["id"] == 2 for e in events)
    assert [(e["type"], e["step"]) for e in events if e["type"] in ("started", "finished")] == [
        ("started", 0), ("started", 1), ("finished", 0), ("finished", 1),
        ("started", 2), ("finished", 2)]
    for answers in [(), ((1, "no"),), (yes,), (yes, (2, "no")), (yes, (2, "always"))]:
        code, events = run(*answers)
        assert code and not any(e.get("name") == "join" and e["type"] == "started" for e in events)
    for arg in ["--live", "--tui", "--allow-code", "--yes", "--plan", "--json"]:
        assert subprocess.run([cli, "run", "job.braki", "--stdio", arg], cwd=root,
                              capture_output=True, input=b"", timeout=5).returncode
print("Attached run, fork/join, stale answer, refusal, EOF and mode conflicts passed")

# An installed CLI may produce a plausible answer and then fail (issue 42).
# The consumer must see a failure, even when a message preceded the exit.
with tempfile.TemporaryDirectory() as folder:
    root = Path(folder)
    agent = root / "codex"
    agent.write_text("""#!/bin/sh
if [ "$1" = --version ]; then exit 0; fi
cat > sent
echo '{"type":"item.completed","item":{"type":"agent_message","text":"partial"}}'
exit 7
""")
    agent.chmod(0o755)
    (root / "agent.braki").write_text('diagram[Review](down)\na = gpt("Inspect", "Read the tests")\n{a} > [End]\n')
    for choice in ("no", "yes"):
        proc = subprocess.run([cli, "run", "agent.braki", "--stdio"], cwd=root,
                              env=dict(os.environ, PATH=folder + ":" + os.environ["PATH"]),
                              capture_output=True, text=True, timeout=8,
                              input='{"id":1,"answer":"yes"}\n{"id":2,"answer":"' + choice + '"}\n')
        events = [json.loads(line) for line in proc.stdout.splitlines()]
        assert any(e.get("agent") == "gpt" and e["prompt"] == "Read the tests" for e in events), events
        assert not events[-1]["worked"] and proc.returncode
        assert (root / "sent").exists() == (choice == "yes")
        assert not any(e["type"] == "finished" for e in events)
print("Per-agent refusal and nonzero exit after partial output passed")
