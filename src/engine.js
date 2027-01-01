import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { performance } from "node:perf_hooks";

const hash = (data) => createHash("sha256").update(data).digest("hex");
const read = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
const optional = (file) => (fs.existsSync(file) ? read(file) : null);
function save(file, data) {
  const tmp = file + "." + randomUUID();
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2) + "\n", { mode: 0o600 });
  fs.renameSync(tmp, file);
}
const strings = (a) =>
  Array.isArray(a) &&
  a.every((x) => typeof x === "string" && !x.includes("\0"));
function check(ok, msg) {
  if (!ok) throw new Error(msg);
}
function valid(name) {
  check(
    typeof name === "string" && /^[a-z][a-z0-9_-]{0,62}$/.test(name),
    "Use a lowercase layer name with letters, numbers, underscores or hyphens.",
  );
  return name;
}
export function execute(
  command,
  args = [],
  stdin = "",
  cwd = process.cwd(),
  timeout = 10000,
) {
  const [exe, ...fixed] = command;
  const r = spawnSync(exe, [...fixed, ...args], {
    cwd,
    input: stdin,
    timeout,
    killSignal: "SIGKILL",
    maxBuffer: 4 * 1024 * 1024,
  });
  if (r.error) throw r.error;
  check(!r.signal, exe + " terminated by " + r.signal);
  return {
    exit: r.status,
    stdout: r.stdout.toString("base64"),
    stderr: r.stderr.toString("base64"),
  };
}
const decode = (value) => Buffer.from(value, "base64").toString();
export function compiler(args, cwd) {
  const r = execute(["blood"], args, "", cwd, 180000);
  const message = decode(r.stdout) + decode(r.stderr);
  check(r.exit === 0, "blood " + args.join(" ") + " failed\n" + message);
  return message.trim();
}

export function bridge(name, original) {
  check(
    strings(original) && original[0],
    "Supply the original command after --",
  );
  const dir = path.join("blood-ports", valid(name));
  fs.mkdirSync("blood-ports", { recursive: true });
  fs.mkdirSync(dir);
  fs.mkdirSync(path.join(dir, "port"));
  save(path.join(dir, "layer.json"), {
    original,
    dependsOn: [],
    cases: [{ args: [], stdin: "" }],
  });
  fs.writeFileSync(
    path.join(dir, "port/package.blood"),
    'Package {\n    name: "migration"\n    version: "0.1.0"\n    entry: "migration.main"\n}\n',
  );
  fs.writeFileSync(
    path.join(dir, "port/main.blood"),
    `namespace migration

pub fn main() -> u8 needs { std.sys.Stdio } fails { std.sys.IoError } {
    std.sys.Stdio.write_err("Implement this boundary first.\\n")?
    1
}

test "replace with a contract test" {
    assert false
}
`,
  );
  return dir;
}

