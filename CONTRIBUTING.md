# Contributing to braki

Bug reports, ideas and pull requests are welcome. For a bug, the smallest `.braki` file that shows it helps most. For a bigger change, open an issue first, so that we can agree on it before you put the work in.

If you find a way around one of the [safety rules](README.md#what-keeps-it-safe), such as a script that runs without being allowed, please report it privately under **Security** on GitHub instead of in an issue.

## Set up

Follow the [Blood build](blood/README.md) on Linux or WSL with Node 22.12+, Python 3 and Git. Run the checks from the repository root.

```sh
npm --prefix examples ci
node blood/test.mjs
export BRAKI_BIN="$PWD/target/blood/braki"
python3 tests/cli.py
python3 tests/live.py
python3 benches/speed.py
```

The [complete CI workflow](docs/github.md#run-this-repositorys-checks) also exercises the browser, image renderer, language server and terminal. Review its commands before running it.

## Where things live

- [Blood library](blood/braki) holds the language, rendering, workflow planning and execution.
- [Native CLI](blood/cli) owns the terminal, local files, provider processes and browser bridge.
- [Wasm](blood/wasm) and [preview](blood/preview) expose the library to browser and image clients.
- [Built-in types](src/types.braki) and [icons](blood/braki/icons.blood) define the standard vocabulary. The CLI embeds [components](src/components.js) and the [live page](src/running/page).

## What to aim for

- **Easy to read first.** New syntax has to make sense to someone who has never seen braki. If a feature can be a word in `( )`, it doesn't need new punctuation.
- **Helpful mistakes.** An error points at the spot and says what to write instead.
- **Safe by default.** Drawing never runs anything. Results are data, and never become commands.
- **Update the docs with the code.** [The guide](docs/guide.md) is also what `braki guide` prints for LLMs, so keep it short.

## Dependencies

Keep dependencies small and permissively licensed. Review new origins and licenses in `blood/package.lock`. Update [the notice collector](npm/notices.sh) when adding a dependency. Include the license for any third-party artwork.

## Release

For local checks, follow the [frontend setup and structure plan](web/README.md). In a second terminal set `BRAKI_EDITOR_ORIGIN` to `http://127.0.0.1:4173` and run `target/blood/braki edit --browser path/to/folder`. Build the deployable site with `npm --prefix web run build`.

[![Blood release builds and native checks](docs/diagrams/release.braki.svg)](docs/diagrams/release.braki)

The Linux runners build static musl executables. The x64 runner also emits Blood LLVM IR and native C sources for Windows and macOS. Each target links with its own SDK and runs the resulting binary. All six must pass before packaging. The compiler, runtime, render.blood and musl notices travel with the platform packages.

### Development builds

A push to `main` prepares the next SemVer patch for the CLI, library, Wasm and preview packages. The development suffix stays `-dev`. For example, `0.1.0-beta.1` becomes `0.1.1-dev`, then `0.1.2-dev`. The CLI reports the same version to users, Codex and npm. The website has its own version.

Once all six platforms and the npm installation check pass, the [release workflow](.github/workflows/release.yml) pushes the version commit and annotated `v` tag together. It skips a build if `main` has advanced. GitHub Actions needs permission to update `main` and create `v*` tags. A rejected push leaves both refs unchanged. Rerun the failed job after correcting permissions.

Each day the release workflow checks Blood, render.blood and direct npm dependencies for newer patches. To run it immediately, select `refresh_patches` on `main`. The [resolver](tools/patches/update.mjs) compares numeric patches within one major, minor and channel. Blood follows stable compiler tags. The renderer follows `-dev` tags. A missing or moved tag stops the update. npm uses each locked major and minor. Changes to the dependency graph require review. The same action also updates the bundled CLI pins when called from Neoblood.

The resolver has read-only access. It verifies archive checksums, refreshes the Blood lockfile and hands one fixed diff to the build jobs. Only the tested pins and the new development version can land together. Empty updates skip the builds. New package permissions require an explicit change.

Pull requests and ordinary manual runs rehearse the checked-in version. Run `bash tools/dev-release.sh current` to inspect it, or `bash tools/test-dev-release.sh` to test versioning against a local Git remote.

### Publishing to npm

Development tags do not automatically publish to npm. Choose one of the following paths.

- To publish a development build, start `gh workflow run release.yml --ref v0.1.1-dev -f publish_npm=true` with the exact tag. The new run builds and tests that tag before requesting approval.
- For an explicit stable, beta, minor or major release, set the same version in `blood/{cli,braki,preview,wasm,sdk}/package.blood` in a reviewed change. Push a matching non-development tag on that commit. For example, tag version `0.2.0` as `v0.2.0`. The tag must match the package version.
- To rehearse without publishing, run `gh workflow run release.yml --ref main` or supply a tag and leave `publish_npm` disabled.

In GitHub, configure the `release` environment with a required reviewer and a **tag** rule for `v*`. The npm job uses [trusted publishing](https://docs.npmjs.com/trusted-publishers/) with GitHub OIDC. The first SemVer prerelease identifier sets the npm channel. Both `-dev` and `-dev.1` require manual publication. `-beta-dev` uses the separate `beta-dev` channel. Build metadata is ignored when choosing the channel. Stable releases use `latest`.

On npm each platform is its own small package, such as `@braki/linux-x64`, with the licenses of everything built into it. `@braki/cli` installs the `braki` command and pulls in the package for the current machine. If publishing stops halfway, rerun the failed job to skip versions already published. A published version can never be replaced, so a fix needs a new one.

### First npm release

1. With npm 11.15+ and two-factor authentication enabled, download the rehearsal's seven tarballs with `gh run download RUN_ID -n npm -D tarballs`. Check the commit and version. A local `node npm/build.mjs` build only includes the host platform.
2. For a development release, run `npm stage publish ./tarballs/FILE.tgz --access public --tag dev` for each tarball. For a beta, use `--tag beta`. For new names, [staging](https://docs.npmjs.com/staged-publishing/) creates public placeholders. Review and approve the six platform packages on npm before approving `@braki/cli`.
3. Before the next npm release, configure each of the seven packages with `npm trust github PACKAGE --repo kbrock84/braki --file release.yml --env release --allow-publish`. Schedule this within two days of the first OIDC publish, when npm binds the configuration to the repository.

To try the packages locally, run the [Blood build](blood/README.md) on Ubuntu with `musl-dev` installed, then `bash npm/notices.sh`, then `node npm/build.mjs`.

## License

Braki is under [Apache 2.0](LICENSE), and so is anything you contribute to it.
