// Offseason pipeline: review -> resign -> draft -> free agency -> camp -> new season.
import { chance, clamp, gauss, pick, range, irange, shuffle, by, weighted, rnd } from '../core/util.js';
import { ovr, ageUp, retires, genPlayer, POS_LIST, NEED, ROSTER_MAX, tradeValue } from './players.js';
import { teamOvr, syncDepth, autoDepth, payroll } from './team.js';
import { demand, sign, fillRoster, need, capRoom, genStaff, winPct, release } from './market.js';
import { say, newRec, makeSchedule, division, pct } from './league.js';

/** From season review into the re-sign period: ageing, retirement, careers, history. */
export function toResign(L) {
  const me = L.teams[L.me], season = { y: L.year, champ: L.teams[L.champ].abbr, me: `${me.rec.w}-${me.rec.l}${me.rec.t ? '-' + me.rec.t : ''}`, mvp: L.awards.MVP ? L.awards.MVP.n : '', title: L.champ === L.me ? 1 : 0, team: me.abbr }; L.hist.unshift(season); L.career.seasons++;
  const exp = L.press ? L.press * 6 : 0; L.own = clamp(L.own + (winPct(me) - .5) * 26 - (winPct(me) < .5 ? exp : -2), 0, 100); L.press = 0;
  L.last = {}; for (let d = 0; d < 8; d++) division(L, d).forEach((t, i) => { L.last[t.id] = i; });
  L.order = [...L.teams].sort((a, b) => pct(a.rec) - pct(b.rec) || a.rec.pf - a.rec.pa - (b.rec.pf - b.rec.pa)).map((t) => t.id).filter((id) => id !== L.champ && id !== L.runner).concat([L.runner, L.champ]);
  L.changes = []; L.retired = [];
  for (const t of L.teams) {
    const dev = (t.staff.tr.r - 60) * .04 + t.fac.training * .12;
    for (const p of [...t.roster]) {
      for (const k in p.st) p.car[k] = (p.car[k] || 0) + p.st[k]; p.rook = 0; const o = ovr(p), ch = ageUp(p, dev); p.lst = p.st; p.st = {}; p.inj = Math.max(0, p.inj - 20);
      if (retires(p)) { t.roster = t.roster.filter((q) => q !== p); if (t === me || o >= 85) L.retired.push({ n: p.n, pos: p.pos, t: t.id, o, age: p.age }); continue; }
      p.yrs--; if (t === me) L.changes.push({ id: p.id, n: p.n, pos: p.pos, o: ovr(p), ch });
    }
    t.dead = 0; t.staff.yr = 0; syncDepth(t);
  }
  L.changes.sort((a, b) => b.ch - a.ch); L.fa = L.fa.filter((p) => { ageUp(p); p.inj = 0; return !retires(p) && p.age < 35 && chance(.8); }); L.cap = Math.round(L.cap * 1.045); L.faRound = 0;
  // CPU teams settle their own expiring deals
  for (const t of L.teams) if (t !== me) for (const p of t.roster.filter((q) => q.yrs <= 0)) { const d = demand(L, p, t); if (ovr(p) >= 60 && chance(clamp(.45 + (ovr(p) - 70) * .02 + (need(t, p.pos) - 1) * .5, .2, .85)) && payroll(t) - p.sal + d.sal < L.cap * .93) { p.sal = d.sal; p.yrs = d.yrs; } else { t.roster = t.roster.filter((q) => q !== p); p.yrs = 0; if (ovr(p) > 54) L.fa.push(p); } }
  for (const t of L.teams) syncDepth(t);
  L.staffPool = ['oc', 'dc', 'tr', 'md', 'sc'].flatMap((r) => [0, 1, 2].map(() => genStaff(r))); for (const r of Object.keys(me.staff)) if (me.staff[r] && me.staff[r].yrs !== undefined) me.staff[r].yrs--;
  for (const t of L.teams) if (t !== me) for (const r of ['oc', 'dc', 'tr', 'md', 'sc']) if (chance(.25)) t.staff[r] = genStaff(r);
  L.phase = 'resign'; makeClass(L); if (L.own < 12 || (L.own < 24 && winPct(me) < .3)) fire(L);
}
function fire(L) { const c = L.teams.filter((t) => t.id !== L.me).sort((a, b) => teamOvr(a) - teamOvr(b)).slice(0, 8); shuffle(c); L.fired = c.slice(0, 3).map((t) => t.id); say(L, `${L.teams[L.me].name} HAVE FIRED YOU.`, 'bad'); }
export function takeJob(L, id) { fillRoster(L, L.teams[L.me]); L.me = id; L.own = 55; L.fired = null; L.train = { mode: 'normal', ids: [], focus: {} }; L.inbox = []; const t = L.teams[id]; t.funds = Math.max(t.funds, 12); say(L, `YOU TAKE OVER THE ${t.city} ${t.name}.`); }

