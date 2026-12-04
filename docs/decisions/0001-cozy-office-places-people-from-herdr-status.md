# ADR-0001: Cozy Office places people from Herdr's agent status, not from transcript polling

## Status

Accepted

## Date

2026-12-04

## Context

`cozy-office` is a modified copy of the third-party Herdr layout
[lcalmsky/herdr-cozy-office](https://github.com/lcalmsky/herdr-cozy-office), pinned at commit
`672293e5282444623a756ce6b583f86f7eee7854`. It shows each agent session as a person in an office:
at a desk while working, at a Help desk when it needs the person, in a Lounge when finished.

Upstream decides where each person stands by polling: `mods/cozy-office/main.js` runs `scan.sh`
every 3 s (`POLL_MS`, `main.js:866`, `main.js:967`). `scan.sh` lists every Claude Code, Codex and
Gemini session on the machine and reads their files. Its background-task ledger re-reads a whole
Claude transcript each time the transcript changes (`build_ledger`, `scan.sh:364-371`), which
happens on almost every turn. The mod's timers (100 ms, 200 ms, 3 s) keep running while the
window is hidden.

Herdr already knows each agent's state. `agents()` reports `working`, `blocked`, `done` or `idle`
for every agent in a Herdr terminal (OSC 7501), and Herdr re-renders a mod when that list changes
(AGENTS.md, "A mod" rules). Two details are not in Herdr's status:

- Whether a blocked Claude session wants a reply (`!`) or a permission (`?`). Claude Code writes
  this as `waitingFor` in its small session record, `~/.claude/sessions/<pid>.json` (about 600
  bytes). Upstream reads it from there (`scan.sh:1759`, `office-view.js:184`).
- The text for the speech bubble: the last sentence of the session's last message, which is in
  the transcript.

## Decision

- Place people from `agents()` status only. No timer decides placement.
- Run `scan.sh` for one agent, only when that agent's status changes to `blocked`, `done` or
  `idle`, and once per non-working agent when the layout first renders. `done`→`idle` with an
  unchanged `since` reuses the `done` result: Herdr only marks the agent seen. Scans run one at a time,
  are held while the window is not visible, and a result is dropped if the agent's status changed
  again before it returned.
- A scan reads only that session's record and the last 256 KB of its transcript. The
  full-transcript ledger, and the "stalled" heuristic that needed it, are removed.
- A working person's bubble shows the agent's live terminal title from Herdr, not scanned text.
- Every repeating timer that remains does no work while `window()?.visible` is false.

## Alternatives Considered

### Keep upstream's 3 s poll

- Pros: no change to upstream's data flow; the working bubble names the running tool.
- Cons: re-reads whole transcripts every few seconds for every session, also while hidden.
- Rejected: the cost is the reason for this copy.

### Herdr status for placement, plus a slow (~30 s) re-scan of working agents

- Pros: the working bubble still names the running tool.
- Cons: brings back a repeating scan, which this decision removes.
- Rejected: the terminal title already gives the session topic without a scan.

### Merge `!` and `?` into one blocked state

- Pros: no session-file read at all.
- Cons: loses the difference between "answer me" and "approve this".
- Rejected: the session record is small and read only on a status change.

## Consequences

- People move as soon as Herdr reports a change, not up to 3 s later.
- Only agents in Herdr terminals appear. Sessions outside Herdr (plain terminal, tmux, Orca) are
  not shown.
- A working bubble shows the topic, not the running tool.
- Agents without a reader (not Claude, not Codex) and agents on other machines show the terminal
  title, and `!` when blocked.
- Mapping an agent to its Claude session needs the agent terminal's process id. `terminals()`
  has no `foreground` block (it matches `hc ls --json`), so the mod runs
  `hc get <address> --json` once per scan, with a 5 s limit, and reads `foreground.pid` and
  `foreground.cwd`. The address must start with a letter or digit. If no pid is found, the
  fallback above applies.