export function names() {
  return fs
    .readdirSync("blood-ports", { withFileTypes: true })
    .filter(
      (x) =>
        x.isDirectory() &&
        fs.existsSync(path.join("blood-ports", x.name, "layer.json")),
    )
    .map((x) => x.name)
    .sort();
}
export class Layer {
  constructor(name, parents = []) {
    this.name = valid(name);
    check(
      !parents.includes(name),
      "Dependency cycle: " + [...parents, name].join(" -> "),
    );
    this.dir = path.resolve("blood-ports", name);
    this.port = path.join(this.dir, "port");
    this.state = path.resolve(".blood-anything", name);
    this.binary = path.join(
      this.state,
      process.platform === "win32" ? "app.exe" : "app",
    );
    this.snapshot = path.join(this.state, "baseline.json");
    this.approval = path.join(this.state, "verified.json");
    this.switch = path.join(this.state, "enabled.json");
    this.config = read(path.join(this.dir, "layer.json"));
    const { original, cases, dependsOn = [] } = this.config;
    check(strings(original) && original[0], "Invalid original command");
    check(
      Array.isArray(cases) &&
        cases.length &&
        cases.every(
          (c) =>
            c && strings(c.args ?? []) && typeof (c.stdin ?? "") === "string",
        ),
      "Provide at least one case with string arguments and text stdin",
    );
    check(strings(dependsOn), "Invalid dependsOn");
    this.deps = dependsOn.map((dep) => new Layer(dep, [...parents, name]));
    this.sources = this.config.sourceFiles ?? [];
    check(
      strings(this.sources),
      "sourceFiles must contain project-relative file paths",
    );
    for (const file of this.sources) {
      const relative = path.relative(process.cwd(), path.resolve(file));
      check(
        relative &&
          !path.isAbsolute(file) &&
          !relative.startsWith(".." + path.sep) &&
          relative !== "..",
        "Invalid source path: " + file,
      );
    }
    this.contract = hash(JSON.stringify(this.config));
    this.cases = cases;
    this.original = original;
    this.target = [this.binary];
  }
  init() {
    fs.mkdirSync(this.state, { recursive: true, mode: 0o700 });
  }
  audit(event) {
    fs.appendFileSync(
      path.join(this.state, "audit.jsonl"),
      JSON.stringify({ at: new Date().toISOString(), event }) + "\n",
    );
  }
  capture(command, inputs = this.cases) {
    return inputs.map(({ args = [], stdin = "" }) =>
      execute(command, args, stdin),
    );
  }
  sourceDigest() {
    return hash(
      JSON.stringify(
        this.sources.map((file) => [file, hash(fs.readFileSync(file))]),
      ),
    );
  }
  record() {
    this.init();
    const sources = this.sourceDigest();
    const results = this.capture(this.original);
    try {
      this.compare(results, this.capture(this.original), "Unstable original");
      check(
        sources === this.sourceDigest(),
        "Source files changed during capture",
      );
    } catch (error) {
      fs.rmSync(this.approval, { force: true });
      fs.rmSync(this.switch, { force: true });
      throw error;
    }
    save(this.snapshot, { contract: this.contract, sources, results });
    fs.rmSync(this.approval, { force: true });
    fs.rmSync(this.switch, { force: true });
    this.audit("record");
    return { recorded: results.length };
  }
  baseline() {
    const data = optional(this.snapshot);
    check(data, "Run record " + this.name + " first");
    check(
      data.contract === this.contract &&
        data.results.length === this.cases.length,
      "Contract changed. Review cases and record again.",
    );
    if (this.sources.length)
      check(
        data.sources === this.sourceDigest(),
        "Source changed. Review and record " + this.name + " again.",
      );
    return data.results;
  }
  build(full = false) {
    this.init();
    if (full)
      for (const cmd of ["check", "lint", "test"]) compiler([cmd], this.port);
    compiler(["build", "-o", this.binary], this.port);
  }
  compare(expected, actual, label, inputs = this.cases) {
    const differences = [];
    for (const [i, result] of actual.entries()) {
      for (const field of ["exit", "stdout", "stderr"]) {
        const a = expected[i][field],
          b = result[field];
        if (a !== b)
          differences.push({ case: i + 1, field, expected: a, actual: b });
      }
    }
    if (differences.length) {
      const d = differences[0];
      const show = (value) =>
        JSON.stringify(
          typeof value === "string" ? decode(value).slice(0, 300) : value,
        );
      throw new Error(
        label +
          " mismatch in case " +
          d.case +
          " " +
          d.field +
          " (" +
          differences.length +
          " differences)\ninput " +
          JSON.stringify(inputs[d.case - 1]).slice(0, 300) +
          "\nexpected " +
          show(d.expected) +
          "\nreceived " +
          show(d.actual),
      );
    }
    return { matched: actual.length };
  }
  diff(drift = false) {
    const expected = this.baseline();
    if (!drift) this.build();
    try {
      return this.compare(
        expected,
        this.capture(drift ? this.original : this.target),
        drift ? "Original" : "Blood",
      );
    } catch (error) {
      fs.rmSync(this.approval, { force: true });
      fs.rmSync(this.switch, { force: true });
      this.audit(drift ? "drift-failed" : "diff-failed");
      throw error;
    }
  }
  fingerprint() {
    const files = fs
      .readdirSync(this.dir, { recursive: true })
      .filter(
        (f) =>
          (f.endsWith(".blood") || path.basename(f) === "package.lock") &&
          fs.statSync(path.join(this.dir, f)).isFile(),
      )
      .sort();
    return hash(
      JSON.stringify([
        this.contract,
        this.sourceDigest(),
        ...["blood-ports/workspace.blood", "blood-ports/package.lock"].map(
          (file) => (fs.existsSync(file) ? hash(fs.readFileSync(file)) : null),
        ),
        files.map((f) => [f, hash(fs.readFileSync(path.join(this.dir, f)))]),
        hash(fs.readFileSync(this.binary)),
        hash(fs.readFileSync(this.snapshot)),
        this.deps.map((dep) => dep.verified()),
      ]),
    );
  }
  verified() {
    const token = optional(this.approval)?.token;
    check(
      token && token === this.fingerprint(),
      "Run gate " + this.name + " before proceeding",
    );
    return token;
  }
  gate() {
    this.init();
    fs.rmSync(this.approval, { force: true });
    for (const dep of this.deps) {
      dep.verified();
      dep.diff(true);
    }
    this.diff(true);
    this.build(true);
    const result = this.compare(
      this.baseline(),
      this.capture(this.target),
      "Blood",
    );
    save(this.approval, { token: this.fingerprint() });
    this.audit("gate");
    return result;
  }
  enable() {
    this.gate();
    save(this.switch, { token: this.verified() });
    this.audit("enable");
    return this.status();
  }
  disable() {
    this.init();
    fs.rmSync(this.switch, { force: true });
    this.audit("disable");
    return this.status();
  }
  status() {
    let verified = false,
      enabled = false;
    try {
      const token = this.verified();
      verified = true;
      enabled = optional(this.switch)?.token === token;
    } catch {
      /* Unverified layers always route to the original. */
    }
    return {
      name: this.name,
      dependsOn: this.deps.map((d) => d.name),
      cases: this.cases.length,
      recorded: fs.existsSync(this.snapshot),
      verified,
      route: enabled ? "blood" : "original",
    };
  }
  run(args) {
    const command =
      this.status().route === "blood" ? this.target : this.original;
    const result = spawnSync(command[0], [...command.slice(1), ...args], {
      stdio: "inherit",
    });
    if (result.error) throw result.error;
    return result.status ?? 1;
  }
  fuzz(count) {
    check(
      Number.isInteger(count) && count > 0 && count <= 10000,
      "Use 1 to 10000 trials",
    );
    this.build();
    const inputs = Array.from({ length: count }, (_, i) => {
      const { args = [], stdin = "" } = this.cases[i % this.cases.length];
      const next = { args: [...args], stdin };
      const mutate = (s) =>
        /^\d+$/.test(s)
          ? String(Math.floor(Math.random() * 1000000))
          : s + [" ", "0", "é", "\n", "!"][i % 5];
      if (args.length) {
        const j = i % args.length;
        next.args[j] = mutate(args[j]);
      } else next.stdin = mutate(stdin);
      return next;
    });
    try {
      return this.compare(
        this.capture(this.original, inputs),
        this.capture(this.target, inputs),
        "Fuzz",
        inputs,
      );
    } catch (error) {
      fs.rmSync(this.approval, { force: true });
      fs.rmSync(this.switch, { force: true });
      this.audit("fuzz-failed");
      throw error;
    }
  }
  bench() {
    this.gate();
    const times = { original: [], blood: [] };
    for (let i = 0; i < 5; i++) {
      for (const key of i % 2 ? ["blood", "original"] : ["original", "blood"]) {
        const start = performance.now();
        const results = this.capture(
          key === "blood" ? this.target : this.original,
        );
        times[key].push(performance.now() - start);
        this.compare(this.baseline(), results, key);
      }
    }
    return Object.fromEntries(
      Object.entries(times).map(([name, values]) => [
        name + "MedianMs",
        +values.sort((a, b) => a - b)[2].toFixed(2),
      ]),
    );
  }
}
