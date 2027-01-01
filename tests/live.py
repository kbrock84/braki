"""Drive the loopback editor and run pages without launching a browser."""
from http.client import HTTPConnection
import json
from queue import Queue
from threading import Thread
import time
import unittest

from cli import Workspace


def listen(child):
    lines = Queue()

    def read():
        for line in child.stderr:
            lines.put(line.strip())
        lines.put(None)

    Thread(target=read, daemon=True).start()

    def next_line(prefix=""):
        while True:
            line = lines.get(timeout=10)
            if line is None:
                raise AssertionError(f"Missing {prefix}")
            if line.startswith(prefix):
                return line[len(prefix):]

    return next_line


class Page:
    def __init__(self, case, log):
        self.case = case
        link = log("answer on the page: http://127.0.0.1:")
        self.port, self.key = link.split("/#")
        connection = HTTPConnection("127.0.0.1", int(self.port), timeout=10)
        case.addCleanup(connection.close)
        connection.request("GET", "/events", headers={"X-Braki-Key": self.key})
        self.events = connection.getresponse()
        case.addCleanup(self.events.close)
        case.assertEqual(self.events.status, 200)

    def event(self, kind):
        for line in self.events:
            if line.strip():
                data = json.loads(line)
                if data["type"] == kind:
                    return data
        self.case.fail(f"Missing {kind} event")

    def post(self, path, body, status=200):
        return self.case.post(self.port, self.key, path, body, status)

    def answer(self, answer):
        question = self.event("question")
        self.post("answer", {"id": question["id"], "answer": answer})
        return question


