import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { foregroundOf, resolveTarget, scanArgs } from "../mods/cozy-office/scan.js";
import { scanPlan } from "../mods/cozy-office/model.js";

const scanPath = fileURLToPath(new URL("../mods/cozy-office/scan.sh", import.meta.url));
const CWD = "/work/my-proj";
const SLUG = "-work-my-proj";
const SESSION = "11111111-2222-3333-4444-555555555555";

function fixture(t) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "scan-test-"));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const home = path.join(base, "home");
  const tmp = path.join(base, "tmp");
  fs.mkdirSync(home);
  fs.mkdirSync(tmp);
  return { base, home, tmp, root: path.join(home, ".claude") };
}

function run(fx, args, { env = {}, pathPrefix = "" } = {}) {
  const result = spawnSync("sh", [scanPath, ...args], {
    encoding: "utf8",
    timeout: 3000,
    env: {
      HOME: fx.home,
      TMPDIR: fx.tmp,
      PATH: pathPrefix + process.env.PATH,
      ...env,
    },
  });
  return { status: result.status, signal: result.signal, stdout: result.stdout, stderr: result.stderr };
}

function writeRecord(root, pid, fields = {}) {
  fs.mkdirSync(path.join(root, "sessions"), { recursive: true });
  const record = { pid, sessionId: SESSION, cwd: CWD, entrypoint: "cli", status: "idle", ...fields };
  fs.writeFileSync(path.join(root, "sessions", `${pid}.json`), JSON.stringify(record));
}

const assistant = (text) =>
  JSON.stringify({
    type: "assistant",
    message: { content: [{ type: "text", text }] },
  });

const filler = (bytes) => {
  const line =
    JSON.stringify({ type: "user", message: { content: [{ type: "tool_result", content: "x".repeat(1000) }] } }) + "\n";
  return line.repeat(Math.ceil(bytes / line.length));
};

function transcriptPath(root) {
  return path.join(root, "projects", SLUG, `${SESSION}.jsonl`);
}

function writeTranscript(root, content) {
  const file = transcriptPath(root);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
  return file;
}

function parse(result) {
  assert.equal(result.status, 0, result.stderr);
  const lines = result.stdout.split("\n").filter(Boolean);
  assert.equal(lines.length, 1, result.stdout);
  return JSON.parse(lines[0]);
}

function snapshot(dir) {
  const out = [];
  const walk = (current) => {
    for (const name of fs.readdirSync(current).sort()) {
      const full = path.join(current, name);
      const stat = fs.lstatSync(full);
      out.push(`${path.relative(dir, full)}:${stat.size}:${stat.mtimeMs}`);
      if (stat.isDirectory()) walk(full);
    }
  };
  walk(dir);
  return out;
}

test("a session record with waitingFor permission prompt reports it", (t) => {
  const fx = fixture(t);
  writeRecord(fx.root, 4242, { status: "waiting", waitingFor: "permission prompt" });
  const out = parse(run(fx, ["claude", "4242"]));
  assert.equal(out.ok, true);
  assert.equal(out.waitingFor, "permission prompt");
  assert.equal(out.lastSentence, null);
});

test("a session record without waitingFor reports null", (t) => {
  const fx = fixture(t);
  writeRecord(fx.root, 4242);
  assert.equal(parse(run(fx, ["claude", "4242"])).waitingFor, null);
});

test("the last sentence comes from the last assistant answer in the transcript", (t) => {
  const fx = fixture(t);
  writeRecord(fx.root, 4242);
  writeTranscript(
    fx.root,
    [assistant("An older answer. It is not the one."), assistant("First part. Shall I open the pull request now?")].join("\n") + "\n",
  );
  const out = parse(run(fx, ["claude", "4242"]));
  assert.equal(out.lastSentence, "Shall I open the pull request now?");
});

