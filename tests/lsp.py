"""Check a real Blood CLI over stdio, including unsaved text and byte framing."""
import json
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory


command = [str(Path(sys.argv[1]).resolve()), "lsp"]


def frame(method, id=None, **params):
    obj = dict(jsonrpc="2.0", method=method, params=params)
    if id is not None:
        obj["id"] = id
    data = json.dumps(obj, ensure_ascii=False).encode()
    return f"Content-Length: {len(data)}\r\n\r\n".encode() + data


def exchange(cwd, *messages):
    result = subprocess.run(command, input=b"".join(messages), capture_output=True,
                            cwd=cwd, timeout=10, check=True)
    assert not result.stderr, result.stderr
    data = result.stdout
    while data:
        header, data = data.split(b"\r\n\r\n", 1)
        assert header.startswith(b"Content-Length: ")
        length = int(header.split(b":")[1])
        obj = json.loads(data[:length])
        assert obj["jsonrpc"] == "2.0"
        yield obj
        data = data[length:]


main = {"uri": "untitled:🌙.braki"}
other = {"uri": "file:///missing.braki"}


def change(version, text, **extra):
    return frame("textDocument/didChange", textDocument=dict(main, version=version),
                 contentChanges=[dict(text=text, **extra)])


def diagnostics(reply, doc, version):
    assert reply["method"] == "textDocument/publishDiagnostics"
    params = reply["params"]
    assert params["uri"] == doc["uri"] and params.get("version") == version
    return params["diagnostics"]


with TemporaryDirectory() as cwd:
    # A large first message crosses the server's read buffer. All remaining
    # messages are sent together, including stale and unsupported range edits.
    replies = exchange(
        cwd,
        frame("initialize", 'id"1', capabilities={}, padding="a" * 65000),
        frame("initialized"),
        frame("textDocument/didOpen", textDocument=dict(main, version=1, text="[🌙] > {")),
        frame("textDocument/didOpen", textDocument=dict(other, version=4, text='use("test.braki")')),
        frame("textDocument/didChange", textDocument=dict(main, version=2),
              contentChanges=[{"text": "[middle]"}, {"text": "[🌙] > [B]"}]),
        change(1, "invalid"),
        change(3, "invalid", range={}),
        frame("textDocument/documentSymbol", 2, textDocument=main),
        change(4, 'run("step","touch executed")'),
        change(5, 'run("step","touch executed") <> [box]'),
        frame("textDocument/didClose", textDocument=main),
        frame("textDocument/documentSymbol", 3, textDocument=main),
        frame("unsupported", 4),
        frame("shutdown", 5),
        frame("exit"),
    )
    init, opened, imported, fixed, outline, valid, workflow, closed, empty, unknown, stop = replies
    caps = init["result"]["capabilities"]
    assert init["id"] == 'id"1' and caps["positionEncoding"] == "utf-16"
    assert caps["textDocumentSync"] == 1 and caps["documentSymbolProvider"]
    error, = diagnostics(opened, main, 1)
    assert error["severity"] == 1 and error["source"] == "braki"
    assert error["range"] == {"start": {"line": 0, "character": 7},
                              "end": {"line": 0, "character": 8}}
    assert "standalone" in diagnostics(imported, other, 4)[0]["message"]
    assert not diagnostics(fixed, main, 2)
    assert outline["id"] == 2 and [s["name"] for s in outline["result"]] == ["🌙", "B"]
    location = outline["result"][1]["location"]
    assert location["uri"] == main["uri"]
    assert location["range"]["start"] == {"line": 0, "character": 7}
    assert not diagnostics(valid, main, 4)
    issue = diagnostics(workflow, main, 5)[0]
    assert issue["message"].startswith("Workflow: ") and "both ways" in issue["message"]
    assert issue["range"]["start"] == issue["range"]["end"]
    assert not (Path(cwd) / "executed").exists()
    assert not diagnostics(closed, main, None)
    assert empty["result"] == [] and unknown["error"]["code"] == -32601
    assert stop["id"] == 5 and stop["result"] is None

for message in (frame("exit"), b"Content-Length: 8388609\r\n\r\n", b"Content-Length: 3\r\n\r\n{"):
    failed = subprocess.run(command, input=message, capture_output=True, timeout=5)
    assert failed.returncode == 1 and not failed.stdout
print("Braki LSP exchange passed")
