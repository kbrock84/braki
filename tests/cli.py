"""Black-box checks against the exact executable under test. Providers are local fixtures."""
import json
import os
from pathlib import Path
import shutil
import signal
import subprocess
import sys
import tempfile
import time
import unittest

ROOT = Path(__file__).resolve().parents[1]
FIXTURES = ROOT / "tests/fixtures"
CLI = Path(sys.argv.pop(1) if len(sys.argv) > 1 else os.environ["BRAKI_BIN"]).resolve()
TICKET = (FIXTURES / "ticket.braki").read_text()


def invoke(*args, source="", cwd=ROOT, env=None, code=0, timeout=15):
    output = subprocess.run([CLI, *args], input=source, cwd=cwd, env=env, timeout=timeout,
                            text=True, encoding="utf8", capture_output=True)
    if (output.returncode == 0 if code is None else output.returncode != code):
        raise AssertionError(f"{args} exited {output.returncode}: {output.stderr}")
    return output


class Preview(unittest.TestCase):
    def test_links(self):
        src = 'store = (https://example.org)\ngroup[Sales](/team) { store[Shop] >(./cart) [Order] }'
        self.assertIn("<a href=", invoke("-", "-o", "-", source=src).stdout)
        svg = invoke("-", "--safe", "-o", "-", source=src).stdout
        self.assertRegex(svg, r"(?s)^<svg.*Shop.*Order")
        self.assertNotIn("href=", svg)

    def rejected(self, source, reason):
        for prefix in ([], ["check"]):
            out = invoke(*prefix, "-", "--safe", source=source, code=None)
            self.assertEqual(out.stdout, "")
            self.assertRegex(out.stderr, reason)

    def test_branch_limits(self):
        side = ", ".join(["[Item]"] * 33)
        short = ", ".join(["[Item]"] * 31)
        for src in (f"group[Orders] {{ {side} > {side} }}",
                    f"a = row {{ {side} }}\nb = row {{ {side} }}\n{{a}} > {{b}}",
                    f"row {{ row {{ {side} }} }} > row {{ {side} }}",
                    f"row {{ {side} }} > row {{ {short} }}\n[A] > [B] > [C]"):
            self.rejected(src, "too large to preview")

    def test_import_location(self):
        self.rejected('[Box]\nuse("./examples/checkout.braki")', 'stdin:2:.*not available')

    def test_no_execution(self):
        for args in (["run", "missing.braki"], ["-", "--allow-code"]):
            self.assertIn("--safe", invoke(*args, "--safe", code=2).stderr)


class Examples(unittest.TestCase):
    def test_documentation(self):
        sources = [path.read_text() for path in sorted((ROOT / "examples").glob("*.braki"))]
        for doc in ("README.md", "docs/guide.md"):
            blocks = (ROOT / doc).read_text().split("```braki\n")[1:]
            self.assertTrue(blocks, doc)
            sources.extend(block.split("```", 1)[0] for block in blocks)
        for source in sources:
            with self.subTest(source=source[:60]):
                out = invoke("-", "-o", "-", "--allow-code", source=source, cwd=ROOT / "examples")
                self.assertTrue(out.stdout.startswith("<svg"))

    def test_tsx_template(self):
        src = 'f = open("./custom-nodes/fancyNode.tsx")\nf[<Hi> | one] > f[Bye]'
        out = invoke("-", "-o", "-", "--allow-code", source=src, cwd=ROOT / "examples")
        self.assertIn("<strong>&lt;Hi&gt;</strong>", out.stdout)
        self.assertIn("<strong>Bye</strong>", out.stdout)


