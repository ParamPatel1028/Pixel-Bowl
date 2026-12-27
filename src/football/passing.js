// Route running, quarterback behaviour, throws, flight and the catch point.
import { clamp, dist, rnd, chance, gauss } from '../core/util.js';
import { ROUTES, FIELD_W } from './playbook.js';
const G = 10.7;

export function runRoute(sim, e, dt) {
  const r = ROUTES[e.route];
  if (sim.t < e.delay) { e.goto(e.hx - .6, e.hy, .5); return; }
  if (e.wp < e.path.length) {
    const w = e.path[e.wp];
    if (e.goto(w.x, w.y, 1, .05) < .65) {
      e.wp++; const k = .5 + e.r.rte * .0045; e.vx *= k; e.vy *= k;
    } else { const L = Math.hypot(e.wx, e.wy) || 1; e.wx /= L; e.wy /= L; }
    return;
  }
  if (sim.t > 4.4 && sim.carrier === sim.qb) { scrambleDrill(sim, e); return; }
  if (r.end === 'sit') {
    // settle, then slide away from the nearest defender
    let n = null, nd = 5; for (const d of sim.def) { const q = dist(d, e); if (q < nd) { nd = q; n = d; } }
    if (n && nd < 3.2 && r.n !== 'SCREEN') e.head(-.35, e.y - n.y, .33); else e.stop(); e.face = -1; return;
  }
  const h = heading(e); e.head(h[0], h[1], 1);
}
function heading(e) {
  const n = e.path.length, b = e.path[n - 1], a = n > 1 ? e.path[n - 2] : { x: e.hx, y: e.hy };
  let dx = b.x - a.x, dy = b.y - a.y;
  if ((e.y < 2 && dy < 0) || (e.y > FIELD_W - 2 && dy > 0)) { dy = 0; dx = Math.max(.8, dx); }
  if (e.x > 118.4 && dx > 0) { dx = 0; if (!dy) dy = e.y > FIELD_W / 2 ? -1 : 1; }
  return [dx, dy];
}
function scrambleDrill(sim, e) {
  if (!e.sd || rnd() < .02) { e.sd = [clamp(e.x + (rnd() - .35) * 12, sim.los + 2, 118), clamp(e.y + (rnd() - .5) * 16, 2, FIELD_W - 2)]; }
  e.goto(e.sd[0], e.sd[1], .85, 1);
}
/** Predicts where a receiver will be in T seconds by walking his route. */
export function futurePos(sim, e, T) {
  let x = e.x, y = e.y, i = e.wp, left = T, v = Math.max(e.speed, e.vmax * .72); const cruise = e.vmax * .95;
  if (e.route === 'block' || (sim.t < e.delay && T < .3)) return { x, y };
  if (sim.t > 4.4) return { x: x + e.vx * T * .7, y: y + e.vy * T * .7 };
  let g = 0;
  while (left > 0 && i < e.path.length && g++ < 6) {
    const w = e.path[i], d = Math.hypot(w.x - x, w.y - y) - .5; v = (v + cruise) / 2;
    if (d <= 0) { i++; continue; }
    const t = d / v; if (t > left) { const k = left * v / (d + .5); return { x: x + (w.x - x) * k, y: y + (w.y - y) * k }; }
    x += (w.x - x) * d / (d + .5); y += (w.y - y) * d / (d + .5); left -= t + .06; i++; v *= .7;
  }
  if (left <= 0 || !e.path.length || ROUTES[e.route].end === 'sit') return { x, y };
  const h = heading({ path: e.path, x, y, hx: e.hx, hy: e.hy }), L = Math.hypot(h[0], h[1]) || 1; v = (v + cruise) / 2;
  return { x: Math.min(118.8, x + h[0] / L * v * left), y: clamp(y + h[1] / L * v * left, 1, FIELD_W - 1) };
}
export const maxThrow = (e) => 36 + e.r.thp * .33;
export function flightTime(e, d, kind) { return kind === 'bullet' ? Math.max(.22, d / (17.5 + e.r.thp * .07)) : .5 + d / (15.5 + e.r.thp * .055); }
export function leadThrow(sim, e, kind) {
  const q = sim.qb; let p = { x: e.x, y: e.y }, T = 0;
  for (let i = 0; i < 5; i++) { T = flightTime(q, dist(q, p), kind); p = futurePos(sim, e, T); }
  return { ...p, T };
}
export function pressure(sim) {
  let p = 0; for (const d of sim.def) if (d.ok && !d.eng) { const r = dist(d, sim.qb); if (r < 4.2) p = Math.max(p, 1 - r / 4.2); }
  return p;
}
export function canThrow(sim) {
  const q = sim.qb; if (sim.phase !== 'live' || sim.carrier !== q || sim.ball.st !== 'held' || q.down || q.x > sim.los + .3) return false;
  if (sim.play.type === 'pa' && sim.t < .75) return false;
  if (sim.play.type === 'rpo') return !sim.st.hand;
  return !(sim.play.type === 'run' || sim.play.type === 'option' || sim.play.type === 'kneel');
}
/** Throws at an absolute point. target is the intended receiver if known. */
export function throwBall(sim, tx, ty, kind, target, errK = 1) {
  const q = sim.qb; let d = Math.hypot(tx - q.x, ty - q.y); const mx = maxThrow(q);
  if (d > mx) { tx = q.x + (tx - q.x) * mx / d; ty = q.y + (ty - q.y) * mx / d; d = mx; errK *= 1.3; }
  const T = flightTime(q, d, kind), pr = pressure(sim);
  let sd = (.12 + d * (.0175 + Math.max(0, 96 - q.r.tha) * .00105)) * errK * (1 + pr * .75) * (q.speed > 3 ? 1.22 : 1);
  if (sim.wx.type === 'rain') sd *= 1.12; if (sim.wx.type === 'snow') sd *= 1.14; sd *= 1 + Math.abs(sim.wx.wind || 0) * .008 * (kind === 'lob' ? 1.5 : 1);
  if (sim.opt.clutch && q.p.tr === 'clutch') sd *= .82;
  tx += gauss(0, sd); ty += gauss(0, sd);
  launch(sim, q, tx, ty, T, kind, target); sim.st.passer = q; sim.st.att = 1; sim.st.air = tx - sim.los; sim.st.pr = pr;
  q.do('throw'); sim.emit('throw', { kind, d });
  if (pr > .72 && chance(.004 * sim.penRate * 10)) sim.flag('ROUGHING THE PASSER', 1, 15, sim.los, true);
}
function launch(sim, q, tx, ty, T, kind, target) {
  const b = sim.ball, z0 = 2, z1 = 1.45;
  Object.assign(b, { st: 'air', x: q.x + .3, y: q.y, z: z0, vx: (tx - q.x - .3) / T, vy: (ty - q.y) / T, vz: (z1 - z0 + .5 * G * T * T) / T, tried: new Set() });
  sim.throwInfo = { tx, ty, T, t0: sim.t, kind, target, qx: q.x }; sim.carrier = null;
  if (!target) { let bd = 9; for (const e of sim.elig) { const f = futurePos(sim, e, T), d = Math.hypot(f.x - tx, f.y - ty); if (d < bd) { bd = d; sim.throwInfo.target = e; } } }
}
export function throwAway(sim) {
  const q = sim.qb, up = q.y < FIELD_W / 2; sim.st.away = 1;
  const outside = Math.abs(q.y - sim.by) > 5;
  launch(sim, q, Math.max(sim.los + 3, q.x + 8), up ? -4 : FIELD_W + 4, 1.1, 'lob', null); sim.st.passer = q; sim.st.att = 1; q.do('throw'); sim.emit('throw', { kind: 'lob', d: 20 });
  if (!outside && pressure(sim) > .35 && chance(.06 * sim.penRate)) sim.flag('INTENTIONAL GROUNDING', 0, 10, q.x);
}

