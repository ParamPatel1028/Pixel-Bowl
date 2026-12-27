// Match controller: rules, clock, downs, penalties, scoring, stats and the play loop.
// Works with any mix of human and CPU sides, so full games can run headlessly.
import { clamp, rnd, chance, gauss, pick, range, ordinal } from '../core/util.js';
import { Sim, newCtl, FIELD_W } from '../football/sim.js';
import { KickSim, fgDist, fgRange } from '../football/kicks.js';
import { layout, isRun, PLAYS, SPECIAL, FORMATIONS, flipPlay } from '../football/playbook.js';
import { shell } from '../football/defense.js';
import { Coach } from '../ai/coach.js';
import { lineup, depthList } from '../franchise/team.js';
import { shortName } from '../franchise/players.js';

export const DIFF = [
  { n: 'ROOKIE', mod: -8, react: 1.4, iq: .5, note: 'FORGIVING DEFENSES' },
  { n: 'PRO', mod: -2.5, react: 1.12, iq: .9, note: 'A FAIR FIGHT' },
  { n: 'ALL-PRO', mod: 1.5, react: .95, iq: 1.15, note: 'SMART AND ADAPTIVE' },
  { n: 'LEGEND', mod: 3.5, react: .86, iq: 1.4, note: 'NO MISTAKES ALLOWED' },
];
const blank = () => ({ q: [0, 0, 0, 0, 0], plays: 0, pass: 0, rush: 0, fd: 0, d3: 0, d3c: 0, to: 0, pen: 0, penY: 0, top: 0, sacks: 0 });
export class Match {
  /** opt: {teams:[home,away], user:-1|0|1, defense:'play'|'sim', diff, qlen (sec), weather, playoff, penalties, injuries, mods:[..]} */
  constructor(opt) {
    this.opt = opt; this.teams = opt.teams; this.user = opt.user ?? -1; this.qlen = opt.qlen || 180; this.diff = DIFF[opt.diff ?? 1];
    this.weather = opt.weather || { type: 'clear', wind: 0 }; this.score = [0, 0]; this.quarter = 1; this.clock = this.qlen; this.timeouts = [3, 3];
    this.stats = [blank(), blank()]; this.pst = {}; this.log = []; this.ev = []; this.ctl = newCtl(); this.tempo = 'normal'; this.clockRun = false;
    this.coach = this.teams.map((t, i) => { const c = new Coach(t, i === this.user ? 1 : this.user < 0 ? 1 : this.diff.iq); c.idx = i; return c; });
    this.spots = new Map(); this.phase = 'start'; this.wait = .4; this.msg = ''; this.injured = []; this.drive = null; this.otPoss = [0, 0]; this.mods = opt.mods || [{ o: 0, d: 0 }, { o: 0, d: 0 }];
    for (const t of this.teams) for (const p of t.roster) p.en = 100;
    this.receiveFirst = chance(.5) ? 0 : 1; this.poss = 1 - this.receiveFirst; this.down = 1; this.toGo = 10; this.los = 45; this.by = FIELD_W / 2;
    this.next = { t: 'kick', kick: 'ko' };
  }
  emit(n, d) { this.ev.push({ n, ...d }); }
  say(text, sub = '', col) { this.msg = text; this.emit('banner', { text, sub, col }); }
  kickerOf(t, pos) { return lineup(this.teams[t], [pos])[0]; }
  runoffFor(k) { return 30 * k * this.qlen / 900 + (k < .5 ? 1 : 0); }
  get userOff() { return this.user >= 0 && this.poss === this.user; }
  get userDef() { return this.user >= 0 && this.poss !== this.user; }
  modFor(t, side) { return this.mods[t][side] + (this.user >= 0 && t !== this.user ? this.diff.mod : 0) + (t === 0 ? .7 : 0); }
  get fieldGoalDist() { return fgDist(this.los); }