class View(unittest.TestCase):
    def test_noninteractive_edit(self):
        for args in (["edit"], ["edit", "--no-open"], ["view", "--browser"]):
            self.assertIn("--browser", invoke(*args, code=None).stderr)

    def test_crossings(self):
        src = "a = [A]\nb = [B]\nx = [X]\ny = [Y]\n{a} > {b}\n{x} > {y}\n{a} > {y}"
        one = invoke("view", "-", source=src).stdout
        two = invoke("view", "-", source=src + "\n{x} > {b}").stdout
        self.assertIn("A → Y", one)
        self.assertNotIn("X → B", one)
        self.assertIn("X → B", two)
        self.assertNotEqual(one.partition("Connections")[0], two.partition("Connections")[0])

    def test_detours(self):
        src = "a = [A]\nb = [B]\nc = [C]\n{a} > {b} > {c}\n{a} -skips ahead> {c}\n{c} -back again> {a}"
        graph = invoke("view", "-", source=src).stdout
        drawing = graph.partition("Connections")[0]
        self.assertIn("skips ahead", drawing)
        self.assertIn("back again", drawing)
        self.assertNotRegex(drawing, "(?m)^─|─$")
        self.assertIn("C → A  [back again]", graph)

    def test_static(self):
        graph = invoke("view", "web/src/diagram/software-factory.braki").stdout
        for expected in ("Software factory", "Build & review", "▼", "yes"):
            self.assertIn(expected, graph)
        self.assertNotIn("\x1b", graph)

    def test_no_templates(self):
        invoke("view", "examples/checkout.braki", "--allow-code", code=2)

    def test_no_unattended_tui(self):
        out = invoke("run", "examples/terminal.braki", "--tui", "--yes", code=2)
        self.assertIn("interactive terminal", out.stderr)
        self.assertEqual(out.stdout, "")


