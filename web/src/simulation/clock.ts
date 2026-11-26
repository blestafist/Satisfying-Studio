export const TICKS_PER_SECOND = 120;
export const STEP = 1 / TICKS_PER_SECOND;
const MAX_STEPS = 8;

export function createClock() {
  let lastTime: number | undefined;
  let debt = 0;
  return {
    reset() { lastTime = undefined; debt = 0; },
    frame(timeMs: number, rate: number, step: () => void) {
      if (lastTime !== undefined) {
        debt = Math.min(MAX_STEPS, debt + Math.max(0, timeMs - lastTime) * rate * TICKS_PER_SECOND / 1000);
      }
      lastTime = timeMs;
      const steps = Math.floor(debt + 1e-9);
      debt = Math.max(0, debt - steps);
      for (let i = 0; i < steps; i++) step();
    },
  };
}
