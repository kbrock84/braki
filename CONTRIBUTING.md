# Contributing to braki

Bug reports, ideas and pull requests are welcome. For a bug, the smallest `.braki` file that shows it helps most. For a bigger change, open an issue first, so that we can agree on it before you put the work in.

If you find a way around one of the [safety rules](README.md#what-keeps-it-safe), such as a script that runs without being allowed, please report it privately under **Security** on GitHub instead of in an issue.

## Set up

You need [Rust](https://rustup.rs) 1.88 or newer. Some tests also need [Node.js](https://nodejs.org) 22 and git.

```sh
git clone https://github.com/kbrock84/braki
cd braki
cargo run -- examples/checkout.braki
```

## Test

```sh
cargo test                           # the quick ones; also draws every example, and every one in the docs
cargo fmt --check
cargo clippy --all-targets
```

The rest covers TSX templates and `braki run`. It uses pretend agents, so it needs no accounts and costs nothing:

```sh
npm ci --prefix examples
cargo test -- --include-ignored
cargo bench                          # fails if anything gets much slower
```

Pull requests run all of these on Windows, macOS and Linux, except for `fmt` and `clippy`.

If you change how a real agent is started, also try it with that agent, on a cheap model and in a scratch folder. Check that it can read, that it can't write without `can edit`, and that with `can edit` it can't write outside its folder. Pretend agents can't show that.

## How it fits together

Drawing goes through these, in order:

| File                                                      | What it does                                             |
| --------------------------------------------------------- | -------------------------------------------------------- |
| [parse.rs](src/parse.rs)                                  | turns text into brackets and arrows                      |
| [resolve.rs](src/resolve.rs)                              | works out names, types and looks                         |
| [arrange.rs](src/arrange.rs), [layout.rs](src/layout.rs)  | places the boxes, from the inside out                    |
| [route.rs](src/route.rs)                                  | finds a way for the arrows and their labels              |
| [render.rs](src/render.rs)                                | writes SVG or HTML                                       |

Running a diagram is separate, and drawing never goes there:

| File                                                                                | What it does                                  |
| ----------------------------------------------------------------------------------- | --------------------------------------------- |
| [workflow/plan.rs](src/workflow/plan.rs)                                            | turns the diagram into steps                  |
| [workflow/runner.rs](src/workflow/runner.rs)                                        | decides what goes next                        |
| [workflow/agents.rs](src/workflow/agents.rs)                                        | starts agents and scripts                     |
| [running/approvals.rs](src/running/approvals.rs)                                    | remembers what was allowed                    |
| [running/terminal.rs](src/running/terminal.rs), [running/live.rs](src/running/live.rs) | ask and show, in the terminal or on the page |
| [running/server.rs](src/running/server.rs)                                          | serves that page                              |

The built-in types are written in braki, in [types.braki](src/types.braki), and most new ones only need a line there. Their icons are in [icons.rs](src/icons.rs). Text is measured by estimate, so no browser is involved.

## What to aim for

- **Easy to read first.** New syntax has to make sense to someone who has never seen braki. If a feature can be a word in `( )`, it doesn't need new punctuation.
- **Helpful mistakes.** An error points at the spot and says what to write instead.
- **Safe by default.** Drawing never runs anything. Results are data, and never become commands.
- **Update the docs with the code.** [The guide](docs/guide.md) is also what `braki guide` prints for LLMs, so keep it short.

## Dependencies

Braki has few, and each should earn its place. Their licenses must be permissive, such as MIT, Apache 2.0, BSD or Zlib. Nothing under the GPL, AGPL, LGPL or another copyleft license can go in, unless it also offers a permissive one. This lists them all:

```sh
cargo tree --target all --prefix none -f "{p}: {l}"
```

The tests on GitHub fail if a license isn't one of those. Icons and other art have to be your own work, or come with a license that permissive too.

## Release

The editor site isn't online yet, and the README and `braki --help` say so. Before removing those notes, deploy `web/dist` to [braki.dev](https://braki.dev) over HTTPS. Check that the public editor loads, pairs with a local CLI in a disposable folder and asks for approval on each run. The CLI opens that origin by default.

For local checks, follow the [frontend setup and structure plan](web/README.md). In a second terminal set `BRAKI_EDITOR_ORIGIN` to `http://127.0.0.1:4173` and run `cargo run -- edit path/to/folder`. Build the deployable site with `npm --prefix web run build`.

[![Blood release builds and native checks](docs/diagrams/release.braki.svg)](docs/diagrams/release.braki)

The Linux runners build static musl executables. The x64 runner also emits Blood LLVM IR and native C sources for Windows and macOS. Each target links with its own SDK and runs the resulting binary. All six must pass before packaging. The compiler, runtime, render.blood and musl notices travel with the platform packages.

1. Set the version in `blood/cli/package.blood`. Run `node blood/assets.mjs` to refresh the embedded version and merge the reviewed changes into `main`.
2. Rehearse with `gh workflow run release.yml --ref main`. It builds Windows, macOS and Linux, for x64 and ARM, then installs the finished npm package and runs it. Nothing is published.
3. Push a matching tag, such as `v0.1.0-beta.1`, on the commit you rehearsed. [The workflow](.github/workflows/release.yml) builds again and waits for approval in the `release` environment. Only a tag push can publish. A manual run stays a rehearsal even when it targets a tag.

In GitHub, configure the `release` environment with a required reviewer and a **tag** rule for `v*`. The npm job uses [trusted publishing](https://docs.npmjs.com/trusted-publishers/) with GitHub OIDC. Prereleases like `0.1.0-beta.1` use npm's `beta` tag and stable releases use `latest`.

On npm each platform is its own small package, such as `@braki/linux-x64`, with the licenses of everything built into it. `@braki/cli` installs the `braki` command and pulls in the package for the current machine. If publishing stops halfway, rerun the failed job to skip versions already published. A published version can never be replaced, so a fix needs a new one.

### First npm release

1. With npm 11.15+ and two-factor authentication enabled, download the rehearsal's seven tarballs with `gh run download RUN_ID -n npm -D tarballs`. Check the commit and version. A local `node npm/build.mjs` build only includes the host platform.
2. For each tarball, run `npm stage publish ./tarballs/FILE.tgz --access public --tag beta`. For new names, [staging](https://docs.npmjs.com/staged-publishing/) creates public placeholders. Review and approve the six platform packages on npm before approving `@braki/cli`.
3. Before the next npm release, configure each of the seven packages with `npm trust github PACKAGE --repo kbrock84/braki --file release.yml --env release --allow-publish`. Schedule this within two days of the first OIDC publish, when npm binds the configuration to the repository.

To try the packages locally, run the [Blood build](blood/README.md) on Ubuntu with `musl-dev` installed, then `bash npm/notices.sh`, then `node npm/build.mjs`.

## License

Braki is under [Apache 2.0](LICENSE), and so is anything you contribute to it.
