// One play from alignment to whistle. Pure simulation: no DOM, no rendering.
// The offence (side 0) always attacks +x; x runs 0-120 with goal lines at 10 and 110.
import { clamp, dist, rnd, chance, gauss, range } from '../core/util.js';
import { FIELD_W, ROUTES, RUN_HOLES, routePath, isRun } from './playbook.js';
import { alignDefense, assignCoverage, COVERS } from './defense.js';
import { Ent } from './entity.js';
import * as Pass from './passing.js';
import * as Block from './blocking.js';
import * as Def from './defenders.js';
import * as Run from './runner.js';

export const DT = 1 / 60, G = 10.7;
export { FIELD_W };
export const newCtl = () => ({ mx: 0, my: 0, juke: 0, stiff: 0, dive: 0, sprint: 0, throwTo: null, aim: null, keep: 0, pitch: 0, away: 0, swap: 0, strip: 0, swat: 0, hand: 0, fair: 0 });

export class Sim {
  /**
   * o: offensive slots [{slot,pos,x,y,route,p}] with offsets relative to the ball; dp(pos[]) supplies defenders.
   */
  constructor(opt) {
    Object.assign(this, { play: opt.play, call: opt.call, los: opt.los, by: opt.ballY, user: opt.user ?? -1, diff: opt.diff, wx: opt.weather || { type: 'clear', wind: 0 }, toGo: opt.toGo ?? 10, tend: opt.tend || {}, opt });
    this.phase = 'pre'; this.t = 0; this.pt = 0; this.dt = 0; this.ev = []; this.flags = []; this.res = null;
    this.prot = 'normal'; this.declared = -1; this.carrier = null; this.throwInfo = null; this.motionMan = null; this.moved = false;
    this.st = {}; // stat notes for the box score
    if (opt.kick) return; // KickSim aligns its own units
    const side = this.play.side * (this.play.flip ? -1 : 1) || 1; this.side = side;
    this.off = opt.o.map((e) => {
      const n = new Ent(e.p, 0, e.slot, e.pos, this.los + e.x, clamp(this.by + e.y, 1.5, FIELD_W - 1.5), opt.modO || 0);
      n.route = e.route; return n;
    });
    this.qb = this.off[0]; this.ol = this.off.filter((e) => e.pos === 'OL');
    this.elig = this.off.filter((e) => e.route);
    this.elig.sort((a, b) => a.hy - b.hy).forEach((e, i) => { e.num = i + 1; });
    if (this.play.run === 'jet') { const j = this.elig.find((e) => e.slot === this.play.car); j.hx = this.los - 2.6; j.hy = this.by + Math.sign(j.hy - this.by) * 5.5; j.x = j.px = j.hx; j.y = j.py = j.hy; }
    this.dopt = { ...(opt.dopt || {}) };
    const D = alignDefense(this.call, this.eligInfo(), this.los, this.by, this.dopt);
    const dp = opt.dp(D.map((d) => d.pos));
    this.def = D.map((d, i) => { const n = new Ent(dp[i], 1, 'D' + i, d.pos, d.x, d.y, opt.modD || 0); this.setDuty(n, d); return n; });
    this.ents = [...this.off, ...this.def];
    for (const e of this.def) e.react = clamp(.62 - e.r.awr * .0042, .14, .6) * (opt.reactD || 1);
    this.ball = { x: this.los, y: this.by, z: .3, px: this.los, py: this.by, pz: .3, st: 'tee', vx: 0, vy: 0, vz: 0, spin: 0 };
    this.uent = null;
    if (this.user === 1) this.uent = this.def.find((d) => d.pos === 'LB' && d.role !== 'rush') || this.def.find((d) => d.pos === 'S') || this.def[0];
    this.jogIn();
  }
  /** Players jog to their marks from where the last play left them (capped so line-ups stay quick). */
  jogIn() {
    const from = this.opt.from; if (!from) return;
    for (const e of this.ents) {
      const f = from.get(e.p.id) || { x: e.hx, y: e.hy + (e.hy > FIELD_W / 2 ? 9 : -9) }, dx = f.x - e.hx, dy = f.y - e.hy, d = Math.hypot(dx, dy) || 1, k = Math.min(1, 7 / d);
      e.x = e.px = e.hx + dx * k; e.y = e.py = e.hy + dy * k;
    }
  }
  eligInfo() { return this.elig.map((e) => ({ x: e.hx, y: e.hy, pos: e.pos, slot: e.slot })); }
  setDuty(n, d) { n.role = d.role; n.man = d.man; n.zone = d.zone; n.blitz = d.blitz; n.over = d.over; n.hx = d.x; n.hy = d.y; }
  emit(n, d) { this.ev.push({ n, ...d }); }

