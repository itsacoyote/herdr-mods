import { displayText, cleanName, TITLE_SCAN_MAX } from "./text.js";

export const NAME_MAX = 40;

const BRAILLE_RE = /[\u2800-\u28FF]/g;

// Agent titles lead with a status glyph, "[ ! ]" style mark or spinner; the name is the words after it.
export function nameText(text) {
  return String(text ?? "").replace(/^[^\p{L}\p{N}~/]+/u, "").trim();
}

export function cleanTitle(text, max) {
  if (typeof text !== "string") return null;
  const cleaned = displayText(text.slice(0, TITLE_SCAN_MAX).replace(BRAILLE_RE, " "), Infinity);
  if (!cleaned) return null;
  return displayText(nameText(cleaned), max);
}

const PATH_RE = /^(?:~|(?:~|\.{1,2})?\/\S*)$/;
const USER_HOST_RE = /^[\w.-]+@[\w.-]+(?::.*)?$/;

export function agentName(item, tab, fallback = "agent") {
  if (tab?.named) {
    const named = cleanName(tab.name, NAME_MAX);
    if (named) return named;
  }
  const title = cleanTitle(item.title, NAME_MAX);
  const program = cleanTitle(item.program?.name, NAME_MAX);
  const programKey = typeof item.program?.key === "string" ? item.program.key.toLowerCase() : null;
  const lower = title?.toLowerCase();
  const skip = !title || lower === program?.toLowerCase() || lower === programKey || PATH_RE.test(title) || USER_HOST_RE.test(title);
  return skip ? (program ?? fallback) : title;
}
