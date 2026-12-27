// CPU play-caller. Each coach carries a memory of what has been called and what has
// worked, blends it with his scheme and the game situation, and picks accordingly.
import { PLAYS, SPECIAL, isRun, flipPlay, FORMATIONS, SLOT_POS } from '../football/playbook.js';
import { weighted, chance, clamp, gauss, rnd } from '../core/util.js';
import { fgDist, fgRange } from '../football/kicks.js';

export const SCHEMES = {
  balanced: { n: 'BALANCED', pass: .53, cat: { RUN: 1, OPTION: .3, SHORT: 1, MEDIUM: 1.1, DEEP: .7, 'P-ACTION': 1, SCREEN: .6 }, f: { ace: 1.4, spread: 1, trips: 1, iform: .8 } },
  power: { n: 'GROUND & POUND', pass: .42, cat: { RUN: 1, OPTION: .15, SHORT: .8, MEDIUM: 1, DEEP: .5, 'P-ACTION': 1.8, SCREEN: .4 }, f: { iform: 2.2, ace2: 1.8, ace: 1, spread: .4 } },
  west: { n: 'WEST COAST', pass: .58, cat: { RUN: 1, OPTION: .2, SHORT: 1.8, MEDIUM: 1.3, DEEP: .4, 'P-ACTION': .7, SCREEN: 1 }, f: { ace: 1.4, bunch: 1.6, trips: 1.2, iform: .7 } },
  spread: { n: 'SPREAD', pass: .6, cat: { RUN: 1, OPTION: .6, SHORT: 1.3, MEDIUM: 1.2, DEEP: .8, 'P-ACTION': .5, SCREEN: 1.3 }, f: { spread: 2, trips: 1.7, empty: 1.3, bunch: 1, iform: .2 } },
  vertical: { n: 'AIR RAID', pass: .62, cat: { RUN: 1, OPTION: .15, SHORT: .8, MEDIUM: 1.2, DEEP: 1.8, 'P-ACTION': 1.1, SCREEN: .7 }, f: { spread: 1.6, trips: 1.4, empty: 1.2, pistol: 1, iform: .4 } },
  option: { n: 'OPTION ATTACK', pass: .42, cat: { RUN: 1, OPTION: 2.2, SHORT: 1, MEDIUM: .8, DEEP: .7, 'P-ACTION': 1.3, SCREEN: 1 }, f: { pistol: 2.4, spread: 1.4, iform: 1, trips: 1 } },
};
export const DSCHEMES = {
  base: { n: 'BASE', blitz: .24, cover: { c1: 1, c2: 1.2, c3: 1.5, c4: .8, c2m: .5, c0: .05 }, odd: .25, press: .25 },
  zone: { n: 'ZONE SHELL', blitz: .16, cover: { c1: .4, c2: 1.6, c3: 1.6, c4: 1.4, c2m: .3, c0: .02 }, odd: .3, press: .1 },
  press: { n: 'PRESS MAN', blitz: .26, cover: { c1: 2.2, c2: .5, c3: .8, c4: .3, c2m: 1.4, c0: .15 }, odd: .35, press: .7 },
  blitz: { n: 'PRESSURE', blitz: .45, cover: { c1: 1.8, c2: .7, c3: 1.4, c4: .4, c2m: .4, c0: .4 }, odd: .6, press: .45 },
};
const bucket = (d, g) => (d >= 3 ? (g > 6 ? '3L' : g > 2 ? '3M' : '3S') : d === 2 ? (g > 7 ? '2L' : '2S') : '1');

