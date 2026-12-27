// Ball-carrier logic: backfield mechanics (mesh, toss, option) and open-field running.
import { clamp, dist, rnd, chance } from '../core/util.js';
import { FIELD_W } from './playbook.js';
import { bite, openness, throwBall, canThrow, leadThrow, quarterback } from './passing.js';

export function backfield(sim, dt, uo) {
  const q = sim.qb, r = sim.rc, pl = sim.play, s = sim.side, t = sim.t, run = pl.run;
  if (sim.carrier !== q || sim.declared >= 0) { if (run === 'speed' && sim.carrier === q) option(sim, dt, uo); return; }
  if (r === q) {
    if (run === 'qbdraw' && t < .95) { q.goto(sim.los - 6.5, sim.by, .8); return; }
    q.path = sim.hole; q.wp = 0; sim.st.rusher = q; sim.declare(); if (run === 'qbdraw') sim.declared += .24; sim.runMode = true; for (const b of sim.blockers) b.drive = b.drive || [1, 0]; return;
  }
  if (run === 'speed') { sim.st.rusher = q; q.path = sim.hole; q.wp = 0; sim.runMode = true; sim.declared = t; sim.optOn = 1; option(sim, dt, uo); return; }
  if (run === 'toss') { r.goto(sim.hole[0].x, sim.hole[0].y, 1); q.goto(sim.los - 2.5, sim.by + s, .6); if (t > .32) sim.pitch(q, r); return; }
  if (run === 'draw') {
    q.goto(sim.los - 6.5, sim.by, .8); if (t < .75) r.goto(sim.los - 5.5, sim.by + s * 1.6, .35); else r.goto(q.x, q.y, 1); if (t > .75 && dist(q, r) < 1.4) sim.hand(r); return;
  }
  // ordinary mesh
  if (!sim.gun) q.goto(sim.los - 3.6, sim.by + s * (r.slot === 'FB' ? .3 : .8), .9); else q.goto(q.hx, q.hy, .4);
  const jet = run === 'jet'; if (jet) r.goto(q.x + .9, q.y - Math.sign(r.hy - sim.by) * -.2, 1.05); else r.goto(q.x + .5, q.y, t < .12 ? .5 : 1);
  if (pl.type === 'rpo' || run === 'read') {
    const keep = uo ? uo.keep : 0, win = t < .84;
    if (dist(q, r) < 1.1) r.goto(q.x + .6, q.y - s * .1, .3);
    if (pl.type === 'rpo') {
      if (uo) { if (canThrow(sim)) { if (uo.throwTo) { const { e, kind } = uo.throwTo; uo.throwTo = null; const L = leadThrow(sim, e, kind); return throwBall(sim, L.x, L.y, kind, e, .92); } if (uo.aim) { const a = uo.aim; uo.aim = null; return throwBall(sim, a.x, a.y, a.kind, null, .6); } } }
      else if (t > .5 && !sim.rpoRead) {
        sim.rpoRead = 1; let best = null, bo = 1.7 - (sim.boxN > 6 ? .7 : 0);
        for (const e of sim.elig) if (e !== r && e.route !== 'block') { const L = openness(sim, e, 'bullet'); if (!L.lane && L.o > bo && L.x > sim.los) { bo = L.o; best = { ...L, e }; } }
        if (best) return throwBall(sim, best.x, best.y, 'bullet', best.e);
      }
      if (!win) { sim.runMode = true; sim.hand(r); for (const d of sim.def) bite(sim, d); }
      return;
    }
    let k = keep; if (!uo && t > .5 && !sim.rd) { sim.rd = 1; const right = chance(.4 + q.r.dec * .006); sim.keepCall = sim.readMan.crash === right && q.r.mob > 50; }
    if (!uo) k = sim.keepCall && t > .55; if (!uo && !k && t > .6) return sim.hand(r);
    if (k) { q.path = [{ x: sim.los - 2.5, y: sim.by - s * 5.5 }, { x: sim.los + 3, y: sim.by - s * 8 }]; q.wp = 0; sim.st.rusher = q; sim.st.keep = 1; sim.declare(); sim.declared += .22; sim.emit('hand'); return; }
    if (!win) sim.hand(r); return;
  }
  if (dist(q, r) < 1.25) sim.hand(r); else if (t > 1.9) { sim.hand(r); }
}
function option(sim, dt, uo) {
  const q = sim.qb, r = sim.rc, s = sim.side; if (!sim.optOn || sim.ball.st !== 'held') return;
  if (q.x > sim.los + 4 || r.down || r.eng) { sim.optOn = 0; return; }
  r.goto(q.x - 1.6 + q.vx * .2, clamp(q.y + s * 4.2, 1.5, FIELD_W - 1.5), 1.1, .2);
  let press = 9; for (const d of sim.def) if (d.ok && !d.eng && d.x > q.x - 1) press = Math.min(press, dist(d, q));
  const open = !sim.def.some((d) => d.ok && !d.eng && dist(d, r) < 2.6);
  if (r.x <= q.x + .3 && (uo ? uo.pitch : press < 2.7 && open && chance(.02 + q.r.dec * .0016))) { if (uo) uo.pitch = 0; sim.optOn = 0; sim.pitch(q, r); }
}