  // ------------------------------------------------------------ frame update
  update(dt) {
    const s = this.sim; if (this.phase === 'final') { if (s) s.update(dt, this.ctl); return; }
    if (s && ['pre', 'live', 'post', 'pen', 'pat'].includes(this.phase)) { s.update(dt, this.ctl); this.drain(s); }
    if (this.phase === 'live') { this.tick(dt); if (s.phase === 'dead') this.playOver(); return; }
    if (this.phase === 'pre') return this.updatePre(dt);
    if (this.phase === 'kickset') { s.update(dt, this.ctl); this.drain(s); return this.updateKick(dt); }
    if (this.phase === 'play') { this.cpuCalls(); return; }
    if (this.wait > 0) { this.wait -= dt; if (this.wait > 0) return; }
    if (this.phase === 'start' || this.phase === 'post') this.advance();
    else if (this.phase === 'pen' && !this.askPen) this.advance();
    else if (this.phase === 'pat' && !this.userOff) this.choosePAT(this.cpuPAT());
    else if (this.phase === 'break') { this.phase = 'start'; this.wait = 0; }
  }
  drain(s) { if (s.ev.length) { for (const e of s.ev) { this.ev.push(e); } s.ev.length = 0; } }
  tick(dt) { if (this.twoPt || this.sim.kick === 'xp') return; if (this.sim.kick === 'ko' && !this.sim.carrier) return; this.clock = Math.max(0, this.clock - dt); this.stats[this.poss].top += dt; }
  advance() {
    const n = this.next; if (!n) return;
    if (this.clock <= 0 && !['pat', 'pen'].includes(n.t) && !this.twoPt) { if (this.endQuarter()) return; }
    const m = this.next; this.next = null;
    if (m.t === 'kick') this.setupKick(m.kick, m.free); else if (m.t === 'pat') { this.phase = 'pat'; this.wait = .5; this.emit('needPat'); } else if (m.t === 'play') { this.phase = 'play'; this.offCall = this.defCall = null; this.emit('needPlay'); }
  }
  endQuarter() {
    const q = this.quarter; this.clockRun = false;
    const lead = this.score[0] !== this.score[1];
    if (q >= 4 && lead) { this.finish(); return true; }
    if (q === 4) return this.startOT();
    if (q >= 5) { if (!this.opt.playoff && !lead) { this.finish(); return true; } this.quarter++; this.clock = this.qlen; this.say('STILL TIED', 'ANOTHER OVERTIME'); this.emit('quarter'); this.phase = 'break'; this.wait = 1.8; return true; }
    this.quarter++; this.clock = this.qlen; const half = q === 2;
    for (const t of this.teams) for (const p of t.roster) p.en = Math.min(100, p.en + (half ? 45 : 14));
    if (half) { this.timeouts = [3, 3]; this.poss = this.receiveFirst; this.by = FIELD_W / 2; this.down = 1; this.next = { t: 'kick', kick: 'ko' }; this.endDrive('HALF'); this.say('HALFTIME', `${this.teams[1].abbr} ${this.score[1]} - ${this.score[0]} ${this.teams[0].abbr}`); this.emit('half'); }
    else { this.say('END OF ' + ordinal(q) + ' QUARTER'); this.emit('quarter'); }
    this.phase = 'break'; this.wait = half ? 2.6 : 1.6; return true;
  }
  startOT() { this.quarter = 5; this.clock = this.qlen; this.timeouts = [2, 2]; this.otPoss = [0, 0]; this.poss = chance(.5) ? 0 : 1; this.next = { t: 'kick', kick: 'ko' }; this.endDrive('HALF'); this.say('OVERTIME', 'BOTH TEAMS GET THE BALL'); this.emit('quarter'); this.phase = 'break'; this.wait = 2.2; return true; }
  finish() { this.phase = 'final'; this.endDrive('END'); const w = this.score[0] === this.score[1] ? -1 : this.score[0] > this.score[1] ? 0 : 1; this.winner = w; this.say('FINAL', w < 0 ? 'TIE GAME' : this.teams[w].name + ' WIN'); this.emit('final', { w }); }

