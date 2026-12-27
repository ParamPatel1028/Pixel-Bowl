// Defensive fronts, coverages, blitz packages and responsibility assignment.
import { FIELD_W } from './playbook.js';
export const FRONTS = {
  '43': { n: '4-3 BASE', DL: 4, LB: 3, CB: 2, S: 2, tip: 'BALANCED' },
  '34': { n: '3-4 BASE', DL: 3, LB: 4, CB: 2, S: 2, tip: 'FLEXIBLE RUSH' },
  nickel: { n: 'NICKEL 4-2-5', DL: 4, LB: 2, CB: 3, S: 2, tip: 'VS 3 WR' },
  dime: { n: 'DIME 4-1-6', DL: 4, LB: 1, CB: 4, S: 2, tip: 'VS PASS' },
  bear: { n: 'GOAL LINE 5-3', DL: 5, LB: 3, CB: 2, S: 1, tip: 'STOP RUN' },
};
export const COVERS = {
  c0: { n: 'COVER 0', deep: 0, man: 1, tip: 'ALL MAN, NO HELP' },
  c1: { n: 'COVER 1', deep: 1, man: 1, tip: 'MAN, 1 DEEP' },
  c2: { n: 'COVER 2', deep: 2, man: 0, tip: '2 DEEP, 5 UNDER' },
  c2m: { n: '2-MAN', deep: 2, man: 1, tip: 'MAN, 2 DEEP' },
  c3: { n: 'COVER 3', deep: 3, man: 0, tip: '3 DEEP ZONE' },
  c4: { n: 'COVER 4', deep: 4, man: 0, tip: 'QUARTERS, NO DEEP' },
};
export const BLITZ = {
  none: { n: 'NO BLITZ', tip: '4 MAN RUSH' },
  mike: { n: 'LB BLITZ', LB: 1, tip: '1 LINEBACKER' },
  cross: { n: 'CROSS DOG', LB: 2, tip: '2 LINEBACKERS' },
  corner: { n: 'CB BLITZ', CB: 1, tip: 'SLOT / CORNER' },
  safety: { n: 'SAFETY BLITZ', S: 1, tip: 'STRONG SAFETY' },
  zone: { n: 'ZONE BLITZ', LB: 1, CB: 1, drop: 1, tip: 'DL DROPS OUT' },
  all: { n: 'ALL-OUT', LB: 2, S: 1, tip: 'SEND THE HOUSE' },
};
const DL_Y = { 3: [-3, 0, 3], 4: [-5, -1.5, 1.5, 5], 5: [-5.4, -2.7, 0, 2.7, 5.4] };
const LB_Y = { 1: [0], 2: [-2.6, 2.6], 3: [-4.6, 0, 4.6], 4: [-7, -2, 2, 7] };

/**
 * Builds the eleven defenders for a call against an aligned offence.
 * `elig` = [{x,y,pos,slot}] in absolute coordinates.
 * Returns [{pos,slot,x,y,role,man,zone}] — man is an index into elig.
 */
export function alignDefense(call, elig, los, ballY, opt = {}) {
  const F = FRONTS[call.front], B = BLITZ[call.blitz]; let cov = COVERS[call.cover];
  const out = [], add = (pos, x, y, role) => { const d = { pos, x: Math.min(119, x), y: Math.max(1.5, Math.min(FIELD_W - 1.5, y)), role }; out.push(d); return d; };
  const shift = opt.shift || 0; // line shift -1/0/1
  DL_Y[F.DL].forEach((y) => add('DL', los + .9, ballY + y + shift * 1.1, 'rush'));
  const lbs = LB_Y[F.LB].map((y, i, a) => {
    const edge = F.LB === 4 && (i === 0 || i === 3);
    return add('LB', los + (edge ? 1.1 : 4.6), ballY + y + shift * .8, 'cov');
  });
  if (F.LB === 4) lbs[ballY > FIELD_W / 2 ? 0 : 3].role = 'rush'; // 3-4 always brings a fourth man
  // corners over the widest receivers, then slots
  const wide = elig.map((e, i) => ({ ...e, i })).filter((e) => e.x > los - 3.2);
  const byWidth = [...wide].sort((a, b) => Math.abs(b.y - ballY) - Math.abs(a.y - ballY));
  const top = byWidth.find((e) => e.y < ballY), bot = byWidth.find((e) => e.y > ballY);
  const order = [top, bot, ...byWidth.filter((e) => e !== top && e !== bot)].filter(Boolean);
  const off = opt.press ? 1.5 : call.cover === 'c4' || call.cover === 'c3' ? 7 : call.cover === 'c2' ? 4.5 : 5;
  const cbs = [];
  for (let i = 0; i < F.CB; i++) {
    const e = order[i];
    const y = e ? e.y + (e.y < ballY ? .7 : -.7) : ballY + (i % 2 ? 1 : -1) * 13;
    const c = add('CB', los + (i < 2 ? off : Math.min(off, 4.5)), y, 'cov'); c.over = e ? e.i : -1; cbs.push(c);
  }
  const two = cov.deep === 2 || cov.deep === 4 || (opt.disguise && cov.deep !== 0);
  const strong = elig.reduce((t, e) => t + Math.sign(e.y - ballY), 0) >= 0 ? 1 : -1;
  const ss = [];
  for (let i = 0; i < F.S; i++) {
    if (two) ss.push(add('S', los + 13, ballY + (i ? 1 : -1) * 8.5, 'cov'));
    else if (i === 0) ss.push(add('S', los + (cov.deep ? 14 : 8), ballY - strong * 1.5, 'cov'));
    else ss.push(add('S', los + 7, ballY + strong * 6.5, 'cov'));
  }
  // --- blitzers
  const send = (list, n) => list.slice(0, n).forEach((d) => { d.role = 'rush'; d.blitz = 1; });
  const freeLB = lbs.filter((d) => d.role === 'cov').sort((a, b) => Math.abs(a.y - ballY) - Math.abs(b.y - ballY));
  if (B.LB) send(freeLB, B.LB);
  if (B.CB) send([...cbs].reverse(), B.CB);
  if (B.S) send([...ss].reverse(), B.S);
  if (B.drop) { const e = out.filter((d) => d.pos === 'DL')[strong > 0 ? 0 : F.DL - 1]; e.role = 'cov'; }
  if (call.blitz === 'all') cov = COVERS.c0;
  assignCoverage(out, elig, los, ballY, cov);
  return out;
}

