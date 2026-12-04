export const DEBOUNCE_MS = 400;
export const INFLIGHT_MS = 6000;

export function initialState() {
  return { agents: {}, inflight: null };
}

// Key is the identity of the transcript to scan. done -> idle keeps `since`,
// so the key (and any cached result) survives Herdr merely marking it seen.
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
  let inflight = state.inflight;
  if (inflight && now - inflight.startedAt >= INFLIGHT_MS) inflight = null;
  if (inflight || !visible) return { state: { ...state, inflight }, scan: null };

  let pick = null;
  for (const [address, entry] of Object.entries(state.agents)) {
    if (!entry.pending || now - entry.changedAt < DEBOUNCE_MS) continue;
    if (!pick || entry.changedAt < state.agents[pick].changedAt) pick = address;
  }
  if (!pick) return { state: { ...state, inflight }, scan: null };

  const scan = { address: pick, key: state.agents[pick].key };
  return {
    state: {
      agents: { ...state.agents, [pick]: { ...state.agents[pick], pending: false } },
      inflight: { ...scan, startedAt: now },
    },
    scan,
  };
}

export function finish(state, scan, result) {
  const inflight =
    state.inflight && state.inflight.address === scan.address && state.inflight.key === scan.key
      ? null
      : state.inflight;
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
