// Defensive brains: keys and reads, man and zone technique, rush lanes, pursuit.
import { clamp, dist, rnd, chance } from '../core/util.js';
import { FIELD_W, isRun } from './playbook.js';

export function atSnap(sim) {
  for (const d of sim.def) {
    d.ovx = d.ovy = 0; d.mirror = .5 + rnd() * .5;
    if (d.man !== undefined && sim.elig[d.man]) {
      const w = sim.elig[d.man];
      // press jam: a good corner disrupts the release
      if (sim.dopt.press && dist(d, w) < 3 && w.x > sim.los - 3 && chance(clamp(.5 + (d.r.str + d.r.cov - w.r.str - w.r.agi) / 160, .15, .8))) w.stun = .42;
    }
  }
}
export function pursue(sim, e, c, cushion = 0) {
  if (e.eng) return;
  const d = dist(e, c), T = clamp(d / (e.vmax + 3), 0, 1.7) * (c.x < sim.los + 1 && !c.side ? .55 : .95), dir = c.side ? -1 : 1;
  let tx = c.x + c.vx * T, ty = clamp(c.y + c.vy * T, .5, FIELD_W - .5);
  const front = (e.x - c.x) * dir > 1;
  if (front && d > 4) tx += dir * .8; if (cushion) tx = Math.max(tx, c.x + cushion);
  // deep defenders break down instead of overrunning the tackle
  e.goto(tx, ty, front && d < 2.2 ? .85 : 1, .02); const m = Math.hypot(e.wx, e.wy); if (m > .01) { e.wx /= m; e.wy /= m; }
}
export function think(sim, e, dt) {
  if (!e.ok) return;
  const c = sim.carrier, t = sim.t, b = sim.ball;
  if (b.st === 'air' && !sim.st.away) return playBall(sim, e, dt);
  if (e.bite > t) { e.goto(sim.los - 1, sim.by + (e.y - sim.by) * .7, .9); return; }
  if (sim.declared >= 0 && (c || b.st === 'pitch')) {
    const who = c || b.to;
    const seen = t - sim.declared > e.react * (sim.st.catcher || sim.st.scram ? .5 : e.role === 'rush' ? .85 : 1.38);
    if (seen) {
      // safeties and corners keep leverage until the runner clears the line
      const cu = e.zone && e.zone.deep && who.x < sim.los + 1 && e.x > who.x + 9 ? 6 : 0; if (e.man !== undefined && e.pos === 'CB' && who.x < sim.los && sim.elig[e.man] !== who && sim.t - sim.declared < .7) return man(sim, e, dt);
      return pursue(sim, e, who, cu);
    }
  }
  if (e.role === 'rush') return rush(sim, e);
  const runKey = sim.runMode && isRun(sim.play) && t > e.react * 1.15 + .12 && sim.declared < 0;
  if (runKey && e.pos !== 'CB') { if (e.x > sim.los + 9) e.goto(e.x - 1, sim.by + (sim.rc.y - sim.by) * .6, .5); else e.goto(sim.los + 2.2, sim.rc.y + (sim.hole ? (sim.hole[0].y - sim.rc.y) * .6 : 0), .8); return; }
  if (e.spy) { e.goto(sim.los + 3.5, sim.qb.y, .8); return; }
  if (e.man !== undefined) return man(sim, e, dt);
  zone(sim, e);
}
function rush(sim, e) {
  const q = sim.qb;
  if (e === sim.readMan) {
    if (sim.play.run === 'read') { if (e.crash) e.goto(sim.los - 4, sim.by, .95); else e.goto(sim.los - .8, e.hy, .6); } else e.goto(q.x + .5, q.y + sim.side * 1.2, .8);
    return;
  }
  if (sim.runMode && sim.declared < 0) { // two-gap the run: hold ground at the line first
    e.goto(sim.los - 1.2, e.hy + clamp((sim.hole ? sim.hole[0].y : sim.by) - e.hy, -1.2, 1.2), .62); return;
  }
  // edge rushers take a wider arc, everybody converges on the passer
  const off = e.hy - sim.by, wide = Math.abs(off) > 3.5 && e.x > sim.los - 4 ? Math.sign(off) * 2.2 : 0;
  e.goto(q.x + q.vx * .2, q.y + wide + q.vy * .2, 1, .02); const m = Math.hypot(e.wx, e.wy) || 1; e.wx /= m; e.wy /= m;
}
function man(sim, e, dt) {
  const w = sim.elig[e.man]; if (!w) return zone(sim, e);
  if (w.route === 'block' && sim.t > 1) { // his man stayed in: rob the middle or add to the rush
    if (e.pos === 'LB' && sim.t < 4 && chance(.02)) { e.role = 'rush'; return; }
    e.goto(sim.los + 5, sim.qb.y + (e.y - sim.qb.y) * .3, .7); return;
  }
  // perceived receiver velocity lags reality: that lag is how routes create separation
  const lag = clamp(.33 - e.r.cov * .0032 + (w.r.rte - 75) * .0025, .05, .4) * (sim.opt.reactD || 1), k = 1 - Math.exp(-dt / lag);
  e.ovx += (w.vx - e.ovx) * k; e.ovy += (w.vy - e.ovy) * k;
  const gap = e.x - w.x, cushion = clamp(gap > 0 ? gap * .42 : .2, .2, 3), help = sim.coverage().deep ? 0 : .4;
  const inside = w.y > FIELD_W / 2 ? -.5 : .5;
  let tx = w.x + e.ovx * .28 + cushion * (w.vx > 2 ? .8 : .45) + help, ty = w.y + e.ovy * .28 + inside;
  if (sim.t < .25 && !sim.dopt.press) { tx = e.x + .6; ty = e.y + (w.y - e.y) * .1; }
  e.goto(tx, ty, 1, .15); if (dist(e, w) > 2.2) { const m = Math.hypot(e.wx, e.wy) || 1; e.wx /= m; e.wy /= m; }
}
function zone(sim, e) {
  const z = e.zone; if (!z) { e.goto(sim.los + 6, sim.by, .6); return; }
  let best = null, bs = 1e9;
  for (const w of sim.elig) {
    if (w.route === 'block' || w.x < sim.los - 2) continue;
    if (z.deep) {
      // stay over the top of the deepest threat in this lane
      if (Math.abs(w.y - z.y) > z.r + 2) continue; const s = -w.x * 1.2 + Math.abs(w.y - z.y) * .6; if (w.x > sim.los + 7 && s < bs) { bs = s; best = w; }
    } else { const d = Math.hypot((w.x - z.x) * .8, w.y - z.y); if (d < z.r + 1.5 && w.x < z.x + 8) { const s = d + dist(e, w) * .3; if (s < bs) { bs = s; best = w; } } }
  }
  const q = sim.qb, react = sim.opt.reactD || 1;
  if (z.deep) {
    const depth = best ? Math.max(z.x, best.x + 3.2) : z.x + Math.min(8, sim.t * 2.4), y = best ? z.y + (best.y - z.y) * .78 : z.y + (q.y - sim.by) * .2;
    e.goto(Math.min(118, depth), y, 1, .3);
  } else if (best) {
    const k = clamp((.56 + e.r.cov * .0045) / react, .4, .92); // tighter with better coverage
    e.goto(z.x + (best.x + best.vx * .15 - z.x) * k, z.y + (best.y + best.vy * .15 - z.y) * k, 1, .25);
  } else e.goto(z.x, z.y + (q.y - sim.by) * .25, .85, .3);
}
function playBall(sim, e, dt) {
  const I = sim.throwInfo, el = sim.t - I.t0, left = I.T - el, d = Math.hypot(I.tx - e.x, I.ty - e.y);
  const see = (.1 + (100 - e.r.awr) * .0055) * (sim.opt.reactD || 1);
  if (el < see) { if (e.role === 'rush') e.stop(); else if (e.man !== undefined) man(sim, e, dt); else zone(sim, e); return; }
  if (d < e.vmax * left * 1.05 + 2.2 || d < 5) { e.goto(I.tx, I.ty, 1, .12); const m = Math.hypot(e.wx, e.wy); if (d > 1.1 && m) { e.wx /= m; e.wy /= m; } if (left < .25 && d < 1.8 && e.act !== 'catch') e.do('catch'); }
  else { // late: rally toward the tackle, keeping depth
    const w = I.target; e.goto(I.tx + (e.x > I.tx ? 1.5 : 0) + (w ? 1 : 0), I.ty, 1, .3);
  }
}
