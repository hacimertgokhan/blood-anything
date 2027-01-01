#!/usr/bin/env node
import { orderedLayers, verify } from "./project.js";
import { wrap } from "./adapters.js";
import fs from "node:fs";
import path from "node:path";
import { analyze } from "./analyze.js";
import { Layer, bridge, compiler, names } from "./engine.js";
import { selftest } from "./demo.js";
import pkg from "../package.json" with { type: "json" };

const help = `Blood Anything · ${pkg.version}

  doctor                          Check Node and Blood
  analyze [directory] [--json]    Group source files by dependency depth
  bridge NAME -- COMMAND [ARGS]   Create a layer and a Blood package
  wrap NAME js|py SOURCE FN JSON  Adapt a function using JSON argument arrays
  plan                            List configured layers in dependency order
  verify                          Gate all recorded layers in dependency order
  record NAME                     Capture original output and exit codes
  drift NAME                      Compare the original with its baseline
  diff NAME                       Build Blood and compare with the baseline
  gate NAME                       Check dependencies, drift, build, tests and parity
  fuzz NAME [count]               Compare mutated inputs (default 25)
  bench NAME                      Measure median time across five full runs
  enable NAME | disable NAME      Select a backend for run
  run NAME -- [ARGS]              Run the selected backend
  map | status                    Show current routes and verification
  report NAME | log NAME          Show a Markdown summary or event history
  selftest                        Exercise a good and a broken Blood port`;

const print = (data) => console.log(JSON.stringify(data, null, 2));
function main([cmd, ...args]) {
  const [name, separator, ...rest] = args;
  switch (cmd) {
    case undefined:
    case "help":
    case "--help":
    case "-h":
      return console.log(help);
    case "--version":
      return console.log(pkg.version);
    case "selftest":
      return print(selftest());
    case "doctor":
      return print({ node: process.version, blood: compiler(["--version"]) });
    case "analyze": {
      const groups = analyze(args.find((a) => a !== "--json") || ".");
      if (args.includes("--json")) return print(groups);
      if (!groups.length)
        console.log("No recognized files. Use bridge for a custom command.");
      for (const g of groups)
        for (const u of g.units)
          console.log(
            "L" +
              g.layer +
              "  " +
              u.file +
              " (" +
              u.language +
              ")" +
              (g.cycle ? " [cycle]" : "") +
              (u.risks.length ? "  " + u.risks.join(", ") : ""),
          );
      return;
    }
    case "wrap":
      return console.log("Created " + wrap(...args));
    case "bridge":
      if (separator !== "--")
        throw new Error("Usage: bridge NAME -- COMMAND [ARGS]");
      return console.log(
        "Edit " + bridge(name, rest) + "/layer.json and run record " + name,
      );
    case "plan":
      return print(orderedLayers().map((layer) => layer.status()));
    case "verify":
      return print(verify());
    case "map":
    case "status":
      return print(names().map((n) => new Layer(n).status()));
  }
  if (
    !"record drift diff gate enable disable run bench report log fuzz"
      .split(" ")
      .includes(cmd)
  )
    throw new Error("Unknown command. See blood-anything --help");
  const layer = new Layer(name);
  switch (cmd) {
    case "run":
      if (separator && separator !== "--")
        throw new Error("Usage: run NAME -- [ARGS]");
      process.exitCode = layer.run(rest);
      return;
    case "fuzz":
      return print(layer.fuzz(Number(separator ?? 25)));
    case "drift":
      return print(layer.diff(true));
    case "log":
      return process.stdout.write(
        fs.readFileSync(path.join(layer.state, "audit.jsonl")),
      );
    case "report": {
      const s = layer.status();
      return console.log(`# Migration report · ${name}

- Dependencies: ${s.dependsOn.join(", ") || "none"}
- Cases: ${s.cases}
- Baseline present: ${s.recorded}
- Last gate valid for local artifacts: ${s.verified}
- Current route: ${s.route}

Run drift to check for recent changes in the original.`);
    }
    default:
      return print(layer[cmd]());
  }
}
try {
  main(process.argv.slice(2));
} catch (error) {
  console.error("blood-anything: " + error.message);
  process.exitCode = 1;
}
