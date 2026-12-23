import { markerOf } from "./marker.js";
import { statusOf } from "./status.js";
import { NAME_MAX, agentName, cleanTitle } from "./name.js";
import { cleanName } from "./text.js";
import { placeAgents } from "./helpers.js";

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

const helperName = (terminal) =>
  cleanName(terminal.name, NAME_MAX) ?? cleanName(terminal.template, NAME_MAX) ?? cleanTitle(terminal.program?.name, NAME_MAX) ?? "agent";

// Unlisted helpers only have the core's words, which statusOf would turn into idle.
const helperStatus = (raw) => statusOf(raw === "error" ? "blocked" : raw === "done" ? "idle" : raw);

function ownRow({ agent, terminal, pane }, tabsById) {
  const item = agent ?? pane;
  const tab = tabsById.get(item.tab);
  const index = tab?.index ?? agent?.tab_index;
  const numeral = markerOf(index);
  return {
    address: agent?.address ?? terminal.address,
    name: agentName(item, tab),
    status: agent ? statusOf(agent.status) : helperStatus(terminal.status),
    focused: Boolean(item.focused),
    tab: item.tab,
    tabName: cleanName(tab?.name ?? agent?.tab_name, NAME_MAX) ?? "",
    tabNamed: typeof tab?.named === "boolean" ? tab.named : null,
    numeral,
    position: numeral ? index : null,
  };
}

// A helper with no pane has no tab of its own, so it shows the one of the row it hangs under.
const panelessRow = ({ terminal }, { tab, tabName, tabNamed, numeral, position }) => ({
  address: terminal.address,
  name: helperName(terminal),
  status: helperStatus(terminal.status),
  focused: false,
  tab,
  tabName,
  tabNamed,
  numeral,
  position,
});

export function sidebarTree(spaces, agents, terminals = [], panes = []) {
  const tabsById = new Map(spaces.flatMap((space) => (space.tabs ?? []).map((tab) => [tab.id, tab])));
  const placed = placeAgents(spaces, agents, terminals, panes);
  return spaces.map((space) => {
    const byAddress = new Map();
    const rows = placed.get(space.id).map((entry) => {
      const parent = byAddress.get(entry.parent);
      const row = {
        ...(entry.agent || entry.pane ? ownRow(entry, tabsById) : panelessRow(entry, parent)),
        helper: parent ? { depth: entry.depth, parent: parent.name, pane: Boolean(entry.pane) } : null,
        listed: Boolean(entry.agent),
      };
      byAddress.set(row.address, row);
      return row;
    });
    return {
      space: {
        id: space.id,
        name: cleanName(space.name, NAME_MAX) ?? "",
        machine: cleanName(space.machine, NAME_MAX),
        active: Boolean(space.active),
        status: statusOf(space.status),
      },
      agents: rows,
    };
  });
}

const allAgents = (tree) => tree.flatMap((node) => node.agents);

// setAgentOrder only knows the addresses agents() reports.
export const agentOrder = (tree) =>
  allAgents(tree)
    .filter((agent) => agent.listed)
    .map((agent) => agent.address);

// For each row, whether the tree line at each level up to its own continues below it.
export function treeStems(rows) {
  const open = [false, false, false];
  return [...rows]
    .reverse()
    .map((row) => {
      const level = row.helper?.depth ?? 0;
      const stems = open.slice(0, level + 1);
      open[level] = true;
      open.fill(false, level + 1);
      return stems;
    })
    .reverse();
}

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
