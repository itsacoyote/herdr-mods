export function visibleEvery(cx, ms, fn, isVisible, { watchMs = 2000, onResume } = {}) {
  let live = null;
  let cancelled = false;

  const startFast = (c) => {
    live = c.timer.every(ms, (tickCx) => {
      if (cancelled) return;
      if (!isVisible()) {
        live.cancel();
        startWatcher(tickCx);
        return;
      }
      fn(tickCx);
    });
  };

  const startWatcher = (c) => {
    live = c.timer.every(Math.max(ms, watchMs), (watchCx) => {
      if (cancelled || !isVisible()) return;
      live.cancel();
      onResume?.(watchCx);
      startFast(watchCx);
      fn(watchCx);
    });
  };

  startFast(cx);

  return {
    cancel() {
      cancelled = true;
      live?.cancel();
    },
  };
}