test("a transcript larger than 256 KB yields only text from its last 256 KB", (t) => {
  const fx = fixture(t);
  writeRecord(fx.root, 4242);
  const early = assistant("Early marker sentence.") + "\n";
  const late = assistant("Late marker sentence.") + "\n";

  writeTranscript(fx.root, early + filler(300 * 1024) + late);
  assert.equal(parse(run(fx, ["claude", "4242"])).lastSentence, "Late marker sentence.");

  writeTranscript(fx.root, early + filler(300 * 1024));
  assert.equal(parse(run(fx, ["claude", "4242"])).lastSentence, null);
});

test("a missing session record gives ok false with exit code 0", (t) => {
  const fx = fixture(t);
  const result = run(fx, ["claude", "4242"]);
  assert.equal(result.status, 0);
  const out = parse(result);
  assert.equal(out.ok, false);
  assert.equal(typeof out.error, "string");
});

test("a record for a non-cli session gives ok false", (t) => {
  const fx = fixture(t);
  writeRecord(fx.root, 4242, { entrypoint: "sdk-cli" });
  assert.equal(parse(run(fx, ["claude", "4242"])).ok, false);
});

test("an idle spare worker record gives ok false", (t) => {
  const fx = fixture(t);
  writeRecord(fx.root, 4242, { spare: true, status: "idle" });
  assert.equal(parse(run(fx, ["claude", "4242"])).ok, false);
});

test("a non-numeric pid exits with code 2 and reads nothing", (t) => {
  const fx = fixture(t);
  writeRecord(fx.root, 4242, { waitingFor: "permission prompt" });
  for (const pid of ["abc", "../4242", "4242/..", "12345678901", "", "-1", "4242\n"]) {
    const result = run(fx, ["claude", pid]);
    assert.equal(result.status, 2, `pid ${JSON.stringify(pid)}`);
    assert.equal(result.stdout, "");
  }
  assert.equal(run(fx, []).status, 2);
  assert.equal(run(fx, ["gemini", "4242"]).status, 2);
  assert.equal(run(fx, ["codex", "4242"]).status, 2);
});

test("a transcript path that is a symlink outside the root is not read", (t) => {
  const fx = fixture(t);
  writeRecord(fx.root, 4242);
  const outside = path.join(fx.base, "outside.jsonl");
  fs.writeFileSync(outside, assistant("Leaked sentence.") + "\n");
  const file = transcriptPath(fx.root);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.symlinkSync(outside, file);
  const out = parse(run(fx, ["claude", "4242"]));
  assert.equal(out.ok, true);
  assert.equal(out.lastSentence, null);
});

test("a project directory that is a symlink outside the root is not read", (t) => {
  const fx = fixture(t);
  writeRecord(fx.root, 4242);
  const outsideDir = path.join(fx.base, "outside-dir");
  fs.mkdirSync(outsideDir);
  fs.writeFileSync(path.join(outsideDir, `${SESSION}.jsonl`), assistant("Leaked sentence.") + "\n");
  fs.mkdirSync(path.join(fx.root, "projects"), { recursive: true });
  fs.symlinkSync(outsideDir, path.join(fx.root, "projects", SLUG));
  assert.equal(parse(run(fx, ["claude", "4242"])).lastSentence, null);
});

test("CLAUDE_CONFIG_DIR is used as the root when set", (t) => {
  const fx = fixture(t);
  const custom = path.join(fx.base, "custom-root");
  writeRecord(custom, 4242, { waitingFor: "permission prompt" });
  assert.equal(parse(run(fx, ["claude", "4242"])).ok, false);
  const out = parse(run(fx, ["claude", "4242"], { env: { CLAUDE_CONFIG_DIR: custom } }));
  assert.equal(out.ok, true);
  assert.equal(out.waitingFor, "permission prompt");
});

test("a key file next to the record is never opened", (t) => {
  const fx = fixture(t);
  writeRecord(fx.root, 4242, { waitingFor: "permission prompt" });
  const key = path.join(fx.root, "sessions", "4242.x.key");
  assert.equal(spawnSync("mkfifo", [key]).status, 0);
  const result = run(fx, ["claude", "4242"]);
  assert.equal(result.status, 0, "scan must not block on the key file");
  assert.equal(result.signal, null);
  const out = parse(result);
  assert.equal(out.ok, true);
  assert.equal(out.waitingFor, "permission prompt");
});