  // ------------------------------------------------------------ pre-snap
  get isSet() { return this.pt > .7 && this.ents.every((e) => e === this.motionMan || Math.hypot(e.x - e.hx, e.y - e.hy) < .8); }
  setRoute(slot, route) { const e = this.elig.find((q) => q.slot === slot); if (e) e.route = route; }
  motion(slot) {
    if (this.motionMan || this.moved || this.phase !== 'pre') return false;
    const e = this.elig.find((q) => q.slot === slot); if (!e || e.pos === 'OL') return false;
    this.motionMan = e; this.moved = true;
    const o = e.hy - this.by, wide = Math.abs(o);
    e.hy = clamp(this.by - Math.sign(o || 1) * clamp(wide, 7, 14), 2, FIELD_W - 2); e.hx = Math.min(e.hx, this.los - 1.4);
    // avoid stacking on a team-mate at the destination
    while (this.elig.some((q) => q !== e && Math.hypot(q.hx - e.hx, q.hy - e.hy) < 2)) e.hy += Math.sign(this.by - e.hy) * 1.2;
    const i = this.elig.indexOf(e), m = this.def.find((d) => d.man === i && d.role !== 'rush');
    if (m && m.pos !== 'DL') { m.follow = e; this.manTell = true; } else this.manTell = false;
    this.emit('motion'); return true;
  }
  /** Re-aligns the defence for an adjustment without swapping personnel. */
  redefend(call, dopt) {
    if (call.front !== this.call.front) return;
    this.call = call; this.dopt = { ...this.dopt, ...dopt };
    alignDefense(call, this.eligInfo(), this.los, this.by, this.dopt).forEach((d, i) => this.setDuty(this.def[i], d));
  }
  snap() {
    if (this.phase !== 'pre' || !this.isSet) return false;
    this.phase = 'live'; this.t = 0; this.motionMan = null; this.emit('snap');
    for (const e of this.ents) { e.hx = e.x; e.hy = e.y; e.do(''); }
    const gun = this.qb.x < this.los - 3; this.gun = gun;
    Object.assign(this.ball, { st: 'snap', t0: 0, T: gun ? .32 : .1 });
    for (const e of this.elig) { e.path = routePath(e.route, e.x, e.y, this.by, this.los); e.wp = 0; e.delay = (ROUTES[e.route] || {}).delay || 0; }
    const pl = this.play, holes = RUN_HOLES[pl.run];
    if (holes) this.hole = holes.map(([x, y]) => ({ x: this.los + x, y: clamp(this.by + y * this.side, 2, FIELD_W - 2) }));
    if (isRun(pl) || pl.type === 'rpo') { this.rc = this.off.find((e) => e.slot === pl.car) || this.off.find((e) => e.slot === 'RB') || this.qb; }
    if (pl.type === 'pa') this.fake = this.off.find((e) => e.slot === 'RB');
    this.runMode = isRun(pl) && pl.run !== 'draw' && pl.run !== 'qbdraw';
    Block.setup(this); Def.atSnap(this);
    return true;
  }

