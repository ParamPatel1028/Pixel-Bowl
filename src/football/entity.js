// A player on the field: effective ratings, steering and per-play state.
import { attr } from '../franchise/players.js';
import { clamp } from '../core/util.js';

const KEYS = ['tha', 'thp', 'dec', 'mob', 'spd', 'acl', 'agi', 'str', 'sec', 'cat', 'rte', 'pbk', 'rbk', 'tkl', 'cov', 'rsh', 'kpw', 'kac'];
export class Ent {
  constructor(p, side, slot, pos, x, y, mod = 0) {
    this.p = p; this.side = side; this.slot = slot; this.pos = pos;
    this.x = this.px = this.hx = x; this.y = this.py = this.hy = y;
    this.vx = this.vy = 0; this.wx = this.wy = 0; this.sp = 1;
    this.face = side ? -1 : 1;
    this.eng = null; this.stun = 0; this.down = 0; this.tcd = 0; this.free = 0;
    this.act = ''; this.at = 0; // current action animation and its age
    this.boost = 1; this.path = []; this.wp = 0; this.anim = Math.random() * 4;
    this.jukeT = 0; this.stiffT = 0; this.jcd = 0; this.stam = 1; this.broken = 0; this.diveT = 0;
    this.ovx = 0; this.ovy = 0;
    this.rate(mod);
  }
  /** Bakes fatigue, morale, position mismatch, staff and difficulty into ratings. */
  rate(mod) {
    const p = this.p, en = p.en === undefined ? 100 : p.en;
    const adj = mod + (p.mor - 70) * .05 - (100 - en) * .11 - (p.pos !== this.pos && !(this.pos === 'S' && p.pos === 'CB') ? 7 : 0);
    const r = this.r = {};
    for (const k of KEYS) r[k] = clamp(attr(p, k) + adj, 20, 108);
    r.awr = clamp(attr(p, 'awr') + adj, 20, 108);
    const sp = attr(p, 'spd') + adj * .5;
    this.vmax = 5.4 + sp * .039;
    this.acc = 9 + r.acl * .09;
  }
  do(act) { this.act = act; this.at = 0; }
  goto(x, y, sp = 1, stop = .3) {
    const dx = x - this.x, dy = y - this.y, d = Math.hypot(dx, dy);
    if (d < stop) { this.wx = this.wy = 0; return d; }
    // ease in for the last yard so players do not jitter on their mark
    const k = Math.min(1, d / 1.1);
    this.wx = dx / d * k; this.wy = dy / d * k; this.sp = sp; return d;
  }
  head(dx, dy, sp = 1) {
    const d = Math.hypot(dx, dy) || 1; this.wx = dx / d; this.wy = dy / d; this.sp = sp;
  }
  stop() { this.wx = this.wy = 0; }
  step(dt) {
    this.px = this.x; this.py = this.y; this.at += dt;
    if (this.tcd > 0) this.tcd -= dt;
    if (this.free > 0) this.free -= dt;
    if (this.jcd > 0) this.jcd -= dt;
    if (this.jukeT > 0) this.jukeT -= dt;
    if (this.stiffT > 0) this.stiffT -= dt;
    let wx = this.wx, wy = this.wy, a = this.acc;
    if (this.down) { wx = wy = 0; a = 14; }
    else if (this.stun > 0) { this.stun -= dt; wx *= .1; wy *= .1; }
    if (!this.eng || this.down) {
      const v = this.vmax * this.sp * this.boost, dvx = wx * v - this.vx, dvy = wy * v - this.vy, d = Math.hypot(dvx, dvy);
      const brake = (this.vx * wx + this.vy * wy) < 0 || (!wx && !wy) ? 1.7 : 1, m = a * brake * dt;
      if (d <= m) { this.vx += dvx; this.vy += dvy; } else { this.vx += dvx / d * m; this.vy += dvy / d * m; }
    }
    this.x += this.vx * dt; this.y += this.vy * dt;
    const s = Math.hypot(this.vx, this.vy);
    this.anim += s * dt * 1.15;
    if (Math.abs(this.vx) > 1.2 && !this.eng) this.face = this.vx > 0 ? 1 : -1;
  }
  get speed() { return Math.hypot(this.vx, this.vy); }
  get ok() { return !this.down && this.stun <= 0; }
}