class Workspace(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        root = Path(temporary.name).resolve()
        self.work, self.bin, self.home = root / "work", root / "bin", root / "home"
        self.work.mkdir()
        self.bin.mkdir()
        self.env = dict(os.environ, BRAKI_HOME=str(self.home),
                        PATH=str(self.bin) + os.pathsep + os.environ["PATH"])
        self.env.pop("BRAKI_EDITOR_ORIGIN", None)
        shutil.copy(FIXTURES / "agent.cjs", self.bin)
        (self.bin / "show.cjs").write_text("console.log(JSON.stringify(process.argv.slice(2)))")
        for kind in ("claude", "codex", "grok", "opencode", "agy", "show"):
            script, arg = ("show.cjs", "") if kind == "show" else ("agent.cjs", kind)
            stub = self.bin / kind
            if os.name == "nt":
                stub.with_suffix(".cmd").write_text(f'@node "%~dp0{script}" {arg} %*\n')
            else:
                stub.write_text(f'#!/bin/sh\nexec node "$(dirname "$0")/{script}" {arg} "$@"\n')
                stub.chmod(0o755)

    def git(self, *args):
        return subprocess.check_output(["git", "-c", "user.name=test", "-c",
                                        "user.email=test@example.com", *args], cwd=self.work, text=True)

    def init_repo(self):
        self.git("init", "-q")
        self.git("add", ".")
        self.git("commit", "--allow-empty", "-qm", "start")

    def calls(self):
        log = self.bin / "calls.txt"
        return [json.loads(line) for line in log.read_text().splitlines()] if log.exists() else []

    def flow(self, source, *args, prefix=("run", "flow.braki", "--yes"), code=0):
        (self.work / "flow.braki").write_text(source)
        return invoke(*prefix, *args, cwd=self.work, env=self.env, code=code)

    def start(self, *args):
        child = subprocess.Popen([CLI, *args], cwd=self.work, env=self.env, text=True,
                                 stdin=subprocess.DEVNULL, stderr=subprocess.PIPE)
        self.addCleanup(child.stderr.close)
        self.addCleanup(child.wait, timeout=5)
        self.addCleanup(child.kill)
        return child


class Workflows(Workspace):
    @unittest.skipUnless(os.name == "posix", "POSIX signals")
    def test_interrupt(self):
        (self.bin / "codex").write_text(
            '#!/bin/sh\nif [ "$1" = --version ]; then exit 0; fi\necho $$ > agent.pid\nexec /bin/sleep 10\n')
        child = self.start("architecture", ".", "--yes", "--agent", "gpt", "-o", "out.json")
        pid = self.work / "agent.pid"
        until = time.monotonic() + 5
        while not pid.exists() or not pid.read_text().strip():
            self.assertIsNone(child.poll())
            self.assertLess(time.monotonic(), until)
            time.sleep(.02)
        child.send_signal(signal.SIGINT)
        self.assertEqual(child.wait(timeout=5), 130)
        until = time.monotonic() + 2
        with self.assertRaises(ProcessLookupError):
            while time.monotonic() < until:
                os.kill(int(pid.read_text()), 0)
                time.sleep(.02)

    def test_harness_catalog_and_verification(self):
        def inventory(code=0):
            return invoke("harnesses", "--json", cwd=self.work, env=self.env, code=code)

        rows = {row["agent"]: row for row in json.loads(inventory().stdout)["harnesses"]}
        self.assertEqual(rows["gpt"], dict(agent="gpt", program="codex", installed=True, models=[]))
        self.assertFalse(self.home.exists())
        self.home.mkdir()
        catalog = self.home / "models.json"
        for value in ({"unknown": []}, {"gpt": [{"id": "--flag"}]},
                      {"gpt": [{"id": "one"}, {"id": "one"}]},
                      {"opencode": [{"id": "no-provider"}]},
                      {"grok": [{"id": "one", "efforts": ["low", "low"]}]}):
            catalog.write_text(json.dumps(value))
            self.assertIn("models.json", inventory(2).stderr)
        catalog.write_text(json.dumps({"gpt": [{"id": "one", "efforts": ["high"]}]}))
        self.assertEqual(json.loads(inventory().stdout)["harnesses"][0]["models"],
                         [dict(id="one", efforts=["high"])])
        step = 'prompt("Inspect", "Read")(model one, effort high)'
        check = ("--agent", "gpt", "--plan", "--verify")
        self.assertIn("effort high", self.flow(step, *check).stderr)
        self.assertIn("effort", self.flow(step.replace("high", "low"), *check, code=1).stderr)
        self.assertIn("model", self.flow(step.replace("one", "two"), *check, code=1).stderr)
        self.assertIn("model", self.flow(step.replace("prompt", "claude"), *check, code=1).stderr)
        self.flow(step, "--verify", code=2)
        self.flow(step, *check, "--allow-code", code=2)
        (self.bin / "codex.broken").touch()
        self.flow(step, "--agent", "gpt", "--plan")
        self.assertIn("doesn't start", self.flow(step, *check, code=1).stderr)
        self.assertEqual(self.calls(), [])
        self.assertFalse((self.home / "runs").exists())

    def test_codex_model_snapshot(self):
        def models(*args, code=0, override=False):
            result = invoke("harnesses", "--json", *args, cwd=self.work, env=self.env, code=code)
            if code:
                self.assertNotIn("private notice", result.stderr)
                return
            self.assertEqual(result.stderr, "")
            payload = json.loads(result.stdout)
            if "--sync-codex" in args:
                self.assertIs(payload["codexOverride"], override)
            else:
                self.assertNotIn("codexOverride", payload)
            return payload["harnesses"][0]["models"]

        self.env["EXPECT_BRAKI_VERSION"] = invoke("--version").stdout.strip().split()[1]
        calls = self.bin / "discovery.txt"
        self.assertEqual(models(), [])
        self.assertFalse(calls.exists())
        expected = [dict(id=name, efforts=["low", "max"]) for name in ("gpt-6-luna", "gpt-5.6-luna")]
        self.assertEqual(models("--sync-codex"), expected)
        self.assertEqual(models(), expected)
        step = 'gpt("Inspect")(model gpt-6-luna, effort max)'
        check = ("--plan", "--verify")
        self.flow(step, *check)
        self.flow(step.replace("max", "high"), *check, code=1)
        self.flow(step.replace("gpt-6-luna", "hidden"), *check, code=1)
        self.flow(step.replace("gpt(", "claude("), *check, code=1)
        self.assertEqual(self.calls(), [])
        self.assertEqual(calls.read_text().splitlines(), ["initialize", "initialized", "model/list", "model/list"])
        self.flow(step)
        args = self.calls()[-1]["args"]
        self.assertEqual(args[args.index("--model") + 1], "gpt-6-luna")
        self.assertIn('model_reasoning_effort="max"', [args[i+1] for i,a in enumerate(args) if a == "--config"])

        # A partial, duplicate or invalid list cannot replace the last good snapshot.
        for failure in ("error", "gpt-6-luna", "--flag"):
            self.env["TEST_CODEX"] = failure
            models("--sync-codex", code=2)
            self.assertEqual(models(), expected)
        del self.env["TEST_CODEX"]
        manual = self.home / "models.json"
        manual.write_text('{"claude":[{"id":"other"}]}')
        self.assertEqual(models(), expected)
        self.assertEqual(models("--sync-codex"), expected)
        for choices in ([], [dict(id="custom", efforts=[])]):
            original = json.dumps({"gpt": choices})
            manual.write_text(original)
            self.assertEqual(models("--sync-codex", override=True), choices)
            self.assertEqual(models(), choices)
            self.assertEqual(manual.read_text(), original)
            self.flow(step, *check, code=1)
        human = invoke("harnesses", "--sync-codex", cwd=self.work, env=self.env)
        self.assertIn("models.json still takes precedence", human.stderr)
        self.flow(step, "--sync-codex", code=2)

    def test_agent_effort_arguments(self):
        for agent, flag in (("claude", "--effort"), ("gpt", "--config"),
                            ("grok", "--reasoning-effort"), ("agy", "--effort"), ("opencode", None)):
            with self.subTest(agent=agent):
                self.flow(f'{agent}("Read")(model localdev/tiny, effort high)')
                args = self.calls()[-1]["args"]
                expected = "localdev/tiny" if flag else "localdev/tiny#high"
                self.assertEqual(args[args.index("--model") + 1], expected)
                if agent == "gpt":
                    self.assertNotIn("--effort", args)
                    configs = [args[i + 1] for i, arg in enumerate(args) if arg == "--config"]
                    self.assertIn('model_reasoning_effort="high"', configs)
                elif flag:
                    self.assertEqual(args[args.index(flag) + 1], "high")
                else:
                    self.assertNotIn("--effort", args)

    @unittest.skipIf(os.name == "nt", "POSIX executable modes")
    def test_verify_uses_copy_at_head_and_invocation_prefix(self):
        sub = self.work / "sub"
        sub.mkdir()
        check = sub / "checks"
        check.write_text("#!/bin/sh\nexit 0\n")
        check.chmod(0o755)
        (sub / "alias").symlink_to("checks")
        self.init_repo()
        graph = sub / "plan.braki"
        graph.write_text('a = gpt("Edit")(can edit)\nb = run("Test", "./checks")\n{a} > {b}\n')

        def verify(*options, code=0):
            return invoke("run", graph.name, "--plan", "--verify", *options, cwd=sub, env=self.env, code=code)

        check.rename(sub / "local-only")
        verify()
        verify("--here", code=1)
        graph.write_text(graph.read_text().replace("./checks", "./alias"))
        verify()
        graph.write_text(graph.read_text().replace("./alias", "./local-only"))
        self.assertIn("in HEAD", verify(code=1).stderr)
        verify("--here")
        (sub / "local-only").chmod(0o601)
        if not os.access(sub / "local-only", os.X_OK):
            verify("--here", code=1)
        self.assertEqual(self.calls(), [])
        self.assertFalse(self.home.exists())

    def test_verify_checks_paths_and_here(self):
        for path in ("./missing", str(self.work / "missing")):
            self.flow(f'run("Check", "{path}")', "--plan", "--verify", code=1)
        self.init_repo()
        self.env["BRAKI_HOME"] = str(self.work / "private")
        out = self.flow('gpt("Edit")(can edit)', "--here", "--plan", "--verify", code=1)
        self.assertIn("from here", out.stderr)
        self.assertFalse(self.calls())

    def test_bad_agent_options(self):
        for step in ('gpt("Check")(effort high)', 'run("echo")(model one, effort high)',
                     'gpt("Check")(model one, model two)', 'gpt("Check")(model one, effort -v)',
                     'gpt("Check")(model one, effort high, effort low)'):
            self.flow(step, "--plan", code=1)
        self.assertEqual(self.calls(), [])

    def test_grok_unified_inventory(self):
        def inventory(*flags, code=0, override=False):
            out = invoke("harnesses", "--json", *flags, cwd=self.work, env=self.env, code=code)
            if not code:
                info = json.loads(out.stdout)
                self.assertIs(info.get("grokOverride", False), override)
                return next(h["models"] for h in info["harnesses"] if h["agent"] == "grok")

        self.assertEqual(inventory(), [])
        log = self.bin / "discovery.txt"
        self.assertFalse(log.exists())
        models = [dict(id=id, efforts=[]) for id in ("default", "g-1", "gemini-2", "gpt-3.2")]
        self.assertEqual(inventory("--sync-grok"), models)
        self.assertEqual(inventory(), models)
        source = '\n'.join(f'check{i} = grok("Review {i}", "Read")(model {m["id"]})'
                           for i, m in enumerate(models[1:]))
        source += '\n{check0} > {check1} > {check2}'
        self.flow(source, "--plan", "--verify")
        self.flow(source.replace("g-1", "missing"), "--plan", "--verify", code=1)
        self.flow(source, "--sync-grok", code=2)
        self.assertEqual(log.read_text().splitlines(), ["grok models"])
        self.assertFalse(self.calls())
        self.flow(source)
        calls = self.calls()
        self.assertEqual([c["kind"] for c in calls], ["grok"] * 3)
        self.assertEqual([c["args"][c["args"].index("--model")+1] for c in calls],
                         ["g-1", "gemini-2", "gpt-3.2"])
        for broken in ("failed", "login required", "Available models:", "Available models:\n - same\n - same",
                       "Available models:\n - valid\n - bad id", "Available models:\n - --flag"):
            self.env["GROK_FIXTURE"] = broken
            inventory("--sync-grok", code=2)
            self.assertEqual(inventory(), models)
        del self.env["GROK_FIXTURE"]
        (self.home / "models.json").write_text('{"grok":[]}')
        self.assertEqual(inventory("--sync-grok", override=True), [])
        self.assertEqual(inventory(override=True), [])

    def test_agy_inventory(self):
        def inventory(*flags, code=0):
            out = invoke("harnesses", "--json", *flags, cwd=self.work, env=self.env, code=code)
            if not code:
                return next(h for h in json.loads(out.stdout)["harnesses"] if h["agent"] == "agy")
        self.assertEqual(inventory(), dict(agent="agy", program="agy", installed=True, models=[]))
        models = [dict(id="gemini-demo", efforts=["low", "high"]), dict(id="plain-id", efforts=[])]
        self.assertEqual(inventory("--sync-agy")["models"], models)
        for order in ("plain-id\tSimple\nplain-id-high\tSimple (High)", "plain-id-high\tSimple (High)\nplain-id\tSimple"):
            self.env["AGY_FIXTURE"] = order
            self.assertEqual(inventory("--sync-agy")["models"], [dict(id="plain-id", efforts=["high"])])
        del self.env["AGY_FIXTURE"]
        self.assertEqual(inventory("--sync-agy")["models"], models)
        for broken in ("not a catalog", "bad id\tText", "same\tone\nsame\ttwo"):
            self.env["AGY_FIXTURE"] = broken
            inventory("--sync-agy", code=2)
            self.assertEqual(inventory()["models"], models)
        step = 'agy("Check")(model gemini-demo, effort high)'
        self.flow(step, "--verify", "--plan")
        self.flow(step.replace("high", "max"), "--verify", "--plan", code=1)
        (self.home / "models.json").write_text('{"agy":[]}')
        self.assertEqual(inventory()["models"], [])
        self.flow(step, "--sync-agy", code=2)
        self.assertEqual(self.calls(), [])

    def test_agy_workflow(self):
        self.init_repo()
        out = self.flow("""a = prompt("Review", "REVIEW files")(model gemini-demo, effort low)
b = agy("Revise", "WRITE ${a}")(can edit)
{a:not yet} > {b}
{a:good} > [Done]""", "--agent", "agy", "--json")
        read, write = self.calls()
        self.assertEqual(write["prompt"], "WRITE round 1")
        self.assertFalse((self.work / "made.txt").exists())
        self.assertNotIn("secret-token-123", out.stdout + out.stderr)
        results = [r for r in map(json.loads, out.stdout.splitlines()) if r["event"] == "finished"]
        self.assertEqual([(r["result"], r["tokens"]) for r in results], [("round 1", 15), ("agy was here", 15)])
        for call in (read, write):
            args = call["args"]
            self.assertIn("--disable-slash-commands", args)
            self.assertNotIn("--dangerously-skip-permissions", args)
            self.assertNotIn(call["prompt"], args)
            deny = json.loads(args[args.index("--settings")+1])["permissions"]["deny"]
            self.assertIn("command(*)", deny)
            self.assertIn("mcp(*)", deny)
            self.assertEqual("write_file(*)" in deny, call is read)
            self.assertEqual("accept-edits" in args, call is write)
        for bad in ["FAIL", "DUPLICATE"]:
            self.flow(f'agy("Test", "{bad}")', code=1)
        self.flow('a = agy("Check", "NO_SCHEMA")\n{a:yes} > [Done]', code=1)

    def test_opencode(self):
        self.init_repo()
        self.flow('''a = prompt("Review", "REVIEW files")(model localdev/tiny)
b = opencode("Revise", "WRITE ${a}")(can edit, model localdev/build)
{a:not yet} > {b}
{a:good} > [Done]''', "--agent", "opencode", "--json")
        plan, build = self.calls()
        common = ["run", "--standalone", "--format", "json", "--agent"]
        self.assertEqual(plan["args"], common + ["plan", "--model", "localdev/tiny"])
        self.assertEqual(build["args"], common + ["build", "--model", "localdev/build"])
        self.assertEqual(build["prompt"], "WRITE round 1")
        self.assertFalse((self.work / "made.txt").exists())

    def test_opencode_edit_example(self):
        source = (ROOT / "examples/opencode-edit.braki").read_text()
        self.init_repo()
        for choice, modes in (("no", ["plan"]), ("yes", ["plan", "build", "plan"])):
            with self.subTest(approve=choice):
                before = len(self.calls())
                self.flow(source, "--set", "request=Add a test", "--set", "approve=" + choice)
                calls = self.calls()[before:]
                self.assertEqual([c["args"][-1] for c in calls], modes)
                self.assertTrue(all(c["kind"] == "opencode" for c in calls))

    def test_ticket_example(self):
        # Exercise the real workflow in a fresh worktree without generated files.
        for folder in ("blood", "docs", "src"):
            shutil.copytree(ROOT / folder, self.work / folder, ignore=shutil.ignore_patterns(".blood", "assets.blood"))
        (self.work / "examples").mkdir()
        shutil.copy(ROOT / "examples/ticket.braki", self.work / "examples")
        self.init_repo()
        out = invoke("run", "examples/ticket.braki", "--yes", "--json", "--set", "ticket=T-1", "--set", "ship=no",
                     "--allow", "node blood/test.mjs", "--allow", "git diff", cwd=self.work, env=self.env, timeout=120)
        events = [json.loads(line) for line in out.stdout.splitlines()]
        tests = [e for e in events if e["event"] == "finished" and e["step"] == "tests"]
        self.assertEqual([e["code"] for e in tests], [0])
        self.assertRegex(tests[0]["result"] + tests[0]["errors"], r"passed=[1-9]\d* failed=0")
        self.assertEqual([c["kind"] for c in self.calls()], ["claude", "codex", "grok"])

    def test_provider_loop(self):
        out = self.flow(TICKET, "--set", "ticket=T-1", "--json", "--allow", "show ${review} ${fix}")
        calls = self.calls()
        self.assertEqual([c["kind"] for c in calls], ["claude", "codex", "grok", "codex", "grok"])
        self.assertEqual(calls[0]["prompt"], "Look at T-1")
        self.assertEqual(calls[1]["prompt"], "Fix: claude was here / ")
        self.assertEqual(calls[3]["prompt"], "Fix: claude was here / round 1")
        for index, flags in enumerate((
            {"--tools": "Read,Glob,Grep", "--setting-sources": "user"},
            {"--sandbox": "read-only", "--model": "gpt-6-luna"},
            {"--sandbox": "read-only", "--tools": "read_file,grep,list_dir", "--deny": "MCPTool"},
        )):
            args = calls[index]["args"]
            for flag, expected in flags.items():
                self.assertIn((flag, expected), list(zip(args, args[1:])))
        self.assertIn("--strict-mcp-config", calls[0]["args"])
        self.assertIn("--ignore-user-config", calls[1]["args"])
        self.assertIn('"not yet","good"', " ".join(calls[2]["args"]))
        events = list(map(json.loads, out.stdout.splitlines()))
        left = [event for event in events if event["event"] == "left"]
        events = [event for event in events if event["event"] != "left"]
        self.assertEqual((left[2]["answer"], left[2]["to"][0]), ("not yet", "fix"))
        self.assertEqual(len(events), 12)
        self.assertEqual((events[5]["step"], events[5]["answer"]), ("review", "not yet"))
        self.assertEqual(events[-1]["result"], '["round 2","codex was here"]')
        self.assertNotIn("secret-token", out.stderr)
        for log in self.home.rglob("*"):
            if log.is_file():
                self.assertNotIn(b"secret-token", log.read_bytes())

    def test_permissions(self):
        for prefix in (("flow.braki",), ("check", "flow.braki"), ("run", "flow.braki", "--plan")):
            self.flow(TICKET, prefix=prefix)
        run = ("run", "flow.braki")
        out = self.flow(TICKET, "--set", "ticket=1", prefix=run, code=None)
        self.assertIn("nobody is here to agree", out.stderr)
        self.assertFalse(self.calls())
        self.assertFalse((self.home / "runs").exists())
        source = 'run("Show", "show hi")'
        self.assertIn('pass --allow "show hi"', self.flow(source, code=None).stderr)
        self.assertIn("nobody is here", self.flow(source, "--allow", "show", code=None).stderr)
        self.assertIn("'no-such-thing', which isn't installed",
                      self.flow('a = run("x", "no-such-thing")', code=None).stderr)
        (self.bin / "claude.broken").touch()
        source = 'claude("Look", "x") > gpt("Fix", "x")(can edit) > run("Test", "no-such-thing")'
        error = self.flow(source, "--live", "--no-open", prefix=run, code=None).stderr
        self.assertNotIn("answer on the page", error)
        for expected in ("'Look' needs claude", "doesn't start", "'Fix' can change files", "'no-such-thing'"):
            self.assertIn(expected, error)
        self.assertIn("Look: gpt", self.flow('prompt("Look", "x")', "--plan", prefix=run).stderr)

    def last_result(self, out):
        events = list(map(json.loads, out.stdout.splitlines()))
        return json.loads(next(e["result"] for e in reversed(events) if e["event"] == "finished"))

    def test_arguments_roundtrip(self):
        command = "show ${a} 'and ${a}'"
        source = f'a = input("a")\nrun("Show", "{command}") > [end]'
        for value in ("two words", "x & y", 'x" & y & "', "x | y", "$(notes)", "`note`",
                      "%PATH% %CD%", "^& notes", "a\\\" b' c", "x > made.txt"):
            out = self.flow(source, "--set", "a=" + value, "--json", "--allow", command)
            self.assertEqual(self.last_result(out), [value, "and " + value])
            self.assertFalse((self.work / "made.txt").exists())

    def test_edit_scope(self):
        source = 'gpt("Write", "WRITE")(can edit) > run("Show", "show done")'
        self.assertIn("--here", self.flow(source, "--allow", "show done", code=None).stderr)
        self.assertFalse(self.calls())
        self.assertFalse(self.home.exists())
        self.init_repo()
        self.assertIn("changes are on the branch braki/flow-", self.flow(source, "--allow", "show done").stderr)
        self.assertIn("workspace-write", self.calls()[0]["args"])
        self.assertFalse((self.work / "made.txt").exists())
        copies = self.git("worktree", "list", "--porcelain").splitlines()
        copy = next(Path(line[9:]) for line in copies if line.startswith("worktree ") and line[9:] != str(self.work))
        self.assertEqual((copy / "made.txt").read_text(), "by the agent")
        self.assertNotIn("changes are on", self.flow('gpt("Read", "only look")(can edit)').stderr)
        self.assertEqual(len(self.git("worktree", "list").splitlines()), 2)
        self.assertEqual(len(self.git("branch", "--list", "braki/*").splitlines()), 1)
        self.assertIn("changes are on", self.flow('claude("Trick", "RELINK")(can edit)').stderr)
        self.flow('gpt("Write", "WRITE")(can edit)', "--here")
        self.assertTrue((self.work / "made.txt").exists())

    def test_failure_and_timeout(self):
        out = self.flow('gpt("Try", "BREAK") > claude("Next", "x")', code=None)
        self.assertIn("Codex stopped: no such model", out.stderr)
        self.assertEqual(len(self.calls()), 1)
        error = self.flow('claude("Try", "BREAK")', code=None).stderr
        self.assertIn("it gave no answer", error)
        self.assertNotIn("secret-token", error)
        src = 'a = claude("Judge", "LIE")\n{a:up} > [x]\n{a:down} > [y]'
        self.assertIn("chose 'whatever'", self.flow(src, code=None).stderr)
        fork = 'a = [go]\n{a} > claude("Wait", "HANG")\n{a} > grok("Fail", "BREAK")'
        self.assertIn("'Fail' didn't work", self.flow(fork, code=None).stderr)
        out = self.flow('claude("Wait", "HANG")', "--minutes", "0.02", code=None)
        self.assertIn("--minutes allows more", out.stderr)

    def test_structured_results(self):
        (self.work / "step.js").write_text(r"""
const given = JSON.parse(require('fs').readFileSync(0, 'utf8'));
if (!given.look) console.log(JSON.stringify({ title: 'Login', owner: { name: 'Ana' }, tags: ['ui', 'p1'] }));
else if (process.argv[2] === 'fail') { console.error('oh no'); process.exit(3); }
else console.log([given.look.owner.name, given.id, 'done'].join('\n'));
""")
        show = "show ${look.title} ${look.tags.1} ${try.err} ${try.code}"
        source = '''id = input("Which?")
look = run("Look", "node step.js")
try = run("Try", "node step.js fail")
judge = run("Judge", "node step.js")
{look} > {try}
{try:failed} > {judge}
{judge:done} > run("Show", "SHOW")
{judge:not done} > run("Never", "show never")'''.replace("SHOW", show)
        out = self.flow(source, "--json", "--set", "id=0123", "--allow", "node step.js",
                        "--allow", "node step.js fail", "--allow", show)
        self.assertEqual(self.last_result(out), ["Login", "p1", "oh no", "3"])
        self.assertIn(r'"Ana\n0123\ndone"', out.stdout)
        source = 'run("Look", "node no-such-file.js") > run("Never", "show never")'
        error = self.flow(source, "--allow", "node no-such-file.js", code=None).stderr
        self.assertIn("ended with code 1", error)
        self.assertIn("no-such-file", error)
        self.assertNotIn("\n> Never", error)


if __name__ == "__main__":
    unittest.main()