test("a named pipe at the transcript path does not hang the scan", (t) => {
  const fx = fixture(t);
  writeRecord(fx.root, 4242);
  const file = transcriptPath(fx.root);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  assert.equal(spawnSync("mkfifo", [file]).status, 0);
  const result = run(fx, ["claude", "4242"]);
  assert.equal(result.signal, null);
  const out = parse(result);
  assert.equal(out.ok, true);
  assert.equal(out.lastSentence, null);
});

test("a lone surrogate in the transcript still yields one JSON line", (t) => {
  const fx = fixture(t);
  writeRecord(fx.root, 4242);
  writeTranscript(
    fx.root,
    '{"type":"assistant","message":{"content":[{"type":"text","text":"First. Still\\ud800 fine?"}]}}\n',
  );
  const out = parse(run(fx, ["claude", "4242"]));
  assert.equal(out.ok, true);
  assert.equal(out.lastSentence, "Still fine?");
});

test("a claude turn with no assistant text after the last prompt reports a null sentence", (t) => {
  const fx = fixture(t);
  writeRecord(fx.root, 4242, { status: "waiting", waitingFor: "permission prompt" });
  const prompt = JSON.stringify({ type: "user", message: { content: "Please run the build" } });
  const toolResult = JSON.stringify({ type: "user", message: { content: [{ type: "tool_result", content: "ok" }] } });
  writeTranscript(fx.root, [assistant("Previous answer."), prompt].join("\n") + "\n");
  assert.equal(parse(run(fx, ["claude", "4242"])).lastSentence, null);
  const imagePrompt = JSON.stringify({
    type: "user",
    message: { content: [{ type: "text", text: "Look at this" }, { type: "image", source: {} }] },
  });
  writeTranscript(fx.root, [assistant("Previous answer."), imagePrompt].join("\n") + "\n");
  assert.equal(parse(run(fx, ["claude", "4242"])).lastSentence, null);
  writeTranscript(fx.root, [prompt, assistant("Working on it."), toolResult].join("\n") + "\n");
  assert.equal(parse(run(fx, ["claude", "4242"])).lastSentence, "Working on it.");
});

test("control characters and ANSI escapes are stripped and the sentence is capped", (t) => {
  const fx = fixture(t);
  writeRecord(fx.root, 4242, { waitingFor: "perm\u001b[31mission\u0007 prompt" });
  const dirty =
    "Done \u001b[1;31mfor\u001b[0m real\u0000\u0007\u200b\u202e\u2066\ufeff\u061c\u2060\u00ad\u180e\u{e0041}\u2028now" +
    " very".repeat(200) +
    ".";
  writeTranscript(fx.root, assistant(dirty) + "\n");
  const out = parse(run(fx, ["claude", "4242"]));
  assert.equal(out.waitingFor, "permission prompt");
  assert.ok(out.lastSentence.length <= 400);
  assert.match(out.lastSentence, /^Done for real now very/);
  assert.doesNotMatch(out.lastSentence, /[\p{Cc}\p{Cf}\p{Co}\p{Cs}\p{Zl}\p{Zp}]/u);
});

test("accented, CJK and emoji text survives cleaning unchanged", (t) => {
  const fx = fixture(t);
  writeRecord(fx.root, 4242);
  writeTranscript(fx.root, assistant("Le café 漢字 😀 🫠 est prêt.") + "\n");
  assert.equal(parse(run(fx, ["claude", "4242"])).lastSentence, "Le café 漢字 😀 🫠 est prêt.");
});

