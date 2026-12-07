import { STATUS, statusOf } from "./status.js";
import { cleanName, shout } from "./text.js";

const LABEL_MAX = 40;

export const labelOf = (name) => shout(cleanName(name, LABEL_MAX), LABEL_MAX);

export function tabView(tab) {
  const blocked = tab.status === "blocked";
  const status = tab.status === null ? null : STATUS[statusOf(tab.status)];
  const label = labelOf(tab.name) || String(tab.index);
  return {
    label,
    ariaLabel: status ? `${label}, ${status.word.toLowerCase()}` : label,
    glyph: status && { icon: status.icon, size: status.size, tone: status.iconTone },
    textTone: tab.active ? "bright" : blocked ? "amber" : "muted",
    lineTone: blocked ? "amber" : "accent",
    fill: tab.active ? "selected" : null,
  };
}