  // ------------------------------------------------------------ main step
  update(dt, ctl) {
    this.dt = dt; this.pt += dt;
    const b = this.ball; b.px = b.x; b.py = b.y; b.pz = b.z;
    if (this.phase === 'pre') this.updatePre(dt);
    else if (this.phase === 'live') { this.t += dt; this.live(dt, ctl); } else this.afterglow(dt);
    for (const e of this.ents) e.step(dt);
    if (this.phase === 'live') Block.updateEngaged(this, dt);
    this.separate();
    this.updateBall(dt);
    if (this.phase === 'live') this.rules();
  }
  updatePre() {
    for (const e of this.ents) {
      if (e.follow) { e.hy = clamp(e.follow.y + (e.follow.y < this.by ? .7 : -.7), 2, FIELD_W - 2); }
      const d = Math.hypot(e.hx - e.x, e.hy - e.y);
      e.goto(e.hx, e.hy, e === this.motionMan ? .75 : clamp(d / 6, .4, 1.1), .12);
      if (d < .3 && e.speed < 1) { e.face = e.side ? -1 : 1; if (e.act !== 'cele') e.act = 'set'; }
      else if (e.act === 'set') e.act = '';
    }
    if (this.user === 1 && this.uent && this.freeMove) { /* handled by controller */ }
  }
  live(dt, ctl) {
    const c = this.carrier, uo = this.user === 0 ? ctl : null, ud = this.user === 1 ? ctl : null;
    if (this.ball.st === 'loose') { this.scramble(); }
    else {
      const returning = c && c.side === 1;
      Block.think(this, dt);
      if (returning) {
        for (const e of this.off) if (e.ok) Def.pursue(this, e, c);
        for (const e of this.def) if (e !== c && e.ok && !e.eng) Block.lead(this, e, c);
        Run.think(this, c, dt, ud);
      } else {
        this.offence(dt, uo);
        for (const e of this.def) if (!e.eng) Def.think(this, e, dt);
      }
    }
    if (ud) this.userDefence(ud);
    this.tackles(ud);
  }
  offence(dt, uo) {
    const c = this.carrier, qb = this.qb, pl = this.play;
    const inAir = this.ball.st === 'air';
    for (const e of this.elig) {
      if (e === c || e.eng || !e.ok) continue;
      if (inAir) { Pass.receiverInAir(this, e); continue; }
      if (c && (c !== qb || (this.declared >= 0))) { if (!(this.runMode && e.blk)) { Block.lead(this, e, c); } continue; }
      if (e === this.rc || (this.fake === e && this.t < .85)) continue; // run code moves him
      if (e.route !== 'block') Pass.runRoute(this, e, dt);
    }
    if (this.ball.st === 'snap') return;
    if (isRun(pl) || pl.type === 'rpo') Run.backfield(this, dt, uo);
    if (this.carrier === qb && this.ball.st === 'held') {
      if (this.declared >= 0) Run.think(this, qb, dt, uo);
      else if (!isRun(pl)) Pass.quarterback(this, dt, uo);
    } else if (this.carrier && this.carrier !== qb) Run.think(this, this.carrier, dt, uo);
    else if (inAir) qb.stop();
  }
  declare() { if (this.declared < 0) this.declared = this.t; }

  give(e) { this.carrier = e; Object.assign(this.ball, { st: 'held' }); e.path = this.hole || []; e.wp = 0; this.st.rusher = e; if (this.declared < 0) { this.declare(); if (['draw', 'sweep', 'jet'].includes(this.play.run)) this.declared += .26; } Block.toRun(this); }
  hand(e) { this.emit('hand'); this.give(e); this.st.hand = 1; }
  pitch(from, to) {
    const T = clamp(dist(from, to) / 13, .16, .5), b = this.ball;
    Object.assign(b, { st: 'pitch', to, t0: this.t, T, sx: from.x, sy: from.y }); this.carrier = null; from.do('throw'); this.emit('pitch'); this.declare(); this.declared += .34; this.st.pitched = 1;
  }

