import { markerOf } from "./marker.js";
import { statusOf } from "./status.js";
import { NAME_MAX, agentName } from "./name.js";
import { cleanName } from "./text.js";

export const NARROW_PX = 160;

const trimSlashes = (path) => (path.length > 1 ? path.replace(/\/+$/, "") || "/" : path);

// Assumes panes() lists a tab's panes in Herdr's order, so the first terminal here is the tab's first terminal.
export function homeIcon(space, panes, home) {
  if (space.machine != null || typeof home !== "string" || !home) return null;
  const lowest = (space.tabs ?? []).reduce((best, tab) => (best === undefined || tab.index < best.index ? tab : best), undefined);
  const first = lowest && panes.find((pane) => pane.terminal != null && pane.tab === lowest.id);
  if (typeof first?.cwd !== "string" || !first.cwd) return null;
  const folder = trimSlashes(first.cwd);
  const base = trimSlashes(home);
  if (folder === base) return "holyterra";
  return folder === `${base === "/" ? "" : base}/github` ? "sacredmars" : null;
}

export function sidebarTree(spaces, agents) {
  const tabsById = new Map(spaces.flatMap((space) => (space.tabs ?? []).map((tab) => [tab.id, tab])));
  return spaces.map((space) => ({
    space: {
      id: space.id,
      name: cleanName(space.name, NAME_MAX) ?? "",
      machine: cleanName(space.machine, NAME_MAX),
      active: Boolean(space.active),
      status: statusOf(space.status),
    },
    agents: agents
      .filter((agent) => agent.space === space.id)
      .map((agent) => {
        const tab = tabsById.get(agent.tab);
        const index = tab?.index ?? agent.tab_index;
        const numeral = markerOf(index);
        return {
          address: agent.address,
          name: agentName(agent, tab),
          status: statusOf(agent.status),
          focused: Boolean(agent.focused),
          tab: agent.tab,
          tabName: cleanName(tab?.name ?? agent.tab_name, NAME_MAX) ?? "",
          tabNamed: typeof tab?.named === "boolean" ? tab.named : null,
          numeral,
          position: numeral ? index : null,
        };
      }),
  }));
}

const allAgents = (tree) => tree.flatMap((node) => node.agents);

export const agentOrder = (tree) => allAgents(tree).map((agent) => agent.address);

export function counts(tree) {
  const agents = allAgents(tree);
  return {
    working: agents.filter((agent) => agent.status === "working").length,
    orders: agents.filter((agent) => agent.status === "blocked").length,
  };
}

// Without TabInfo.named, fall back to Herdr naming an unnamed tab by its position.
export const tabRef = (position, name, named = null) => ({
  position,
  name: name && (named ?? name !== String(position)) ? name : null,
});

export const alerts = (tree) =>
  tree.flatMap((node) =>
    node.agents
      .filter((agent) => agent.status === "blocked")
      .map((agent) => ({ name: agent.name, space: node.space.name, tab: agent.tabName, named: agent.tabNamed, position: agent.position })),
  );

export const isNarrow = (px) => px < NARROW_PX;

export const pad2 = (n) => String(n).padStart(2, "0");