  // ------------------------------------------------------------ calling plays
  callOffense(play, o = {}) { // human or CPU
    if (this.phase !== 'play' || this.offCall) return; this.offCall = { play, ...o }; this.tempo = o.tempo || 'normal'; this.cpuCalls();
  }
  callKick(kick) { if (this.phase !== 'play') return; this.applyRunoff(); if (this.phase !== 'play') return; this.setupKick(kick); }
  callDefense(call, opt = {}) { if (this.phase !== 'play') return; this.defCall = { call, opt }; this.cpuCalls(); }
  cpuCalls() {
    const o = this.poss, d = 1 - o; if (this.phase !== 'play') return;
    if (!this.offCall && !this.userOff) {
      const c = this.cpuPick ||= this.coach[o].callOffense(this); this.tempo = c.tempo || 'normal';
      if (c.kick) { this.cpuPick = null; this.callKick(c.kick); return; }
      this.offCall = { play: c.play, tempo: c.tempo }; this.cpuPick = null; this.emit('cpuForm', { f: c.play.f });
    }
    if (!this.offCall) return;
    if (!this.defCall) { if (this.userDef && this.opt.defense !== 'sim') return; this.defCall = this.coach[d].callDefense(this, this.offCall.play.f); }
    this.applyRunoff(); if (this.phase === 'play') this.lineUp();
  }
  /** CPU suggestion shown to a human on either side. */
  suggest() { const c = this.coach[this.user]; return this.userOff ? c.callOffense(this) : c.callDefense(this, this.offCall ? this.offCall.play.f : 'ace'); }
  applyRunoff() {
    if (!this.clockRun || this.twoPt) return;
    for (const d of [0, 1]) if (d !== this.user && this.coach[d].wantsTimeout(this, d !== this.poss)) { this.timeout(d); return; }
    const k = this.tempo === 'hurry' ? .3 : this.tempo === 'chew' ? 1.5 : 1, r = Math.min(this.clock, this.runoffFor(k)); this.clock -= r; this.stats[this.poss].top += r;
    if (this.clock <= 0) { this.next = { t: 'play' }; this.offCall = this.defCall = null; this.phase = 'start'; this.wait = 0; }
  }
  timeout(t) { if (!this.timeouts[t] || !this.clockRun || !['play', 'pre'].includes(this.phase)) return false; this.timeouts[t]--; this.clockRun = false; this.emit('timeout', { t }); this.emit('banner', { text: 'TIMEOUT', sub: this.teams[t].name }); for (const tm of this.teams) for (const p of tm.roster) p.en = Math.min(100, p.en + 5); return true; }
  simOpts(extra) {
    const o = this.poss, d = 1 - o, uo = this.user === o, ud = this.user === d;
    return { los: this.los, ballY: this.by, user: uo ? 0 : ud && this.opt.defense !== 'sim' ? 1 : -1, weather: this.weather, toGo: this.twoPt ? 2 : this.toGo, modO: this.modFor(o, 'o'), modD: this.modFor(d, 'd'),
      reactD: (uo ? this.diff.react : 1) * (this.wiseNow ? .84 : 1), iq: uo ? 1 : this.user < 0 ? 1 : this.diff.iq, penRate: this.opt.penalties === false ? 0 : 1, from: this.spots, clutch: this.quarter >= 4 && Math.abs(this.score[0] - this.score[1]) <= 8,
      tend: { run: this.coach[d].runRate(), keep: this.coach[d].opp.keep / Math.max(1, this.coach[d].opp.opt) }, ...extra };
  }
  lineUp() {
    const { play } = this.offCall, { call, opt } = this.defCall, o = this.poss, d = 1 - o;
    this.wiseNow = this.coach[d].wise && this.coach[d].wise.includes(play.con) && this.userOff;
    const L = layout(play), ps = lineup(this.teams[o], L.map((e) => e.pos)); let used = null;
    this.sim = new Sim(this.simOpts({ play, call, dopt: opt, o: L.map((e, i) => ({ ...e, p: ps[i] })), dp: (l) => (used ||= lineup(this.teams[d], l)) }));
    this.dUnit = used; this.play = play; this.phase = 'pre'; this.pc = 0; this.playClock = 20; this.cpuSnap = this.userDef && this.opt.defense !== 'sim' ? (this.tempo === 'hurry' ? 1.4 : 2.6) + rnd() * 1.2 : this.tempo === 'hurry' ? .15 : .6 + rnd() * .5;
    if (this.tempo === 'chew' && this.clockRun) this.cpuSnap += this.user < 0 ? 1 : 3; this.audibled = false; this.motioned = false; this.sh = null; this.emit('lineup');
  }
  /** Presnap change of play from the same personnel; the defence keeps its call but realigns. */
  audible(play) {
    if (this.phase !== 'pre' || this.sim.kick) return false; const old = this.sim, from = new Map(old.ents.map((e) => [e.p.id, e])); this.offCall.play = play; const keep = this.playClock;
    const pre = this.spots; this.spots = from; this.lineUp(); this.spots = pre; this.playClock = keep; this.audibled = true; this.emit('audible', { play }); return true;
  }
  updatePre(dt) {
    const s = this.sim; if (this.clockRun && !this.twoPt) { this.clock = Math.max(0, this.clock - dt); this.stats[this.poss].top += dt; if (this.clock <= 0) { this.next = { t: 'play' }; this.phase = 'start'; this.wait = .3; this.emit('whistle'); return; } }
    if (s.isSet) this.pc += dt;
    if (this.userOff) {
      this.playClock -= dt; if (this.playClock <= 0) { this.presnapPenalty('DELAY OF GAME', 0, 5); }
      return;
    }
    if (!this.motioned && this.pc > .4 && !s.moved) { this.motioned = true; if (chance(.22) && !s.rcMotion && this.cpuSnap > 1.2) { const w = s.elig.filter((e) => e.pos === 'WR' && Math.abs(e.hy - s.by) < 14 && e !== s.rc); if (w.length) { s.motion(pick(w).slot); this.cpuSnap += 1; } }
      const q = s.qb.r.dec, box = s.def.filter((d) => d.x < s.los + 6 && Math.abs(d.y - s.by) < 8).length; // check out of a bad look
      if (this.userDef && isRun(s.play) && box >= 8 && this.toGo > 2 && chance(clamp((q - 62) * .014, 0, .5) * this.diff.iq)) { const alt = PLAYS.filter((p) => p.f === s.play.f && p.cat === 'SHORT'); if (alt.length && this.audible(pick(alt))) { this.cpuSnap = 1.6; this.motioned = true; this.say('AUDIBLE!', 'THE QB CHANGES THE PLAY'); } } }
    if (this.pc >= this.cpuSnap && s.isSet) this.snap();
  }
  presnapPenalty(n, side, y) {
    const t = side ? 1 - this.poss : this.poss; this.stats[t].pen++; this.stats[t].penY += y; if (!this.twoPt) { const d = side ? Math.min(y, (110 - this.los) / 2) : -Math.min(y, (this.los - 10) / 2); this.los += d; this.toGo -= d; if (this.toGo <= .1) this.firstDown(); }
    this.emit('flag'); this.emit('whistle'); this.say(n, `${this.teams[t].name} - ${y} YARDS`, 'flag'); this.saveSpots(); this.next = { t: 'play' }; this.clockRun = false; this.phase = 'post'; this.wait = 1.7; this.sim.phase = 'dead'; this.sim.res = { side: 0, x: this.los }; this.sim.dead = 0;
  }
  firstDown() { this.down = 1; this.toGo = Math.min(10, 110 - this.los); }
  snap() {
    const s = this.sim; if (!s || this.phase !== 'pre' || s.phase !== 'pre' || !s.isSet) return false; const pr = this.opt.penalties === false ? 0 : 1, away = this.poss === 1 ? 1.35 : 1;
    if (chance(.0085 * pr * away)) { this.presnapPenalty('FALSE START', 0, 5); return true; }
    if (!s.snap()) return false; if (chance(.008 * pr * (s.dopt.press ? 1.5 : 1))) s.flag('OFFSIDE', 1, 5, this.los, false); s.boxN = s.def.filter((d) => d.x < s.los + 6 && Math.abs(d.y - s.by) < 7).length; this.phase = 'live'; return true;
  }

