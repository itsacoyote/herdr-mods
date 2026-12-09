import { STATUS, statusOf } from "./status.js";
import { markerOf } from "./marker.js";
import { cleanName, shout } from "./text.js";

const LABEL_MAX = 40;

export const labelOf = (name) => shout(cleanName(name, LABEL_MAX), LABEL_MAX);

export function tabView(tab) {
  const blocked = tab.status === "blocked";
  const status = tab.status === null ? null : STATUS[statusOf(tab.status)];
  const name = labelOf(tab.name);
  const marker = markerOf(tab.index);
  const spoken = cleanName(tab.name, LABEL_MAX);
  const parts = [];
  if (marker) parts.push(String(tab.index));
  if (tab.named && spoken) parts.push(spoken);
  if (parts.length === 0) parts.push(spoken || String(tab.index));
  if (status) parts.push(status.word.toLowerCase());
  return {
    marker,
    ariaLabel: parts.join(", "),
    tooltip: tab.named ? name || null : null,
    glyph: status && { icon: status.icon, size: status.size, tone: status.iconTone },
    textTone: blocked ? "amber" : tab.active ? "bright" : "muted",
    lineTone: blocked ? "amber" : "accent",
    fill: tab.active ? "selected" : null,
  };
}
