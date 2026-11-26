export const DEFAULT_SEED = 42017;

export function parseSeed(text: string): number | null {
  const value = Number(text.trim());
  return /^\d{1,10}$/.test(text.trim()) && value <= 0xffff_ffff ? value : null;
}

export function randomSeed() {
  return crypto.getRandomValues(new Uint32Array(1))[0]!;
}

export function seededRandom(seed: number) {
  let state = seed >>> 0;
  return () => {
    // Mulberry32 uses uint32 operations so sequences do not depend on float rounding.
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), state | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