  // ------------------------------------------------------------ kicks
  setupKick(kick, free) {
    const o = this.poss; if (kick === 'ko' || kick === 'onside') { this.los = free ? 30 : 45; this.by = FIELD_W / 2; if (this.coachOnside(o) && this.user !== o) kick = 'onside'; }
    if (kick === 'xp') { this.los = 95; this.by = FIELD_W / 2; }
    this.sim = new KickSim(this.simOpts({ kick, op: (l) => lineup(this.teams[o], l), dp: (l) => lineup(this.teams[1 - o], l) })); this.phase = 'kickset'; this.pc = 0; this.kickType = kick; this.freeKick = free; this.emit('kickset', { kick });
  }
  coachOnside(o) { const diff = this.score[o] - this.score[1 - o]; return this.quarter >= 4 && diff < 0 && diff >= -16 && this.clock < 25 + this.qlen * .22; }
  setOnside(on) { if (this.phase === 'kickset' && this.sim.isKO && this.userOff) { this.setupKick(on ? 'onside' : 'ko', this.freeKick); } }
  /** Human kick input from the meter. */
  kickIt(power, aim) { if (this.phase !== 'kickset' || !this.sim.isSet || this.sim.power !== null) return false; this.sim.setKick(power, aim, false); return this.fireKick(); }
  fireKick() { const s = this.sim; if (s.kick === 'onside') s.surprise = !this.coachOnside(this.poss); if (s.snap()) { this.phase = 'live'; return true; } return false; }
  updateKick(dt) {
    const s = this.sim; if (s.isSet) this.pc += dt; if (this.userOff && this.pc < 25) return; if (this.pc < (this.user < 0 ? .1 : 1)) return;
    const sk = s.kicker.r.kac, w = this.weather.wind || 0; let aim = gauss(0, .12), p = clamp(gauss(.97, .035), .8, 1.03);
    if (s.place) aim = -w * .0225 + gauss(0, .03); if (s.kick === 'punt') { const room = 110 - this.los; const full = 27 + s.kicker.r.kpw * .27; if (room < full + 8) p = clamp((room - 6) / (full * .92 + 1), .45, 1); aim = gauss(0, .35); }
    s.setKick(p, aim, true); this.fireKick();
  }

