// Offensive line play: assignments, engagement, leverage and shedding.
import { clamp, dist, rnd, chance } from '../core/util.js';

export function setup(sim) {
  const pl = sim.play, s = sim.side;
  sim.blockers = [...sim.ol, ...sim.elig.filter((e) => e.route === 'block' || (sim.prot === 'max' && (e.pos === 'TE' || e.pos === 'RB') && e !== sim.rc && pl.type !== 'screen'))];
  sim.blockers.forEach((b) => { b.blk = true; if (b.route) b.route = 'block'; b.tgt = null; });
  sim.think = 0;
  if (!sim.runMode) return;
  // option football leaves the backside edge unblocked on purpose
  if (pl.run === 'read') {
    const dl = sim.def.filter((d) => d.role === 'rush').sort((a, b) => (a.y - b.y) * s);
    sim.readMan = dl[0]; sim.readMan.crash = chance(sim.tend.keep > .5 ? .3 : .58);
  }
  if (pl.run === 'speed') { const dl = sim.def.filter((d) => d.role === 'rush').sort((a, b) => (b.y - a.y) * s); sim.readMan = dl[0]; }
  const run = pl.run, pull = run === 'power' || run === 'qbpower' ? [s > 0 ? 'LG' : 'RG'] : run === 'toss' || run === 'sweep' ? [s > 0 ? 'RG' : 'LG'] : run === 'counter' ? (s > 0 ? ['LG', 'LT'] : ['RG', 'RT']) : [];
  for (const b of sim.blockers) {
    b.pull = pull.includes(b.slot) ? 1 : 0;
    b.drive = run === 'oz' || run === 'toss' || run === 'sweep' || run === 'speed' || run === 'jet' ? [.75, .65 * s] : run === 'iz' || run === 'read' ? [1, .22 * s] : [1, (b.y - sim.by) * s > 1 ? .3 * s : -.25 * s];
  }
  assignRun(sim);
}
function assignRun(sim) {
  const s = sim.side, taken = new Set(); if (sim.readMan) taken.add(sim.readMan);
  const front = sim.def.filter((d) => d.x < sim.los + 2.5 && Math.abs(d.y - sim.by) < 9), lbs = sim.def.filter((d) => !front.includes(d) && d.x < sim.los + 8.5 && Math.abs(d.y - sim.by) < 11);
  const line = sim.blockers.filter((b) => !b.pull && Math.abs(b.y - sim.by) < 9 && b.x > sim.los - 2.5);
  const aim = sim.play.run === 'oz' ? 1.2 * s : .5 * s;
  const pairs = [];
  for (const b of line) for (const d of front) pairs.push([Math.abs(d.y - b.y - aim) + Math.abs(d.x - b.x) * .2, b, d]);
  pairs.sort((a, b) => a[0] - b[0]);
  for (const [c, b, d] of pairs) if (!b.tgt && !taken.has(d) && c < 5) { b.tgt = d; taken.add(d); }
  // everyone else climbs: pullers and lead backs take the play side
  const rest = sim.blockers.filter((b) => !b.tgt).sort((a, b) => (b.pull || 0) - (a.pull || 0));
  const hy = sim.hole ? sim.hole[1].y : sim.by;
  for (const b of rest) {
    let best = null, bs = 1e9; const wide = Math.abs(b.y - sim.by) > 9;
    for (const d of wide ? sim.def : [...front, ...lbs]) {
      if (taken.has(d)) continue;
      const c = wide ? dist(b, d) : b.pull || b.pos === 'RB' ? Math.abs(d.y - hy) + (d.x - sim.los) * .5 : dist(b, d) + ((d.y - b.y) * s < -1 ? 2 : 0);
      if (c < bs) { bs = c; best = d; }
    }
    if (best && bs < 14) { b.tgt = best; taken.add(best); }
  }
}
/** Switches the line from pass protection to run blocking after a hand-off or scramble. */
export function toRun(sim) {
  sim.runMode = true;
  for (const b of sim.blockers) if (!b.drive) b.drive = [1, 0];
}

