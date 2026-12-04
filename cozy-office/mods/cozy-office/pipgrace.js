export function shouldReopenPip({ beatAt, openedAt, resumedAt, now, aliveMs, watchMs }) {
  if (now - resumedAt < aliveMs + watchMs) return false;
  return now - Math.max(beatAt, openedAt) > aliveMs;
}
