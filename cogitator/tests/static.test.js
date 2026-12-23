import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join, relative, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { ROSTER } from "../mods/cogitator-side/assign.js";
import { STATUS } from "../mods/cogitator-side/status.js";
import { MARKER_COUNT } from "../mods/cogitator-side/marker.js";
import { outlineOf } from "../design/icon-build/outline.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const at = (...p) => join(root, ...p);
const read = (...p) => readFileSync(at(...p), "utf8");

const SKIPPED_DIRS = new Set(["tests", "fonts", "icons", "design"]);

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return SKIPPED_DIRS.has(name) ? [] : walk(full);
    return [full];
  });
}

const rel = (f) => relative(root, f);
const modFiles = walk(at("mods"));

function hits(pattern, files = modFiles) {
  return files.flatMap((f) =>
    readFileSync(f, "utf8").split("\n").flatMap((line, i) => (pattern.test(line) ? [`${rel(f)}:${i + 1}: ${line.trim()}`] : [])),
  );
}

const theme = JSON.parse(read("themes", "cogitator.json"));
const HEX = /^#[0-9a-f]{6}$/i;

test("the theme sets every color as #rrggbb and 16 ansi colors", () => {
  for (const key of ["background", "foreground", "selection", "cursor"]) assert.match(theme[key], HEX, key);
  assert.equal(theme.ansi.length, 16);
  theme.ansi.forEach((c, i) => assert.match(c, HEX, `ansi[${i}]`));
  const names = ["foreground", "chrome", "raised", "selected", "border", "accent", "muted", "dim", "blocked", "working", "done", "idle"];
  for (const n of names) assert.match(theme.colors[n], HEX, `colors.${n}`);
});

function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

test("every chrome text tone is at least 4.5:1 on chrome, raised and selected", () => {
  // "bright" is a design tone with no theme key; its value is fixed by the handoff.
  const tones = { foreground: theme.colors.foreground, bright: "#c8f7c4", accent: theme.colors.accent, muted: theme.colors.muted, dim: theme.colors.dim, blocked: theme.colors.blocked };
  for (const [tone, fg] of Object.entries(tones)) {
    for (const ground of ["chrome", "raised", "selected"]) {
      const ratio = contrast(fg, theme.colors[ground]);
      assert.ok(ratio >= 4.5, `${tone} on ${ground} is ${ratio.toFixed(2)}:1`);
    }
  }
});

test("every mod icon matches its design copy byte for byte", () => {
  for (const set of ["glyph", "ui"]) {
    const modNames = readdirSync(at("mods", "cogitator-side", "icons", set)).sort();
    assert.ok(modNames.length > 0, `${set} is empty`);
    assert.deepEqual(modNames, readdirSync(at("design", "icons", set)).sort(), `${set} file lists differ`);
    for (const name of modNames) {
      const mod = readFileSync(at("mods", "cogitator-side", "icons", set, name));
      assert.ok(mod.equals(readFileSync(at("design", "icons", set, name))), `${set}/${name} differs`);
    }
  }
});

const CLASS_GLYPHS = ["forgeworld", "sororitas", "hiveworld", "warworld", "deathworld", "feral", "civilised", "hubfortress", "feudal", "cardinal", "research", "admechknight", "shrine", "imperialknight", "necrontombworld", "hellforge"];
const MARKER_GLYPHS = Array.from({ length: MARKER_COUNT }, (_, i) => `marker${i + 1}`);
const OUTLINE_GLYPHS = MARKER_GLYPHS.map((n) => `${n}-outline`);
const NEW_GLYPHS = [...CLASS_GLYPHS, "holyterra", "sacredmars", ...MARKER_GLYPHS, ...OUTLINE_GLYPHS];
const glyphDir = (mod) => at("mods", mod, "icons", "glyph");
// An allow-list, so an event attribute smuggled in from the sheet fails here too.
const GLYPH_ATTRS = new Set(["xmlns", "viewBox", "width", "height", "id", "maskUnits", "x", "y", "mask", "d", "cx", "cy", "r", "rx", "ry", "fill", "fill-rule", "stroke", "stroke-width", "stroke-linejoin", "stroke-linecap", "transform"]);