export class Coach {
  constructor(team, iq = 1) {
    this.team = team; this.off = SCHEMES[team.off] || SCHEMES.balanced; this.dfn = DSCHEMES[team.def] || DSCHEMES.base; this.iq = iq;
    this.aggr = team.aggr ?? .5; this.con = {}; this.recent = [];
    this.opp = { n: 0, run: 0, f: {}, b: {}, con: [], deep: 0, passes: 0, keep: 0, opt: 0, side: 0 }; // opponent offence
    this.oppD = { n: 0, blitz: 0, man: 0, two: 0, box: 0, last: [] }; // opponent defence
  }
  // ---------------------------------------------------------------- memory
  saw(play, res, los, down, toGo) {
    const o = this.opp, run = isRun(play); o.n++; if (run) o.run++;
    const f = o.f[play.f] ??= [0, 0], b = o.b[bucket(down, toGo)] ??= [0, 0]; f[0]++; b[0]++; if (run) { f[1]++; b[1]++; } else { o.passes++; if (play.cat === 'DEEP') o.deep++; }
    const g = res.side === 0 ? res.x - los : 0; o.con.push({ c: play.con, g, id: play.id }); if (o.con.length > 12) o.con.shift();
    if (play.type === 'option') { o.opt++; if (res.st.keep) o.keep++; }
  }
  sawD(call) { const o = this.oppD; o.n++; if (call.blitz !== 'none') o.blitz++; if ('c0 c1 c2m'.includes(call.cover)) o.man++; if ('c2 c4 c2m'.includes(call.cover)) o.two++; if (call.front === 'bear') o.box++; o.last.push(call.blitz !== 'none'); if (o.last.length > 6) o.last.shift(); }
  ran(play, gain) { const c = this.con[play.con] ??= { n: 0, y: 0 }; c.n++; c.y += clamp(gain, -8, 25); this.recent.push(play.id); if (this.recent.length > 8) this.recent.shift(); }
  /** Opponent run tendency, 0..1, used for play-action bite. */
  runRate() { const o = this.opp; return (o.run + 4 * .45) / (o.n + 4); }

