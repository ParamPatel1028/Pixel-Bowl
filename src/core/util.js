// Shared maths + a seedable random source. Simulation code uses `rnd()` so
// headless tests can be reproduced by seeding; cosmetics may use Math.random.
let s = (Date.now() ^ 0x9e3779b9) >>> 0;
export const seed = (n) => { s = n >>> 0; };
export function rnd() {
  s = (s + 0x6d2b79f5) >>> 0;
  let t = s;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const range = (a, b) => a + rnd() * (b - a);
export const irange = (a, b) => Math.floor(a + rnd() * (b - a + 1));
export const chance = (p) => rnd() < p;
export const pick = (a) => a[Math.floor(rnd() * a.length)];
export function gauss(mean = 0, sd = 1) {
  let u = 0;
  while (u === 0) u = rnd();
  return mean + sd * Math.sqrt(-2 * Math.log(u)) * Math.cos(6.283185307 * rnd());
}
export function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
/** Weighted choice over [[value, weight], ...]. */
export function weighted(list) {
  let sum = 0;
  for (const e of list) sum += Math.max(0, e[1]);
  let r = rnd() * sum;
  for (const e of list) { r -= Math.max(0, e[1]); if (r <= 0) return e[0]; }
  return list[list.length - 1][0];
}
export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const sum = (a, f = (x) => x) => a.reduce((t, x) => t + f(x), 0);
export const by = (f) => (a, b) => f(b) - f(a);
export const ordinal = (n) => n + (n % 100 > 10 && n % 100 < 14 ? 'TH' : ['TH', 'ST', 'ND', 'RD'][n % 10] || 'TH');
export const money = (m) => '$' + (Math.abs(m) >= 100 ? Math.round(m) : m.toFixed(1)) + 'M';
