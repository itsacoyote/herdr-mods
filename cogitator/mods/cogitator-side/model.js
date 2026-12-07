import { statusOf } from "./status.js";

const NAME_MAX = 40;
const NARROW_PX = 160;

const BRAILLE_RE = /[⠀-⣿]/g;
const INVISIBLE_RE = /[\p{Cc}\p{Cf}\p{Cs}\p{Co}]/gu;

// Any program in a terminal can set its title, so it is treated as untrusted text. Clipping by
// code point keeps an emoji from splitting into a lone surrogate.
export function displayText(value, max) {
  if (typeof value !== "string") return null;
  const text = value.replace(INVISIBLE_RE, (ch) => (/\s/.test(ch) ? " " : "")).trim().split(/\s+/).join(" ");
  if (!text) return null;
  const chars = Array.from(text);
  return chars.length > max ? chars.slice(0, max).join("") : text;
}

// Agent titles lead with a status glyph, "[ ! ]" style mark or spinner; the name is the words after it.
export function nameText(text) {
  return String(text ?? "").replace(/^[^\p{L}\p{N}~/]+/u, "").trim();
}

export function cleanTitle(text, max) {
  if (typeof text !== "string") return null;
  const cleaned = displayText(text.replace(BRAILLE_RE, " "), Infinity);
  if (!cleaned) return null;
  return displayText(nameText(cleaned), max);
}

const PATH_RE = /^(?:~|(?:~|\.{1,2})?\/\S*)$/;
const USER_HOST_RE = /^[\w.-]+@[\w.-]+(?::.*)?$/;

export function agentName(agent, tab) {
  if (tab?.named) {
    const named = cleanTitle(tab.name, NAME_MAX);
    if (named) return named;
  }
  const title = cleanTitle(agent.title, NAME_MAX);
  const program = cleanTitle(agent.program?.name, NAME_MAX);
  const programKey = typeof agent.program?.key === "string" ? agent.program.key.toLowerCase() : null;
  const lower = title?.toLowerCase();
  const skip = !title || lower === program?.toLowerCase() || lower === programKey || PATH_RE.test(title) || USER_HOST_RE.test(title);
  return skip ? (program ?? "agent") : title;
}

export function sidebarTree(spaces, agents) {
  const tabsById = new Map(spaces.flatMap((space) => space.tabs.map((tab) => [tab.id, tab])));
  return spaces.map((space) => ({
    space: {
      id: space.id,
      name: cleanTitle(space.name, NAME_MAX) ?? "",
      machine: space.machine ?? null,
      active: Boolean(space.active),
      status: statusOf(space.status),
    },
    agents: agents
      .filter((agent) => agent.space === space.id)
      .map((agent) => {
        const tab = tabsById.get(agent.tab);
        return {
          address: agent.address,
          name: agentName(agent, tab),
          status: statusOf(agent.status),
          focused: Boolean(agent.focused),
          tab: agent.tab,
          tabName: cleanTitle(tab?.name ?? agent.tab_name, NAME_MAX) ?? "",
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

export const alerts = (tree) =>
  tree.flatMap((node) =>
    node.agents.filter((agent) => agent.status === "blocked").map((agent) => ({ name: agent.name, space: node.space.name, tab: agent.tabName })),
  );

export const isNarrow = (px) => px < NARROW_PX;

export const pad2 = (n) => String(n).padStart(2, "0");
