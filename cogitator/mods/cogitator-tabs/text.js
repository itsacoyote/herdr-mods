// Hangul fillers and variation selectors draw as nothing but are not in Cc/Cf, so a title made
// of them would show a blank name.
const INVISIBLE_RE = /[\p{Cc}\p{Cf}\p{Cs}\p{Co}\u115F\u1160\u3164\uFFA0\uFE00-\uFE0F]/gu;
const MARK_STACK_RE = /(\p{M}{2})\p{M}+/gu;
export const TITLE_SCAN_MAX = 1024;

// Any program in a terminal can set its title, so it is treated as untrusted text. Clipping by
// code point keeps an emoji from splitting into a lone surrogate.
export function displayText(value, max) {
  if (typeof value !== "string") return null;
  const text = value.replace(INVISIBLE_RE, (ch) => (/\s/.test(ch) ? " " : "")).replace(MARK_STACK_RE, "$1").trim().split(/\s+/).join(" ");
  if (!text) return null;
  const chars = Array.from(text);
  return chars.length > max ? chars.slice(0, max).join("") : text;
}

// For names a person chose (space, tab): safe to draw, otherwise left as typed.
export function cleanName(text, max) {
  if (typeof text !== "string") return null;
  return displayText(text.slice(0, TITLE_SCAN_MAX), max);
}
