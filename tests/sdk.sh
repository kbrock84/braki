#!/usr/bin/env bash
# Build an independent step against this checkout and run the installed CLI.
set -euo pipefail
root=$(cd "$(dirname "$0")/.." && pwd)
runner=$(command -v "${1:-braki}")
if [[ $runner != /* ]]; then runner="$PWD/$runner"; fi
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
cd "$work"
cp -R "$root/blood/sdk" sdk
mkdir demo
sed 's/^    members:.*/    members: ["sdk", "demo"]/; /grants:/d' "$root/blood/workspace.blood" >workspace.blood
cat >demo/package.blood <<'EOF'
Package {
    name: "demo"
    entry: "demo.main"
    deps: [Dep { name: "braki_sdk", caps: [.Stdio] }]
}
EOF
cat >demo/main.blood <<'EOF'
namespace demo

@derive(std.Json)
struct Request { ticket:str }

@derive(std.Json)
struct Prior { copy:Request }

pub fn main()->u8 {
    provide { std.sys.Host } {
        if std.os.args().is_empty() {
            let req=braki_sdk.read<Request>(2048) ?? return braki_sdk.error_exit("Expected ticket")
            return braki_sdk.result(req)
        }
        let ctx=braki_sdk.read<Prior>() ?? return braki_sdk.error_exit("Missing result")
        braki_sdk.choice(if ctx.copy.ticket=="0123 Δ" {"match"} else {"different"},["match","different"])
    }
}
EOF
cat >flow.braki <<'EOF'
ticket = input("Ticket?")
copy = run("Copy", "./copy")
decide = run("Decide", "./copy route")
{ticket} > {copy} > {decide}
{decide:match} > [Correct]
{decide:different} > [Incorrect]
EOF
blood build demo.main -o copy
export BRAKI_HOME="$work/history"
"$runner" run flow.braki --yes --allow ./copy --allow "./copy route" --set 'ticket=0123 Δ' --json >trace
grep -q '"answer":"match"' trace
if printf '{}\n' | ./copy >out 2>err; then exit 1; fi
test ! -s out
grep -q 'Expected ticket' err
if printf '{"ticket":"%02500d"}' 1 | ./copy >out 2>err; then exit 1; fi
test ! -s out
echo "SDK round trip and input checks passed"