  // ---------------------------------------------------------------- offence
  situation(m) {
    const t = m.poss, diff = m.score[t] - m.score[1 - t], left = m.clock + (m.quarter < 4 ? (4 - m.quarter) * m.qlen : 0), late = 25 + m.qlen * .28, half = m.quarter === 2 && m.clock < late, end = m.quarter >= 4 && m.clock < late * 1.4;
    return { diff, left, late: end, half, hurry: (end && diff < 0) || (half && m.los > 30 && diff < 17), chew: m.quarter >= 4 && diff > 0 && m.clock < late * 2.2, needTD: diff < -3, poss8: Math.ceil(-diff / 8), rz: m.los >= 90, gl: m.los >= 106 };
  }
  fourth(m) {
    const s = this.situation(m), K = m.kickerOf(m.poss, 'K'), D = fgDist(m.los), r = fgRange(K), g = m.toGo, inR = D <= r - 3, acc = K.a.kac;
    if (m.quarter === 5 && s.diff < 0) { if (s.diff >= -3 && inR) return 'fg'; return 'go'; }
    if (s.late && s.diff < 0) { if (s.diff >= -3 && inR && (m.clock < 25 || g > 3)) return 'fg'; if (s.diff < -3 || !inR) return m.clock > 45 + m.qlen * .1 && g > 8 && m.los < 45 && m.timeouts[m.poss] > 1 ? 'punt' : 'go'; }
    if (s.late && s.diff >= -2 && s.diff <= 0 && inR) return 'fg';
    let go = 0; // desire to go for it
    if (g <= 1.2) go += .45; else if (g <= 3) go += .2; else if (g <= 5) go += .05;
    if (m.los > 50) go += .15; if (m.los > 60 && !inR) go += .25; if (m.los < 40) go -= .35; if (m.los < 25) go -= .5;
    go += (this.aggr - .5) * .5; if (s.diff < -10 && m.quarter >= 3) go += .25; if (s.diff > 10) go -= .15; if (m.gl4 || (s.gl && g <= 2)) go += .15;
    if (chance(clamp(go, 0, .95)) && g < 11) return 'go';
    if (inR && (D < 48 || acc > 72 || D < r - 6)) return 'fg'; return m.los > 68 && g < 8 ? 'go' : 'punt';
  }
  callOffense(m) {
    const s = this.situation(m);
    if (s.chew && m.quarter === 4 && s.diff > 0 && m.down < 4) { const plays = 4 - m.down, burn = m.runoffFor(1.6) + 1.2, tos = m.timeouts[1 - m.poss]; if (m.clock < Math.max(1, plays - tos) * burn) return { play: SPECIAL.kneel, tempo: 'chew' }; }
    if (m.quarter === 2 && m.clock < 6 && m.los < 45) return { play: SPECIAL.kneel, tempo: 'chew' };
    if (s.hurry && m.clockRun && m.clock < 14 && m.down < 3 && m.timeouts[m.poss] === 0) return { play: SPECIAL.spike, tempo: 'hurry' };
    // take the points before the half or at the gun
    if ((m.quarter === 2 || (m.quarter >= 4 && s.diff >= -3 && s.diff <= 0)) && m.clock < 7 && fgDist(m.los) <= fgRange(m.kickerOf(m.poss, 'K'))) return { kick: 'fg' };
    if (m.down === 4 && !m.twoPt) { const f = this.fourth(m); if (f !== 'go') return { kick: f }; }
    const g = m.twoPt ? 2 : m.toGo, d = m.down, o = this.oppD, br = (o.blitz + 1) / (o.n + 4), rb = o.last.filter(Boolean).length / Math.max(3, o.last.length), man = (o.man + 1.5) / (o.n + 4), two = (o.two + 2) / (o.n + 5);
    let pr = this.off.pass; // pass rate
    if (d === 1) pr -= .04; if (d === 2) pr += g > 7 ? .1 : g < 3 ? -.12 : 0; if (d >= 3) pr = g > 6 ? .9 : g > 2 ? .74 : .4;
    if (g <= 1) pr -= .18; if (s.gl) pr -= .08; if (s.hurry) pr = Math.max(pr, .86); else if (s.chew) pr -= .28; else if (m.quarter === 4 && s.diff <= -9) pr += .18;
    pr += (two - .4) * -.12 + (o.box / Math.max(1, o.n)) * .4;
    // lean toward what has actually worked today
    const cs = (k) => { const c = this.con[k]; return c ? clamp(1 + (c.y / c.n - 5) * .09 * Math.min(1, c.n / 3) * this.iq, .45, 1.9) : 1; };
    const list = [], pass = chance(clamp(pr, .06, .95)), hail = m.clock < 7 && (m.quarter === 2 || (m.quarter >= 4 && s.diff < 0)) && m.los < 70 && m.los > 35;
    for (const p of PLAYS) {
      if (hail) { if (p.con === 'hail') list.push([p, 1]); continue; } if (p.con === 'hail' || isRun(p) === pass) continue;
      const G = p.f === 'goal'; if (G && !(g <= 2 || s.gl)) continue;
      let w = (this.off.cat[p.cat] ?? 1) * (this.off.f[p.f] ?? .9) * cs(p.con); if (G) w = (s.gl ? 3 : 1.3) * cs(p.con);
      if (p.cat === 'DEEP') { if (m.los > 88) continue; w *= g > 12 || s.needTD && s.late ? 1.8 : d >= 3 && g > 7 ? 1.1 : .7; if (two > .5) w *= .6; if (rb > .4) w *= .8; }
      if (p.cat === 'SHORT') w *= g <= 5 ? 1.5 : d >= 3 && g > 9 ? .3 : 1; if (p.cat === 'MEDIUM') w *= g > 7 ? 1.4 : 1;
      if (p.cat === 'SCREEN') w *= .6 + rb * 2.4 * this.iq + (d >= 3 && g > 8 ? .3 : 0); if (p.cat === 'SHORT' && rb > .4) w *= 1 + this.iq * .6;
      if (p.cat === 'P-ACTION') w *= s.hurry || (d >= 3 && g > 5) ? .15 : .5 + this.runTally() * 1.2;
      if (['mesh', 'cross', 'slant', 'angle', 'whip'].includes(p.con)) w *= .7 + man * .8 * this.iq; if (['curl', 'flood', 'hitch', 'dig', 'stick'].includes(p.con)) w *= .7 + (1 - man) * .55 * this.iq;
      if (p.run === 'draw' || p.run === 'qbdraw') w *= .4 + rb * 1.6 + (d >= 2 && g > 7 ? .7 : 0); if (p.run === 'sneak') w *= g <= 1 ? 2 : .05; if (p.car === 'QB' || p.type === 'option') { const mob = m.kickerOf(m.poss, 'QB').a.mob ?? 50; w *= clamp((mob - 45) / 28, .08, 1.6); }
      if (s.gl && p.cat === 'MEDIUM') w *= .6; const rep = this.recent.filter((id) => id === p.id).length; w *= Math.pow(.35, rep);
      list.push([p, Math.max(.001, w)]);
    }
    let play = weighted(list); if (chance(.5)) play = flipPlay(play);
    return { play, tempo: s.hurry ? 'hurry' : s.chew ? 'chew' : 'normal' };
  }
  runTally() { let r = 0, n = 0; for (const k in this.con) { n += this.con[k].n; if (['iz', 'oz', 'power', 'counter', 'dive', 'toss', 'sweep', 'draw', 'read', 'speed'].includes(k)) r += this.con[k].n; } return n ? r / n : .45; }

