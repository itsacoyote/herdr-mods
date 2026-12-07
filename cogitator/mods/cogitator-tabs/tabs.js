import { STATUS, statusOf } from "./status.js";

const LABEL_MAX = 40;

// Tab and space names can be set by any program running in a terminal, so they are untrusted text.
export const cleanLabel = (name) => {
  const text = String(name ?? "").replace(/[\p{Cc}\p{Cf}]/gu, "").replace(/\s+/g, " ").trim();
  return Array.from(text).slice(0, LABEL_MAX).join("").toUpperCase();
};

export function tabView(tab) {
  const blocked = tab.status === "blocked";
  const status = tab.status === null ? null : STATUS[statusOf(tab.status)];
  const label = cleanLabel(tab.name) || String(tab.index);
  return {
    label,
    ariaLabel: status ? `${label}, ${status.word.toLowerCase()}` : label,
    glyph: status && { icon: status.icon, tone: status.iconTone },
    textTone: tab.active ? "bright" : blocked ? "amber" : "muted",
    lineTone: blocked ? "amber" : "accent",
    fill: tab.active ? "selected" : null,
  };
}
