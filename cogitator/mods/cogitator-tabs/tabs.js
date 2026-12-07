import { STATUS, statusOf } from "./status.js";

const LABEL_MAX = 40;

// Tab names are set by any program running in the tab, so they are untrusted text.
const cleanLabel = (name, index) => {
  const text = String(name ?? "").replace(/[\p{Cc}\p{Cf}]/gu, "").replace(/\s+/g, " ").trim();
  return Array.from(text).slice(0, LABEL_MAX).join("").toUpperCase() || String(index);
};

export function tabView(tab) {
  const blocked = tab.status === "blocked";
  const status = tab.status === null ? null : STATUS[statusOf(tab.status)];
  return {
    label: cleanLabel(tab.name, tab.index),
    glyph: status && { icon: status.icon, tone: status.iconTone },
    textTone: tab.active ? "bright" : blocked ? "amber" : "muted",
    lineTone: blocked ? "amber" : "accent",
    fill: tab.active ? "selected" : null,
  };
}