test("no file is created under HOME or TMPDIR", (t) => {
  const fx = fixture(t);
  writeRecord(fx.root, 4242, { waitingFor: "permission prompt" });
  writeTranscript(fx.root, assistant("A finished answer.") + "\n");
  codexFixture(fx);
  const pathPrefix = fakePs(fx, 'echo "01:30"');
  const before = { home: snapshot(fx.home), tmp: snapshot(fx.tmp) };
  parse(run(fx, ["claude", "4242"]));
  parse(run(fx, ["claude", "9999"]));
  parse(run(fx, ["codex", "4242", CWD], { pathPrefix }));
  assert.deepEqual(snapshot(fx.home), before.home);
  assert.deepEqual(snapshot(fx.tmp), before.tmp);
});

function codexFixture(fx, { cwd = CWD, message = "Codex finished. Want me to merge it?", extra = [] } = {}) {
  const dir = path.join(fx.home, ".codex", "sessions", "2026", "12", "04");
  fs.mkdirSync(dir, { recursive: true });
  const lines = [
    { type: "session_meta", payload: { id: "codex-1", cwd } },
    { type: "event_msg", payload: { type: "task_started", turn_id: "t1" } },
    {
      type: "event_msg",
      payload: { type: "task_complete", turn_id: "t1", last_agent_message: message },
    },
    ...extra,
  ];
  fs.writeFileSync(path.join(dir, "rollout-2026-12-04T10-00-00-codex-1.jsonl"), lines.map((l) => JSON.stringify(l)).join("\n") + "\n");
}

function fakePs(fx, body) {
  const bin = path.join(fx.base, "bin");
  fs.mkdirSync(bin);
  const script = path.join(bin, "ps");
  fs.writeFileSync(script, `#!/bin/sh\n${body}\n`);
  fs.chmodSync(script, 0o755);
  return `${bin}:`;
}

test("a codex rollout for the given cwd yields its last agent message", (t) => {
  const fx = fixture(t);
  codexFixture(fx);
  const pathPrefix = fakePs(fx, 'echo "   01:30"');
  const out = parse(run(fx, ["codex", "4242", CWD], { pathPrefix }));
  assert.deepEqual(out, { ok: true, waitingFor: null, lastSentence: "Want me to merge it?" });
});

test("a codex rollout for another cwd yields no sentence", (t) => {
  const fx = fixture(t);
  codexFixture(fx, { cwd: "/somewhere/else" });
  const pathPrefix = fakePs(fx, 'echo "01:30"');
  const out = parse(run(fx, ["codex", "4242", CWD], { pathPrefix }));
  assert.deepEqual(out, { ok: true, waitingFor: null, lastSentence: null });
});

test("a codex process that ps cannot find gives ok false with exit code 0", (t) => {
  const fx = fixture(t);
  codexFixture(fx);
  const pathPrefix = fakePs(fx, "exit 1");
  const out = parse(run(fx, ["codex", "4242", CWD], { pathPrefix }));
  assert.equal(out.ok, false);
});

test("a codex turn that started after the last completed one reports a null sentence", (t) => {
  const fx = fixture(t);
  codexFixture(fx, { extra: [{ type: "event_msg", payload: { type: "task_started", turn_id: "t2" } }] });
  const pathPrefix = fakePs(fx, 'echo "01:30"');
  const out = parse(run(fx, ["codex", "4242", CWD], { pathPrefix }));
  assert.deepEqual(out, { ok: true, waitingFor: null, lastSentence: null });
});

test("the scan plan of a claude agent runs through scan.sh as the script expects", async (t) => {
  const fx = fixture(t);
  writeRecord(fx.root, 4242, { status: "waiting", waitingFor: "permission prompt" });
  const agent = { address: "a1", app: "claude-code", program: { key: "claude" } };
  const terminals = [{ address: "a1", cwd: CWD }];
  const hcGet = async (address) => foregroundOf(JSON.stringify({ address, foreground: { argv: ["claude"], cwd: CWD, pid: 4242 } }));
  const result = run(fx, scanArgs(await resolveTarget(scanPlan(agent, terminals), hcGet)));
  assert.equal(result.status, 0, result.stderr);
  const out = parse(result);
  assert.equal(out.ok, true);
  assert.equal(out.waitingFor, "permission prompt");
});
