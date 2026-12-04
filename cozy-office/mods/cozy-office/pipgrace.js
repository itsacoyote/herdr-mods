// Every copy's timers stop while the app window is hidden, and each copy notices a hide on its own
// tick, so a live PiP may stay silent for one watcher period that the strip never saw.
export function shouldReopenPip({ beatAt, openedAt, resumedAt, now, aliveMs, watchMs }) {
  if (now - resumedAt < aliveMs + watchMs) return false;
  return now - beatAt > aliveMs + watchMs && now - openedAt > aliveMs;
}
