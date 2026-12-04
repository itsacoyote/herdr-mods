// Invented rail data for preview pictures (props().demo): the office demo's spaces and sessions.
const MIN = 60 * 1000;
const SPACES = [
  { space: "orbit", active: true, agents: [
    ["s-ada", "needs", "Auth cleanup", 14],
    ["s-cy", "working", "Refactor auth middleware", 22],
    ["s-ivy", "working", "Session store tests", 9],
    ["s-gus", "done", "Draft API docs", 19],
  ] },
  { space: "lumen", agents: [
    ["s-ben", "approve", "Release 2.4", 3],
    ["s-dee", "working", "Write release notes", 8],
    ["s-hal", "idle", "Changelog sweep", 33],
  ] },
  { space: "pebble", agents: [
    ["s-eli", "working", "Profile cold start", 41],
    ["s-fay", "done", "Bump dependencies", 2],
  ] },
  { space: "kite", agents: [
    ["s-jo", "working", "Map tile cache", 5],
  ] },
];

export function demoRail(now = Date.now()) {
  const rows = [], list = [], since = {};
  SPACES.forEach((s) => {
    const tab = { id: `demo-${s.space}-tab`, name: "1", named: true, active: true };
    const space = { id: `demo-${s.space}`, name: s.space, named: true, machine: null, branch: null,
      active: Boolean(s.active), status: null, tabs: [tab] };
    rows.push({ space, mine: [], idle: [] });
    for (const [id, status, topic, mins] of s.agents) {
      list.push({ address: id, pane: `demo-${s.space}-pane`, space: space.id, space_name: s.space, tab: tab.id,
        tab_index: 0, tab_name: "1", status, app: "claude-code", program: { name: "Claude Code", agent: true },
        title: topic, seq: 0, pinned: false, focused: false });
      since[id] = now - mins * MIN;
    }
  });
  return { rows, list, since };
}