// ---------------------------------------------------------------- draft
const CLASS = { QB: 12, RB: 18, WR: 30, TE: 14, OL: 34, DL: 32, LB: 24, CB: 24, S: 16, K: 3, P: 3 };
export function makeClass(L) {
  const cls = []; for (const pos in CLASS) for (let i = 0; i < CLASS[pos]; i++) { const top = Math.pow(rnd(), 2.1), p = genPlayer(pos, 52 + top * 24 + gauss(0, 2), irange(21, 23)); p.exp = 0; p.pot = clamp(Math.round(ovr(p) + 4 + rnd() * 8 + top * 6 + (chance(.06) ? 9 : 0)), ovr(p), 99); p.rook = 1; const e = 9; p.eo = gauss(0, 1); p.ep = gauss(0, 1); p.sc = 0; p.dv = (ovr(p) + p.pot * .75) * { QB: 1.08, K: .8, P: .78, RB: .97, S: .98, TE: .97 }[pos] || (ovr(p) + p.pot * .75); if (isNaN(p.dv)) p.dv = ovr(p) + p.pot * .75; cls.push(p); }
  const pub = cls.map((p) => [p, p.dv + gauss(0, 5)]).sort((a, b) => b[1] - a[1]); pub.forEach(([p], i) => { p.rk = i + 1; }); L.cls = pub.map((x) => x[0]);
  L.scoutPts = (L.scoutPts || 0) + 6 + L.teams[L.me].fac.scouting * 2; const order = []; for (let r = 1; r <= 5; r++) L.order.forEach((o, i) => { const owner = L.teams.find((t) => t.picks.some((k) => k.y === L.year + 1 && k.r === r && k.o === o)); order.push({ r, n: i + 1, t: owner ? owner.id : o, o }); }); L.dr = { order, cur: 0, log: [] };
}
/** Scouted estimate: the band narrows with scouting work and a better head scout. */
export function estimate(L, p) { const t = L.teams[L.me], e = Math.max(.6, (6.5 - (t.staff.sc.r - 60) * .05 - t.fac.scouting * .22) * [1, .5, .14][p.sc]), o = Math.round(ovr(p) + p.eo * e * .55), q = Math.round(p.pot + p.ep * e * .75), w = Math.round(e); return { lo: clamp(o - w, 25, 99), hi: clamp(o + w, 25, 99), pot: grade(q), pq: q }; }
export const grade = (v) => (v >= 92 ? 'A+' : v >= 88 ? 'A' : v >= 85 ? 'A-' : v >= 82 ? 'B+' : v >= 78 ? 'B' : v >= 75 ? 'B-' : v >= 71 ? 'C+' : v >= 67 ? 'C' : v >= 63 ? 'C-' : 'D');
export function scout(L, p) { const c = p.sc + 1; if (p.sc >= 2 || L.scoutPts < c) return false; L.scoutPts -= c; p.sc++; return true; }
const rookieSal = (k) => Math.round(clamp(9.5 * Math.pow(.972, k), .8, 9.5) * 10) / 10;
export function draftPick(L, p) {
  const d = L.dr, s = d.order[d.cur], t = L.teams[s.t]; L.cls = L.cls.filter((q) => q !== p); p.sal = rookieSal(d.cur); p.yrs = 4; p.mor = 78; p.dp = `${L.year + 1} R${s.r} #${s.n}`; for (const k of ['eo', 'ep', 'sc', 'dv', 'rk']) delete p[k]; t.roster.push(p); t.picks = t.picks.filter((k) => !(k.y === L.year + 1 && k.r === s.r && k.o === s.o)); d.log.unshift({ ...s, id: p.id, n: p.n, pos: p.pos }); d.cur++; syncDepth(t); return p;
}
export function cpuChoice(L, tid) { const t = L.teams[tid]; let best = null, bs = -1; for (const p of L.cls.slice(0, 26)) { const n = need(t, p.pos), v = (p.dv + gauss(0, 3)) * (.86 + n * .14) - (['K', 'P'].includes(p.pos) && t.roster.some((q) => q.pos === p.pos && ovr(q) > 66) ? 40 : 0); if (v > bs) { bs = v; best = p; } } return best; }
export const onClock = (L) => L.dr.order[L.dr.cur];
export function endDraft(L) { for (const p of L.cls) { p.yrs = 0; for (const k of ['eo', 'ep', 'sc', 'dv', 'rk']) delete p[k]; if (ovr(p) >= 54 || p.pot > 72) L.fa.push(p); } L.cls = []; L.phase = 'fa'; L.faRound = 1; for (const t of L.teams) { t.picks = t.picks.filter((k) => k.y > L.year + 1); for (let r = 1; r <= 5; r++) if (!L.teams.some((x) => x.picks.some((k) => k.y === L.year + 3 && k.r === r && k.o === t.id))) t.picks.push({ y: L.year + 3, r, o: t.id }); } }
export function toDraft(L) { const me = L.teams[L.me]; for (const p of me.roster.filter((q) => q.yrs <= 0)) { me.roster = me.roster.filter((q) => q !== p); p.yrs = 0; L.fa.push(p); } syncDepth(me); L.phase = 'draft'; }

