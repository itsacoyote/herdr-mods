import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync, existsSync, writeFileSync, mkdtempSync } from "node:fs";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join, relative, dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const at = (...p) => join(root, ...p);
const read = (...p) => readFileSync(at(...p), "utf8");

const SKIPPED_DIRS = new Set(["tests", "fonts", "art"]);
const SKIPPED_FILES = /(^RECIPE\.md$|^LICENSE|\.png$|\.svg$)/;

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return SKIPPED_DIRS.has(name) ? [] : walk(full);
    return SKIPPED_FILES.test(name) ? [] : [full];
  });
}

const itemFiles = walk(root);
const rel = (f) => relative(root, f);

function hits(pattern) {
  return itemFiles.flatMap((f) =>
    readFileSync(f, "utf8").split("\n").flatMap((line, i) => (pattern.test(line) ? [`${rel(f)}:${i + 1}: ${line.trim()}`] : [])),
  );
}

const sha = (...p) => createHash("sha256").update(readFileSync(at(...p))).digest("hex");

test("the scan covers the item's source files", () => {
  const names = itemFiles.map(rel);
  for (const must of ["mods/cozy-office/main.js", "mods/cozy-rail/main.js", "mods/cozy-tabs/guard.js", "keys.json", "layouts/cozy-office.json"]) {
    assert.ok(names.includes(must), `scan misses ${must}`);
  }
  assert.ok(!names.some((n) => /^tests\/|RECIPE\.md|LICENSE|\.png$|\.svg$|fonts\//.test(n)));
});

test("no item file calls space.move or tab.rename", () => {
  assert.deepEqual(hits(/space\.move|tab\.rename/), []);
});

// Built from fragments so this file never contains the keychain subcommand literally.
const KEYCHAIN = ["find", "generic", "password"].join("-");

test("no item file uses fetch, api.anthropic.com or the keychain CLI", () => {
  assert.deepEqual(hits(/(?<![.\w])fetch\s*\(/), []);
  assert.deepEqual(hits(/api\.anthropic\.com/), []);
  assert.deepEqual(hits(new RegExp(KEYCHAIN)), []);
  assert.deepEqual(hits(/\bsecurity\s+find-/), []);
});

test("no item file mentions tmux, Orca, deadhd, hangul, .pulse, handoff or gemini", () => {
  assert.deepEqual(hits(/tmux|orca|deadhd|hangul|\.pulse|handoff|gemini/i), []);
});

test("every repeating timer goes through visibleEvery", () => {
  const offenders = itemFiles.filter((f) => f.endsWith(".js") && !f.endsWith("guard.js")).flatMap((f) =>
    readFileSync(f, "utf8").split("\n").flatMap((l, i) => (/\.timer\.every\(/.test(l) ? [`${rel(f)}:${i + 1}`] : [])),
  );
  assert.deepEqual(offenders, []);
});

// Index of the `)` that closes the `(` at `open`.
function closeParen(src, open) {
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    if (src[i] === "(") depth++;
    else if (src[i] === ")" && --depth === 0) return i;
  }
  return src.length;
}

test("no repeating timer callback starts scan.sh", () => {
  const code = (f) => readFileSync(f, "utf8").split("\n").filter((l) => !l.trim().startsWith("//")).join("\n");
  const scanFiles = itemFiles.filter((f) => f.endsWith(".js") && code(f).includes("scan.sh"));
  assert.deepEqual(scanFiles.map(rel), ["mods/cozy-office/main.js"]);

  const src = read("mods", "cozy-office", "main.js");
  const fn = /async function (\w+)\s*\([^)]*\)\s*\{(?:(?!\nfunction |\nasync function |\nclass |\nexport ).)*?scan\.sh/s.exec(src);
  assert.ok(fn, "could not find the function that builds the scan.sh path");
  const scanFn = fn[1];

  const timerCallbacks = [...src.matchAll(/(?:visibleEvery|\.timer\.every)\(/g)].map((m) => src.slice(m.index, closeParen(src, m.index + m[0].length - 1)));
  assert.ok(timerCallbacks.length > 0);
  for (const cb of timerCallbacks) assert.ok(!cb.includes("scan.sh"), "scan.sh inside a timer callback");

  // The scan path is only reached through callers of scanFn; none of those may sit in a timer callback.
  // Owners are top-level functions and class methods (2-space indent), never an inner `if (...) {`.
  const callers = [...src.matchAll(/^(?:(?:async )?function (\w+)|  (?:async )?(?!(?:if|for|while|switch|catch)\b)(\w+))\s*\([^)]*\)\s*\{/gm)]
    .map((m) => ({ name: m[1] ?? m[2], start: m.index }));
  const calls = [...src.matchAll(new RegExp(`\\b${scanFn}\\(`, "g"))].map((m) => m.index);
  assert.ok(calls.length > 0, `${scanFn} is never called`);
  const queued = new Set();
  for (const idx of calls) {
    const owner = callers.filter((c) => c.start < idx).at(-1);
    assert.ok(owner, "scan call outside a function");
    queued.add(owner.name);
  }
  assert.ok(queued.has("pumpQueue"), `scan callers found: ${[...queued].join(", ")}`);
  for (const cb of timerCallbacks) {
    for (const name of queued) {
      assert.ok(!new RegExp(`\\b${name}\\(`).test(cb), `timer callback calls ${name}, which reaches scan.sh`);
    }
    assert.ok(!new RegExp(`\\b${scanFn}\\(`).test(cb));
  }
});

test("the three guard.js copies are byte-identical", () => {
  const copies = ["cozy-office", "cozy-rail", "cozy-tabs"].map((m) => readFileSync(at("mods", m, "guard.js")));
  assert.ok(copies[0].length > 0);
  assert.ok(copies[0].equals(copies[1]) && copies[0].equals(copies[2]));
});

test("license files match upstream 672293e", () => {
  assert.equal(sha("LICENSE"), "7d85b2d0090ea0ea21270a9064476ef8dfb13ce6d8b04c4b483c83297a518b8e");
  const apache = "c71d239df91726fc519c6eb72d318ec65820627232b2f796219e87dcf35d0ab4";
  assert.equal(sha("mods", "cozy-tabs", "LICENSE"), apache);
  assert.equal(sha("mods", "cozy-pane", "LICENSE"), apache);
  assert.equal(sha("mods", "cozy-office", "fonts", "OFL.txt"), "ee9491ad3ea5d390878695bd6cce49beb3cacd5c4312f8ab574b541e9f7afa21");
});

test("changed Apache files carry a change notice", () => {
  const tabs = read("mods", "cozy-tabs", "main.js").split("\n");
  assert.match(tabs[2], /^\/\/ Changed for herdr-mods/);

  // cozy-pane needs a notice only if it differs from the import commit (the upstream copy).
  const pane = read("mods", "cozy-pane", "main.js");
  let imported = null;
  try {
    imported = execFileSync("git", ["show", "21fe3fb:cozy-office/mods/cozy-pane/main.js"], { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  } catch {
    // import commit unavailable (shallow clone): require only that the file keeps its Apache notice
  }
  if (imported === null || imported !== pane) assert.match(pane, /^\/\/ Modified from Herdr's shipped `pane` mod \(Apache License 2\.0/);
});

test("the only exec calls in the item are scan.sh and `hc get <address> --json`, both timed, in scanOnce", () => {
  const calls = hits(/(?<![.\w])exec\(/);
  assert.equal(calls.length, 2, calls.join("\n"));
  assert.ok(calls.every((c) => c.startsWith("mods/cozy-office/main.js:")), calls.join("\n"));
  assert.ok(calls.some((c) => c.includes("scan.sh")), calls.join("\n"));
  assert.ok(calls.some((c) => c.includes('exec("hc", ["get", ') && c.includes('"--json"')), calls.join("\n"));
  assert.ok(calls.every((c) => c.includes("timeout: SCAN_TIMEOUT_MS")), calls.join("\n"));

  const src = read("mods", "cozy-office", "main.js");
  const scanOnce = /async function scanOnce\([^)]*\)\s*\{[\s\S]*?\n\}\n/.exec(src)?.[0] ?? "";
  assert.equal(scanOnce.match(/(?<![.\w])exec\(/g)?.length, 2);

  const importers = itemFiles.filter((f) => f.endsWith(".js") && /import\s*\{[^}]*\bexec\b[^}]*\}\s*from\s*["']herdr["']/s.test(readFileSync(f, "utf8")));
  assert.deepEqual(importers.map(rel), ["mods/cozy-office/main.js"]);
});

test("no item file uses herdr's hc() function, which has no timeout", () => {
  assert.deepEqual(hits(/(?<![.\w])hc\(/), []);
});

test("no item file calls writeTextFile", () => {
  assert.deepEqual(hits(/writeTextFile/), []);
});

test("keys.json binds only ctrl-alt-p in layout:cozy-office", () => {
  assert.deepEqual(JSON.parse(read("keys.json")), { "layout:cozy-office": { "ctrl-alt-p": "cozy-office.toggle" } });
});

test("the layout has no cozy-accounts or cozy-editor block", () => {
  const layout = read("layouts", "cozy-office.json");
  assert.doesNotMatch(layout, /cozy-accounts|cozy-editor/);
  assert.ok(JSON.parse(layout));
});

test("cozy-accounts and cozy-editor folders are absent and there is no preview.png", () => {
  assert.ok(!existsSync(at("mods", "cozy-accounts")));
  assert.ok(!existsSync(at("mods", "cozy-editor")));
  const all = (dir) => readdirSync(dir).flatMap((n) => (statSync(join(dir, n)).isDirectory() ? all(join(dir, n)) : [n]));
  assert.ok(!all(root).includes("preview.png"));
});

// ---------------------------------------------------------------------------------------------
// Rail order

test("the rail lists spaces in Herdr's order", async () => {
  const src = read("mods", "cozy-rail", "main.js");
  assert.doesNotMatch(src, /space\.move/);
  // crewOf sorts the agents inside one space's row; the spaces themselves are never reordered.
  for (const name of ["railTree", "spaceRows", "spaceTerminals"]) {
    const body = new RegExp(`(?:export )?(?:function )?${name}\\([^)]*\\)\\s*\\{[\\s\\S]*?\\n  ?\\}\\n`).exec(src)?.[0];
    assert.ok(body, `cannot find ${name}`);
    assert.doesNotMatch(body, /\.sort\(|\.toSorted\(|\.reverse\(/, `${name} must not reorder spaces`);
  }
  assert.match(src, /return spaces\(\)\.map\(/);

  const imported = [...src.matchAll(/^import \{([^}]*)\} from .*$/gm)].flatMap((m) => m[1].split(",").map((s) => s.trim()).filter(Boolean));
  const stubs = imported.map((n) => (n === "View" ? "class View {}" : `const ${n} = () => ({});`)).join("\n");
  const dir = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), "cozy-rail-static-"));
  const file = join(dir, "main.mjs");
  writeFileSync(file, `${stubs}\n${src.replace(/^import .*$/gm, "")}`);
  const { railTree } = await import(pathToFileURL(file).href);

  const rows = ["zeta", "alpha", "Mid", "beta"].map((name, i) => ({ space: { id: `s${i}`, name, active: i === 2 } }));
  const tree = railTree(rows, []);
  assert.deepEqual(tree.map((e) => e.id), ["s0", "s1", "s2", "s3"]);
  assert.deepEqual(tree.map((e) => e.space.name), ["zeta", "alpha", "Mid", "beta"]);
});

// ---------------------------------------------------------------------------------------------
// Undefined names. A flat scope scan: every identifier used as a value must be declared somewhere
// in the file (any scope), imported, or be a JS global. It over-approximates declarations, so it
// cannot see scope mistakes, but it does catch a name defined nowhere.

const KEYWORDS = new Set(("break case catch class const continue debugger default delete do else export extends false finally for function if import in " +
  "instanceof let new null return super switch this throw true try typeof var void while with yield await async of get set static as from " +
  "undefined arguments").split(" "));
const REGEX_AFTER_ID = new Set(["return", "typeof", "case", "in", "of", "delete", "void", "throw", "new", "else", "do", "instanceof", "yield", "await"]);

function tokenize(src) {
  const out = [];
  const modes = []; // "tpl" frames hold the brace depth at which `${` was opened
  let i = 0;
  let braceDepth = 0;
  const prev = () => out.at(-1);

  const readTemplate = () => {
    // Called just after an opening backtick or the closing `}` of a `${`.
    for (; i < src.length; i++) {
      if (src[i] === "\\") i++;
      else if (src[i] === "`") { i++; out.push({ t: "str" }); return; }
      else if (src[i] === "$" && src[i + 1] === "{") {
        i += 2;
        out.push({ t: "str" }, { t: "p", v: "(" });
        modes.push(braceDepth);
        braceDepth++;
        return;
      }
    }
  };

  while (i < src.length) {
    const c = src[i];
    if (/\s/.test(c)) { i++; continue; }
    if (c === "/" && src[i + 1] === "/") { while (i < src.length && src[i] !== "\n") i++; continue; }
    if (c === "/" && src[i + 1] === "*") { i = src.indexOf("*/", i + 2) + 2; continue; }
    if (c === '"' || c === "'") {
      i++;
      while (i < src.length && src[i] !== c) i += src[i] === "\\" ? 2 : 1;
      i++;
      out.push({ t: "str" });
      continue;
    }
    if (c === "`") { i++; readTemplate(); continue; }
    if (/[A-Za-z_$]/.test(c)) {
      const m = /^[\w$]+/.exec(src.slice(i));
      i += m[0].length;
      out.push({ t: "id", v: m[0] });
      continue;
    }
    if (c === "#" && /[A-Za-z_$]/.test(src[i + 1])) {
      const m = /^#[\w$]+/.exec(src.slice(i));
      i += m[0].length;
      out.push({ t: "priv", v: m[0] });
      continue;
    }
    if (/\d/.test(c) || (c === "." && /\d/.test(src[i + 1]))) {
      i += /^[\w.]+/.exec(src.slice(i))[0].length;
      out.push({ t: "num" });
      continue;
    }
    if (c === "/") {
      const p = prev();
      const regexOk = !p || (p.t === "p" && ![")", "]", "}"].includes(p.v)) || (p.t === "id" && REGEX_AFTER_ID.has(p.v));
      if (regexOk) {
        i++;
        let inClass = false;
        while (i < src.length && (inClass || src[i] !== "/")) {
          if (src[i] === "\\") i++;
          else if (src[i] === "[") inClass = true;
          else if (src[i] === "]") inClass = false;
          i++;
        }
        i++;
        while (/[a-z]/.test(src[i] ?? "")) i++;
        out.push({ t: "re" });
        continue;
      }
    }
    if (c === "{") braceDepth++;
    if (c === "}") {
      if (modes.length && modes.at(-1) === braceDepth - 1) {
        modes.pop();
        braceDepth--;
        i++;
        out.push({ t: "p", v: ")" });
        readTemplate();
        continue;
      }
      braceDepth--;
    }
    if (src.startsWith("?.", i) && !/\d/.test(src[i + 2] ?? "")) { out.push({ t: "p", v: "?." }); i += 2; continue; }
    if (src.startsWith("=>", i)) { out.push({ t: "p", v: "=>" }); i += 2; continue; }
    if (src.startsWith("...", i)) { out.push({ t: "p", v: "..." }); i += 3; continue; }
    out.push({ t: "p", v: c });
    i++;
  }
  return out;
}

const isP = (tok, v) => tok?.t === "p" && tok.v === v;
const isId = (tok, v) => tok?.t === "id" && (v === undefined || tok.v === v);

function matching(toks, open) {
  const pairs = { "(": ")", "[": "]", "{": "}" };
  const stack = [];
  for (let i = open; i < toks.length; i++) {
    const t = toks[i];
    if (t.t !== "p") continue;
    if (pairs[t.v]) stack.push(pairs[t.v]);
    else if (t.v === stack.at(-1)) { stack.pop(); if (!stack.length) return i; }
  }
  return toks.length - 1;
}

const idsIn = (toks, from, to) => toks.slice(from, to + 1).filter((t) => t.t === "id").map((t) => t.v);

// Returns { free: names used but never declared, imports: [{ names, from }] }.
export function freeNames(src, globals = new Set(Object.getOwnPropertyNames(globalThis))) {
  const toks = tokenize(src);
  const declared = new Set();
  const imports = [];
  const declare = (...names) => names.forEach((n) => declared.add(n));

  for (let i = 0; i < toks.length; i++) {
    const t = toks[i];
    const next = toks[i + 1];
    if (isId(t, "import") && !isP(next, "(") && !isP(next, ".")) {
      let j = i + 1;
      const names = [];
      while (j < toks.length && toks[j].t !== "str") {
        if (isId(toks[j], "as")) { names.pop(); declare(toks[j + 1].v); }
        else if (isId(toks[j]) && !isId(toks[j], "from")) { names.push(toks[j].v); declare(toks[j].v); }
        j++;
      }
      imports.push({ names, as: null });
      i = j;
      continue;
    }
    if (isId(t, "const") || isId(t, "let") || isId(t, "var")) {
      let j = i + 1;
      let depth = 0;
      let expectTarget = true;
      for (; j < toks.length; j++) {
        const x = toks[j];
        if (expectTarget) {
          if (isId(x)) declare(x.v);
          else if (isP(x, "{") || isP(x, "[")) { const end = matching(toks, j); declare(...idsIn(toks, j, end)); j = end; }
          expectTarget = false;
          continue;
        }
        if (isP(x, "(") || isP(x, "[") || isP(x, "{")) depth++;
        else if (isP(x, ")") || isP(x, "]") || isP(x, "}")) { if (--depth < 0) break; }
        else if (depth === 0 && (isP(x, ";") || isId(x, "of") || isId(x, "in"))) break;
        else if (depth === 0 && isP(x, ",")) expectTarget = true;
      }
      continue;
    }
    if ((isId(t, "function") || isId(t, "class")) && isId(next) && !isId(next, "extends")) declare(next.v);
    if (isP(t, "(")) {
      const close = matching(toks, i);
      const before = toks[i - 1];
      const after = toks[close + 1];
      const isParams = (isP(after, "{") || isP(after, "=>")) && !(isId(before) && ["if", "while", "for", "switch", "with"].includes(before.v));
      if (isParams) {
        declare(...idsIn(toks, i, close));
        if (isId(before) && isP(after, "{") && !KEYWORDS.has(before.v)) declare(before.v);
      }
    }
    if (isId(t) && isP(next, "=>")) declare(t.v);
  }

  const free = new Set();
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i];
    if (!isId(t) || KEYWORDS.has(t.v) || declared.has(t.v) || globals.has(t.v)) continue;
    const before = toks[i - 1];
    const after = toks[i + 1];
    if (isP(before, ".") || isP(before, "?.")) continue;
    if (isP(after, ":") && (isP(before, "{") || isP(before, ","))) continue;
    free.add(t.v);
  }
  return { free: [...free], imports };
}

test("the undefined-name check flags a call to a function defined nowhere", () => {
  const src = `import { a } from "herdr";\nconst x = (p, { q = 1 } = {}) => a(p) + q;\nclass K { m() { return x(1) + emptyText(); } }\n`;
  assert.deepEqual(freeNames(src).free, ["emptyText"]);
  assert.deepEqual(freeNames(`const t = \`\${ok}\`; const ok = 1; const r = /a/.test(t) ? t.length : 0;`).free, []);
});

test("no mod file references an undefined name", () => {
  const files = walk(at("mods")).filter((f) => f.endsWith(".js"));
  assert.ok(files.length >= 10);
  const problems = [];
  for (const f of files) {
    const src = readFileSync(f, "utf8");
    const { free } = freeNames(src);
    if (free.length) problems.push(`${rel(f)}: ${free.join(", ")}`);

    // Relative named imports must exist in the target file.
    for (const m of src.matchAll(/import\s*\{([^}]*)\}\s*from\s*["'](\.[^"']+)["']/g)) {
      const target = readFileSync(resolve(dirname(f), m[2]), "utf8");
      const exported = new Set([
        ...[...target.matchAll(/export\s+(?:async\s+)?(?:function\*?|const|let|class)\s+([\w$]+)/g)].map((x) => x[1]),
        ...[...target.matchAll(/export\s*\{([^}]*)\}/g)].flatMap((x) => x[1].split(",").map((s) => s.trim().split(/\s+as\s+/).at(-1))),
      ]);
      for (const name of m[1].split(",").map((s) => s.trim().split(/\s+as\s+/)[0]).filter(Boolean)) {
        if (!exported.has(name)) problems.push(`${rel(f)}: imports ${name}, which ${m[2]} does not export`);
      }
    }
  }
  assert.deepEqual(problems, []);
});
