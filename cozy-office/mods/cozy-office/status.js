export const DEBOUNCE_MS = 400;
export const SCAN_TIMEOUT_MS = 5000;
// A scan is at most two timed execs (hc get, then scan.sh) plus slack: a closing view copy cancels
// its scan task, so finish never runs.
export const INFLIGHT_MS = 2 * SCAN_TIMEOUT_MS + 1000;

export function initialState() {
  return { agents: {}, inflight: null };
}

// done -> idle keeps `since`, so the key (and any cached result) survives Herdr merely marking it seen.
const keyOf = ({ address, status, since, seq }) =>
  since != null ? `${address}|${since}` : `${address}|${status}|${seq}`;

export function observe(state, agents, now) {
  const next = {};
  for (const agent of agents) {
    const key = keyOf(agent);
    const prev = state.agents[agent.address];
    if (prev && prev.key === key) {
      next[agent.address] = prev;
      continue;
    }
    next[agent.address] = {
      key,
      pending: agent.status !== "working",
      changedAt: now,
      result: null,
    };
  }
  return { ...state, agents: next };
}

export function takeRunnable(state, { visible, now }) {
  let { inflight, agents } = state;
  if (inflight && now - inflight.startedAt >= INFLIGHT_MS) {
    const entry = agents[inflight.address];
    if (entry?.key === inflight.key) agents = { ...agents, [inflight.address]: { ...entry, pending: true } };
    inflight = null;
  }
  state = { ...state, agents, inflight };
  const idle = { state, scan: null };
  if (inflight || !visible) return idle;

  let oldest = null;
  for (const [address, entry] of Object.entries(agents)) {
    if (!entry.pending || now - entry.changedAt < DEBOUNCE_MS) continue;
    if (!oldest || entry.changedAt < oldest.entry.changedAt) oldest = { address, entry };
  }
  if (!oldest) return idle;

  const scan = { address: oldest.address, key: oldest.entry.key, startedAt: now };
  return {
    state: {
      agents: { ...agents, [oldest.address]: { ...oldest.entry, pending: false } },
      inflight: scan,
    },
    scan,
  };
}

// An expired scan whose exec outlived its timeout can still finish; startedAt keeps it from
// clearing the retry that replaced it.
export function finish(state, scan, result) {
  const inflight = state.inflight?.startedAt === scan.startedAt ? null : state.inflight;
  const entry = state.agents[scan.address];
  if (!entry || entry.key !== scan.key) return { state: { ...state, inflight }, accepted: false };
  return {
    state: { agents: { ...state.agents, [scan.address]: { ...entry, result } }, inflight },
    accepted: true,
  };
}

export function resultFor(state, address) {
  const entry = state.agents[address];
  return entry ? entry.result : null;
}

// Ms until a view must render again: the soonest debounce end or the in-flight expiry; null when neither is waiting.
export function wakeDelay(state, now) {
  let soonest = null;
  const consider = (remaining) => {
    if (remaining > 0 && (soonest === null || remaining < soonest)) soonest = remaining;
  };
  for (const entry of Object.values(state.agents)) {
    if (entry.pending) consider(entry.changedAt + DEBOUNCE_MS - now);
  }
  if (state.inflight) consider(state.inflight.startedAt + INFLIGHT_MS - now);
  return soonest;
}