class Live(Workspace):
    def post(self, port, key, path, body, status=200, origin=None):
        connection = HTTPConnection("127.0.0.1", int(port), timeout=10)
        try:
            headers = {"X-Braki-Key": key}
            if origin:
                headers["Origin"] = origin
            connection.request("POST", "/" + path, json.dumps(body), headers)
            with connection.getresponse() as reply:
                raw = reply.read()
                self.assertEqual(reply.status, status, raw)
                return raw
        finally:
            connection.close()

    def live(self, source=None):
        if source:
            (self.work / "flow.braki").write_text(source)
        child = self.start("run", "flow.braki", "--live", "--no-open")
        return child, Page(self, listen(child))

    def test_editor_permissions(self):
        editor = self.start("edit", "--browser", "--no-open")
        log = listen(editor)
        greeting = log()
        self.assertIn("Allowing ", greeting)
        self.assertNotIn("\\\\?\\", greeting)
        site = "https://braki.dev"
        port, key = log(site + "/#connect=").split(".")
        self.post(port, "wrong", "files", {}, 403, site)
        self.post(port, key, "files", {}, 403, "https://example.org")

        def request(path, body):
            return self.post(port, key, path, body, origin=site)

        source = 'run("Show", "show hello") > ask("Proceed?")'
        saved = json.loads(request("save", {"name": "flow.braki", "source": source}))
        body = {"name": "flow.braki", "version": saved["version"]}
        child, page = self.live()
        folder = page.event("plan")["folder"]
        self.assertEqual(page.answer("always")["question"], "Start?")
        self.assertEqual(page.answer("always")["question"], "Can I run this?")
        self.assertEqual(page.answer("yes")["question"], "Proceed?")
        self.assertTrue(page.event("ended")["worked"])
        self.assertEqual(child.wait(timeout=5), 0)

        # Command approval survives, but a paired site must ask to start every run.
        for start in ("yes", "no"):
            until = time.monotonic() + 10
            while json.loads(request("files", {})).get("running"):
                self.assertLess(time.monotonic(), until)
                time.sleep(.02)
            self.assertNotIn(b"#", request("run", body))
            page = Page(self, log)
            self.assertNotEqual(page.key, key)
            self.assertEqual(page.event("plan")["folder"], folder)
            question = page.event("question")
            self.assertEqual(question["question"], "Start?")
            self.assertEqual(question["always"], "")
            page.post("answer", {"id": question["id"], "answer": "always"}, 409)
            page.post("answer", {"id": question["id"], "answer": start})
            if start == "yes":
                self.assertEqual(page.answer("yes")["question"], "Proceed?")
                self.assertTrue(page.event("ended")["worked"])
            else:
                self.assertEqual(page.event("ended")["said"], "not started")

    def test_approval_lifecycle(self):
        child, page = self.live('run("Show", "show hello") > ask("Accept result?")')
        start = page.event("question")
        page.post("answer", {"id": start["id"] + 1, "answer": "yes"}, 409)
        page.post("answer", {"id": start["id"], "answer": "yes"})
        self.assertEqual(page.event("answered")["id"], start["id"])
        permission = page.answer("yes")
        self.assertEqual(page.event("answered")["id"], permission["id"])
        page.event("started")
        decision = page.answer("no")
        self.assertEqual(page.event("answered")["id"], decision["id"])
        end = page.event("ended")
        self.assertFalse(end["worked"])
        self.assertIn("Accept result?", end["said"])
        self.assertNotEqual(child.wait(timeout=5), 0)

    def test_page(self):
        broken = self.bin / "claude.broken"
        broken.touch()
        child, page = self.live('prompt("Review", "SAY reviewed")')
        self.assertEqual(page.event("plan")["steps"][0]["what"], "gpt")
        page.answer("no")
        self.assertNotEqual(child.wait(timeout=5), 0)
        broken.unlink()

        script = self.work / "first.js"
        script.write_text("console.log('original')")
        child, page = self.live('a = run("First", "node first.js")\nb = run("Second", "show second")\n[Start] > {a}, {b}')
        page.answer("yes")
        self.assertEqual(page.answer("yes")["command"], "node first.js")
        second = page.event("question")
        script.write_text("require('fs').writeFileSync('ran.txt', 'changed')")
        page.post("answer", {"id": second["id"], "answer": "yes"})
        self.assertFalse(page.event("ended")["worked"])
        self.assertNotEqual(child.wait(timeout=5), 0)
        self.assertFalse((self.work / "ran.txt").exists())

        source = '''who = input("Who?", "Ana")
hi = run("Say hi", "show ${who}")
go = ask("Go on?", "It said ${hi}")
{hi} > {go}
{go:yes} > gpt("Look", "SAY fine")
{go:no} > end[Stop]'''
        child, page = self.live(source)
        plan = page.event("plan")
        self.assertEqual(len(plan["steps"]), 4)
        self.assertIn('data-step="0"', plan["light"])
        page.post("stop", {}, 409)
        self.assertEqual(page.answer("yes")["question"], "Start?")
        self.assertEqual(page.answer("<b>Bo</b>")["default"], "Ana")
        self.assertEqual(page.answer("yes")["command"], "show '<b>Bo</b>'")
        self.assertEqual(page.event("line")["text"], '["<b>Bo</b>"]')
        self.assertIsNone(page.event("finished").get("answer"))
        self.assertEqual(page.answer("yes")["details"], 'It said ["<b>Bo</b>"]')
        self.assertEqual(page.event("left")["answer"], "yes")
        self.assertEqual(page.event("line")["text"], "fine")
        self.assertEqual(page.event("finished")["tokens"], 15)
        self.assertTrue(page.event("ended")["worked"])
        self.assertEqual(child.wait(timeout=5), 0)

        child, page = self.live(source)
        page.answer("no")
        self.assertEqual(page.event("ended")["said"], "not started")
        self.assertNotEqual(child.wait(timeout=5), 0)
        child, page = self.live('claude("Wait", "HANG")')
        page.answer("yes")
        page.event("started")
        begin = time.monotonic()
        page.post("stop", {})
        self.assertFalse(page.event("ended")["worked"])
        self.assertEqual(child.wait(timeout=5), 130)
        self.assertLess(time.monotonic() - begin, 5)


if __name__ == "__main__":
    unittest.main()