const ANG = [0, .22, -.22, .45, -.45, .72, -.72, 1.05, -1.05, 1.4, -1.4];
export function think(sim, c, dt, ctl) {
  if (c.down) return;
  const dir = c.side ? -1 : 1, foes = c.side ? sim.off : sim.def; c.sprint = 0; c.boost = 1;
  const goal = c.side ? 10 : 110;
  if (ctl) {
    if (ctl.juke) { ctl.juke = 0; juke(sim, c, ctl.my || (rnd() < .5 ? -1 : 1)); }
    if (ctl.stiff) { ctl.stiff = 0; stiff(sim, c); }
    if (ctl.dive) { ctl.dive = 0; if (sim.t - (sim.declared < 0 ? 0 : sim.declared) > .15) return sim.giveUp(c); }
    if (ctl.sprint && c.stam > 0) { c.boost = 1.1; c.sprint = 1; c.stam = Math.max(0, c.stam - dt * .3); } else c.stam = Math.min(1, c.stam + dt * .05);
    if (c.stun > 0) return;
    if (ctl.mx || ctl.my) { c.head(ctl.mx, ctl.my, 1); c.wp = 99; return; }
    if (c.wp < c.path.length && !c.side) { const w = c.path[c.wp]; if (c.goto(w.x, w.y, 1, .05) < .8 || c.x > w.x) c.wp++; const m = Math.hypot(c.wx, c.wy); if (m) { c.wx /= m; c.wy /= m; } } else c.head(dir, 0, ctl.manual ? 0 : 1);
    return;
  }
  // --- AI: score a fan of headings
  if (c.stun > 0) return;
  c.rt = (c.rt || 0) - dt;
  if (c.rt <= 0) {
    c.rt = .07; let best = 0, bs = -1e9; const w = c.wp < c.path.length ? c.path[c.wp] : null;
    if (w && (Math.hypot(w.x - c.x, w.y - c.y) < 1 || c.x > w.x + .2 && c.wp)) c.wp++;
    const wa = w ? Math.atan2(w.y - c.y, (w.x - c.x) * dir) : 0, vis = .8 + c.r.agi * .004;
    for (const a of w && c.x < sim.los - .5 ? [...ANG, wa] : ANG) {
      const ux = Math.cos(a) * dir, uy = Math.sin(a); let s = Math.cos(a) * 1.35;
      if (w) s += Math.cos(a - wa) * 1.5;
      const ey = c.y + uy * 4; if (ey < 1.4 || ey > FIELD_W - 1.4) s -= Math.abs((goal - c.x)) < 6 ? .4 : 1.6;
      for (const d of foes) {
        if (d.down || d.stun > .3) continue; const dx = d.x + d.vx * .28 - c.x, dy = d.y + d.vy * .28 - c.y, al = dx * ux + dy * uy; if (al < -.3 || al > 8.5) continue;
        const lat = Math.abs(dx * uy - dy * ux), wd = d.eng ? 1.15 : 1.5 + al * .22; if (lat < wd) s -= (wd - lat) / wd * (d.eng ? 1 : 2) * (1.15 - al / 10) * vis;
      }
      const mates = c.side ? sim.def : sim.off; for (const m of mates) { if (m === c || m.down) continue; const dx = m.x - c.x, dy = m.y - c.y, al = dx * ux + dy * uy; if (al > 0 && al < 1.8 && Math.abs(dx * uy - dy * ux) < .7) s -= .55; }
      if (c.la !== undefined) s -= Math.abs(a - c.la) * .16;
      if (s > bs) { bs = s; best = a; }
    }
    c.la = best;
    for (const d of foes) {
      if (!d.ok || d.eng || c.jcd > 0) continue; const ahead = (d.x - c.x) * dir, r = dist(d, c);
      if (r < 2.1 && r > .9 && ahead > .1 && chance(.10 + (c.r.agi + c.r.str - 130) * .004)) { if (c.r.agi >= c.r.str || c.pos !== 'RB') juke(sim, c, c.y > d.y ? 1 : -1); else stiff(sim, c); break; }
    }
    // a quarterback past the sticks protects himself
    if (c === sim.qb && c.pos === 'QB' && !c.side && c.x > sim.los + 2 && foes.some((d) => d.ok && !d.eng && dist(d, c) < 2) && chance(.3)) return sim.giveUp(c);
  }
  const a = c.la || 0; c.wx = Math.cos(a) * dir; c.wy = Math.sin(a); c.sp = 1;
  if (c.x > sim.los + 6 || c.side) { if (c.stam > 0) { c.boost = 1.05; c.stam -= dt * .3; } }
}
function juke(sim, c, my) {
  if (c.jcd > 0 || c.stun > 0) return; const cost = .2; if (c.stam < .05) return; c.stam = Math.max(0, c.stam - cost);
  c.jukeT = .34; c.jcd = .85 - c.r.agi * .003; c.do('juke'); c.vy = Math.sign(my) * (5 + c.r.agi * .035); c.vx *= .8; sim.emit('juke', { e: c });
}
function stiff(sim, c) {
  if (c.jcd > 0 || c.stam < .05) return; c.stam = Math.max(0, c.stam - .2); c.stiffT = .45; c.jcd = .9; c.do('stiff'); sim.emit('juke', { e: c });
}
export { juke, stiff };
