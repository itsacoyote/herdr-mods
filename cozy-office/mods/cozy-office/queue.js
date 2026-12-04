import { DEBOUNCE_MS } from "./status.js";

// The strip copy only keeps the PiP open; demo items are fixed and never scan.
export function ownsQueue({ role, demo, sceneShown }) {
  return role !== "strip" && !demo && sceneShown;
}

export function parseScanLine(stdout) {
  if (typeof stdout !== "string") return null;
  let parsed;
  try {
    parsed = JSON.parse(stdout.trim());
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object" || parsed.ok !== true) return null;
  const text = (value) => (typeof value === "string" ? value : null);
  return { waitingFor: text(parsed.waitingFor), lastSentence: text(parsed.lastSentence) };
}

// Ms until the soonest still-debouncing agent may scan; null when none is waiting on its debounce.
export function wakeDelay(state, now) {
  let soonest = null;
  for (const entry of Object.values(state.agents)) {
    if (!entry.pending) continue;
    const remaining = entry.changedAt + DEBOUNCE_MS - now;
    if (remaining > 0 && (soonest === null || remaining < soonest)) soonest = remaining;
  }
  return soonest;
}