  // ------------------------------------------------------------ tackling
  tackles(ud) {
    const c = this.carrier; if (!c || this.ball.st !== 'held') return;
    let near = 0; const foes = c.side ? this.off : this.def;
    for (const d of foes) if (d.ok && !d.eng && dist(d, c) < 1.7) near++;
    for (const d of foes) {
      if (d.diveT > 0 && !(ud && d === this.uent)) { d.diveT -= this.dt; if (d.diveT <= 0 && !d.down) d.stun = this.st.ret ? .25 : .6; }
      if (!d.ok || d.tcd > 0) continue;
      const r = dist(d, c), reach = d.diveT > 0 ? 1.75 : this.st.ret && !(ud && c.side) ? 1.55 : 1.02;
      if (r > reach) { // last-ditch dive when he is about to get away
        const open = this.st.ret || (c.x - this.los) * (c.side ? -1 : 1) > 4;
        if (open && r < 2.2 && !d.eng && d.diveT <= 0 && d.jcd <= 0 && !(ud && d === this.uent) && (d.x - c.x) * (c.side ? -1 : 1) < .6 && chance(this.dt * (this.st.ret ? 5 : 2.2))) { d.diveT = .3; d.jcd = 1.6; d.do('dive'); const v = d.speed || 1; d.vx *= 1 + 2.4 / v; d.vy *= 1 + 2.4 / v; }
        continue;
      }
      if (d.eng) { if (c.side === 0 && c === this.qb && this.declared < 0) continue; d.tcd = .45; if (!chance(.2 + (d.r.tkl - 70) * .004)) continue; }
      const user = ud && d === this.uent, front = Math.sign(c.vx || 1) * (d.x - c.x) > -.2;
      const evade = c.r.agi * .5 + c.r.str * .5;
      const qbSack = c === this.qb && c.x < this.los && this.declared < 0;
      let p = (qbSack ? .88 : .775) + (d.r.tkl - (qbSack ? c.r.mob : evade)) / 170 + (near > 1 ? .13 : 0) + c.broken * .07;
      if (c.jukeT > 0) p -= .3 + c.r.agi * .0032;
      if (c.stiffT > 0) p -= front ? .1 + c.r.str * .0034 : .1;
      if (c.sprint) p -= .03;
      if (user) p += .1; if (d.diveT > 0) p -= .06;
      if (this.st.ret) p += c.side && ud ? .1 : .17;
      p = clamp(p, .08, .985);
      if (chance(p)) { this.bring(c, d, user && ud.strip); return; }
      d.stun = .75; d.tcd = 1.1; d.do('stumble'); c.broken++; this.st.brk = (this.st.brk || 0) + 1;
      c.vx *= .62; c.vy *= .7; this.emit('break', { e: c });
    }
  }
  bring(c, d, strip) {
    const rel = Math.hypot(c.vx - d.vx, c.vy - d.vy), big = rel > 10.5 || (rel > 8 && chance(.25));
    this.st.tackler = d; this.emit(big ? 'bighit' : 'hit', { e: c, d });
    // facemask / horse collar
    if (chance(.0022 * this.penRate)) this.flag(c.side ? 'FACEMASK' : 'FACEMASK', d.side, 15, c.x, true);
    const qbSack = c === this.qb && c.x < this.los && this.declared < 0;
    let pf = .0065 * Math.exp((78 - c.r.sec) / 14) * (big ? 2.1 : 1) * (strip ? 2.6 : 1) * (qbSack ? 3.2 : 1) * (this.wx.type === 'rain' ? 1.35 : 1);
    if (c.sprint) pf *= 1.2;
    c.down = 1; c.do('fall'); d.down = 1; d.do('tackle');
    if (d.eng) Block.release(d);
    // forward progress
    const push = clamp(c.vx * .13 + (c.r.str - d.r.str) * .012, -.3, 1.4);
    if (chance(clamp(pf, 0, .2)) && !(this.opt.noFum)) {
      this.st.fum = c; this.st.ff = d; this.emit('fumble', { e: c });
      Object.assign(this.ball, { st: 'loose', x: c.x, y: c.y, z: .9, vx: c.vx * .4 + gauss(0, 2.4), vy: gauss(0, 2.6), vz: 2.2, last: c.side, t0: this.t }); this.carrier = null; return;
    }
    const dir = c.side ? -1 : 1, x = c.x + (qbSack ? 0 : push * (c.side ? 1 : 1)) + .35 * dir;
    c.vx *= .55; d.vx = c.vx; c.vy *= .5; d.vy = c.vy;
    if (qbSack) { this.st.sack = d; this.finish({ kind: 'sack', x: c.x, side: 0 }); return; }
    if (!c.side && x >= 110 && c.x > 109.2) { this.finish({ kind: this.kindOf(c), x: 110, side: 0, td: 1 }); return; }
    if (c.side && x <= 10 && c.x < 10.8) { this.finish({ kind: this.kindOf(c), x: 10, side: 1, td: 1 }); return; }
    this.finish({ kind: this.kindOf(c), x, side: c.side });
  }
  kindOf(c) { return this.st.kr ? 'return' : c.side ? 'return' : this.st.catcher ? 'pass' : 'run'; }
  giveUp(c) { // slide, dive, kneel: down by choice
    c.down = 1; c.do('dive'); const dir = c.side ? -1 : 1;
    const x = c.x + 1.1 * dir;
    if (!c.side && x >= 110) return this.finish({ kind: this.kindOf(c), x: 110, side: 0, td: 1 });
    if (c.side && x <= 10) return this.finish({ kind: this.kindOf(c), x: 10, side: 1, td: 1 });
    this.finish({ kind: this.kindOf(c), x, side: c.side });
  }

