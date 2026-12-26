/** Start one preview and return the disposer for its owning Qwik task. */
export function startPreviewLoop(draw: () => void, delay?: () => number) {
  let lastTime = performance.now();
  let stopped = false;

  function tick(time: number) {
    if (stopped) return;
    if (!delay || time - lastTime >= delay()) {
      lastTime = time;
      draw();
    }
    if (!stopped) frame = requestAnimationFrame(tick);
  }

  if (!delay) draw();
  let frame = requestAnimationFrame(tick);
  return () => {
    stopped = true;
    cancelAnimationFrame(frame);
  };
}
