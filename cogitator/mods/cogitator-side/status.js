// Icon values are bare file names; each main.js prefixes its own mods/<mod>/icons/ui/ folder.
export const TONES = { bright: "#c8f7c4", leader: "#3f6d46" };

// size and railSize are the icons' own viewBox sizes, so a glyph is never stretched to a square.
// short is drawn in the wide rows only; labels and tooltips use word so screen readers hear the full word.
export const STATUS = {
  working: { word: "WORKING", short: "WKG", icon: "status-working.svg", size: [6, 12], iconTone: "bright", nameTone: "bright", wordTone: "accent", railMark: null, railSize: null },
  blocked: { word: "ORDERS", short: "BLK", icon: "status-orders.svg", size: [8, 13], iconTone: "amber", nameTone: "amber", wordTone: "amber", railMark: "rail-mark-orders.svg", railSize: [6, 9] },
  done: { word: "DONE", short: "DNE", icon: "status-done.svg", size: [10, 12], iconTone: "text", nameTone: "text", wordTone: "muted", railMark: "rail-mark-done.svg", railSize: [8, 8] },
  idle: { word: "STANDBY", short: "SBY", icon: "status-idle.svg", size: [2, 2], iconTone: "dim", nameTone: "dim", wordTone: "dim", railMark: null, railSize: null },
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

export const BLINK_WIDE = [6, 12];
export const BLINK_RAIL = [3, 7];
const BLINK_TEXT = 11;

// The only animated element. The fixed box and pinned size keep the glyph swap from shifting the
// row; JetBrains Mono because the UI font has no U+258C. Elements are passed in so this file never
// imports gpui-kit: model.test.js loads it without the stub loader.
export const blink = (box, cursor, [w, h] = BLINK_WIDE) =>
  box.w(w).h(h).flex_none().text_size((BLINK_TEXT * h) / BLINK_WIDE[1]).font_family("JetBrains Mono").child(cursor.frames(["▌", " "], 530));
