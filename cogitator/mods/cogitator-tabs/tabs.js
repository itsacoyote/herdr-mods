import { STATUS, statusOf } from "./status.js";
import { markerOf } from "./marker.js";
import { cleanName, shout } from "./text.js";
import { NAME_MAX, agentName } from "./name.js";

const NAME_CUT = 20;

export const labelOf = (name) => shout(cleanName(name, NAME_MAX), NAME_MAX);

// Assumes agents() and panes() list each tab's items in Herdr's order, so the first match is the tab's first agent or terminal.
export function tabName(tab, agents, panes) {
  const own = tab.named ? cleanName(tab.name, NAME_MAX) : null;
  if (own) return own;
  const agent = agents.find((a) => a.tab === tab.id);
  if (agent) return agentName(agent, tab);
  const pane = panes.find((p) => p.tab === tab.id && p.terminal != null);
  return pane ? agentName(pane, tab, null) : null;
}

function cut(text) {
  const chars = Array.from(text);
  return chars.length > NAME_CUT ? `${chars.slice(0, NAME_CUT - 1).join("")}\u2026` : text;
}

export function tabView(tab, name = tabName(tab, [], [])) {
  const blocked = tab.status === "blocked";
  const status = tab.status === null ? null : STATUS[statusOf(tab.status)];
  const full = name ? shout(name, NAME_MAX) : "";
  const drawn = full ? cut(full) : null;
  const marker = markerOf(tab.index);
  const parts = [];
  if (marker) parts.push(String(tab.index));
  if (name) parts.push(name);
  if (parts.length === 0) parts.push(cleanName(tab.name, NAME_MAX) || String(tab.index));
  if (status) parts.push(status.word.toLowerCase());
  return {
    marker,
    name: drawn,
    ariaLabel: parts.join(", "),
    tooltip: drawn && drawn !== full ? full : null,
    glyph: status && { icon: status.icon, size: status.size, tone: status.iconTone },
    textTone: blocked ? "amber" : tab.active ? "bright" : "muted",
    lineTone: blocked ? "amber" : "accent",
    fill: tab.active ? "selected" : null,
  };
}
