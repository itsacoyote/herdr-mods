export const MARKER_COUNT = 16;

export function markerOf(index) {
  if (!Number.isInteger(index) || index < 1) return null;
  return index <= MARKER_COUNT ? { file: `marker${index}` } : { text: String(index) };
}
