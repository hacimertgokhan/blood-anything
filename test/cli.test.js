import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { analyze } from "../src/analyze.js";
const cli = fileURLToPath(new URL("../src/cli.js", import.meta.url));
function project(t) {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), "migration-test-"));
  t.after(() => fs.rmSync(cwd, { recursive: true, force: true }));
  const write = (file, data) =>
    fs.writeFileSync(
      path.join(cwd, file),
      typeof data === "string" ? data : JSON.stringify(data),
    );
  const read = (file) => JSON.parse(fs.readFileSync(path.join(cwd, file)));
  const call = (...args) =>
    spawnSync(process.execPath, [cli, ...args], { cwd, encoding: "utf8" });
  function ok(...args) {
    const r = call(...args);
    assert.equal(r.status, 0, r.stderr);
    return r.stdout;
  }
  return { cwd, read, write, call, ok };
}
test("cycles share a layer, callers follow, analysis never executes code", (t) => {
  const { cwd, write } = project(t);
  write("a.js", "import './b.js'; throw Error()");
  write("b.js", "export {x} from './a.js'");
  write("c.ts", "import './a.js'");
  write("d.py", "from e import value");
  write("e.py", "value=5");
  const groups = analyze(cwd);
  assert.equal(groups.find((g) => g.cycle).units.length, 2);
  assert.deepEqual(
    groups.filter((g) => g.layer === 2).map((g) => g.units[0].file),
    ["c.ts", "d.py"],
  );
});
test("bridge rejects traversal and duplicate names", (t) => {
  const { ok, call } = project(t);
  for (const bad of ["../x", "/tmp/path", "a/b"])
    assert.equal(call("bridge", bad, "--", "node").status, 1);
  ok("bridge", "one", "--", "node");
  assert.equal(call("bridge", "one", "--", "node").status, 1);
});
test("record preserves raw streams, stdin and nonzero exit, detects drift and stale contracts", (t) => {
  const { ok, call, read, write } = project(t);
  write(
    "old.cjs",
    "process.stdin.pipe(process.stdout);console.error('warning');process.exitCode=3",
  );
  ok("bridge", "one", "--", "node", "old.cjs");
  const file = "blood-ports/one/layer.json";
  const config = read(file);
  config.cases = [{ args: ["a b"], stdin: "hello\n" }];
  write(file, config);
  ok("record", "one");
  const [r] = read(".blood-anything/one/baseline.json").results;
  assert.equal(r.exit, 3);
  assert.equal(Buffer.from(r.stderr, "base64").toString(), "warning\n");
  assert.equal(Buffer.from(r.stdout, "base64").toString(), "hello\n");
  ok("drift", "one");
  write("old.cjs", "console.log('changed')");
  assert.match(call("drift", "one").stderr, /mismatch/);
  config.cases.push({ args: [] });
  write(file, config);
  assert.match(call("diff", "one").stderr, /Contract changed/);
});
test("unverified dependencies and cycles block the gate", (t) => {
  const { ok, call, read, write } = project(t);
  for (const name of ["a", "b"]) ok("bridge", name, "--", "node", "-v");
  const link = (name, dep) => {
    const file = "blood-ports/" + name + "/layer.json";
    write(file, { ...read(file), dependsOn: [dep] });
  };
  link("b", "a");
  assert.match(call("gate", "b").stderr, /gate a/);
  link("a", "b");
  assert.match(call("map").stderr, /cycle/);
});
for (const lang of ["js", "py"])
  test(lang + " function adapter", (t) => {
    const { write, ok } = project(t);
    write("inputs.json", [
      [2, 3],
      [1, 0],
    ]);
    write("maths.mjs", "export async function add(a,b){return a+b}");
    write("maths.py", "def add(a,b): return a+b");
    ok(
      "wrap",
      "add",
      lang,
      lang === "js" ? "maths.mjs" : "maths",
      "add",
      "inputs.json",
    );
    assert.equal(ok("run", "add", "--", "[2,3]"), "5\n");
    ok("record", "add");
    ok("drift", "add");
  });

test("plan orders prerequisites and verify refuses missing recordings before execution", (t) => {
  const { ok, call, read, write } = project(t);
  for (const name of ["app", "util", "core"])
    ok("bridge", name, "--", "node", "-v");
  for (const [name, deps] of [
    ["app", ["core", "util"]],
    ["core", ["util"]],
  ]) {
    const file = "blood-ports/" + name + "/layer.json";
    write(file, { ...read(file), dependsOn: deps });
  }
  assert.deepEqual(
    JSON.parse(ok("plan")).map((x) => x.name),
    ["util", "core", "app"],
  );
  assert.match(call("verify").stderr, /record util/);
});
test("changed source invalidates the baseline even if output stays the same", (t) => {
  const { ok, call, read, write } = project(t);
  write("old.js", "console.log(1)");
  ok("bridge", "one", "--", "node", "old.js");
  const file = "blood-ports/one/layer.json";
  write(file, { ...read(file), sourceFiles: ["old.js"] });
  ok("record", "one");
  write("old.js", "console.log(1+0)");
  assert.match(call("verify").stderr, /Source changed/);
  ok("record", "one");
  ok("drift", "one");
});
test("unstable capture cannot replace a known baseline", (t) => {
  const { ok, call, read, write } = project(t);
  write("old.cjs", "console.log(42)");
  ok("bridge", "one", "--", "node", "old.cjs");
  ok("record", "one");
  const baseline = ".blood-anything/one/baseline.json";
  const prev = read(baseline);
  write(
    "old.cjs",
    "const fs=require('fs'); console.log(fs.existsSync('flag'));fs.writeFileSync('flag','1')",
  );
  assert.match(call("record", "one").stderr, /Unstable original/);
  assert.deepEqual(read(baseline), prev);
});