  // ------------------------------------------------------------ ball
  updateBall(dt) {
    const b = this.ball, c = this.carrier; b.spin += dt * 20;
    if (b.st === 'held' && c) { b.x = c.x + c.face * .25; b.y = c.y; b.z = c.down ? .3 : 1.1; } 
    else if (b.st === 'snap') {
      const k = clamp(this.t / b.T, 0, 1), q = this.qb; b.x = this.los + (q.x - this.los) * k; b.y = this.by + (q.y - this.by) * k; b.z = .3 + .9 * k;
      if (k >= 1) { b.st = 'held'; this.carrier = q; }
    } else if (b.st === 'pitch') {
      const k = clamp((this.t - b.t0) / b.T, 0, 1); b.x = b.sx + (b.to.x - b.sx) * k; b.y = b.sy + (b.to.y - b.sy) * k; b.z = 1.2 + Math.sin(k * 3.14) * .5;
      if (k >= 1 && this.phase === 'live') { if (b.to.down) this.loose(b.to); else this.give(b.to); }
    } else if (b.st === 'air') Pass.flight(this, dt);
    else if (b.st === 'loose' || b.st === 'dead') {
      b.vz -= G * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
      if (b.z < .12) { b.z = .12; b.vz = Math.abs(b.vz) > 1.5 ? -b.vz * .5 : 0; b.vx *= .8; b.vy *= .8; }
    }
  }
  loose(e) { Object.assign(this.ball, { st: 'loose', x: e.x, y: e.y, z: .8, vx: gauss(0, 2), vy: gauss(0, 2), vz: 1.5, last: e.side, t0: this.t }); this.st.fum = e; this.carrier = null; this.emit('fumble', { e }); }
  scramble() {
    const b = this.ball, t = this.t - b.t0;
    for (const e of this.ents) {
      if (!e.ok) continue; if (e.eng && dist(e, b) < 5) Block.release(e);
      const d = dist(e, b); if (d < 16) e.goto(b.x + b.vx * .2, b.y + b.vy * .2, 1, .1); else e.stop();
      if (t > .28 && d < .75 && b.z < 1.3 && chance(.22)) {
        this.carrier = e; b.st = 'held'; this.st.rec = e; this.declare(); this.emit('recover', { e });
        const crowd = this.ents.filter((q) => q !== e && q.side !== e.side && q.ok && dist(q, e) < 3).length;
        if (e.side === 1) this.st.ret = 1;
        if (crowd || e.side === 0 || chance(.35)) this.giveUp(e); else e.path = [];
        return;
      }
    }
    if (b.y < 0 || b.y > FIELD_W || t > 5) this.finish({ kind: 'fumble', x: clamp(b.x, 1, 119), side: b.last, oob: 1 });
  }