// ---------------------------------------------------------------- free agency
export function faAdvance(L) {
  const sg = []; const pool = [...L.fa].sort((a, b) => ovr(b) - ovr(a)).slice(0, [0, 45, 60, 90][L.faRound]);
  for (const p of pool) { if (!chance([0, .75, .8, .9][L.faRound])) continue; const c = L.teams.filter((t) => t.id !== L.me && t.roster.length < ROSTER_MAX - 1).map((t) => ({ t, w: (need(t, p.pos) - .8) * (1 + t.rep * .01), d: demand(L, p, t) })).filter((x) => x.w > 0 && capRoom(L, x.t) > x.d.sal + 4); if (!c.length) continue; const x = weighted(c.map((q) => [q, q.w])); sign(L, x.t, p, x.d.sal, x.d.yrs); if (ovr(p) >= 74) sg.push(`${p.pos} ${p.n} (${ovr(p)}) TO ${x.t.abbr} - $${x.d.sal}M`); }
  sg.slice(0, 5).forEach((s) => say(L, 'SIGNED: ' + s)); L.faRound++; if (L.faRound > 3) toCamp(L);
}
export function toCamp(L) { for (const t of L.teams) if (t.id !== L.me) fillRoster(L, t); L.fa = L.fa.sort((a, b) => ovr(b) + b.pot * .3 - ovr(a) - a.pot * .3).filter((p, i) => i < 150 || ((p.pos === 'K' || p.pos === 'P') && i < 220)); L.phase = 'camp'; }
/** Problems that must be fixed before the season may start. */
export function rosterIssues(L) { const t = L.teams[L.me], l = []; if (t.roster.length > ROSTER_MAX) l.push(`CUT ${t.roster.length - ROSTER_MAX} PLAYERS (MAX ${ROSTER_MAX})`); if (payroll(t) > L.cap) l.push(`$${(payroll(t) - L.cap).toFixed(1)}M OVER THE SALARY CAP`); for (const pos of POS_LIST) { const m = { QB: 1, RB: 2, WR: 4, TE: 2, OL: 5, DL: 5, LB: 4, CB: 4, S: 2, K: 1, P: 1 }[pos], n = t.roster.filter((p) => p.pos === pos).length; if (n < m) l.push(`NEED ${m - n} MORE ${pos}`); } return l; }
export function newSeason(L) {
  L.year++; L.week = 0; L.phase = 'season'; L.po = null; L.dr = null; L.champ = undefined; L.lvl = []; L.inbox = []; for (const t of L.teams) { t.rec = newRec(); syncDepth(t); for (const p of t.roster) { p.st = {}; p.en = 100; } if (t.id !== L.me) t.funds = 20; }
  const me = L.teams[L.me]; for (const r of ['oc', 'dc', 'tr', 'md', 'sc']) { if (me.staff[r].yrs <= 0) me.staff[r] = genStaff(r, gauss(56, 5)); me.funds = Math.round((me.funds - me.staff[r].sal) * 10) / 10; }
  me.funds = Math.max(0, me.funds + 8); L.sched = makeSchedule(L); say(L, `THE ${L.year} SEASON BEGINS. PAYROLL $${payroll(me).toFixed(1)}M OF $${L.cap}M.`);
}