  // ------------------------------------------------------------ after the whistle
  saveSpots() { this.spots = new Map(this.sim.ents.map((e) => [e.p.id, { x: e.x, y: e.y }])); }
  playOver() {
    const s = this.sim, r = s.res; this.phase = 'post'; this.wait = r.td ? 2.6 : r.kind === 'inc' ? 1.1 : 1.35; this.saveSpots(); this.tire(s);
    const f = s.flags[0]; this.flagInfo = null;
    if (f && !s.kick) {
      const offended = f.side ? this.poss : 1 - this.poss, no = this.outcome(r), yes = this.penalized(f, r);
      this.flagInfo = { f, r, yes, no, offended }; const v = (o) => this.value(o, offended); const better = v(yes) > v(no); this.stats[1 - offended].penFlag = 1;
      if (offended === this.user) { this.phase = 'pen'; this.askPen = true; this.emit('needPen'); this.wait = 0; return; }
      this.phase = 'pen'; this.askPen = false; this.wait = 1.3; this.resolvePen(better); return;
    }
    this.commit(this.outcome(r), r);
  }
  choosePen(accept) { if (this.phase !== 'pen' || !this.askPen) return; this.askPen = false; this.resolvePen(accept); this.wait = 1.1; }
  resolvePen(accept) {
    const { f, r, yes, no, offended } = this.flagInfo, t = 1 - offended;
    if (accept) { this.stats[t].pen++; this.stats[t].penY += Math.round(yes.py || f.yds); this.commit(yes, null, true); this.say(f.n, `${this.teams[t].name} - ${Math.round(yes.py || f.yds)} YARDS`, 'flag'); }
    else { this.commit(no, r); this.emit('banner', { text: 'PENALTY DECLINED', sub: f.n, col: 'flag' }); }
  }
  value(o, t) { if (o.pts) return o.pts.t === t ? 60 : -60; const s = o.poss === t ? 1 : -1; let v = o.los * .6 + (o.down === 1 ? 22 : o.down === 2 ? 12 : o.down === 3 ? 2 : -14) - o.toGo * 1.1; if (o.poss !== this.poss) v = o.los * .6 + 20; return v * s; }
  /** Pure function: resulting state for a play. */
  outcome(r) {
    const o = this.poss, d = 1 - o; let x = r.x;
    if (r.kind === 'fg') return this.twoPt || this.sim.kick === 'xp' ? { xp: 1, good: r.good } : r.good ? { pts: { t: o, n: 3, k: 'FG' } } : { poss: d, los: clamp(Math.max(120 - (this.los - 7), 30), 11, 109), down: 1, toGo: 10, ev: 'miss' };
    if (this.twoPt) return { two: 1, good: r.td && r.side === 0, ret: r.td && r.side === 1 };
    if (r.td) return { pts: { t: r.side === 0 ? o : d, n: 6, k: 'TD' } };
    if (r.safety) return { pts: { t: d, n: 2, k: 'SAFETY' } };
    const isK = !!this.sim.kick;
    if (r.side === 1) { const nl = r.tb ? (this.sim.isKO ? 35 : 30) : clamp(120 - x, 10.5, 109); return { poss: d, los: nl, down: 1, toGo: Math.min(10, 110 - nl), ev: isK ? 'kick' : 'to', by: r.y }; }
    if (isK) { const nl = clamp(x, 11, 109); if (this.sim.kick === 'punt' && x < this.los + this.toGo) return { poss: d, los: 120 - nl, down: 1, toGo: 10, ev: 'downs', by: r.y }; return { poss: o, los: nl, down: 1, toGo: Math.min(10, 110 - nl), ev: 'keep', by: r.y }; }
    const g = x - this.los, tg = this.toGo - g;
    if (r.kind === 'inc') x = this.los;
    if (tg <= .05 && r.kind !== 'inc') return { poss: o, los: x, down: 1, toGo: Math.min(10, 110 - x), fd: 1, by: r.y };
    if (this.down >= 4) return { poss: d, los: clamp(120 - x, 10.5, 109), down: 1, toGo: Math.min(10, x - 10), ev: 'downs', by: r.kind === 'inc' ? this.by : r.y };
    return { poss: o, los: x, down: this.down + 1, toGo: r.kind === 'inc' ? this.toGo : tg, by: r.kind === 'inc' ? this.by : r.y };
  }
  penalized(f, r) {
    const o = this.poss; let L = this.los, tg = this.toGo, dn = this.down, py = f.yds;
    if (this.twoPt) return { redo: 1, los: f.side ? 109 : 98, py };
    if (f.side === 0) { py = Math.min(f.yds, (f.spot - 10) / 2); const nl = (f.n === 'INTENTIONAL GROUNDING' ? Math.min(L, f.spot + 0) : Math.min(L, f.spot)) - py; tg += L - nl; if (f.n === 'INTENTIONAL GROUNDING') { py = L - nl; dn++; if (dn > 4) return { poss: 1 - o, los: 120 - nl, down: 1, toGo: 10, ev: 'downs', py }; } return { poss: o, los: nl, down: dn, toGo: tg, py }; }
    if (f.n === 'PASS INTERFERENCE') { const nl = Math.min(109, f.spot); return { poss: o, los: nl, down: 1, toGo: Math.min(10, 110 - nl), py: nl - L, fd: 1 }; }
    const base = f.n !== 'OFFSIDE' && r.side === 0 && r.kind !== 'inc' && r.x > L ? r.x : L; py = Math.min(f.yds, (110 - base) / 2); const nl = base + py; tg -= nl - L;
    return f.auto || tg <= .05 ? { poss: o, los: nl, down: 1, toGo: Math.min(10, 110 - nl), fd: 1, py } : { poss: o, los: nl, down: dn, toGo: tg, py };
  }
  commit(o, r, pen) {
    const s = this.sim, t0 = this.poss; if (r) this.record(r, o); this.twoRetry = false;
    if (o.redo) { this.los = o.los; this.next = { t: 'play' }; return; }
    if (o.xp) { this.emit(o.good ? 'good' : 'nogood'); this.say(o.good ? 'EXTRA POINT GOOD' : r.blocked ? 'BLOCKED!' : 'NO GOOD'); if (o.good) this.points(t0, 1); return this.toKickoff(t0); }
    if (o.two) { this.twoPt = false; if (o.good) { this.points(t0, 2); this.say('TWO-POINT CONVERSION!', 'IT IS GOOD', 'td'); this.emit('good'); } else if (o.ret) { this.points(1 - t0, 2); this.say('DEFENSE RETURNS IT', '2 POINTS'); } else this.say('NO GOOD', 'TWO-POINT TRY FAILS'); return this.toKickoff(t0); }
    if (o.pts) {
      const { t, n, k } = o.pts; this.clockRun = false; this.points(t, n); this.endDrive(k, t); if (this.quarter >= 5) this.otPoss[t0]++;
      if (k === 'TD') { this.poss = t; this.say('TOUCHDOWN!', this.teams[t].name, 'td'); this.scoreLog(t, this.tdText(r, t));
        // walk-off scores skip the conversion
        if ((this.quarter >= 5 && this.otOver(t)) || (this.quarter === 4 && this.clock <= 0 && this.score[t] > this.score[1 - t] + 0)) { this.next = { t: 'play' }; this.clock = 0; if (this.quarter >= 5) { this.wait = 3; this.forceEnd = 1; } return; } this.next = { t: 'pat' }; return; }
      if (k === 'FG') { this.say('IT IS GOOD!', `${s.fg ? Math.round(s.fg.D) : ''} YARD FIELD GOAL`, 'td'); this.emit('good'); this.scoreLog(t, `${shortName(s.kicker.p)} ${Math.round(s.fg.D)} YD FG`); if (this.quarter >= 5 && this.otOver(t)) { this.clock = 0; return this.toKickoff(t); } return this.toKickoff(t); }
      this.say('SAFETY!', this.teams[t].name + ' +2', 'td'); this.emit('good'); this.scoreLog(t, 'SAFETY'); this.poss = 1 - t; if (this.quarter >= 5) this.clock = 0; this.next = { t: 'kick', kick: 'ko', free: 1 }; return;
    }
    const chg = o.poss !== t0; if (chg && this.quarter >= 5 && !(s.kick === 'ko' || s.kick === 'onside')) this.otPoss[t0]++;
    if (o.ev === 'downs' && !pen) this.say('TURNOVER ON DOWNS', this.teams[o.poss].name + ' BALL');
    if (o.ev === 'miss') { this.emit('nogood'); this.say(r.blocked ? 'BLOCKED!' : r.short ? 'NO GOOD - SHORT' : 'NO GOOD - WIDE ' + r.wide); }
    if (chg) this.endDrive(o.ev === 'to' ? (r && r.st.int ? 'INT' : 'FUM') : o.ev === 'downs' ? 'DOWNS' : o.ev === 'miss' ? 'MISS FG' : s.kick === 'punt' ? 'PUNT' : '');
    this.poss = o.poss; this.los = clamp(o.los, 10.3, 109.6); this.down = o.down; this.toGo = Math.max(.1, o.toGo); if (o.by !== undefined) this.by = clamp(o.by, 23.6, 29.7);
    if (chg || o.ev === 'kick' || o.ev === 'keep' || !this.drive) this.startDrive();
    if (o.fd) { this.stats[t0].fd++; this.emit('firstdown'); }
    // clock: stops for incompletions, out of bounds, changes of possession and flags
    this.clockRun = !chg && !pen && r && r.kind !== 'inc' && !r.oob && !s.kick; if (r && r.spike) this.clockRun = false;
    if (this.quarter >= 5 && chg && this.otPoss[0] && this.otPoss[1] && this.score[0] !== this.score[1]) { this.clock = 0; }
    this.next = { t: 'play' };
  }
  otOver(t) { // first possessions are guaranteed, then sudden death
    return this.otPoss[0] > 0 && this.otPoss[1] > 0 || (this.sim && this.sim.res && this.sim.res.side === 1); }
  toKickoff(t) { this.poss = t; this.twoPt = false; if (this.quarter >= 5 && this.score[0] !== this.score[1] && this.otPoss[0] && this.otPoss[1]) this.clock = 0; this.next = { t: 'kick', kick: 'ko' }; }
  points(t, n) { this.score[t] += n; this.stats[t].q[Math.min(4, this.quarter - 1)] += n; this.emit('score', { t, pts: n }); }
  scoreLog(t, text) { this.log.push({ q: this.quarter, c: this.clock, t, text, s: [...this.score] }); }
  tdText(r, t) { const s = r ? r.st : {}, y = r ? Math.abs(Math.round(r.x - this.los)) : 0; if (!r) return 'TOUCHDOWN'; if (r.side === 1) return `${shortName((s.int || this.sim.carrier || this.sim.ents[0]).p)} ${s.int ? 'INT' : s.kr === 'ko' ? 'KICK' : s.kr === 'punt' ? 'PUNT' : 'FUMBLE'} RETURN TD`; if (s.catcher) return `${shortName(s.catcher.p)} ${y} YD PASS FROM ${shortName(s.passer.p)}`; const c = this.sim.carrier || s.rusher; return c ? `${shortName(c.p)} ${y} YD RUN` : 'TOUCHDOWN'; }
  startDrive() { this.drive = { t: this.poss, los: this.los, n: 0, c: this.clock }; }
  endDrive(res, t) { if (this.drive) { this.drive.res = res; (this.drives ||= []).push(this.drive); } this.drive = null; }
  cpuPAT() { const d = this.score[this.poss] - this.score[1 - this.poss], late = this.quarter >= 4 || (this.quarter === 3 && this.clock < this.qlen * .3); return late && [-10, -5, -2, 1, 5, 12].includes(d) ? '2pt' : chance(.04) ? '2pt' : 'xp'; }
  choosePAT(k) { if (this.phase !== 'pat') return; if (k === '2pt') { this.twoPt = true; this.los = 108; this.by = FIELD_W / 2; this.down = 1; this.toGo = 2; this.next = null; this.phase = 'play'; this.offCall = this.defCall = null; this.clockRun = false; this.emit('needPlay'); } else this.setupKick('xp'); }

