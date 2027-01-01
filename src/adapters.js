import fs from "node:fs";
import path from "node:path";
import { bridge } from "./engine.js";

const javascript = `import {pathToFileURL} from 'node:url'
import path from 'node:path'
const [file,name,input]=process.argv.slice(2)
const module=await import(pathToFileURL(path.resolve(file)))
const fn=module[name] ?? module.default?.[name]
const args=JSON.parse(input)
if (!Array.isArray(args)) throw new Error('Expected an argument array')
const result=await fn(...args)
const text=JSON.stringify(result)
if (text===undefined) throw new Error('Expected a JSON result')
console.log(text)
`;
const python = `import asyncio
import importlib
import inspect
import json
import sys
from pathlib import Path

module, name, raw = sys.argv[1:]
sys.path.insert(0, str(Path.cwd()))
fn = getattr(importlib.import_module(module), name)
args = json.loads(raw)
if not isinstance(args, list):
    raise ValueError("Expected an argument array")
result = fn(*args)
if inspect.isawaitable(result):
    result = asyncio.run(result)
print(json.dumps(result, ensure_ascii=False, separators=(",", ":"), allow_nan=False))
`;
export function wrap(name, language, source, fn, inputs) {
  if (!["js", "py"].includes(language) || !source || !fn || !inputs)
    throw new Error(
      "Usage: wrap NAME js|py FILE_OR_MODULE FUNCTION INPUTS.json",
    );
  const rows = JSON.parse(fs.readFileSync(inputs, "utf8"));
  if (!Array.isArray(rows) || !rows.length || !rows.every(Array.isArray))
    throw new Error("Provide a non-empty JSON list of argument arrays");
  const js = language === "js";
  const file = path.join(
    "blood-ports",
    name,
    "original." + (js ? "mjs" : "py"),
  );
  const original = [js ? "node" : "python3", file, source, fn];
  const dir = bridge(name, original);
  fs.writeFileSync(file, js ? javascript : python);
  fs.writeFileSync(
    path.join(dir, "layer.json"),
    JSON.stringify(
      {
        original,
        sourceFiles: js ? [file, source] : [file],
        dependsOn: [],
        cases: rows.map((row) => ({ args: [JSON.stringify(row)] })),
      },
      null,
      2,
    ) + "\n",
  );
  return dir;
}
