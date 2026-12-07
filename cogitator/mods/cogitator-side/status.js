// Icon values are bare file names; each main.js prefixes its own mods/<mod>/icons/ui/ folder.
export const TONES = { bright: "#c8f7c4", leader: "#3f6d46" };

export const STATUS = {
  working: { word: "WORKING", icon: "status-working.svg", iconTone: "bright", nameTone: "bright", wordTone: "accent", railMark: null, railText: "▌" },
  blocked: { word: "ORDERS", icon: "status-orders.svg", iconTone: "amber", nameTone: "amber", wordTone: "amber", railMark: "rail-mark-orders.svg", railText: null },
  done: { word: "DONE", icon: "status-done.svg", iconTone: "text", nameTone: "text", wordTone: "muted", railMark: "rail-mark-done.svg", railText: null },
  idle: { word: "STANDBY", icon: "status-idle.svg", iconTone: "dim", nameTone: "dim", wordTone: "dim", railMark: null, railText: null },
};

// Amber means "needs the user"; this is the only reader of the theme's blocked color.
export const amber = (theme) => theme.colors.blocked;

export const statusOf = (raw) => (typeof raw === "string" && Object.hasOwn(STATUS, raw) ? raw : "idle");

export function tone(name, theme) {
  if (name === "amber") return amber(theme);
  if (name === "text") return theme.foreground;
  if (Object.hasOwn(TONES, name)) return TONES[name];
  return theme.colors[name];
}

// The only animated element. The box is fixed so the glyph swap cannot shift the row, and the
// frames step hard (a fade was rejected on the live check). JetBrains Mono is used because the
// UI font has no U+258C.
export const blink = (box, cursor) =>
  box.w(6).h(12).flex_none().font_family("JetBrains Mono").child(cursor.frames(["▌", " "], 530));
