// Player model: attributes, overall rating, generation, value and progression.
import { rnd, clamp, gauss, pick, irange, chance, range, weighted } from '../core/util.js';
import { FIRST, LAST, COLLEGES } from '../data/names.js';

export const ATTR = {
  tha: 'ACCURACY', thp: 'THROW POWER', dec: 'DECISIONS', mob: 'MOBILITY',
  spd: 'SPEED', acl: 'ACCELERATION', agi: 'AGILITY', str: 'STRENGTH', sec: 'BALL SECURITY',
  cat: 'CATCHING', rte: 'ROUTE RUNNING', pbk: 'PASS BLOCK', rbk: 'RUN BLOCK',
  tkl: 'TACKLING', cov: 'COVERAGE', rsh: 'PASS RUSH', awr: 'AWARENESS',
  kpw: 'KICK POWER', kac: 'KICK ACCURACY', sta: 'STAMINA',
};
// key -> [weight in overall, typical offset from overall for this position]
export const POS = {
  QB: { tha: [.38, 0], thp: [.2, 2], dec: [.3, 0], mob: [.12, -8] },
  RB: { spd: [.28, 6], acl: [.18, 4], agi: [.2, 2], str: [.17, -4], sec: [.17, 0] },
  WR: { spd: [.28, 8], cat: [.3, 0], rte: [.27, 0], agi: [.15, 2] },
  TE: { cat: [.28, 0], spd: [.16, -8], rte: [.2, -4], rbk: [.2, -4], agi: [.16, -6] },
  OL: { pbk: [.4, 0], rbk: [.4, 0], str: [.2, 4] },
  DL: { rsh: [.38, 0], tkl: [.24, 0], str: [.2, 4], spd: [.08, -18], awr: [.1, 0] },
  LB: { tkl: [.28, 2], spd: [.2, -4], cov: [.18, -6], rsh: [.14, -6], awr: [.2, 0] },
  CB: { cov: [.4, 0], spd: [.28, 8], awr: [.2, 0], tkl: [.12, -10] },
  S: { cov: [.28, -2], spd: [.22, 4], tkl: [.25, 0], awr: [.25, 0] },
  K: { kpw: [.5, 0], kac: [.5, 0] },
  P: { kpw: [.5, 0], kac: [.5, 0] },
};
export const POS_LIST = Object.keys(POS);
export const POS_NAME = { QB: 'QUARTERBACK', RB: 'RUNNING BACK', WR: 'WIDE RECEIVER', TE: 'TIGHT END', OL: 'OFF. LINE', DL: 'DEF. LINE', LB: 'LINEBACKER', CB: 'CORNERBACK', S: 'SAFETY', K: 'KICKER', P: 'PUNTER' };
// ideal roster composition (43) and the number that start
export const NEED = { QB: 2, RB: 3, WR: 6, TE: 3, OL: 7, DL: 7, LB: 6, CB: 5, S: 4, K: 1, P: 1 };
export const STARTERS = { QB: 1, RB: 1, WR: 3, TE: 1, OL: 5, DL: 4, LB: 3, CB: 2, S: 2, K: 1, P: 1 };
export const MIN_POS = { QB: 1, RB: 2, WR: 4, TE: 2, OL: 5, DL: 5, LB: 4, CB: 4, S: 2, K: 1, P: 1 };
export const ROSTER_MAX = 48;
// Fallback values for attributes a position does not list (e.g. a CB blocking).
const DEF = {
  QB: { spd: 58, acl: 62, agi: 60, str: 50, sec: 62 }, RB: { cat: 58, rte: 50, rbk: 42, pbk: 48 },
  WR: { acl: 78, str: 42, sec: 66, rbk: 40, pbk: 35 }, TE: { acl: 64, str: 66, sec: 66, pbk: 58 },
  OL: { spd: 46, acl: 50, agi: 45, awr: 65, sec: 40 }, DL: { acl: 62, agi: 52, cov: 34, cat: 35 },
  LB: { acl: 70, agi: 62, str: 64, cat: 45 }, CB: { acl: 82, agi: 80, str: 40, rsh: 45, cat: 55 },
  S: { acl: 76, agi: 72, str: 52, rsh: 48, cat: 54 }, K: { spd: 52 }, P: { spd: 52 },
};
export function attr(p, k) {
  if (p.a[k] !== undefined) return p.a[k];
  if (p.pos === 'QB' && (k === 'spd' || k === 'acl' || k === 'agi')) return 34 + p.a.mob * 0.55;
  const d = DEF[p.pos][k];
  return d !== undefined ? d : 45;
}
export function ovr(p) {
  const w = POS[p.pos]; let t = 0;
  for (const k in w) t += w[k][0] * (p.a[k] - w[k][1]);
  return clamp(Math.round(t), 25, 99);
}
/** Rating at another position (used when injuries force someone out of place). */
export function ovrAt(p, pos) {
  if (p.pos === pos) return ovr(p);
  const w = POS[pos]; let t = 0;
  for (const k in w) t += w[k][0] * (attr(p, k) - w[k][1]);
  return Math.round(t) - 6;
}
const PEAK = { QB: [27, 35], RB: [23, 27], WR: [25, 30], TE: [25, 31], OL: [26, 32], DL: [25, 31], LB: [25, 30], CB: [24, 30], S: [25, 31], K: [26, 39], P: [26, 39] };
export const TRAITS = {
  clutch: 'CLUTCH', glass: 'INJURY PRONE', iron: 'IRON MAN', diva: 'DIVA', leader: 'LEADER', gym: 'GYM RAT', money: 'MONEY FIRST', loyal: 'LOYAL', none: '-',
};
let nextId = 1;
export const setNextId = (n) => { nextId = n; };
export const getNextId = () => nextId;
const NUMS = { QB: [1, 19], RB: [20, 39], WR: [10, 19], TE: [80, 89], OL: [60, 79], DL: [90, 99], LB: [50, 59], CB: [20, 39], S: [30, 49], K: [2, 9], P: [2, 9] };

