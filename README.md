<p align="center"><img src="docs/assets/banner.png" alt="Blood Anything — Migrate to Blood, layer by layer." width="100%"></p>

<p align="center">
  <a href="https://github.com/hacimertgokhan/blood-anything/actions/workflows/test.yml"><img src="https://github.com/hacimertgokhan/blood-anything/actions/workflows/test.yml/badge.svg" alt="CI status"></a>
  <a href="https://github.com/anomalyco/blood/releases/tag/v0.0.30"><img src="https://img.shields.io/badge/Blood-0.0.30-b8203c" alt="Blood 0.0.30"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-475569" alt="MIT license"></a>
</p>

<p align="center">
  <a href="https://hacimertgokhan.github.io/blood-anything/">Website</a> ·
  <a href="#try-a-two-layer-migration">Quick start</a> ·
  <a href="examples/">Examples</a> ·
  <a href="CONTRIBUTING.md">Contribute</a> ·
  <a href="https://github.com/hacimertgokhan/blood-anything/discussions">Discussions</a>
</p>

## Blood Anything

Move a project to [Blood](https://github.com/anomalyco/blood) one layer at a time. Keep the original executable available, compare both versions on the same inputs, and switch each caller when its dependencies are ready.

The CLI runs locally with zero npm dependencies. A [coding agent](skills/blood-anything/SKILL.md) or a developer writes the implementation. The CLI plans the work, creates the package, captures behavior and checks the result.

## Try a two-layer migration

Use Node.js 22.12+ and [Blood 0.0.30](https://github.com/anomalyco/blood/releases/tag/v0.0.30). Blood is pre-alpha. A different compiler may require source changes.

```sh
git clone https://github.com/hacimertgokhan/blood-anything.git
cd blood-anything
npm link
blood-anything doctor
blood-anything selftest
```

The self-test introduces an off-by-one error in a payment input limit. Blood's arithmetic tests still pass. Replaying the original catches the changed exit code. The test restores the implementation, verifies two executables, then edits the lower layer and checks that both routes fall back to JavaScript.

To inspect the same [example](examples/fees) yourself, start in the repository root.

```sh
cd examples/fees
blood-anything analyze .
blood-anything record fees
blood-anything gate fees
blood-anything record total
blood-anything enable total
blood-anything run total -- 10020
# 10520
blood-anything map
blood-anything disable total
```

Both Blood programs import the [fee library](examples/fees/blood-ports/fees/core/fee.blood). The upper layer declares its prerequisite in [layer.json](examples/fees/blood-ports/total/layer.json). Editing the library invalidates both verifications.

## Explore the examples

Run [all 42 cases](examples/) with `sh examples/check.sh` from the repository root. The examples use JavaScript and Python 3.

| Project | Learn how to |
| --- | --- |
| [Payment totals](examples/fees/) | Share a Blood library across two dependent executables |
| [URL slugs](examples/slug/) | Preserve Python string behavior for punctuation and non-ASCII input |
| [Shipping quotes](examples/shipping/) | Check exact JSON output, integer rounding and error codes |

## Start in your project

Run commands from the project root. Add `.blood-anything/` to your project's ignore file. Review the original command and use safe fixtures before executing it.

```sh
blood-anything analyze . --json
blood-anything bridge slug -- python3 slug.py
```

Edit `blood-ports/slug/layer.json` to describe how callers use your program.

```json
{
  "original": ["python3", "slug.py"],
  "sourceFiles": ["slug.py"],
  "dependsOn": [],
  "cases": [
    {"args": ["A Title"]},
    {"args": [""]},
    {"args": ["café"]},
    {"args": [], "stdin": "from stdin\n"}
  ]
}
```

1. Run `blood-anything record slug` to capture the original. Recording runs each case twice in fresh processes and rejects inconsistent output. Arguments follow the fixed command and stdin is UTF-8 text.
2. Implement the boundary in `blood-ports/slug/port/main.blood`. Replace the failing scaffold test. Keep the same argument order and output conventions.
3. Run `blood-anything diff slug`. The first disagreement includes the input, field and a preview of each result. A mismatch returns a nonzero status.
4. Run `blood-anything gate slug`. It checks prerequisite approvals, replays the original, runs Blood check, lint, test and build, then compares exit status, stdout and stderr byte for byte.
5. Use `blood-anything enable slug` to repeat verification and select the Blood binary for `blood-anything run slug -- "A Title"`. Use `disable slug` to restore the original. Existing application callers need explicit wiring.
6. Set `"dependsOn": ["slug"]` in the next layer. Declare actual Blood imports separately in the package manifests. Run integration tests at each step.

### Wrap a function

For a JavaScript export or Python module, save an array of argument lists in `inputs.json`, for example `[[2,3],[0,0],[-1,4]]`. Choose the command for your runtime.

```sh
blood-anything wrap sum-js js ./math.mjs add inputs.json
blood-anything wrap sum-py py maths add inputs.json
```

Each generated adapter receives one JSON argument such as `[2,3]` and prints the result followed by a newline. Use JSON-compatible values and deterministic functions. For custom exceptions, stateful interactions, services or other languages, supply an executable driver through `bridge`.

## Work with an agent

Install the CLI first. Copy [skills/blood-anything](skills/blood-anything) into the target project's `.agents/skills/` for Codex or `.cursor/skills/` for Cursor. For Claude Code, start `claude --plugin-dir /absolute/path/to/blood-anything`.

> Use blood-anything to map this repository. Port the first pure layer to Blood, preserve the original, add edge cases and run the gate. Show the first mismatch and the final verification before switching any callers.

## Inspect progress

| Command | Result |
| --- | --- |
| `plan` | Show configured layers in dependency order without executing them |
| `verify` | Validate all baselines, then gate layers in order and stop at the first failure |
| `map` or `status` | Dependencies, case counts, verification and active routes |
| `drift NAME` | Check whether the original still matches the saved baseline |
| `fuzz NAME 50` | Compare 50 mutations of text or numeric inputs on both programs |
| `bench NAME` | Gate first, then measure five runs of each full case set, including process startup |
| `report NAME` | Markdown summary for review |
| `log NAME` | Local event history in JSON Lines format |

## Coverage and limits

- Analysis uses file extensions and import heuristics. It groups cycles and estimates dependency depth for local JS/TS and Python imports, quoted includes and Ruby relative imports. Other recognized files receive a language label and risk hints. Inspect dynamic imports, aliases, generated code and files over 1 MiB manually.
- Any language with an executable driver can use the comparison workflow. A passing gate covers the selected examples. File changes, database writes, network effects and UI behavior need their own assertions. Fuzzing is a basic mutation check and may send malformed inputs.
- Commands run with your permissions and inherited environment. Use trusted projects and isolated data. Recording, benchmarking and replay can repeat side effects. Captures contain raw output encoded as base64. Input cases, logs and mismatch previews may contain sensitive values.
- Commit reviewed `blood-ports/` sources and cases. Keep generated binaries, recordings and switches in local `.blood-anything/`. List original source files in the optional `sourceFiles` array using project-relative paths. Changes to tracked files invalidate the baseline and route callers back to the original. Verification also tracks layer Blood sources, config, baseline, binary and dependency approvals. Run `drift` after changes to the original. Run a fresh gate after changing tools, external dependencies or environment.
- Run one operation at a time per checkout. Cases have a 10-second timeout and a 4 MiB limit per output stream. The interactive `run` command inherits the terminal.

## Development

Run `npm test` with Node and Python 3, then `npm run demo` with Blood on PATH. The demo runs in a temporary directory. No global install is needed for development.


## Community

[Ask a question](https://github.com/hacimertgokhan/blood-anything/discussions), [report a bug](https://github.com/hacimertgokhan/blood-anything/issues/new/choose) or follow the [contribution guide](CONTRIBUTING.md). Please read the [code of conduct](CODE_OF_CONDUCT.md) and use [private security reporting](SECURITY.md) for sensitive findings.

Blood Anything is an independent project released under the [MIT license](LICENSE).
