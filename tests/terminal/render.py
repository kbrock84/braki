"""Smoke test Braki's real terminal output without a graphical desktop."""
import base64
import fcntl
import os
import pty
import re
import select
import struct
import subprocess
import sys
import tempfile
import termios
import time
import zlib
from contextlib import contextmanager

cli = sys.argv[1]
end = b"\x1b[?2026l"


def resize(fd, cols, rows):
    fcntl.ioctl(fd, termios.TIOCSWINSZ, struct.pack("HHHH", rows, cols, 0, 0))


@contextmanager
def session(args, term="xterm-kitty", **env):
    master, slave = pty.openpty()
    resize(slave, 100, 28)
    settings = dict(os.environ, TERM=term, TERM_PROGRAM="", COLORTERM="truecolor",
                    TMUX="", STY="", NVIM="", NO_COLOR="", BRAKI_RENDERER="auto")
    settings.update(env)
    with subprocess.Popen([cli, *args], stdin=slave, stdout=slave, stderr=slave, env=settings) as p:
        try:
            yield master
            os.write(master, b"\x03")
            assert p.wait(timeout=5) in (0, 130)
        finally:
            if p.poll() is None:
                p.kill()
            os.close(slave)
            os.close(master)


def frame(fd, keys=b""):
    if keys:
        os.write(fd, keys)
    data = bytearray()
    deadline = time.monotonic() + 5
    while end not in data.split(b"\x1b[?2026h")[-1] or b"\x1b[?2026h" not in data:
        if not select.select([fd], [], [], max(0, deadline - time.monotonic()))[0]:
            raise AssertionError(f"no complete frame: {data[-120:]!r}")
        data.extend(os.read(fd, 65536))
    return bytes(data[data.rfind(b"\x1b[?2026h"):])


def check_layer(data, cols=100, rows=28):
    header = re.search(rb"\x1b_Ga=T,z=-1073741825,f=24,o=z,s=(\d+),v=(\d+),c=(\d+),r=(\d+),", data)
    assert header, data[-150:]
    w, h, c, r = map(int, header.groups())
    assert (c, r) == (cols, rows)
    chunks = re.findall(rb"\x1b_G[^;]*?m=[01];([^\x1b]*)\x1b\\", data)
    rgb = zlib.decompress(b"".join(base64.b64decode(chunk, validate=True) for chunk in chunks))
    assert len(rgb) == w * h * 3 and rgb != rgb[:3] * (w * h)
    return rgb


with tempfile.TemporaryDirectory() as home:
    os.environ.update(XDG_CONFIG_HOME=home, BRAKI_HOME=home)
    view = ["view", "examples/checkout.braki"]
    with session(view) as fd:
        data = frame(fd)
        assert b"Shopper" not in data and b"\x1b[?1003h" in data
        check_layer(data)
        check_layer(frame(fd, b"\x1b[C"))
        resize(fd, 52, 15)
        compact = frame(fd)
        assert b"Checkout" in compact and b"\x1b[?1003l" in compact
        check_layer(compact, 52, 15)
    with session(view) as fd:
        frame(fd)
        resize(fd, 128, 38)
        check_layer(frame(fd), 128, 38)
        assert b"\x1b[?1006l" in frame(fd, b"\x1b[<0;6;28M")
        assert b"\x1b[?1006h" in frame(fd, b"m")
    with session(["edit", "examples"]) as fd:
        check_layer(frame(fd))
        check_layer(frame(fd, b"checkout\r"))
        assert b"Graph actions" in frame(fd, b" ")
        frame(fd, b"q")
        check_layer(frame(fd, b"q"))
    # Add from the block palette, save through the real editor, then
    # verify the file. The palette and bottom toolbar are clickable.
    sample = os.path.join(home, "demo.braki")
    with open(sample, "w") as out:
        out.write("diagram[Demo]\nstart = [Start]\n")
    with session(["edit", sample]) as fd:
        frame(fd)
        # Let the bounds change between drag and release.
        for event in (b"\x1b[<0;50;15M", b"\x1b[<32;65;16M", b"\x1b[<0;65;16m"):
            check_layer(frame(fd, event))
        resize(fd, 128, 38)
        check_layer(frame(fd), 128, 38)
        assert b"Block name" in frame(fd, b"\x1b[<0;6;24M\x1b[<0;6;24m")
        check_layer(frame(fd, b"Check status\r"), 128, 38)
        check_layer(frame(fd, b"\x1b[<0;98;37M"), 128, 38)
        with open(sample) as saved:
            source = saved.read()
            assert "Check status" in source and "// @position start " in source
    with session(["run", "examples/terminal.braki", "--tui"]) as fd:
        data = frame(fd)
        check_layer(data)
    with session(view, "xterm-256color") as fd:
        assert b"\x1b_G" not in frame(fd)
    with session(view, "xterm-256color", TERM_PROGRAM="WezTerm") as fd:
        assert b"\x1b_G" not in frame(fd)
    with session(view, "xterm-256color", TERM_PROGRAM="WezTerm", BRAKI_RENDERER="kitty") as fd:
        check_layer(frame(fd))
    with session(view, NVIM="/tmp/nvim.sock") as fd:
        assert b"\x1b_G" not in frame(fd)
    with session(view, NO_COLOR="1") as fd:
        assert b"\x1b_G" not in frame(fd)

    # Test saved selection across processes and both run renderers.
    assert b"neoblood" in subprocess.check_output([cli, "theme"])
    subprocess.check_call([cli, "theme", "neoblood"])
    run = ["run", "examples/terminal.braki", "--tui"]
    with session(view, "xterm-256color") as fd:
        data = frame(fd)
        assert b"38;2;255;38;59m" in data and b"48;2;14;13;15m" in data
    with session(run, "xterm-256color") as fd:
        data = frame(fd)
        assert b"38;2;255;38;59m" in data and b"48;2;14;13;15m" in data
    with session(run) as fd:
        data = frame(fd)
        assert b"38;2;255;38;59m" in data
        assert bytes.fromhex("0e0d0f") in check_layer(data)
    subprocess.check_call([cli, "theme", "new", "clone"])
    subprocess.check_call([cli, "theme", "clone"])
    os.environ.pop("WT_SESSION", None)
    with session(run, "xterm-256color", COLORTERM="") as fd:
        assert b"38;5;" in frame(fd)
    with session(run, NO_COLOR="1") as fd:
        data = frame(fd)
        assert b"\x1b_G" not in data and b"38;" not in data
print("Terminal rendering passed")
