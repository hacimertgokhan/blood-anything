# Contributing to Blood Anything

You can start by reproducing a mismatch, adding an edge case or documenting how to run a driver. Browse [good first issues](https://github.com/hacimertgokhan/blood-anything/labels/good%20first%20issue) or bring an idea to [Discussions](https://github.com/hacimertgokhan/blood-anything/discussions).

## Run the project

Fork the repository, clone your fork and create a topic branch. Use Node.js 22.12+, Python 3 and [Blood 0.0.30](https://github.com/anomalyco/blood/releases/tag/v0.0.30). The CLI has no install-time dependencies.

```sh
node src/cli.js doctor
npm test
npm run demo
sh examples/check.sh
```

The last command records fresh local baselines for the three sample projects. Run it on clean example data. Keep generated files in ignored directories.

## Pick a change

- **Analysis** belongs in `src/analyze.js`. Add a fixture that demonstrates the dependency edge, cycle or false positive. Analysis must never execute a user's source code.
- **Verification** belongs in `src/engine.js` or `src/project.js`. Include a port that should pass and the smallest change that should cause it to fail. Exercise rollback when routing changes.
- **Examples** need a runnable original, a Blood package, contract cases and an entry in `examples/check.sh`. Include invalid input and a boundary condition. Keep fixtures deterministic and offline.
- **Documentation** can be edited directly on GitHub. Try the commands from a clean checkout.

## Send a pull request

Explain one problem per PR, show the behavior before and after, and list the checks you ran. Include the affected runtime and compiler versions for compatibility changes. Keep credentials, private data and generated recordings out of patches. Update the README and CLI help when commands change.

Please follow the [community guidelines](CODE_OF_CONDUCT.md). Report vulnerabilities through [private reporting](SECURITY.md). Contributions are covered by the project's [MIT license](LICENSE).
