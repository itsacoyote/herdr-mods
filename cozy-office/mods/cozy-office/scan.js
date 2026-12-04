// The strip copy only keeps the PiP open; demo items are fixed and never scan.
export function ownsQueue({ role, demo, sceneShown }) {
  return role !== "strip" && !demo && sceneShown;
}

// scan.sh takes a cwd for codex only; claude rejects extra arguments.
export function scanArgs({ kind, pid, cwd }) {
  return kind === "codex" ? [kind, String(pid), cwd] : [kind, String(pid)];
}

const stringOrNull = (value, max) => (typeof value === "string" ? value.slice(0, max) : null);

export function parseScanLine(stdout) {
  let parsed;
  try {
    parsed = JSON.parse(stdout.trim());
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object" || parsed.ok !== true) return null;
  return { waitingFor: stringOrNull(parsed.waitingFor, 100), lastSentence: stringOrNull(parsed.lastSentence, 400) };
}

// `hc get <address> --json` carries the foreground process; `hc ls --json` does not.
export function foregroundOf(stdout) {
  let parsed;
  try {
    parsed = JSON.parse(stdout);
  } catch {
    return null;
  }
  const foreground = parsed?.foreground;
  if (!Number.isInteger(foreground?.pid) || foreground.pid <= 0) return null;
  return { pid: foreground.pid, cwd: typeof foreground.cwd === "string" ? foreground.cwd : null };
}

// Herdr makes the address; a leading dash would still reach `hc get` as an option.
const ADDRESS_RE = /^[A-Za-z0-9][A-Za-z0-9:_-]{0,63}$/;

export async function resolveTarget(plan, getForeground) {
  let { pid, cwd } = plan;
  if (pid === null) {
    if (!ADDRESS_RE.test(plan.address)) return null;
    const foreground = await getForeground(plan.address);
    if (!foreground) return null;
    pid = foreground.pid;
    cwd = foreground.cwd ?? cwd;
  }
  if (plan.kind === "codex" && !cwd) return null;
  return { kind: plan.kind, pid, cwd };
}