export function think(sim, dt) {
  if (sim.carrier && sim.carrier.side === 1) return;
  sim.think -= dt; const re = sim.think <= 0; if (re) sim.think = .12;
  const pass = !sim.runMode;
  if (re && pass) assignPass(sim);
  for (const b of sim.blockers) {
    if (b === sim.carrier || b === sim.rc || b.eng || !b.ok) continue;
    if (b === sim.fake && sim.t < .85) continue;
    if (sim.play.type === 'screen' && b.pos === 'OL' && sim.t > (sim.play.quick ? .35 : 1.0) && !pass) { lead(sim, b, sim.carrier || sim.qb); continue; }
    if (pass) {
      if (sim.play.type === 'screen' && b.pos === 'OL' && sim.t > (sim.play.quick ? .3 : 1.05) && ['LG', 'C', 'RG'].includes(b.slot)) {
        const r = sim.elig.find((e) => e.slot === sim.play.hot); if (r) b.goto(sim.los + 3 + (b.slot === 'C' ? 2 : 0), r.y + (b.slot === 'LG' ? -2 : b.slot === 'RG' ? 2 : 0), .95); continue;
      }
      protect(sim, b);
    } else {
      if (!b.tgt || b.tgt.down || (b.tgt.eng && b.tgt.eng !== b) || past(sim, b.tgt)) { const c = sim.carrier || sim.rc || sim.qb; if (sim.declared < 0 && b.tgt && !b.tgt.down) b.goto(b.tgt.x, b.tgt.y); else lead(sim, b, c); continue; }
      if (b.pull && sim.t < .75) { b.goto(sim.los - 1.6, sim.by + sim.side * 4.2, 1); continue; }
      const d = b.tgt, l = clamp(dist(b, d) / 9, 0, .5); b.goto(d.x + d.vx * l - .2, d.y + d.vy * l, 1, .05);
    }
    tryEngage(sim, b);
  }
}
const past = (sim, d) => sim.carrier && d.x < sim.carrier.x - 1.5;
function assignPass(sim) {
  const rush = sim.def.filter((d) => (d.role === 'rush' || d.x < sim.los - .5) && !d.down), q = sim.qb;
  const free = sim.blockers.filter((b) => !b.eng && b.ok); free.forEach((b) => { b.tgt = null; });
  const slide = sim.prot === 'left' ? -1.3 : sim.prot === 'right' ? 1.3 : 0, pairs = [];
  for (const b of free) for (const d of rush) {
    if (d.x < q.x - 2.5) continue;
    pairs.push([Math.abs(d.y - b.y - slide) * 1.1 + dist(d, b) * .5 + (d.eng ? 6 : 0) + (b.pos === 'RB' && !d.blitz ? 2.5 : 0) + (d.x > sim.los + 4 ? 3 : 0), b, d]);
  }
  pairs.sort((a, b) => a[0] - b[0]); const got = new Map();
  for (const [c, b, d] of pairs) { if (b.tgt || (got.get(d) || 0) >= (c > 6 ? 1 : 1) + (d.eng ? 1 : 0)) continue; if (c > 12) break; b.tgt = d; got.set(d, (got.get(d) || 0) + 1); }
}
function protect(sim, b) {
  const q = sim.qb, d = b.tgt, depth = b.pos === 'OL' ? 1.3 + Math.min(1.4, sim.t * 1.1) : 3.4;
  if (!d) { b.goto(sim.los - depth, b.hy + (sim.by - b.hy) * .12, .7); return; }
  // stay between the rusher and the passer
  const k = clamp(dist(d, b) > 3 ? .45 : .22, 0, 1);
  let x = d.x + (q.x - d.x) * k, y = d.y + (q.y - d.y) * k;
  if (dist(d, b) > 2.6) x = Math.min(x, sim.los - depth);
  b.goto(Math.min(x, sim.los + .4), y, .92, .08);
}
function tryEngage(sim, b) {
  for (const d of sim.def) {
    if (d.eng || d.down || d.free > 0 || d === sim.readMan) continue;
    if (d !== b.tgt && dist(b, d) > .95) continue;
    if (dist(b, d) < (sim.runMode ? 1.28 : 1.15)) return engage(b, d);
  }
}
export function engage(b, d) { b.eng = d; d.eng = b; b.et = d.et = 0; b.do('block'); d.do('block'); }
export function release(e, beat) {
  const o = e.eng; if (!o) return; e.eng = o.eng = null; if (e.act === 'block') e.do(''); if (o.act === 'block') o.do('');
  const def = e.side ? e : o, blk = e.side ? o : e;
  if (beat) { blk.stun = .55; def.free = .9; } else { def.free = .35; }
}
/** Downfield / lead block in front of the ball carrier `c`. Works for either side. */
export function lead(sim, b, c) {
  const foes = b.side ? sim.off : sim.def, dir = c.side ? -1 : 1; let best = null, bs = 1e9;
  for (const d of foes) {
    if (d.down || d.eng || d.stun > .3) continue;
    const ahead = (d.x - c.x) * dir; if (ahead < -2) continue;
    const v = dist(b, d) + dist(c, d) * .55; if (v < bs) { bs = v; best = d; }
  }
  if (best && bs < 24) {
    const k = clamp(dist(best, c) / 14, .12, .4); b.goto(best.x + (c.x - best.x) * k, best.y + (c.y - best.y) * k, 1, .05);
    if (best.free <= 0 && dist(b, best) < 1.2) {
      // no hitting a man who has already run by
      if ((best.x - c.x) * dir > -.6) { engage(b, best); b.space = 1; }
    }
  } else b.goto(c.x + dir * 6, b.y + (c.y - b.y) * .2, .8);
}
export function updateEngaged(sim, dt) {
  const c = sim.carrier;
  for (const b of sim.ents) {
    const d = b.eng; if (!d || b.side === d.side) continue;
    // process each pair once, from the blocker's perspective
    const blockSide = c && c.side === 1 ? 1 : 0; if (b.side !== blockSide) continue;
    b.et += dt; if (b.down || d.down) { release(b); continue; }
    const pass = !sim.runMode && !b.space && b.side === 0; let vx, vy, haz;
    if (pass) {
      const q = sim.qb, ed = (d.r.rsh * .65 + d.r.str * .35) - (b.r.pbk * .65 + b.r.str * .35), sp = clamp(.75 + ed * .018, .1, 1.7);
      const dx = q.x - d.x, dy = q.y - d.y, L = Math.hypot(dx, dy) || 1; vx = dx / L * sp; vy = dy / L * sp;
      const t = Math.min(b.et, 4.2), dbl = sim.blockers.some((o) => o !== b && !o.eng && o.tgt === d && dist(o, d) < 1.6);
      haz = .23 * t * t * Math.exp(ed / 21) * (dbl ? .35 : 1) * (d.blitz ? 1.25 : 1) * (sim.play.type === 'pa' && t < 1.2 ? .4 : 1);
      if (sim.t < .7) haz = 0;
    } else {
      const ed = (b.r.rbk * .6 + b.r.str * .4) - (d.r.str * .5 + d.r.tkl * .5), dr = b.side ? [-1, 0] : b.drive || [1, 0], sp = clamp(.75 + ed * .022, -.5, 1.9);
      vx = dr[0] * sp; vy = dr[1] * Math.max(.2, sp); const nc = c ? dist(c, d) : 9;
      haz = (b.space ? .56 : .34) * Math.exp(-ed / 24) * (nc < 2.2 ? 2.1 : nc > 9 ? 1.5 : 1);
      if (c && (c.x - d.x) * (c.side ? -1 : 1) > 2) { release(b); continue; }
    }
    b.vx = d.vx = vx; b.vy = d.vy = vy;
    const dx = d.x - b.x, dy = d.y - b.y, L = Math.hypot(dx, dy) || 1, k = (L - .85) * .5 / L;
    b.x += dx * k; b.y += dy * k; d.x -= dx * k; d.y -= dy * k; b.face = dx > 0 ? 1 : -1; d.face = -b.face;
    if (rnd() < haz * dt) {
      if (b.side === 0 && chance(.028)) sim.flag('HOLDING', 0, 10, sim.los);
      release(d, true);
    }
  }
}
