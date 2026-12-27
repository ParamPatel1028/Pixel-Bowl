// Kick-offs, onside kicks, punts, field goals and extra points (with live returns).
import { Sim, G } from './sim.js';
import { Ent } from './entity.js';
import { FIELD_W } from './playbook.js';
import { clamp, dist, chance, gauss, range, rnd } from '../core/util.js';
import * as Block from './blocking.js';
import * as Def from './defenders.js';
import * as Run from './runner.js';

export const KTYPE = { ko: 'KICKOFF', onside: 'ONSIDE KICK', punt: 'PUNT', fg: 'FIELD GOAL', xp: 'EXTRA POINT' };
export const fgDist = (los) => Math.round(110 - los + 17);
export const fgRange = (k) => 38 + (k.a.kpw ?? 40) * .27;
const OUT = 'OL OL OL OL OL TE LB LB'.split(' ');

/** Runs to the spot where chaser and returner actually meet, breaking down for the last two yards. */
function intercept(e, c) {
  const dx = c.x - e.x, dy = c.y - e.y, d = Math.hypot(dx, dy), v = e.vmax * .97, a = c.vx * c.vx + c.vy * c.vy - v * v, b = 2 * (dx * c.vx + dy * c.vy), k = dx * dx + dy * dy; let t = Math.abs(a) < .01 ? (b < 0 ? -k / b : 3) : 3;
  const q = b * b - 4 * a * k; if (Math.abs(a) >= .01 && q >= 0) { const r = [(-b - Math.sqrt(q)) / (2 * a), (-b + Math.sqrt(q)) / (2 * a)].filter((x) => x > 0); if (r.length) t = Math.min(...r); } t = clamp(t, 0, 3);
  e.goto(c.x + c.vx * t, clamp(c.y + c.vy * t, .5, FIELD_W - .5), d < 2.5 && e.x < c.x ? .8 : 1, .02);
}
export class KickSim extends Sim {
  /** opt.kick: ko|onside|punt|fg|xp ; opt.op / opt.dp: player suppliers for each side */
  constructor(opt) {
    super({ ...opt, play: { type: 'kick', side: 1, r: {} }, call: { front: '43', cover: 'c3', blitz: 'none' } });
    const k = this.kick = opt.kick, L = this.los, by = this.by; let o, d;
    this.isKO = k === 'ko' || k === 'onside'; this.place = k === 'fg' || k === 'xp';
    if (this.isKO) {
      o = [['K', 'K', L - 7, by - 2]]; ['CB', 'WR', 'LB', 'S', 'LB', 'LB', 'S', 'LB', 'WR', 'CB'].forEach((p, i) => o.push(['T' + i, p, L - 1, 3.5 + i * 5.1 + (i > 4 ? .4 : 0)]));
      d = [['R', 'WR', k === 'onside' ? 96 : 107, by]];
      ['TE', 'LB', 'LB', 'TE', 'RB'].forEach((p, i) => d.push(['F' + i, p, L + (k === 'onside' ? 11 : 13), 7 + i * 9.8])); ['LB', 'S', 'S'].forEach((p, i) => d.push(['M' + i, p, L + (k === 'onside' ? 14 : 30), 12 + i * 14.6])); ['RB', 'CB'].forEach((p, i) => d.push(['B' + i, p, k === 'onside' ? 78 : 90, 19 + i * 15]));
    } else if (k === 'punt') {
      o = [['P', 'P', L - 14, by]]; OUT.forEach((p, i) => o.push(['L' + i, p, i < 7 ? L - .3 : L - 6, i < 7 ? by - 5.7 + i * 1.9 : by + 2])); o.push(['G1', 'CB', L - .5, 4.5], ['G2', 'WR', L - .5, FIELD_W - 4.5]);
      d = [['R', 'WR', Math.min(104, L + 43), by]]; ['DL', 'DL', 'DL', 'DL', 'LB', 'LB'].forEach((p, i) => d.push(['D' + i, p, L + 1, by - 6 + i * 2.4])); d.push(['J1', 'CB', L + 1.5, 5], ['J2', 'CB', L + 1.5, FIELD_W - 5], ['M1', 'LB', L + 8, by - 4], ['M2', 'S', L + 12, by + 5]);
    } else {
      o = [['K', 'K', L - 9.3, by - 1.6], ['H', 'QB', L - 7, by]]; for (let i = 0; i < 9; i++) o.push(['L' + i, i < 1 || i > 7 ? 'TE' : 'OL', L - .3 - (i < 1 || i > 7 ? .5 : 0), by - 7.2 + i * 1.8]);
      d = []; for (let i = 0; i < 8; i++) d.push(['D' + i, i < 6 && i > 0 ? 'DL' : 'LB', L + .9, by - 7 + i * 2]); d.push(['J1', 'CB', L + 1, by - 9.5], ['J2', 'CB', L + 1, by + 9.5], ['S', 'S', L + 9, by]);
    }
    const op = opt.op(o.map((e) => e[1])), dp = opt.dp(d.map((e) => e[1]));
    const mk = (l, ps, side, m) => l.map((e, i) => new Ent(ps[i], side, e[0], e[1], clamp(e[2], 1, 119), clamp(e[3], 1.5, FIELD_W - 1.5), m));
    this.off = mk(o, op, 0, opt.modO || 0); this.def = mk(d, dp, 1, opt.modD || 0); this.ents = [...this.off, ...this.def];
    this.kicker = this.off[0]; this.ret = this.def.find((e) => e.slot === 'R'); this.qb = {}; this.ol = []; this.elig = []; this.blockers = [];
    this.ball = { x: this.isKO ? L : L, y: by, z: .3, px: L, py: by, pz: .3, st: 'tee', vx: 0, vy: 0, vz: 0, spin: 0 };
    this.uent = this.user === 1 ? this.ret || null : null; this.st.kr = this.isKO ? 'ko' : k; this.power = null; this.runMode = true; this.side = 1;
    this.jogIn();
  }
  /** power 0..1.05, aim -1..1 (0 = straight). auto = CPU kick, which carries more natural error. */
  setKick(power, aim, auto) { this.power = power; this.aim = aim; this.auto = auto; }
  snap() {
    if (this.phase !== 'pre' || !this.isSet || this.power === null) return false;
    this.phase = 'live'; this.t = 0; this.emit('snap'); for (const e of this.ents) { e.hx = e.x; e.hy = e.y; e.do(''); }
    if (!this.isKO) { const to = this.place ? this.off[1] : this.kicker; Object.assign(this.ball, { st: 'ksnap', T: this.place ? .4 : .55, sx: this.los, sy: this.by, to }); }
    this.tk = this.isKO ? .85 : this.place ? 1.15 : 1.35; return true;
  }
  live(dt, ctl) {
    const t = this.t, b = this.ball, K = this.kicker, ud = this.user === 1 ? ctl : null;
    if (b.st === 'loose') { if (this.blocked) for (const e of this.ents) if (e.eng) Block.release(e); this.scramble(); if (this.res) this.res.blocked = this.blocked; return this.after(); }
    if (!this.kicked) {
      if (this.isKO) K.goto(b.x - .5, b.y, 1, .05); else if (this.place) { if (t > .55) K.goto(b.x - .6, b.y, 1, .05); this.off[1].do('kneel'); } else if (t > .7) K.goto(this.los - 11.8, this.by, .7);
      if (!this.isKO) this.line(t); if (t >= this.tk) this.doKick(); return;
    }
    if (this.carrier) {
      const c = this.carrier;
      if (c.side === 1) {
        for (const e of this.off) if (e.eng && chance(dt * 3.6)) { Block.release(e); e.free = 1.5; } // open-field blocks do not hold for long
        const men = this.off.filter((e) => e !== K && !e.down);
        const free = men.filter((e) => !e.eng && e.x < c.x - 3), deep = [...free].sort((p, q) => p.x - q.x).slice(0, 2); // two contain men stay between the returner and the goal line
        for (const e of this.off) {
          if (!e.ok || e.eng) continue; const d = dist(e, c);
          if (e === K && c.x > this.los - 8) e.goto(Math.max(this.los - 14, c.x - 20), c.y, .7);
          else if (deep.includes(e) && d > 6) e.goto(c.x - 9, c.y + c.vy * .5 + (e === deep[0] ? 0 : e.y < c.y ? -4 : 4), .95, .1);
          else if (free.includes(e)) Def.pursue(this, e, c);
          else intercept(e, c);
        }
        for (const e of this.def) if (e !== c && e.ok && !e.eng) Block.lead(this, e, c);
        Run.think(this, c, dt, ud);
      } else { for (const e of this.def) if (e.ok && !e.eng) Def.pursue(this, e, c); Run.think(this, c, dt, null); }
      this.tackles(ud); return;
    }
    if (this.place) { this.line(t); return; }
    // ball in the air: set up the return
    const I = this.info, left = I.T - (t - I.t0), R = this.ret;
    if (this.kick === 'punt' && !this.covering && t > this.tk + .4) { this.covering = 1; for (const e of this.off) if (e.eng && chance(.8)) Block.release(e); } // most of the line sheds and runs downfield
    for (const e of this.off) {
      if (e === K) { e.goto(this.los + 8, this.by, .5); continue; } if (e.eng) continue;
      if (this.kick === 'punt' && e.slot[0] === 'L' && t < this.tk + .35) { continue; }
      e.goto(I.x - (dist(e, I) < 9 ? 3 : 0), e.y + (I.y - e.y) * clamp((e.x - this.los) / (I.x - this.los + 1), 0, 1) * .9, .97, 1);
    }
    for (const e of this.def) {
      if (e === R || e.eng || !e.ok) continue;
      if (left > 1.2 && this.isKO) { const tx = clamp(e.hx + (I.x - e.hx) * .35, e.hx, 96); e.goto(tx, e.hy + (I.y - e.hy) * .25, .8, 1); } else Block.lead(this, e, { x: I.x, y: I.y, side: 1, vx: 0, vy: 0 });
    }
    if (this.kick === 'onside') return;
    if (!I.land) { if (ud && (ud.mx || ud.my) && left > .8) R.head(ud.mx, ud.my); else R.goto(I.x, I.y, 1, .1); if (ud && ud.fair) this.fair = 1; ud && (ud.fair = 0); }
    else R.goto(b.x, b.y, 1, .1);
    if (!ud && !this.fair && !this.isKO && left < .35 && left > .3) { const n = this.off.filter((e) => dist(e, R) < 18 && e.ok && !e.eng).length; if (n > 0 && chance(.3 + n * .15)) this.fair = 1; }
    if (this.fair && R.act !== 'cele') R.do('cele');
    const deep = I.x > 110.5;
    if (!I.land && left < .05) {
      if (I.oob) { I.land = 1; } else if (dist(R, I) < 1.7) {
        // let it go into the end zone, or bring it out?
        if (!this.isKO && I.x > 106 && !ud) { I.land = 1; } else if (deep && !ud && (I.x > 112 || chance(.7))) { this.finish({ kind: 'ko', tb: 1, x: 110, side: 1 }); }
        else if (chance(.018)) { this.loose(R); this.ball.last = 1; this.st.muff = 1; } else {
          this.carrier = R; b.st = 'held'; this.st.ret = 1; this.st.retX = R.x; this.declare(); R.do('catch'); this.emit('catch', { e: R });
          if (this.fair) this.finish({ kind: this.isKO ? 'ko' : 'punt', x: R.x, side: 1, fair: 1, tb: R.x >= 110 ? 1 : 0 });
        }
      } else I.land = 1;
    }
    if (I.land && b.st === 'kick' && dist(R, b) < 1 && b.z < 1.6 && (this.isKO || !this.off.some((e) => dist(e, b) < 4))) { this.carrier = R; b.st = 'held'; this.st.ret = 1; this.st.retX = R.x; this.declare(); }
    if (I.land && !this.isKO && b.st === 'kick') for (const e of this.off) if (dist(e, b) < 1.1 && b.z < 1.5) { e.do('kneel'); this.finish({ kind: 'punt', x: Math.min(109.9, b.x), side: 1, downed: 1 }); break; }
  }
  after() { if (this.place && this.phase !== 'dead' && this.t > 3) this.finish({ kind: 'fg', good: false, x: this.los, side: 0, blocked: 1 }); }
  line(t) {
    // interior lines grapple; the rush has only a slim chance to get home
    for (const e of this.def) { if (e.eng || e === this.ret || e.slot[0] === 'M' || e.slot === 'S') continue; if (e.slot[0] === 'J') { if (this.kick !== 'punt') e.goto(this.los - 5, this.by, .8); else { const g = this.off.find((q) => q.slot === (e.slot === 'J1' ? 'G1' : 'G2')); e.goto(g.x + 2, g.y, .95); } continue; } e.goto(this.los - 7, e.y, .55);
      for (const o of this.off) if (o.slot[0] === 'L' && !o.eng && !e.eng && dist(o, e) < 1.3) Block.engage(o, e); }
    if (this.kick === 'punt' && t > .5) for (const e of this.off) if (e.slot[0] === 'G') e.goto(this.los + 20, e.hy, 1);
  }
  doKick() {
    const K = this.kicker, b = this.ball, p = this.power, w = this.wx.wind || 0, r = K.r; this.kicked = 1; K.do('kick'); this.emit('kick', { pow: p });
    if (b.st === 'ksnap') { b.x = b.to.x; b.y = b.to.y; }
    const pb = this.isKO ? 0 : this.kick === 'xp' ? .012 : .018;
    if (chance(pb)) { this.blocked = 1; this.emit('block'); if (this.place) { Object.assign(b, { st: 'dead', vx: -4, vy: gauss(0, 4), vz: 5, z: 1.5 }); this.finish({ kind: 'fg', good: false, blocked: 1, x: this.los, side: 0 }); } else Object.assign(b, { st: 'loose', vx: gauss(-3, 3), vy: gauss(0, 4), vz: 4, z: 1.4, last: 0, t0: this.t }); return; }
    let tx, ty, T;
    if (this.place) {
      const D = 120 - b.x, mx = 38 + r.kpw * .27, sd = D * (this.auto ? .017 + (95 - r.kac) * .0014 : .005 + (95 - r.kac) * .00055), reach = mx * Math.min(p, 1.03) * (1 + (this.wx.type === 'snow' ? -.05 : 0));
      ty = this.by + (FIELD_W / 2 - this.by) + this.aim * D * .2 + gauss(0, sd) + w * D * .0045; tx = 120; T = .9 + D / 30;
      this.fg = { short: reach < D, D }; if (reach < D) { tx = b.x + reach; ty = b.y + (ty - b.y) * reach / D; T = .9 + reach / 30; }
      const zEnd = reach < D ? .1 : Math.min(10, 3.6 + (reach - D) * .35), g = G; Object.assign(b, { st: 'kick', vx: (tx - b.x) / T, vy: (ty - b.y) / T, vz: (zEnd + .5 * g * T * T) / T, z: .2 }); this.info = { x: tx, y: ty, T, t0: this.t }; return;
    }
    if (this.kick === 'onside') { const win = chance(this.surprise ? .3 : .13); T = 1.1; tx = this.los + 11.5 + range(0, 3); ty = clamp(this.by + (this.aim >= 0 ? 1 : -1) * range(8, 16), 4, FIELD_W - 4); this.onside = win; }
    else if (this.isKO) { const D = (44 + r.kpw * .36) * clamp(p, .3, 1.04) + gauss(0, 1.5) - (this.wx.type === 'snow' ? 4 : 0); T = 2.6 + D * .018; tx = b.x + D; ty = this.by + this.aim * 24 + gauss(0, (100 - r.kac) * .05) + w * .15; }
    else { const D = (27 + r.kpw * .27) * clamp(p, .3, 1.04) + gauss(0, 2.2); T = 2.75 + D * .036; tx = b.x + 12 + D * .92; ty = this.by + this.aim * 22 + gauss(0, (100 - r.kac) * .06) + w * .15; }
    this.info = { x: tx, y: ty, T, t0: this.t, oob: ty < 0 || ty > FIELD_W || tx > 120 }; Object.assign(b, { st: 'kick', vx: (tx - b.x) / T, vy: (ty - b.y) / T, vz: (.5 * G * T * T + .8) / T, z: .3 });
  }
  updateBall(dt) {
    const b = this.ball; if (b.st === 'ksnap') { const k = clamp(this.t / b.T, 0, 1); b.x = b.sx + (b.to.x - b.sx) * k; b.y = b.sy + (b.to.y - b.sy) * k; b.z = k >= 1 ? (this.place ? .3 : 1.2) : .8; return; }
    if (b.st !== 'kick') return super.updateBall(dt);
    b.spin += dt * 14; b.x += b.vx * dt; b.y += b.vy * dt; b.vz -= G * dt; b.z += b.vz * dt; if (b.z < .15) { b.z = .15; b.vz = Math.abs(b.vz) > 2 ? -b.vz * .42 : 0; b.vx *= .62; b.vy = b.vy * .7 + (this.info.land ? gauss(0, .6) : 0); if (this.info && !this.place) this.info.land = 1; }
    if (this.phase !== 'live') return; const I = this.info, el = this.t - I.t0;
    if (this.place) { if (el >= I.T) { const half = 3.08, good = !this.fg.short && Math.abs(b.y - FIELD_W / 2) < half; this.finish({ kind: 'fg', good, x: this.los, side: 0, dist: this.fg.D, short: this.fg.short, wide: !good && !this.fg.short ? (b.y < FIELD_W / 2 ? 'LEFT' : 'RIGHT') : null }); if (!good && Math.abs(Math.abs(b.y - FIELD_W / 2) - half) < .25) this.emit('doink'); } return; }
    if (this.kick === 'onside' && el >= I.T) {
      const list = this.onside ? this.off : this.def; let n = null, bd = 99; for (const e of list) { const d = dist(e, b); if (d < bd) { bd = d; n = e; } } n.x = b.x; n.y = b.y; this.carrier = n; b.st = 'held'; this.st.on = this.onside ? 1 : 0; this.emit('recover', { e: n }); n.down = 1; n.do('dive'); this.finish({ kind: 'onside', x: b.x, side: this.onside ? 0 : 1 }); return;
    }
    if (b.y < 0 || b.y > FIELD_W) return this.isKO ? this.finish({ kind: 'ko', x: 70, side: 1, oobk: 1 }) : this.finish({ kind: 'punt', x: Math.min(109.5, b.x), side: 1, oob: 1, tb: b.x >= 110 ? 1 : 0 });
    if (b.x > (this.isKO ? 119.5 : 110.2) && (this.isKO || I.land)) return this.finish({ kind: this.isKO ? 'ko' : 'punt', tb: 1, x: 110, side: 1 });
    if (I.land && this.isKO && b.x > 110 && b.z < .3) return this.finish({ kind: 'ko', tb: 1, x: 110, side: 1 });
    if (I.land && Math.abs(b.vx) < .5) return this.finish({ kind: this.isKO ? 'ko' : 'punt', x: Math.min(109, b.x), side: 1 });
  }
  rules() { if (this.carrier) super.rules(); if (this.t > 22 && this.phase === 'live') this.finish({ kind: this.kick, x: clamp(this.ball.x, 11, 109), side: 1 }); }
}