export function quarterback(sim, dt, uo) {
  const q = sim.qb, pl = sim.play;
  if (pl.type === 'kneel') { q.goto(sim.los - 2, sim.by, .5); if (sim.t > .6) { q.down = 1; q.do('kneel'); sim.finish({ kind: 'run', x: q.x, side: 0, kneel: 1 }); } return; }
  if (pl.type === 'spike') { if (sim.t > .45) { q.do('throw'); sim.st.passer = q; sim.st.att = 1; Object.assign(sim.ball, { st: 'dead', vz: -6, vx: 3, vy: 0 }); sim.carrier = null; sim.finish({ kind: 'inc', x: sim.los, side: 0, spike: 1 }); } return; }
  const dropX = sim.los - (pl.cat === 'SHORT' ? 5.6 : pl.quick ? 5 : 7.2);
  if (pl.type === 'pa' && sim.t < .85) {
    // sell the run: meet the back, hide the ball
    const f = sim.fake; if (f && sim.t < .75) f.goto(q.x + .8, q.y + sim.side * .8, 1); q.goto(sim.gun ? q.hx : sim.los - 4, sim.by + sim.side * .7, .8);
    if (!sim.faked && sim.t > .45) { sim.faked = 1; sim.emit('hand'); for (const d of sim.def) bite(sim, d); }
    return;
  }
  if (uo) return userQB(sim, dt, uo, dropX);
  const pr = pressure(sim);
  // pocket movement
  if (pl.boot && sim.t < 2.2) q.goto(sim.los - 6.5, sim.by + sim.side * 9, .9);
  else if (sim.t < 1.6 && pr < .5) q.goto(dropX, sim.by, .85);
  else pocket(sim, q, pr);
  if (sim.scr) { q.head(1, sim.scr, 1); }
  sim.qt = (sim.qt || 0) - dt; if (sim.qt > 0) return; sim.qt = .11;
  const quick = pl.cat === 'SHORT' || pl.quick, t0 = quick ? 1.0 : pl.type === 'screen' ? 1.35 : pl.cat === 'DEEP' ? 2.0 : 1.65;
  if (sim.t < t0 && pr < .7) return;
  if (pr > .3 && chance(.95 - q.r.dec * .0045)) return; // rattled: this read never happens
  const best = readField(sim, sim.t - t0, pr, sim.opt.iq || 1);
  if (best) { throwBall(sim, best.x, best.y, best.kind, best.e); return; }
  if (sim.t > 2.6 || pr > .5) {
    const lane = laneOpen(sim, q); if (!sim.scr && lane !== null && q.r.mob > 52 && chance((q.r.mob - 48) * .0035 + (sim.t > 4 ? .15 : 0))) { sim.scr = lane; return; }
    if ((pr > .6 && chance(.1 + q.r.dec * .0022)) || sim.t > 5.5) { if (q.x < sim.los) throwAway(sim); }
  }
}
export function bite(sim, d) {
  if (d.role === 'rush' || d.pos === 'CB') return;
  const p = clamp(.62 - (d.r.awr - 60) * .009 + ((sim.tend.run ?? .45) - .45) * .9, .08, .88);
  if (chance(p)) d.bite = sim.t + .55 + rnd() * .5;
}
function pocket(sim, q, pr) {
  let ax = 0, ay = 0; for (const d of sim.def) if (!d.down && d.x < sim.los + 2) { const r = dist(d, q); if (r < 5) { const k = (5 - r) / 5 / (r + .3) * (d.eng ? .35 : 1); ax += (q.x - d.x) * k; ay += (q.y - d.y) * k; } }
  ax += (sim.los - 6 - q.x) * .12; ay += (sim.by - q.y) * .06;
  const m = Math.hypot(ax, ay); if (m > .25) q.head(ax, ay, pr > .3 ? .85 : .45); else q.stop();
}
function laneOpen(sim, q) {
  for (const a of [0, .5, -.5, 1, -1]) {
    const tx = q.x + 7, ty = q.y + a * 6; if (ty < 3 || ty > FIELD_W - 3) continue;
    if (!sim.def.some((d) => !d.down && Math.hypot(d.x - tx, d.y - ty) < 3 || (!d.eng && segDist(q, { x: tx, y: ty }, d) < 1.6))) return a * .8;
  } return null;
}
export function segDist(a, b, p) {
  const dx = b.x - a.x, dy = b.y - a.y, L = dx * dx + dy * dy || 1, t = clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / L, 0, 1);
  return Math.hypot(p.x - a.x - dx * t, p.y - a.y - dy * t);
}
/** Yards of separation a receiver should have when the ball arrives. */
export function openness(sim, e, kind) {
  const L = leadThrow(sim, e, kind); let o = 9, lane = 0;
  for (const d of sim.def) {
    if (d.down) continue;
    const r = Math.hypot(d.x - L.x, d.y - L.y), reach = Math.max(0, L.T - .22) * d.vmax * .55;
    const heading = d.vx * (L.x - d.x) + d.vy * (L.y - d.y) > 0 ? .5 : 0;
    o = Math.min(o, Math.max(0, r - reach - heading * L.T));
    if (kind === 'bullet' && !d.eng && Math.hypot(d.x - sim.qb.x, d.y - sim.qb.y) > 2 && r > 1.4 && segDist(sim.qb, L, d) < 1.25) lane = 1;
  }
  return { ...L, o, lane };
}
function readField(sim, late, pr, iq) {
  const q = sim.qb; let best = null, bs = -1e9;
  const thr = 3.0 - late * .8 - pr * .5, noise = (1.6 - q.r.dec * .0105) / iq;
  for (const e of sim.elig) {
    if (e.route === 'block' || e.eng || e.down) continue; const r = ROUTES[e.route];
    const timing = e.wp >= e.path.length - (r.end === 'sit' ? 1 : 0) || sim.t > r.t * .95 || pr > .6; if (!timing) continue;
    for (const kind of ['bullet', 'lob']) {
      const d = dist(q, e); if (kind === 'bullet' && d > 24) continue; if (kind === 'lob' && d < 9) continue;
      const L = openness(sim, e, kind); if (L.lane) continue;
      const reach = Math.hypot(L.x - q.x, L.y - q.y); if (reach > maxThrow(q) - 1) continue; if (L.x < sim.los - 4 && e.route !== 'screen') continue;
      const gain = L.x - sim.los, need = gain >= sim.toGo ? .35 : 0, hot = e.slot === sim.play.hot ? .3 : 0;
      const o = L.o + gauss(0, noise) - Math.max(0, reach - 18) * .028;
      if (o < thr && !(sim.play.type === 'screen' && hot && o > thr - 1.2)) continue;
      const s = Math.min(o, 4) + clamp(gain, -3, 30) * .055 + need + hot + (sim.play.type === 'screen' && hot ? 3 : 0);
      if (s > bs) { bs = s; best = { ...L, e, kind }; }
    }
  }
  return best;
}
function userQB(sim, dt, ctl, dropX) {
  const q = sim.qb;
  if (ctl.mx || ctl.my) { q.head(ctl.mx, ctl.my, ctl.aiming ? .55 : .95); sim.freeQB = 1; }
  else if (!sim.freeQB && sim.t < 1.7) q.goto(sim.play.boot ? sim.los - 6.5 : dropX, sim.by + (sim.play.boot ? sim.side * 8 : 0), .85); else q.stop();
  q.boost = ctl.sprint && q.stam > 0 ? 1.07 : 1; if (ctl.sprint) q.stam = Math.max(0, q.stam - dt * .3);
  if (!canThrow(sim)) return;
  if (ctl.throwTo) { const { e, kind } = ctl.throwTo; ctl.throwTo = null; const L = leadThrow(sim, e, kind); throwBall(sim, L.x, L.y, kind, e, .92); }
  else if (ctl.aim) { const a = ctl.aim; ctl.aim = null; throwBall(sim, a.x, a.y, a.kind, null, .6); }
  else if (ctl.away) { ctl.away = 0; throwAway(sim); }
}

