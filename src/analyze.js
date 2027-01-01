import fs from "node:fs";
import path from "node:path";

const languages = {
  js: "JavaScript",
  mjs: "JavaScript",
  cjs: "JavaScript",
  jsx: "JavaScript",
  ts: "TypeScript",
  tsx: "TypeScript",
  py: "Python",
  go: "Go",
  rb: "Ruby",
  java: "Java",
  c: "C",
  h: "C",
  cpp: "C++",
  hpp: "C++",
  cc: "C++",
  php: "PHP",
  cs: "C#",
  kt: "Kotlin",
  swift: "Swift",
  ps1: "PowerShell",
  rs: "Rust",
  lua: "Lua",
  ex: "Elixir",
  scala: "Scala",
  dart: "Dart",
  zig: "Zig",
  sh: "Shell",
};
const skip = new Set(
  "node_modules target dist build vendor coverage __pycache__ out".split(" "),
);
const ext = (file) => path.extname(file).slice(1);
const known = (file) => Object.hasOwn(languages, ext(file));

function* walk(dir, prefix = "") {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const name = entry.name;
    if (name.startsWith(".") || skip.has(name)) continue;
    const file = path.join(dir, name);
    const id = prefix + name;
    if (entry.isDirectory()) yield* walk(file, id + "/");
    else if (entry.isFile() && known(id)) yield id;
  }
}

function imports(id, code, files) {
  const edges = new Set();
  const base = path.posix.dirname(id);
  function resolve(spec, roots, extensions) {
    for (const root of roots) {
      const stem = path.posix.join(root, spec);
      for (const suffix of extensions) {
        const name = stem + suffix;
        if (files.has(name)) {
          if (name !== id) edges.add(name);
          return;
        }
      }
    }
  }
  if (["JavaScript", "TypeScript"].includes(languages[ext(id)])) {
    const suffixes = [".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs"];
    for (const [, spec] of code.matchAll(
      /(?:\bfrom\s*|\bimport\s*\(?\s*|\brequire\s*\(\s*)['"]([.][^'"]+)['"]/g,
    ))
      resolve(
        spec.endsWith(".js") && !files.has(path.posix.join(base, spec))
          ? spec.slice(0, -3)
          : spec,
        [base],
        ["", ...suffixes, ...suffixes.map((s) => "/index" + s)],
      );
  } else if (ext(id) === "py") {
    for (const [, module, items] of code.matchAll(
      /^\s*(?:from\s+([.\w]+)\s+)?import\s+([\w., \t]+)/gm,
    )) {
      const dots = module?.match(/^[.]+/)?.[0].length || 0;
      const roots = dots
        ? [path.posix.join(base, "../".repeat(dots - 1))]
        : [base, ".", "src"];
      const prefix = module?.slice(dots) || "";
      for (const item of [
        prefix,
        ...items
          .split(",")
          .map((x) =>
            [prefix, x.trim().split(/\s/)[0]].filter(Boolean).join("."),
          ),
      ])
        if (item)
          resolve(item.replaceAll(".", "/"), roots, [".py", "/__init__.py"]);
    }
  } else {
    for (const [, spec] of code.matchAll(
      /(?:#include\s*|require_relative\s*)["']([^"']+)["']/g,
    ))
      resolve(spec, [base], ["", ".rb"]);
  }
  return [...edges].sort();
}

// Collapse mutually dependent files before assigning the earliest safe wave.
export function analyze(root) {
  const files = new Set([...walk(root)].sort());
  const units = new Map();
  for (const file of files) {
    const full = path.join(root, file);
    const large = fs.statSync(full).size > 2 ** 20;
    const code = large ? "" : fs.readFileSync(full, "utf8");
    const risks = [];
    if (large) risks.push("over 1 MiB, inspect manually");
    if (
      /\b(fetch|socket|requests|http|fs|open|sql|database|subprocess)\b/.test(
        code,
      )
    )
      risks.push("I/O");
    if (/\b(random|rand|Date|time|now|uuid)\b/.test(code))
      risks.push("clock or randomness");
    if (/\b(async|thread|await|goroutine)\b/.test(code))
      risks.push("concurrency");
    units.set(file, {
      file,
      language: languages[ext(file)],
      risks,
      dependencies: imports(file, code, files),
    });
  }
  let index = 0;
  const stack = [],
    active = new Set(),
    groups = [];
  function visit(unit) {
    unit.index = unit.low = index++;
    stack.push(unit);
    active.add(unit);
    for (const file of unit.dependencies) {
      const child = units.get(file);
      if (child.index === undefined) {
        visit(child);
        unit.low = Math.min(unit.low, child.low);
      } else if (active.has(child)) unit.low = Math.min(unit.low, child.index);
    }
    if (unit.low !== unit.index) return;
    const group = [];
    let item;
    do {
      item = stack.pop();
      active.delete(item);
      group.push(item);
    } while (item !== unit);
    let layer = 1;
    for (const member of group)
      for (const file of member.dependencies)
        layer = Math.max(layer, (units.get(file).layer || 0) + 1);
    for (const member of group) member.layer = layer;
    groups.push({
      layer,
      cycle: group.length > 1,
      units: group.map(({ file, language, risks, dependencies }) => ({
        file,
        language,
        risks,
        dependencies,
      })),
    });
  }
  for (const unit of units.values()) if (unit.index === undefined) visit(unit);
  return groups.sort((a, b) => a.layer - b.layer);
}