  // ------------------------------------------------------------ shared physics
  separate() {
    const E = this.ents, n = E.length, pre = this.phase === 'pre', walking = (e) => Math.abs(e.x - e.hx) + Math.abs(e.y - e.hy) > .6; // players walk past each other while lining up
    for (let i = 0; i < n; i++) {
      const a = E[i]; if (a.down || (pre && walking(a))) continue;
      for (let j = i + 1; j < n; j++) {
        const b = E[j]; if (b.down || a.eng === b || (pre && walking(b))) continue;
        const dx = b.x - a.x, dy = b.y - a.y; if (dx > .8 || dx < -.8 || dy > .8 || dy < -.8) continue;
        const d = Math.hypot(dx, dy) || .01, m = .8;
        if (d < m) {
          const big = (e) => (e === this.carrier ? .35 : e.pos === 'OL' || e.pos === 'DL' ? 1.6 : 1), wa = big(b) / (big(a) + big(b)), k = (m - d) * .35 / d;
          a.x -= dx * k * wa; a.y -= dy * k * wa; b.x += dx * k * (1 - wa); b.y += dy * k * (1 - wa);
        }
      }
    }
  }
  rules() {
    const c = this.carrier; if (!c) return;
    if (c.y < .25 || c.y > FIELD_W - .25) {
      this.st.oob = 1; const qbS = c === this.qb && c.x < this.los && this.declared < 0; this.emit('oob');
      this.finish({ kind: qbS ? 'sack' : this.kindOf(c), x: c.x, side: c.side, oob: 1 }); return;
    }
    if (c.side === 0 && c.x >= 110) this.finish({ kind: this.kindOf(c), x: 110, side: 0, td: 1 });
    else if (c.side === 1 && c.x <= 10) this.finish({ kind: 'return', x: 10, side: 1, td: 1 });
    else if (c === this.qb && c.x > this.los + .3 && this.declared < 0) { this.declare(); this.st.scram = 1; this.st.rusher = c; Block.toRun(this); }
    if (this.t > 25) this.finish({ kind: this.kindOf(c), x: c.x, side: c.side });
  }
  get penRate() { return this.opt.penRate ?? 1; }
  flag(n, side, yds, spot, auto) { if (this.flags.length || !this.penRate) return; this.flags.push({ n, side, yds, spot, auto }); this.emit('flag'); }
  finish(r) {
    if (this.phase === 'dead') return;
    this.phase = 'dead'; this.dead = 0; this.res = r; r.y = clamp(this.ball.y, 0, FIELD_W); r.t = this.t; r.st = this.st;
    if (r.x === undefined) r.x = this.los;
    if (!r.td && !r.tb) {
      if (r.side === 0 && r.x <= 10 && this.phase) r.safety = 1;
      // a returner downed in his own end zone after taking possession there
      if (r.side === 1 && r.x >= 110) r.tb = 1;
      if (r.kind === 'inc' || r.kind === 'spike') r.safety = 0;
    }
    if (r.td) this.emit('td', { e: this.carrier, side: r.side }); 
    this.emit('whistle');
  }
  afterglow(dt) {
    this.dead += dt; const r = this.res;
    for (const e of this.ents) {
      if (e.eng) Block.release(e);
      e.stun = 0; e.boost = 1;
      if (r.td && e.side === r.side && !e.down) {
        const c = this.carrier || this.qb;
        if (e === c || dist(e, c) < 12) { if (e !== c && dist(e, c) > 2.2 && this.dead < 2) e.goto(c.x, c.y, .7, 1.8); else { e.stop(); if (e.act !== 'cele') e.do('cele'); } } else e.stop();
      } else { e.wx *= .8; e.wy *= .8; if (Math.abs(e.wx) + Math.abs(e.wy) < .1) e.stop(); }
      if (e.down && this.dead > 1.1 && e !== this.st.hurt) { e.down = 0; e.do(''); }
    }
  }

  // ------------------------------------------------------------ user on defence
  userDefence(ctl) {
    if (ctl.swap) { ctl.swap = 0; this.swapDefender(); }
    const e = this.uent; if (!e || e === this.carrier || !e.ok) { if (e && e.down && this.carrier) this.swapDefender(); return; }
    e.boost = ctl.sprint && e.stam > 0 ? 1.09 : 1; if (ctl.sprint) e.stam = Math.max(0, e.stam - this.dt * .35);
    if (ctl.mx || ctl.my) {
      if (e.eng && rnd() < this.dt * .9) Block.release(e, true); // actively fighting off the block helps
      e.head(ctl.mx, ctl.my, 1);
    }
    if (ctl.dive) { ctl.dive = 0; if (!e.eng && e.jcd <= 0) { e.diveT = .32; e.jcd = 1.4; e.do('dive'); const s = e.speed || 1; e.vx *= 1 + 2.6 / s; e.vy *= 1 + 2.6 / s; this.emit('dive'); } }
    if (ctl.swat) { ctl.swat = 0; e.swatT = .6; if (this.ball.st === 'air') e.do('catch'); }
    if (e.diveT > 0) { e.diveT -= this.dt; if (e.diveT <= 0 && !e.down) { e.stun = .55; } }
    if (e.swatT > 0) e.swatT -= this.dt;
  }
  swapDefender() {
    if (this.phase === 'pre') { const c = this.def.filter((d) => d.pos !== 'DL'); this.uent = c[(c.indexOf(this.uent) + 1) % c.length]; return; }
    const tgt = this.ball.st === 'air' && this.throwInfo ? { x: this.throwInfo.tx, y: this.throwInfo.ty } : this.carrier || this.ball;
    let best = null, bd = 1e9;
    for (const d of this.def) if (d !== this.uent && d.ok && !d.eng) { const k = dist(d, tgt) + (d.x < tgt.x - 1 ? 4 : 0); if (k < bd) { bd = k; best = d; } }
    if (best) this.uent = best;
  }
  coverage() { return COVERS[this.call.cover]; }
  reassign() { assignCoverage(this.def, this.eligInfo(), this.los, this.by, this.coverage()); }
}
