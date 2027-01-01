import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import assert from "node:assert/strict";
import { Layer } from "./engine.js";

export function selftest() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "blood-anything-"));
  const before = process.cwd();
  try {
    process.chdir(root);
    const example = new URL("../examples/fees/", import.meta.url);
    for (const file of [
      "fee.js",
      "main.js",
      "total.js",
      "package.json",
      "blood-ports",
    ])
      fs.cpSync(new URL(file, example), file, { recursive: true });
    const layer = new Layer("fees");
    const result = layer.record();
    const file = path.join(layer.port, "main.blood");
    const correct = fs.readFileSync(file, "utf8");
    fs.writeFileSync(
      file,
      correct.replace("cents > 1000000", "cents > 1000001"),
    );
    assert.throws(() => layer.gate(), /Blood mismatch/);
    fs.writeFileSync(file, correct);
    assert.equal(layer.enable().route, "blood");
    const total = new Layer("total");
    total.record();
    assert.equal(total.enable().route, "blood");
    fs.appendFileSync(file, "\n");
    assert.equal(total.status().route, "original");
    assert.equal(layer.status().route, "original");
    layer.disable();
    return {
      ...result,
      downstream: "verified and rolled back",
      incorrectPort: "rejected",
      correctPort: "verified",
      modifiedPort: "original",
    };
  } finally {
    process.chdir(before);
    fs.rmSync(root, { recursive: true, force: true });
  }
}
