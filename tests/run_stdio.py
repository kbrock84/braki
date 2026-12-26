"""Exercise the attached runner with a real fork, join, question and refusal."""
import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path
from threading import Timer
from time import sleep

cli = Path(sys.argv[1]).resolve()
# Isolate all notes and approvals from the developer's account.
home = tempfile.TemporaryDirectory()
os.environ["BRAKI_HOME"] = home.name


def attach(root, args, replies, env=None):
    # Keep stdin open during execution, as an attached editor does.
    events = []
    answers = iter(replies)
    with subprocess.Popen([cli, "run", *args, "--stdio"], cwd=root, env=env,
                          stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                          stderr=subprocess.DEVNULL, text=True) as proc:
        timeout = Timer(10, proc.kill)
        timeout.start()
        try:
            for line in proc.stdout:
                event = json.loads(line)
                events.append(event)
                if event["type"] in ("question", "rejected"):
                    item = next(answers, None)
                    if item is None:
                        proc.stdin.close()
                    else:
                        i, answer = item
                        proc.stdin.write(json.dumps(dict(id=i, answer=answer)) + "\n")
                        proc.stdin.flush()
            code = proc.wait()
            assert code >= 0
            return code, events
        finally:
            timeout.cancel()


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
        code, events = attach(root, ["job.braki", "--allow", "echo left", "--allow", "echo right"], answers)
        assert events[0] == {"type": "hello", "version": 1}
        assert events[1]["edges"] == [[0, 2], [1, 2]]
        assert events[2]["kind"] == "permission" and not events[2]["always"]
        return code, events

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
        code, events = attach(root, ["agent.braki"], [(1, "yes"), (2, choice)],
                              dict(os.environ, PATH=folder + ":" + os.environ["PATH"]))
        assert any(e.get("agent") == "gpt" and e["prompt"] == "Read the tests" for e in events), events
        assert not events[-1]["worked"] and code
        assert (root / "sent").exists() == (choice == "yes")
        assert not any(e["type"] == "finished" for e in events)
print("Per-agent refusal and nonzero exit after partial output passed")

if sys.platform.startswith("linux"):
    with tempfile.TemporaryDirectory() as folder:
        root = Path(folder)
        # Force the downstream input beyond pipe capacity. A command may
        # fill stdout first, ignore stdin entirely or close stdout early.
        (root / "large.py").write_text("print('x' * 256000)")
        (root / "slow.braki").write_text(
            'diagram[Pipe](down)\na = run("Send", "python3 large.py")\n'
            'b = run("Read", "python3 wait.py")\n{a} > {b}\n'
        )
        args = ["slow.braki", "--allow", "python3 large.py", "--allow", "python3 wait.py"]
        (root / "wait.py").write_text(
            "import json,sys\nprint('y' * 256000, flush=True)\n"
            "assert json.load(sys.stdin)['a'] == 'x' * 256000\n"
        )
        code, events = attach(root, args, [yes])
        assert code == 0 and events[-1]["worked"]
        # A closed reader should not terminate the parent with SIGPIPE.
        (root / "wait.py").write_text("import os;os.close(0);print('ignored')")
        code, events = attach(root, args, [yes])
        assert code == 0 and events[-1]["worked"]
        # Regression: the cancellation may share one pipe read with approval.
        (root / "batch.braki").write_text('run("Wait", "sleep 1")')
        with subprocess.Popen([cli, "run", "batch.braki", "--stdio", "--allow", "sleep 1"],
                              cwd=root, stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                              stderr=subprocess.DEVNULL, text=True) as proc:
            for line in proc.stdout:
                if json.loads(line)["type"] == "question":
                    proc.stdin.write('{"id":1,"answer":"yes"}\n{"type":"cancel"}\n')
                    proc.stdin.flush()
                    break
            assert proc.wait(timeout=3) == 130
        for cancel in (True, False):
            setup = "os.close(1);os.close(0);" if cancel else ""
            (root / "wait.py").write_text(
                "import os,time,pathlib;" + setup +
                "pathlib.Path('pid').write_text(str(os.getpid()));time.sleep(5)"
            )
            with subprocess.Popen([cli, "run", *args, "--stdio"],
                                  cwd=root, stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                                  stderr=subprocess.DEVNULL, text=True) as proc:
                for line in proc.stdout:
                    e = json.loads(line)
                    if e["type"] == "question":
                        proc.stdin.write(json.dumps(dict(id=e["id"], answer="yes")) + "\n")
                        proc.stdin.flush()
                    if e["type"] == "started" and e["step"] == 1:
                        break
                marker = root / "pid"
                for _ in range(100):
                    if marker.exists() and marker.stat().st_size:
                        break
                    sleep(.02)
                pid = int(marker.read_text())
                marker.unlink()
                if cancel:
                    proc.stdin.write('{"type":"cancel"}\n')
                    proc.stdin.flush()
                else:
                    proc.stdin.close()
                assert proc.wait(timeout=3) == 130
                assert not Path(f"/proc/{pid}").exists(), "running step outlived Braki"
    print("Active child cancellation and disconnect passed")