  // ---------------------------------------------------------------- defence
  callDefense(m, form) {
    const o = this.opp, D = this.dfn, iq = this.iq, d = m.down, g = m.twoPt ? 2 : m.toGo, s = this.situation(m), wr = Object.keys(FORMATIONS[form].s).filter((k) => SLOT_POS[k] === 'WR').length;
    // estimate run probability from down/distance, formation and what this opponent has shown
    const prior = d >= 3 ? (g > 6 ? .1 : g > 2 ? .28 : .6) : d === 2 ? (g > 7 ? .35 : .55) : .5, fp = { iform: .15, goal: .25, ace2: .1, empty: -.3, spread: -.1, trips: -.08, bunch: -.05 }[form] ?? 0;
    const fb = o.f[form], bb = o.b[bucket(d, g)], bl = (p, r, w) => (r ? (p * w + r[1]) / (w + r[0]) : p);
    let pr = clamp(prior + fp, .05, .92); pr = (bl(pr, fb, 6 / iq) + bl(pr, bb, 6 / iq)) / 2; if (s.hurry) pr *= .4; if (s.chew) pr = Math.max(pr, .7);
    this.pRun = pr;
    let front = s.gl && wr <= 1 || (g <= 1 && pr > .6 && wr < 3) ? 'bear' : wr >= 4 ? (d >= 3 && g > 6 ? 'dime' : 'nickel') : wr === 3 ? (pr > .62 ? '43' : d >= 3 && g > 7 ? 'dime' : 'nickel') : chance(D.odd) ? '34' : '43';
    if (form === 'goal') front = 'bear';
    const deepT = o.passes ? o.deep / o.passes : .2, cv = { ...D.cover };
    if (pr > .6) { cv.c1 = (cv.c1 || 1) * 1.6; cv.c3 *= 1.5; cv.c2 *= .6; cv.c4 *= .5; } if (d >= 3 && g > 9) { cv.c4 *= 2; cv.c2 *= 1.4; cv.c0 = 0; } if (deepT > .3) { cv.c4 *= 1 + iq; cv.c2 *= 1 + iq * .5; cv.c0 *= .3; }
    if (s.rz) { cv.c4 *= .6; cv.c1 *= 1.3; cv.c0 = (cv.c0 || .05) + .1; } if (s.hurry && m.clock < 20) { cv.c4 *= 3; cv.c0 = 0; }
    // concepts that beat us recently change the shell
    const hurt = o.con.filter((c) => c.g > 9).slice(-4); for (const h of hurt) { if (['mesh', 'cross', 'slant', 'angle'].includes(h.c)) { cv.c1 *= 1 - .22 * iq; cv.c2m *= 1 - .2 * iq; cv.c3 *= 1 + .2 * iq; } if (['go', 'post', 'wheel'].includes(h.c)) { cv.c4 *= 1 + .5 * iq; cv.c1 *= 1 - .2 * iq; } if (['curl', 'hitch', 'flood', 'stick', 'out'].includes(h.c)) { cv.c1 *= 1 + .3 * iq; cv.c2m *= 1 + .3 * iq; } }
    let bz = D.blitz; if (d >= 3 && g > 5) bz += .1; if (s.hurry && m.clock < 25) bz *= .4; if (s.gl) bz += .08; const cover = weighted(Object.entries(cv).filter(([k]) => !(front === 'bear' && (k === 'c4' || k === 'c2' || k === 'c2m'))));
    const blitz = chance(bz) ? weighted([['mike', 4], ['cross', 1.2], ['corner', wr >= 3 ? 1.6 : .4], ['safety', 1.2], ['zone', front === 'dime' ? .2 : 1.2], ['all', .25]]) : 'none';
    // a play called over and over gets jumped
    const last = o.con.slice(-7), rep = {}; let rmax = 0; for (const c of last) { rep[c.c] = (rep[c.c] || 0) + 1; rmax = Math.max(rmax, rep[c.c]); } this.wise = Object.keys(rep).filter((k) => rep[k] >= 3);
    return { call: { front, cover, blitz: front === 'bear' && blitz === 'corner' ? 'mike' : blitz }, opt: { press: chance(D.press) && cover !== 'c4', disguise: chance(.12 * iq) && cover !== 'c4' && cover !== 'c2', shift: 0 } };
  }
  wantsTimeout(m, onDefense) {
    if (!m.clockRun || !m.timeouts[this.idx]) return false; const s = this.situation(m), diff = m.score[this.idx] - m.score[1 - this.idx];
    if (onDefense) return m.quarter >= 4 && diff < 0 && diff >= -16 && m.clock < 22 + m.qlen * .3; return s.hurry && m.clock < 16 && (m.los > 45 || m.quarter >= 4);
  }
}
