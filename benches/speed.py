"""Time full text-to-SVG renders. Pass a case substring to run a subset."""
import os
from pathlib import Path
import subprocess
import sys
import time


def random_below(seed):
    def below(n):
        nonlocal seed
        seed = seed * 48271 % 2147483647
        return seed % n
    return below


def ref(i):
    return f"{{n{i}}}"


def nodes(n, start=0):
    return "".join(f"n{start+i} = [Node {i}]\n" for i in range(n))


def flow(n):
    pick = random_below(11)
    source = nodes(n)
    for i in range(1, n):
        source += f"{ref(i-1-pick(min(i, 4)))} > {ref(i)}\n"
        if i % 5 == 0:
            source += f"{ref(i)} -again> {ref(i-1-pick(min(i, 12)))}\n"
    return source


def groups(count, size):
    pick = random_below(13)
    source = "".join(f"group[Group {g}] {{\n{nodes(size, g*size)}}}\n" for g in range(count))
    for i in range(count * size):
        source += f"{ref(i)} > {ref(i//size*size + pick(size))}\n"
        if i % 3 == 0:
            source += f"{ref(i)} -calls> {ref(pick(count*size))}\n"
    return source


def grid(side):
    pick = random_below(17)
    source = nodes(side*side) + "grid {\n"
    for row in range(side):
        source += ", ".join(ref(row*side + col) for col in range(side)) + "\n"
    return source + "}\n" + "".join(f"{ref(i)} > {ref(pick(side*side))}\n" for i in range(side*side))


def arrows(n, count, sequence=False):
    pick = random_below(19 if sequence else 7)
    label = "message " if sequence else "l"
    prefix = "diagram(sequence)\n" if sequence else ""
    return prefix + nodes(n) + "".join(
        f"{ref(pick(n))} -{label}{i}> {ref(pick(n))}\n" for i in range(count))


def cases():
    yield "checkout example", Path("examples/checkout.braki").read_text(), 10
    for n, limit in [(30, 10), (300, 100), (1000, 400)]:
        yield f"flowchart {n}", flow(n), limit
    yield "groups 8x6", groups(8, 6), 50
    yield "groups 40x10", groups(40, 10), 500
    yield "chain 3000", nodes(3000) + " > ".join(map(ref, range(3000))), 800
    yield "tree 1000", nodes(1000) + "".join(f"{ref((i-1)//3)} > {ref(i)}\n" for i in range(1, 1000)), 250
    yield "hub 300", nodes(300) + "".join(f"{ref(i)} > {{n0}}\n" for i in range(1, 300)), 120
    yield "grid 20x20", grid(20), 1500
    yield "sequence 1000", arrows(12, 1000, True), 50
    for n, edges, limit in [(50, 80, 60), (150, 250, 400), (400, 600, 1000)]:
        yield f"tangle {n}, {edges} arrows", arrows(n, edges), limit


def main(filters):
    cli = os.environ.get("BRAKI_BIN", "target/blood/braki")
    passed = True
    for name, source, limit in cases():
        if filters and not any(f in name for f in filters):
            continue
        data = source.encode()
        best = float("inf")
        start = time.perf_counter()
        while time.perf_counter() - start < .30:
            before = time.perf_counter()
            svg = subprocess.check_output([cli, "-", "-o", "-"], input=data, timeout=20, stderr=subprocess.PIPE)
            best = min(best, 1000 * (time.perf_counter() - before))
            if not svg.startswith(b"<svg"):
                raise ValueError(f"{name} returned no SVG")
        print(f"{name:24} {best:8.1f} ms   limit {limit:5} ms", flush=True)
        passed &= best <= limit
    return 0 if passed else 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
