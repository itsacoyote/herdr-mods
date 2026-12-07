// Icon values are bare file names; each main.js prefixes its own mods/<mod>/icons/ui/ folder.
export const TONES = { bright: "#c8f7c4", leader: "#3f6d46" };

export const STATUS = {
  working: { word: "WORKING", icon: "status-working.svg", iconTone: "bright", nameTone: "bright", wordTone: "accent", railMark: null, railText: "▌" },
  blocked: { word: "ORDERS", icon: "status-orders.svg", iconTone: "amber", nameTone: "amber", wordTone: "amber", railMark: "rail-mark-orders.svg", railText: null },
  done: { word: "DONE", icon: "status-done.svg", iconTone: "text", nameTone: "text", wordTone: "muted", railMark: "rail-mark-done.svg", railText: null },
  idle: { word: "STANDBY", icon: "status-idle.svg", iconTone: "dim", nameTone: "dim", wordTone: "dim", railMark: null, railText: null },
};

// Amber means "needs the user"; this is the only reader of the theme's blocked color.
export const amber = (theme) => theme.blocked;

export const statusOf = (raw) => (typeof raw === "string" && Object.hasOwn(STATUS, raw) ? raw : "idle");

export function tone(name, theme) {
  if (name === "amber") return amber(theme);
  if (name === "text") return theme.foreground;
  if (Object.hasOwn(TONES, name)) return TONES[name];
  return theme[name];
}

// The only animated element. The fixed box and pinned size keep the glyph swap from shifting the
// row; JetBrains Mono because the UI font has no U+258C. Elements are passed in so this file never
// imports gpui-kit: model.test.js loads it without the stub loader.
export const blink = (box, cursor) =>
  box.w(6).h(12).flex_none().text_size(11).font_family("JetBrains Mono").child(cursor.frames(["▌", " "], 530));