export function genPlayer(pos, target, age = irange(22, 32)) {
  const a = {}, w = POS[pos];
  for (const k in w) a[k] = clamp(Math.round(gauss(target + w[k][1], 5)), 25, 99);
  a.sta = clamp(Math.round(gauss(76, 9)), 45, 99);
  const p = {
    id: nextId++, n: pick(FIRST) + ' ' + pick(LAST), pos, age, a, pot: 0, xp: 0, mor: irange(60, 85), sal: 0, yrs: 0,
    inj: 0, skin: irange(0, 3), num: irange(NUMS[pos][0], NUMS[pos][1]), exp: Math.max(0, age - 22), col: pick(COLLEGES),
    tr: weighted([['none', 50], ['clutch', 7], ['glass', 8], ['iron', 7], ['diva', 6], ['leader', 7], ['gym', 7], ['money', 6], ['loyal', 6]]), st: {}, car: {},
  };
  const o = ovr(p);
  p.pot = clamp(Math.round(o + Math.max(0, (27 - age)) * range(.4, 2.6) + rnd() * 3), o, 99);
  p.sal = askSalary(p); p.yrs = irange(1, 4);
  return p;
}
const POS_PAY = { QB: 1.75, RB: .75, WR: 1.1, TE: .75, OL: .95, DL: 1.1, LB: .9, CB: 1.05, S: .8, K: .28, P: .25 };
/** Market salary in $M per year. Curve is steep: stars cost far more than depth. */
export function askSalary(p) {
  const o = ovr(p) + (p.age <= 25 ? (p.pot - ovr(p)) * .25 : 0) - Math.max(0, p.age - 30) * .8;
  const v = .8 + Math.pow(Math.max(0, o - 52) / 40, 2.6) * 24 * POS_PAY[p.pos];
  return Math.round(clamp(v, .8, 55) * 10) / 10;
}
const POS_VAL = { QB: 1.7, RB: .8, WR: 1.05, TE: .8, OL: 1, DL: 1.1, LB: .9, CB: 1.05, S: .85, K: .25, P: .2 };
/** Trade value in arbitrary points (a late 1st-round pick is roughly 20). */
export function tradeValue(p) {
  const o = ovr(p), grow = Math.max(0, p.pot - o) * clamp((28 - p.age) / 6, 0, 1);
  const life = clamp((PEAK[p.pos][1] + 3 - p.age) / 8, .15, 1.1);
  const v = Math.pow(Math.max(0, o + grow * .6 - 50) / 10, 2.3) * 3 * POS_VAL[p.pos] * life;
  const surplus = (askSalary(p) - p.sal) * Math.min(p.yrs, 3) * .25;
  return Math.max(.2, v * (p.inj > 4 ? .75 : 1) + clamp(surplus, -v * .5, v * .4));
}
export function bump(p, n, focus) {
  const keys = Object.keys(POS[p.pos]);
  for (let i = 0; i < Math.abs(n); i++) {
    const k = focus && keys.includes(focus) && chance(.6) ? focus : pick(keys);
    // three single-attribute points move overall by roughly one
    p.a[k] = clamp(p.a[k] + Math.sign(n) * 3, 25, 99);
  }
}
export const xpNeed = (p) => 85 + Math.max(0, ovr(p) - 55) * 8;
/** Adds XP; returns the number of level-ups. */
export function addXp(p, amt, focus) {
  p.xp += amt * (p.tr === 'gym' ? 1.3 : 1); let ups = 0;
  while (p.xp >= xpNeed(p)) {
    p.xp -= xpNeed(p);
    if (ovr(p) < p.pot) { bump(p, 1, focus); ups++; }
  }
  return ups;
}
/** Offseason ageing. Returns change in overall. */
export function ageUp(p, devBonus = 0) {
  const o0 = ovr(p), [lo, hi] = PEAK[p.pos];
  p.age++; p.exp++;
  if (p.age <= lo + 1) {
    const g = (p.pot - o0) * range(.08, .34) + devBonus * range(0, .8);
    bump(p, Math.round(clamp(g, 0, 7)));
  } else if (p.age > hi) bump(p, -Math.round(Math.max(0, gauss(.8 + (p.age - hi) * 1.1, 1.2) - devBonus * .2)));
  else bump(p, Math.round(gauss(-.25, .9)));
  // potential is a forecast and drifts with results
  p.pot = clamp(Math.round(p.pot + (p.age <= 26 ? gauss(0, 2) : 0)), ovr(p), 99);
  if (p.age > hi) p.pot = ovr(p);
  return ovr(p) - o0;
}
export function retires(p) {
  const over = p.age - PEAK[p.pos][1];
  if (over < 1) return false;
  return chance(clamp(over * .13 + (62 - ovr(p)) * .025, .02, .95));
}
export const shortName = (p) => { const [f, ...l] = p.n.split(' '); return f[0] + '. ' + l.join(' '); };
