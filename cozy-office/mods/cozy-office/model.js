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

export function bubbleText(agent, scan) {
  if (agent.status === "working") return agent.title;
  const sentence = scan?.lastSentence;
  return typeof sentence === "string" && sentence ? sentence : agent.title;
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
