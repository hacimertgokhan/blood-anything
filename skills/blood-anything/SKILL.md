---
name: blood-anything
description: Plan and implement incremental ports to the Blood programming language. Use for migrating a function, library, CLI or application layer, comparing an existing Blood port with its original, or rolling back a migrated boundary.
---

# Blood Anything

Work from the target repository root. Use the installed `blood-anything` CLI or the absolute path to its `src/cli.js` with Node 22+. Keep the original runnable throughout the migration.

## Choose a boundary

Run `blood-anything analyze . --json`. If a blood-ports folder exists, also inspect `blood-anything map`. Validate inferred dependencies against real imports and call sites. Group cycles, separate domain logic from side effects, and start with a deterministic leaf. Respect the requested scope. For a plan-only request, return the ordered layers, uncertain edges and concrete validation cases without creating files.

## Capture behavior

Run `blood-anything doctor` and check the source runtime. Review commands and potential side effects before running fixtures. Use disposable data and local doubles for writes, time, random values and external services. Never replay production mutations.

- For an executable use `blood-anything bridge NAME -- COMMAND [ARGS]`.
- For an exported JS function or importable Python function use `blood-anything wrap NAME js|py SOURCE FUNCTION inputs.json`. Each row is an array of positional arguments. The Blood executable receives one compact JSON array argument and prints a compact JSON result followed by a newline.
- For a library, HTTP handler or GUI, create a small driver exposing the chosen behavior over argv or stdin. Verify effects separately when output cannot capture them.

Edit `blood-ports/NAME/layer.json`. List the original implementation files in `sourceFiles` using project-relative paths. Recording runs every input twice and refuses inconsistent results. Add verified prerequisite layer names to `dependsOn`. Include normal, empty, invalid, boundary and regression inputs. Run `blood-anything record NAME`. Inspect unexpected errors before accepting a baseline. Keep .blood-anything/ out of version control.

## Implement and prove the port

Write the actual algorithm in `blood-ports/NAME/port`. Replace the intentionally failing scaffold test with meaningful Blood tests. Use the installed compiler's `blood guide`, `blood map --sig` and `blood pkg search` to confirm APIs. Make shared logic a separate Blood library and declare package dependencies explicitly. Keep host services at the executable boundary. Check overflow, Unicode, division, error paths and trailing newlines.

Run `blood-anything diff NAME`, correct the first divergence and repeat. Keep the original recording fixed unless the contract deliberately changes. Add fresh cases that would defeat a lookup table. Use `fuzz NAME` only where arbitrary text mutations are valid. Run `gate NAME` and the original project suite before moving up a layer.

Use `plan` to review the configured order. Once all layers have recordings, run `verify` from the project root before integration. Use `enable NAME` only for requested cutovers. It changes `run NAME -- ...` locally. Wire callers explicitly, test the integrated path, and verify rollback with `disable NAME`. Preserve any existing user changes. Report compared inputs, uncovered effects, route, and the next unresolved boundary. Never claim project-wide equivalence from passing examples.