  // ------------------------------------------------------------ bookkeeping
  tire(s) {
    const on = new Set(), r = s.res;
    for (const e of s.ents) { on.add(e.p.id); const st = e.p.a.sta || 75, k = (1.5 - st / 100) * (e === s.carrier || e === s.st.catcher ? 2.6 : 1); e.p.en = Math.max(15, e.p.en - (1.1 + r.t * .42) * k * ({ OL: .5, QB: .5, K: .1, P: .1, DL: 1.25 }[e.pos] || 1)); }
    for (const t of this.teams) for (const p of t.roster) if (!on.has(p.id)) p.en = Math.min(100, p.en + 5);
    if (this.opt.injuries === false) return;
    for (const e of [s.st.fum || s.carrier, s.st.tackler]) {
      if (!e || !e.down || r.kneel) continue; const p = e.p, team = this.teams[(e.side === 0) === (this.poss === 0) ? 0 : 1], med = team.fac ? team.fac.medical : 1, k = (p.tr === 'glass' ? 2.2 : p.tr === 'iron' ? .35 : 1) * (1 + (100 - p.en) / 90) * (1 - med * .035) * (e.pos === 'QB' ? .7 : 1);
      if (chance(.0042 * k * (240 / (this.qlen + 60)))) { const [n, a, b] = pick([['ANKLE SPRAIN', 1, 3], ['HAMSTRING', 1, 4], ['SHOULDER', 2, 5], ['CONCUSSION', 1, 2], ['KNEE SPRAIN', 2, 7], ['BROKEN HAND', 3, 6], ['TORN LIGAMENT', 9, 18], ['BRUISED RIBS', 1, 2]]); p.inj = Math.max(1, Math.round(range(a, b) * (1 - med * .03))); p.injN = n; p.injNew = 1; s.st.hurt = e; this.injured.push({ p, team }); this.emit('injury', { p, team, inj: n }); }
    }
  }
  P(ent, side) { const p = ent.p; return (this.pst[p.id] ??= { t: side, n: p.n, pos: p.pos }); }
  record(r, o) {
    const s = this.sim, st = r.st, t = this.poss, d = 1 - t, T = this.stats[t], D = this.stats[d], add = (e, side, k, v = 1) => { const q = this.P(e, side); q[k] = (q[k] || 0) + v; };
    const off = (e) => (e.side === 0 ? t : d);
    if (s.kick) {
      if (s.place) { const x = s.kick === 'xp'; add(s.kicker, t, x ? 'xpa' : 'fga'); if (r.good) { add(s.kicker, t, x ? 'xpm' : 'fgm'); if (!x) { const q = this.P(s.kicker, t); q.fgl = Math.max(q.fgl || 0, Math.round(r.dist)); } } }
      if (s.kick === 'punt' && !s.blocked) { add(s.kicker, t, 'pn'); add(s.kicker, t, 'py', Math.round((r.tb ? 110 : st.retX || r.x) - this.los)); if (!r.tb && r.side === 1 && r.x > 90 && !st.ret) add(s.kicker, t, 'in20'); }
      if (st.ret && s.carrier && s.carrier.side === 1 && st.retX) { add(s.carrier, d, 'kr'); add(s.carrier, d, 'kry', Math.round(st.retX - r.x)); if (r.td) add(s.carrier, d, 'rtd'); this.lastPlay = `RETURN ${Math.round(st.retX - r.x)} YDS`; }
      if (st.tackler) add(st.tackler, off(st.tackler), 'tk'); if (st.fum && r.side !== st.fum.side) { const ft = off(st.fum); this.stats[ft].to++; this.emit('turnover', { t: 1 - ft }); add(st.fum, ft, 'fu'); if (st.rec) add(st.rec, off(st.rec), 'fr'); }
      if (this.drive && s.kick !== 'ko') this.drive.n++; return;
    }
    const play = s.play, g = Math.round((r.kind === 'inc' ? 0 : Math.min(110, r.x) - this.los)), lost = r.side === 1; if (this.drive) this.drive.n++;
    if (!this.twoPt) {
      T.plays++; if (this.down === 3) { T.d3++; if (o.fd || (o.pts && o.pts.t === t)) T.d3c++; }
      if (st.att) {
        add(st.passer, t, 'pa'); if (st.catcher) { const y = lost ? Math.round((st.fum ? st.fum.x : r.x) - this.los) : g; add(st.passer, t, 'pc'); add(st.passer, t, 'pyd', y); add(st.catcher, t, 'rc'); add(st.catcher, t, 'rcy', y); T.pass += y; const q = this.P(st.catcher, t); q.rcl = Math.max(q.rcl || 0, y); if (r.td && !lost) { add(st.passer, t, 'ptd'); add(st.catcher, t, 'rctd'); } }
        const tg = st.catcher || st.target || (s.throwInfo && s.throwInfo.target); if (tg && !st.away) add(tg, t, 'tg'); if (st.drop) add(st.drop, t, 'dr');
        if (st.int) { add(st.passer, t, 'pi'); add(st.int, d, 'int'); if (r.td && lost) add(st.int, d, 'dtd'); } if (st.pd) add(st.pd, d, 'pd');
      } else if (r.kind === 'sack' || (s.qb === st.fum && !isRun(play) && !st.scram)) { const by = st.sack || st.tackler; add(s.qb, t, 'sk'); const y = Math.min(0, g); T.pass += y; D.sacks++; if (by) add(by, d, 'sck'); }
      else if (st.rusher || st.scram) { const c = st.rusher || s.qb, y = lost ? Math.round((st.fum ? st.fum.x : r.x) - this.los) : g; add(c, t, 'ra'); add(c, t, 'ry', y); T.rush += y; const q = this.P(c, t); q.rl = Math.max(q.rl || 0, y); if (r.td && !lost) add(c, t, 'rtd'); if (st.brk) add(c, t, 'bt', st.brk); }
      if (st.fum) { const ft = off(st.fum); add(st.fum, ft, 'fu'); if (st.ff) add(st.ff, off(st.ff), 'ff'); if (st.rec && st.rec.side !== st.fum.side) add(st.rec, off(st.rec), 'fr'); }
      if (lost) { T.to++; this.emit('turnover', { t: d }); }
      this.coach[t].ran(play, g); this.coach[d].saw(play, r, this.los, this.down, this.toGo); this.coach[t].sawD(s.call);
    }
    if (st.tackler) add(st.tackler, off(st.tackler), 'tk');
    this.lastGain = g; const nm = (e) => shortName(e.p);
    this.lastPlay = r.kneel ? 'KNEEL DOWN' : st.int ? 'INTERCEPTED BY ' + nm(st.int) : st.fum ? (lost ? 'FUMBLE LOST' : 'FUMBLE RECOVERED') : r.kind === 'sack' ? `SACK ${g}` : r.kind === 'inc' ? (r.spike ? 'BALL SPIKED' : st.away ? 'THROWN AWAY' : st.drop ? 'DROPPED BY ' + nm(st.drop) : 'INCOMPLETE') : st.catcher ? `${nm(st.catcher)} CATCH ${g > 0 ? '+' : ''}${g}` : `${nm(st.rusher || s.qb)} RUN ${g > 0 ? '+' : ''}${g}`;
    if (!r.td && !r.safety && !this.twoPt) { if (st.int) this.say('INTERCEPTED!', nm(st.int), 'bad'); else if (st.fum && lost) this.say('FUMBLE!', this.teams[d].name + ' RECOVER', 'bad'); else if (r.kind === 'sack') this.say('SACKED!', st.sack ? nm(st.sack) : ''); else if (r.kind === 'inc') this.emit('small', { text: this.lastPlay }); else this.emit('small', { text: o.fd ? `FIRST DOWN  ${this.lastPlay}` : this.lastPlay, fd: o.fd }); }
  }
  /** What the offence can deduce about the defence before the snap. */
  readDefense() {
    const s = this.sim; if (!s || s.kick || s.phase !== 'pre') return null; s.def.ballY = s.by; const h = shell(s.def, s.los); s.def.ballY = undefined;
    if (!this.sh || this.sh.sim !== s || this.sh.call !== s.call) { // one read per look; sharper quarterbacks are right more often
      const c = s.call.cover, man = s.coverage().man, q = clamp(.5 + (s.qb.r.dec - 45) * .0085, .5, .95); const right = rnd() < q; this.sh = { sim: s, call: s.call, man: right ? man : man ? 0 : 1, conf: Math.round(q * 100), blitz: s.call.blitz !== 'none' && rnd() < q - .1 };
    }
    const man = s.manTell === undefined ? this.sh.man : s.manTell ? 1 : 0; return { hi: h.hi, box: h.box, man, conf: s.manTell === undefined ? this.sh.conf : 100, blitz: this.sh.blitz };
  }
  get downText() { return this.twoPt ? '2-PT TRY' : ordinal(this.down) + ' & ' + (this.los + this.toGo >= 109.9 ? 'GOAL' : Math.max(1, Math.round(this.toGo))); }
  get spotText() { const y = Math.round(this.los - 10); return y === 50 ? 'MIDFIELD' : y < 50 ? `OWN ${Math.max(1, y)}` : `OPP ${Math.max(1, 100 - y)}`; }
}
export { SPECIAL, fgDist, fgRange, flipPlay };