// ---------------------------------------------------------------- ball in flight
export function receiverInAir(sim, e) {
  const I = sim.throwInfo, left = I.T - (sim.t - I.t0), d = Math.hypot(I.tx - e.x, I.ty - e.y);
  if (e === I.target || d < e.vmax * left + 1.2 && d < 7) {
    const v = d / Math.max(left, .05) / e.vmax; if (d < .35) e.stop(); else { e.goto(I.tx, I.ty, clamp(v * 1.1, .3, 1.06), .1); if (d > 1.2) { const m = Math.hypot(e.wx, e.wy); e.wx /= m; e.wy /= m; } }
    if (left < .28 && d < 2 && e.act !== 'catch') e.do('catch');
  } else if (e.route !== 'block') runRoute(sim, e, 0);
}
export function flight(sim, dt) {
  const b = sim.ball, I = sim.throwInfo; b.x += b.vx * dt; b.y += b.vy * dt; b.vz -= G * dt; b.z += b.vz * dt;
  if (sim.phase !== 'live') { if (b.z < .15) { b.z = .15; b.vz = Math.abs(b.vz) * .45; b.vx *= .7; b.vy *= .7; } return; }
  const el = sim.t - I.t0, left = I.T - el;
  if (sim.st.away) { if (left <= 0) incomplete(sim, 'away'); return; }
  // underneath defenders can get a hand on low throws
  if (el > .1 && left > .12 && b.z < 2.75) for (const d of sim.def) {
    if (d.down || b.tried.has(d)) continue; const r = Math.hypot(d.x - b.x, d.y - b.y); if (r > (d.eng ? .45 : .8)) continue;
    b.tried.add(d); const u = d === sim.uent && d.swatT > 0, p = d.eng ? .07 : clamp(.24 + (d.r.cov - 65) * .006, .08, .5) + (u ? .3 : 0);
    if (chance(p)) { if (!d.eng && chance(.27 + (u ? .12 : 0))) return intercept(sim, d); sim.st.pd = d; d.do('catch'); return incomplete(sim, 'tip'); }
  }
  if (left <= .012) arrive(sim);
}
function arrive(sim) {
  const b = sim.ball, I = sim.throwInfo, near = (list, m) => { let r = null, bd = m; for (const e of list) { if (e.down) continue; const d = Math.hypot(e.x - I.tx, e.y - I.ty); if (d < bd) { bd = d; r = e; } } return [r, bd]; };
  const [w, dr] = near(sim.elig, 1.95 + sim.elig.reduce((m, e) => Math.max(m, e === I.target ? (e.r.agi - 70) * .008 : 0), 0)), [d, dd] = near(sim.def.filter((q) => !q.eng), 1.7);
  if (I.ty < .1 || I.ty > FIELD_W - .1 || I.tx > 119.9) return incomplete(sim, 'oob');
  const u = d && d === sim.uent && d.swatT > 0;
  if (d) {
    let pi = .082 + (d.r.cov - 72) * .0017 + (w ? (dr - dd) * .15 : .4) + (u ? .1 : 0) - Math.max(0, dd - .8) * .1; if (sim.play.con === 'hail') pi *= .8;
    if (chance(clamp(pi, .004, .6))) return intercept(sim, d);
    // early contact
    if (w && dd < .8 && I.tx > sim.los + 4 && chance(.022 * sim.penRate * (u ? 2 : 1))) sim.flag('PASS INTERFERENCE', 1, 0, Math.min(109, I.tx), true);
  }
  if (!w) return incomplete(sim, 'miss');
  let pc = .93 + (w.r.cat - 75) * .0045 - Math.max(0, dr - .45) * .3;
  if (d && dd < 1.7) pc -= (1.7 - dd) * (.37 + (d.r.cov - 70) * .004) + (dd < dr - .2 ? .16 : 0) + (u ? .22 : 0);
  if (sim.wx.type === 'rain') pc -= .035; if (sim.wx.type === 'snow') pc -= .03;
  if (sim.play.con === 'hail') pc *= .6;
  sim.st.target = w;
  if (chance(clamp(pc, .05, .985))) {
    sim.carrier = w; b.st = 'held'; w.path = []; w.wp = 0; sim.st.catcher = w; sim.st.catchX = w.x; w.do('catch'); sim.declare(); w.vx *= .82; w.vy *= .82; sim.emit('catch', { e: w }); w.jukeT = 0;
    for (const o of sim.ents) o.path = o === w ? [] : o.path;
  } else { if (!d || dd > 1.5) sim.st.drop = w; else sim.st.pd = d; incomplete(sim, d && dd < 1.5 ? 'pd' : 'drop'); }
}
function incomplete(sim, why) {
  const b = sim.ball; b.st = 'dead'; b.vx *= .25; b.vy *= .25; b.vz = 1; sim.st.why = why; sim.emit('drop', { why }); sim.finish({ kind: 'inc', x: sim.los, side: 0, why });
}
function intercept(sim, d) {
  sim.st.int = d; sim.st.intX = d.x; sim.st.ret = 1; sim.carrier = d; sim.ball.st = 'held'; sim.declare(); d.path = []; d.do('catch'); sim.emit('int', { e: d }); sim.uent = sim.user === 1 ? d : sim.uent;
  for (const e of sim.ents) if (e.eng) { const o = e.eng; e.eng = null; o.eng = null; e.do(''); o.do(''); }
}