export function assignCoverage(def, elig, los, ballY, cov) {
  let pool = def.filter((d) => d.role === 'cov');
  pool.forEach((d) => { d.man = undefined; d.zone = undefined; });
  const take = (d) => { pool = pool.filter((p) => p !== d); return d; };
  // --- deep zones
  const n = cov.deep, spots = { 0: [], 1: [.5], 2: [.24, .76], 3: [.15, .5, .85], 4: [.12, .37, .63, .88] }[n];
  if (n) {
    const pref = pool.filter((d) => d.pos === 'S').sort((a, b) => b.x - a.x).slice(0, n);
    const cb = pool.filter((d) => d.pos === 'CB').sort((a, b) => Math.abs(b.y - ballY) - Math.abs(a.y - ballY));
    if (n === 3 && pref.length > 1) pref.length = 1;
    while (pref.length < n && cb.length) pref.push(cb.shift());
    pref.sort((a, b) => a.y - b.y).forEach((d, i) => { take(d); d.zone = { x: los + (n === 1 ? 16 : 14), y: spots[i] * FIELD_W, r: n === 1 ? 14 : n === 2 ? 14 : 10, deep: 1 }; });
  }
  if (cov.man) {
    // match by skill: corners to wideouts first, everyone else by proximity
    const need = elig.map((e, i) => ({ ...e, i })).sort((a, b) => rank(a) - rank(b));
    for (const e of need) {
      if (!pool.length) break;
      let best = null, bs = 1e9;
      for (const d of pool) {
        let c = Math.hypot(d.x - e.x, (d.y - e.y) * 1.3);
        if (e.pos === 'WR') c += d.pos === 'CB' ? (d.over === e.i ? -20 : 0) : d.pos === 'S' ? 9 : 18;
        else c += d.pos === 'CB' ? 14 : 0;
        if (c < bs) { bs = c; best = d; }
      }
      take(best).man = e.i;
    }
    pool.forEach((d, i) => { d.zone = { x: los + 8, y: ballY + (i % 2 ? 5 : -2) * (i ? 1 : 1), r: 8 }; });
  } else {
    const u = pool.length;
    const W = FIELD_W, U = {
      0: [], 1: [.5], 2: [.33, .67], 3: [.2, .5, .8], 4: [.13, .38, .62, .87], 5: [.1, .3, .5, .7, .9], 6: [.08, .25, .42, .58, .75, .92], 7: [.07, .2, .35, .5, .65, .8, .93],
    }[Math.min(7, u)];
    pool.sort((a, b) => a.y - b.y).forEach((d, i) => {
      const fy = U[Math.min(i, U.length - 1)], edge = fy < .22 || fy > .78;
      d.zone = { x: los + (edge ? 5 : 8.5), y: fy * W, r: W / (u + .6) * .75 };
    });
  }
}
const rank = (e) => (e.pos === 'WR' ? 0 : e.pos === 'TE' ? 2 : 3);
/** Two- or one-high look the offence can actually see before the snap. */
export function shell(defs, los) {
  const hi = defs.filter((d) => d.x > los + 10.5).length;
  const box = defs.filter((d) => d.x < los + 6 && Math.abs(d.y - defs.ballY) < 8).length;
  return { hi, box };
}