test("every new glyph is a 24x24 mask over currentColor with no clipPath, text, filter, style or external reference", () => {
  assert.equal(NEW_GLYPHS.length, 50);
  for (const name of NEW_GLYPHS) {
    const svg = readFileSync(join(glyphDir("cogitator-side"), `${name}.svg`), "utf8");
    assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 24 24" width="24" height="24">/, name);
    assert.equal(svg.match(/<mask\b/g)?.length, 1, `${name} mask count`);
    assert.match(svg, new RegExp(`<mask id="cgm-${name}" maskUnits="userSpaceOnUse" x="0" y="0" width="24" height="24">`), name);
    assert.match(svg, new RegExp(`<rect width="24" height="24" fill="currentColor" mask="url\\(#cgm-${name}\\)"/>`), name);
    assert.doesNotMatch(svg, /<(clipPath|text|filter|use|image|style|script|foreignObject|linearGradient|radialGradient|pattern)\b/i, name);
    for (const [, attr] of svg.matchAll(/\s([\w:-]+)=/g)) assert.ok(GLYPH_ATTRS.has(attr), `${name} has ${attr}`);
    assert.deepEqual(svg.match(/url\([^)]*\)/g), [`url(#cgm-${name})`], `${name} references`);
    assert.doesNotMatch(svg, /inkscape|sodipodi/, name);
    assert.ok(!/\sid=/.test(svg.replace(/<mask id="cgm-[^"]+"/, "<mask")), `${name} has a stray id`);
  }
});

test("every colour inside a glyph's mask is a grey or none, and outside the mask only currentColor", () => {
  const isGrey = (v) => v === "none" || /^#([0-9a-f])\1\1$/i.test(v) || /^#([0-9a-f]{2})\1\1$/i.test(v);
  for (const name of NEW_GLYPHS) {
    const svg = readFileSync(join(glyphDir("cogitator-side"), `${name}.svg`), "utf8");
    const mask = svg.match(/<mask\b[^>]*>([\s\S]*)<\/mask>/);
    assert.ok(mask, `${name} has no mask`);
    const inside = mask[1];
    const outside = svg.replace(mask[0], "");
    const paints = [...inside.matchAll(/\s(fill|stroke|stop-color|color)="([^"]*)"/g)];
    assert.ok(paints.length > 0, `${name} paints nothing`);
    for (const [, attr, value] of paints) assert.ok(isGrey(value), `${name} ${attr}="${value}" is not a grey`);
    const outsidePaints = [...outside.matchAll(/\s(fill|stroke|color)="([^"]*)"/g)].map((m) => m[2]);
    assert.deepEqual(outsidePaints, ["currentColor"], `${name} outside paints`);
  }
});

test("the tab bar's Marker glyphs are byte copies of the sidebar's", () => {
  const side = readdirSync(glyphDir("cogitator-side")).filter((f) => /^marker\d+\.svg$/.test(f)).sort();
  assert.deepEqual(side, MARKER_GLYPHS.map((n) => `${n}.svg`).sort());
  for (const f of side) assert.ok(readFileSync(join(glyphDir("cogitator-tabs"), f)).equals(readFileSync(join(glyphDir("cogitator-side"), f))), f);
});

test("the glyph folders hold exactly the world, Terra, Mars and Marker glyphs", () => {
  const files = (names) => names.map((n) => `${n}.svg`).sort();
  assert.deepEqual(readdirSync(glyphDir("cogitator-side")).sort(), files([...ROSTER.worlds, "holyterra", "sacredmars", ...MARKER_GLYPHS, ...OUTLINE_GLYPHS]));
  assert.deepEqual(readdirSync(glyphDir("cogitator-tabs")).sort(), files(MARKER_GLYPHS));
});

const sideGlyph = (name) => readFileSync(join(glyphDir("cogitator-side"), `${name}.svg`), "utf8");

test("every outline Marker is the output of design/icon-build/outline.mjs", () => {
  for (const name of MARKER_GLYPHS) {
    const expected = outlineOf(sideGlyph(name), name);
    assert.equal(sideGlyph(`${name}-outline`), expected, `${name}: run \`node design/icon-build/outline.mjs\``);
    assert.equal(read("design", "icons", "glyph", `${name}-outline.svg`), expected, `${name} design copy`);
  }
});

test("an outline Marker has an unfilled hexagon and white numeral paths", () => {
  for (const name of OUTLINE_GLYPHS) {
    const [hexagon, ...numerals] = sideGlyph(name).match(/<path [^>]*>/g);
    assert.match(hexagon, / fill="none" stroke="#fff" stroke-width="0\.636" /, name);
    assert.ok(numerals.length > 0, `${name} has no numeral`);
    for (const path of numerals) assert.match(path, / fill="#fff" /, name);
  }
});

test("outlineOf throws on a glyph that is not a solid Marker", () => {
  const solid = sideGlyph("marker1");
  assert.throws(() => outlineOf(sideGlyph("holyterra"), "holyterra"));
  assert.throws(() => outlineOf(outlineOf(solid, "marker1"), "marker1"));
  assert.throws(() => outlineOf(solid, "marker2"));
  assert.throws(() => outlineOf("<svg/>", "marker1"));
});

test("the three icon credits files are identical and name the source sheet, its author and its terms", () => {
  const files = [at("mods", "cogitator-side", "icons", "CREDITS.md"), at("design", "icons", "CREDITS.md"), at("mods", "cogitator-tabs", "icons", "CREDITS.md")];
  const [first, ...rest] = files.map((f) => readFileSync(f));
  for (const other of rest) assert.ok(first.equals(other), "credits differ");
  const text = first.toString("utf8");
  assert.match(text, /wyrmlog\.wyrmworld\.com/);
  assert.match(text, /Purple Wyrm/);
  assert.match(text, /TheMightyGoatMan/);
  assert.match(text, /Free to use, distribute and share/);
  assert.match(text, /not endorsed by Games Workshop/i);
  assert.match(text, /one-tint/i);
});

test("write refuses a file whose digest does not match", async () => {
  const { checkFiles } = await import("../design/icon-build/write.mjs");
  const { createHash } = await import("node:crypto");
  const body = "<svg/>";
  const good = { sha256: createHash("sha256").update(body).digest("hex"), bytes: Buffer.byteLength(body) };
  const files = { "marker1.svg": body };
  assert.deepEqual(checkFiles(files, { "marker1.svg": good }, ["marker1.svg"]), []);
  assert.ok(checkFiles({ "marker1.svg": body.replace("/", "\\") }, { "marker1.svg": good }, ["marker1.svg"]).some((p) => /sha256/.test(p)));
  assert.equal(checkFiles(files, { "marker1.svg": { ...good, bytes: 7 } }, ["marker1.svg"]).length, 1);
  assert.equal(checkFiles(files, {}, ["marker1.svg"]).length, 1);
  assert.equal(checkFiles({ ...files, "evil.svg": "x" }, { "marker1.svg": good }, ["marker1.svg"]).length > 0, true);
  assert.equal(checkFiles({}, {}, ["marker1.svg"]).length, 1);
});

test("every STATUS size is the viewBox of its icon", () => {
  const sizeOf = (name) => {
    const [w, h] = read("mods", "cogitator-side", "icons", "ui", name).match(/viewBox="0 0 (\d+) (\d+)"/).slice(1).map(Number);
    return [w, h];
  };
  for (const [name, entry] of Object.entries(STATUS)) {
    assert.deepEqual(entry.size, sizeOf(entry.icon), `${name} glyph size`);
    if (entry.railMark) assert.deepEqual(entry.railSize, sizeOf(entry.railMark), `${name} rail mark size`);
    else assert.equal(entry.railSize, null, `${name} has a rail size without a mark`);
  }
});

test("every roster name has a 24x24 glyph and every status icon exists", () => {
  for (const name of [...ROSTER.worlds, "holyterra", "sacredmars", ...MARKER_GLYPHS, ...OUTLINE_GLYPHS]) {
    const svg = read("mods", "cogitator-side", "icons", "glyph", `${name}.svg`);
    assert.match(svg, /viewBox="0 0 24 24"/, name);
    assert.match(svg, /width="24"/, name);
    assert.match(svg, /height="24"/, name);
  }
  for (const { icon } of Object.values(STATUS)) assert.ok(existsSync(at("mods", "cogitator-side", "icons", "ui", icon)), icon);
});

test("each bundled font family has its SIL OFL license beside it", () => {
  const dir = at("mods", "cogitator-side", "fonts");
  const files = readdirSync(dir);
  assert.ok(files.some((f) => /^ShareTechMono.*\.ttf$/.test(f)));
  assert.ok(files.some((f) => /^Cinzel.*\.ttf$/.test(f)));
  for (const license of ["LICENSE-ShareTechMono.txt", "LICENSE-Cinzel.txt"]) {
    assert.ok(existsSync(join(dir, license)), `${license} missing`);
    assert.match(readFileSync(join(dir, license), "utf8"), /SIL Open Font License/);
  }
});

test("no mod file calls exec, hc, fetch, timers, cx.spawn or writeTextFile", () => {
  assert.deepEqual(hits(/(?<![.\w])(exec|hc|fetch)\s*\(|\.fetch\s*\(|\b(setTimeout|setInterval)\b|cx\.(timer|spawn)|writeTextFile/), []);
});

const IMPORT_RE = /^\s*(?:import|export)\b[^;]*?\bfrom\s*["']([^"']+)["']|^\s*import\s*["']([^"']+)["']/gm;
const ALLOWED_IMPORT = /^(gpui-kit|gpui-base|herdr|\.\/[\w.-]+)$/;

test("mods import only gpui-kit, gpui-base, herdr and their own files", () => {
  const jsFiles = modFiles.filter((f) => f.endsWith(".js"));
  const specifiers = jsFiles.flatMap((f) =>
    [...readFileSync(f, "utf8").matchAll(IMPORT_RE)].map((m) => ({ file: rel(f), spec: m[1] ?? m[2] })),
  );
  assert.ok(specifiers.length > 0);
  assert.deepEqual(specifiers.filter(({ spec }) => !ALLOWED_IMPORT.test(spec)), []);
  assert.deepEqual(hits(/\bimport\s*\(/, jsFiles), []);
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
  const modes = []; // brace depth at each open `${`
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
  const problems = [];
  for (const f of modFiles.filter((f) => f.endsWith(".js"))) {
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

// ---------------------------------------------------------------------------------------------
// Layout and mod manifests.

const layout = () => JSON.parse(read("layouts", "cogitator.json"));
const findNode = (node, id) => (node.id === id ? node : (node.children ?? []).map((c) => findNode(c, id)).find(Boolean));

test("both mod.json files set place to none", () => {
  for (const name of ["cogitator-side", "cogitator-tabs"]) {
    assert.equal(JSON.parse(read("mods", name, "mod.json")).place, "none", name);
  }
});

test("the layout names its sidebar node sidebar and sets theme and ui_font", () => {
  const l = layout();
  assert.equal(l.theme, "cogitator");
  assert.equal(l.ui_font, "Share Tech Mono");
  const sidebar = findNode(l, "sidebar");
  assert.ok(sidebar, "no node with id sidebar");
  assert.equal(sidebar.size.px, 240);
  assert.equal(sidebar.min, 44);
  assert.equal(sidebar.resizable, true);
  assert.deepEqual(sidebar.children[0].content, { mod: "cogitator-side" });
});

test("the layout sets no terminal font and no keys.json ships", () => {
  const l = layout();
  assert.equal("font" in l, false);
  assert.equal("titlebar" in l, false);
  assert.equal(existsSync(at("keys.json")), false);
});

test("the layout preview is a self-contained svg inside a mod folder", () => {
  const preview = layout().preview;
  assert.match(preview, /^mods\/cogitator-side\/[\w-]+\.svg$/, "the preview must install with the sidebar mod");
  assert.ok(existsSync(at(preview)), `${preview} is missing`);
  const svg = read(preview);
  assert.match(svg, /^<svg [^>]*viewBox="0 0 320 200"/);
  assert.equal(/<image|<script|href=|url\((?!#)|<text/.test(svg), false, "no external references, scripts or text");
});

test("preview.svg is the output of design/icon-build/preview.mjs and shows the new icons", async () => {
  const { previewSvg } = await import(at("design", "icon-build", "preview.mjs"));
  const svg = read(layout().preview);
  assert.equal(svg, previewSvg(), "run `node design/icon-build/preview.mjs` to regenerate preview.svg");
  for (const id of ["cgm-holyterra", "cgm-sacredmars", "cgm-marker1", "cgm-marker5", "cgm-marker1-outline"]) assert.ok(svg.includes(id), `${id} is missing`);
  const ids = [...svg.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(new Set(ids).size, ids.length, "mask ids must be unique");
});

test("chrome text color matches the terminal foreground", () => {
  // Herdr derives chrome text from colors.foreground, not the top-level foreground.
  assert.equal(theme.colors.foreground, theme.foreground);
});

// ---------------------------------------------------------------------------------------------
// Req 35: a mod runs a command only on a user click.

// pressable and iconButton wire their last argument to on_click, so a run() there is a click handler.
const CLICK_OWNERS = new Set(["on_click", "pressable", "iconButton"]);

function runCallsOutsideClick(src) {
  const toks = tokenize(src);
  const stack = [];
  const bad = [];
  toks.forEach((tok, i) => {
    if (isP(tok, "(")) stack.push(CLICK_OWNERS.has(toks[i - 1]?.v));
    else if (isP(tok, ")")) stack.pop();
    else if (isId(tok, "run") && isP(toks[i + 1], "(") && !isP(toks[i - 1], ".") && !isId(toks[i - 1], "function") && !stack.some(Boolean)) bad.push(i);
  });
  return bad.length;
}

test("run is only called inside an on_click handler", () => {
  assert.equal(runCallsOutsideClick(`el.on_click(() => run("a", {}));`), 0);
  assert.equal(runCallsOutsideClick(`pressable(el, "id", "label", () => run("a", {}));`), 0);
  assert.equal(runCallsOutsideClick(`iconButton("id", "label", "x.svg", 12, () => run("a", {}));`), 0);
  assert.equal(runCallsOutsideClick(`el.on_click(() => { if (x) run("a"); });`), 0);
  assert.equal(runCallsOutsideClick(`render() { run("a"); }`), 1);
  assert.equal(runCallsOutsideClick(`el.on_click(() => 1); run("a");`), 1);
  const problems = modFiles.filter((f) => f.endsWith(".js") && runCallsOutsideClick(readFileSync(f, "utf8")) > 0).map(rel);
  assert.deepEqual(problems, []);
});

// ---------------------------------------------------------------------------------------------
// Only the working blink moves; only the blocked status is amber.

const outsideStatus = modFiles.filter((f) => f.endsWith(".js") && !f.endsWith("status.js"));

test("loop, frames, spin and transition appear only in status.js", () => {
  const pattern = /\b(loop|frames|spin|transition)\b/;
  assert.ok(hits(pattern, modFiles.filter((f) => f.endsWith("status.js"))).length > 0, "status.js lost its blink");
  assert.deepEqual(hits(pattern, outsideStatus), []);
});

test("only status.js reads the blocked theme color", () => {
  const pattern = /\.blocked\b|\[["']blocked["']\]/;
  assert.ok(hits(pattern, modFiles.filter((f) => f.endsWith("status.js"))).length > 0, "amber() moved out of status.js");
  assert.deepEqual(hits(pattern, outsideStatus), []);
});

// ---------------------------------------------------------------------------------------------
// The tab bar carries its own copies so it does not depend on the cogitator-side folder name.

test("the two status.js copies and the tab bar's status icons are byte-identical", () => {
  assert.ok(readFileSync(at("mods", "cogitator-tabs", "status.js")).equals(readFileSync(at("mods", "cogitator-side", "status.js"))));
  assert.ok(readFileSync(at("mods", "cogitator-tabs", "text.js")).equals(readFileSync(at("mods", "cogitator-side", "text.js"))), "text.js copies differ");
  const tabIcons = readdirSync(at("mods", "cogitator-tabs", "icons", "ui"));
  const shared = ["status-working.svg", "status-orders.svg", "status-done.svg", "status-idle.svg", "plus.svg", "ornament-rule.svg"];
  for (const name of shared) {
    assert.ok(readFileSync(at("mods", "cogitator-tabs", "icons", "ui", name)).equals(readFileSync(at("mods", "cogitator-side", "icons", "ui", name))), `${name} differs`);
  }
  assert.deepEqual(tabIcons.sort(), shared.sort());
});

test("the two marker.js copies are byte-identical", () => {
  assert.ok(readFileSync(at("mods", "cogitator-tabs", "marker.js")).equals(readFileSync(at("mods", "cogitator-side", "marker.js"))));
});

test("the two name.js copies are identical", () => {
  assert.ok(readFileSync(at("mods", "cogitator-tabs", "name.js")).equals(readFileSync(at("mods", "cogitator-side", "name.js"))));
});

test("name.js writes its non-ASCII ranges as escapes", () => {
  const source = readFileSync(at("mods", "cogitator-side", "name.js"), "utf8");
  assert.match(source, /^[\x00-\x7f]*$/);
});

test("text.js writes its invisible characters as escapes", () => {
  const source = readFileSync(at("mods", "cogitator-side", "text.js"), "utf8");
  assert.match(source, /^[\x00-\x7f]*$/);
});
