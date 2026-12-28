/** Smooth noise between 0 and 1 at a place in space. */
export function noise3(x: number, y: number, z: number, seed = 0): number {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), f = (t: number) => t * t * (3 - 2 * t), a = f(x - i), b = f(y - j), c = f(z - k);
  const h = (p: number, q: number, r: number) => {
    let n = Math.imul(p, 374761393) ^ Math.imul(q, 668265263) ^ Math.imul(r, 2147483647 - 1640531527) ^ Math.imul(seed + 11, 1274126177);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  };
  const mix = (p: number, q: number, t: number) => p + (q - p) * t;
  return mix(mix(mix(h(i, j, k), h(i + 1, j, k), a), mix(h(i, j + 1, k), h(i + 1, j + 1, k), a), b), mix(mix(h(i, j, k + 1), h(i + 1, j, k + 1), a), mix(h(i, j + 1, k + 1), h(i + 1, j + 1, k + 1), a), b), c);
}
export const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
