# Write a Braki step in Blood

A step is an executable. It reads a JSON object from standard input, writes its result on standard output, then exits. Braki owns scheduling, approval and retries. The calling project owns the executable and any permissions it needs. The optional `braki_sdk` package needs only standard I/O. Other languages can use [the same contract](guide.md#scripts).

[![Step input, output and branching](diagrams/sdk.braki.svg)](diagrams/sdk.braki)

## Install and update

In a standalone Blood package, choose a Braki release containing `blood/sdk` or a full commit ID. Replace REVISION with that tag or SHA.

```sh
blood pkg add github:kbrock84/braki@REVISION --name=braki_sdk --path=blood/sdk --caps=Stdio
blood pkg info braki_sdk
```

Commit the manifest and lockfile. To upgrade, change the tag or revision in the manifest, run `blood pkg update`, review the lock diff, rebuild your step and replay a sample. The SDK versions follow Braki releases. The CLI can update separately because this uses ordinary `run()` steps.

## Write a command

```blood
namespace ticket

@derive(std.Json)
struct Inputs { issue:str }

@derive(std.Json)
struct Result { label:str }

pub fn main()->u8 {
    provide { std.sys.Host } {
        let input=braki_sdk.read<Inputs>() ?? return braki_sdk.error_exit("Expected issue")
        braki_sdk.result(Result {label:"Review ${input.issue}"})
    }
}
```

Build the program as `./ticket` and run this graph from the directory containing the executable.

```braki
issue = input("Which issue?")
look = run("Lookup", "./ticket")
{issue} > {look} > ask("Review this issue?", "${look.label}")
```

- `read<T>()` reads the complete map once. The default budget is 8 MiB. Pass a byte limit as the first argument to override it. `decode<T>(text)` accepts a supplied JSON object for tests. Declare the fields you need and defaults for those that may be absent. The step receives all previous results, including earlier loop iterations.
- `result(value)` prints one JSON value. Use objects or arrays for structured data. Braki keeps other output as text. A bare JSON string keeps its quote characters downstream. Put strings such as `0123` inside a result object to preserve them exactly.
- `choice(value,["ready","repair"])` prints a single allowed outcome. Use a separate decision step to branch on a field while preserving a structured result. Braki matches the last nonempty line. Reserve `failed` for a nonzero exit.
- `error_exit(message)` prints a diagnostic on stderr and returns 1. Return the helper's exit status from `main`. A nonzero exit stops the graph unless a `:failed` edge handles it.

Keep credentials out of the graph and step output. Braki records stdout and stderr. An executable runs with the user's OS access and needs their trust. Keep the program and operation literal and treat all input as data.

## Check the contract

From Braki's repository run `bash tests/sdk.sh /path/to/braki`. This builds an independent consumer against the checkout, exercises a real graph with UTF-8 and a leading-zero identifier, and tests missing and oversized input. No agent account is needed.
