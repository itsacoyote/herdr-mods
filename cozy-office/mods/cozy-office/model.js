const KINDS = { "claude-code": "claude", claude: "claude", codex: "codex" };

const kindFor = (key) => (Object.hasOwn(KINDS, key) ? KINDS[key] : null);

function kindOf(agent) {
  return kindFor(agent.app) ?? kindFor(agent.program?.key);
}

export function scanPlan(agent, terminals) {
  if (String(agent.address).includes("/")) return null;
  const kind = kindOf(agent);
  if (!kind) return null;
  const terminal = terminals.find((candidate) => candidate.address === agent.address);
  const foreground = terminal?.foreground;
  if (Number.isInteger(foreground?.pid)) {
    return { kind, address: agent.address, pid: foreground.pid, cwd: foreground.cwd ?? terminal.cwd };
  }
  return { kind, address: agent.address, pid: null, cwd: terminal?.cwd };
}

export function officeState(agent, scan) {
  if (agent.status === "blocked") {
    return String(scan?.waitingFor ?? "").toLowerCase() === "permission prompt" ? "approve" : "needs";
  }
  return agent.status;
}

// Any program in a terminal can set its title, so it gets the same cleaning scan.sh applies to
// transcript text. Clipping by code point keeps an emoji from splitting into a lone surrogate.
const INVISIBLE_RE = /[\p{Cc}\p{Cf}\p{Cs}\p{Co}]/gu;
export function displayText(value, max) {
  if (typeof value !== "string") return null;
  const text = value.replace(INVISIBLE_RE, (ch) => (/\s/.test(ch) ? " " : "")).trim().split(/\s+/).join(" ");
  if (!text) return null;
  const chars = Array.from(text);
  return chars.length > max ? chars.slice(0, max).join("") : text;
}

// Agent titles lead with a status glyph; the name and the bubble both show the words after it.
export function nameText(text) {
  return String(text ?? "").replace(/^[^\p{L}\p{N}~/]+/u, "").trim();
}

const BUBBLE_TITLE_MAX = 200;
export function bubbleText(agent, scan) {
  const title = displayText(nameText(agent.title), BUBBLE_TITLE_MAX);
  if (agent.status === "working") return title;
  const sentence = scan?.lastSentence;
  return typeof sentence === "string" && sentence ? sentence : title;
}

export function emptyText(query) {
  return query ? `No one matches \u201C${query}\u201D` : "All quiet for now";
}

// The done group also holds idle people, and a fresh session is idle before it finishes anything.
export function doneCycle(group) {
  return group.filter((item) => item.state === "done").reverse();
}

// Seen marks look like `agent:<address>+<seq>`. agents() is empty right after a start, so an
// empty list prunes nothing.
export function pruneMarks(marks, agentList) {
  if (!agentList.length) return marks;
  const live = new Set(agentList.map((agent) => `agent:${agent.address}`));
  const addressOf = (mark) => {
    const plus = mark.lastIndexOf("+");
    return plus < 0 ? mark : mark.slice(0, plus);
  };
  const kept = marks.filter((mark) => live.has(addressOf(mark)));
  return kept.length === marks.length ? marks : kept;
}
