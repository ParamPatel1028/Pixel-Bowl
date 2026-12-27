// Franchise state machine: schedule, weekly flow, standings, playoffs, awards.
import { chance, clamp, gauss, pick, range, irange, shuffle, by, rnd, sum, ordinal } from '../core/util.js';
import { TEAMS, CONFS, DIVS, TROPHY } from '../data/names.js';
import { ovr, addXp, genPlayer, POS_LIST, NEED, shortName, tradeValue, askSalary, getNextId, setNextId } from './players.js';
import { genRoster, autoDepth, syncDepth, teamOvr, payroll, depthList } from './team.js';
import { simGame, qbRating } from './simgame.js';
import { genStaff, mods, homeRevenue, cpuOffer, fillRoster, need, capRoom, doTrade, evalTrade } from './market.js';
import { rollEvent } from './events.js';

export const newRec = () => ({ w: 0, l: 0, t: 0, pf: 0, pa: 0, dw: 0, dl: 0, cw: 0, cl: 0, hw: 0, hl: 0, st: 0 });
export function newLeague({ me = 0, custom = null, season = 17, diff = 1, qlen = 180, name = 'COACH' }) {
  setNextId(1); const L = { v: 1, year: 2026, week: 0, phase: 'season', me, cap: 200, season, diff, qlen, coach: name, fa: [], news: [], hist: [], inbox: [], career: { w: 0, l: 0, t: 0, titles: 0, poff: 0, seasons: 0 }, own: 62, train: { mode: 'normal', ids: [], focus: {} }, faRound: 0 };
  const q = shuffle(TEAMS.map((_, i) => 68 + i * .32));
  L.teams = TEAMS.map((T, i) => ({ id: i, ...T, conf: i >> 4, div: i >> 2, roster: genRoster(q[i]), rec: newRec(), picks: [], staff: {}, fac: { stadium: irange(2, 5), training: irange(2, 4), medical: irange(1, 4), scouting: irange(1, 4), market: irange(1, 4) }, funds: 18, rep: clamp(Math.round(gauss(50 + (q[i] - 74) * 2, 7)), 25, 80), aggr: clamp(gauss(.5, .2), .05, .95), dead: 0 }));
  if (custom) Object.assign(L.teams[me], custom);
  for (const t of L.teams) { for (const r of ['oc', 'dc', 'tr', 'md', 'sc']) t.staff[r] = genStaff(r); normPay(L, t); autoDepth(t); for (const y of [L.year + 1, L.year + 2]) for (let r = 1; r <= 5; r++) t.picks.push({ y, r, o: t.id }); }
  for (let i = 0; i < 70; i++) { const p = genPlayer(pick(POS_LIST.filter((x) => x !== 'K' && x !== 'P' || chance(.3))), gauss(60, 5)); p.yrs = 0; L.fa.push(p); }
  L.sched = makeSchedule(L); say(L, `WELCOME TO THE ${L.teams[me].city} ${L.teams[me].name}. THE OWNER EXPECTS PROGRESS.`); return L;
}
function normPay(L, t) { const s = sum(t.roster, (p) => p.sal), want = L.cap * range(.8, .93), k = want / s; for (const p of t.roster) p.sal = Math.max(.8, Math.round(p.sal * k * range(.88, 1.12) * 10) / 10); }
export const say = (L, t, k) => { L.news.unshift({ w: L.week, y: L.year, t, k }); if (L.news.length > 60) L.news.length = 60; };

// ---------------------------------------------------------------- schedule
/** 17 perfectly balanced weeks: 6 division, 4+4 cross-division, 2 same-rank conference, 1 cross-conference. */
export function makeSchedule(L) {
  const weeks = [], D = (d) => [0, 1, 2, 3].map((i) => d * 4 + i), RR = [[[0, 1], [2, 3]], [[0, 2], [3, 1]], [[0, 3], [1, 2]]], yr = L.year, W = (f) => { const w = []; f(w); weeks.push(w); }, G = (h, a, f) => (f ? { h: a, a: h } : { h, a });
  const flip = {}; const add = (w, x, y) => { const d = (flip[x] || 0) - (flip[y] || 0), h = d < 0 || (d === 0 && chance(.5)); flip[h ? x : y] = (flip[h ? x : y] || 0) + 1; w.push(G(x, y, !h)); };
  for (let leg = 0; leg < (L.season >= 17 ? 2 : 1); leg++) for (const r of RR) W((w) => { for (let d = 0; d < 8; d++) for (const [a, b] of r) { const x = D(d)[a], y = D(d)[b]; w.push(leg ? { h: y, a: x } : { h: x, a: y }); } });
  const PAIR = [[1, 0, 3, 2], [2, 3, 0, 1], [3, 2, 1, 0]], k = yr % 3;
  const full = (map) => { for (let r = 0; r < 4; r++) W((w) => { const seen = new Set(); for (let d = 0; d < 8; d++) { const e = map(d); if (seen.has(d)) continue; seen.add(e); seen.add(d); for (let i = 0; i < 4; i++) add(w, D(d)[i], D(e)[(i + r) % 4]); } }); };
  const same = (o) => (d) => (d >> 2) * 4 + PAIR[o][d % 4]; full(same(k)); if (L.season >= 17) full((d) => ((d + 4) % 8 & 4) + ((d % 4 + (d < 4 ? yr % 4 : 4 - yr % 4)) % 4));
  const rank = (d) => { const l = D(d); return L.last ? l.sort((a, b) => L.last[a] - L.last[b]) : l; }; const ranked = (map) => W((w) => { const seen = new Set(); for (let d = 0; d < 8; d++) { const e = map(d); if (seen.has(d)) continue; seen.add(e); seen.add(d); const A = rank(d), B = rank(e); for (let i = 0; i < 4; i++) add(w, A[i], B[i]); } });
  ranked(same((k + 1) % 3)); ranked(same((k + 2) % 3)); if (L.season >= 17) ranked((d) => ((d + 4) % 8 & 4) + ((d % 4 + (d < 4 ? (yr + 1) % 4 : 4 - (yr + 1) % 4)) % 4));
  const last = weeks.splice(2, 1); shuffle(weeks); weeks.push(...last); return weeks; // finish on a rivalry week
}
export const myGame = (L) => (L.phase === 'season' ? L.sched[L.week] || [] : L.phase === 'playoffs' ? L.po.games : []).find((g) => (g.h === L.me || g.a === L.me) && !g.done);
export const totalWeeks = (L) => L.sched.length;

// ---------------------------------------------------------------- standings
export const pct = (r) => { const n = r.w + r.l + r.t; return n ? (r.w + r.t * .5) / n : 0; };
const cmp = (a, b) => pct(b.rec) - pct(a.rec) || (b.rec.dw - b.rec.dl) - (a.rec.dw - a.rec.dl) || (b.rec.cw - b.rec.cl) - (a.rec.cw - a.rec.cl) || (b.rec.pf - b.rec.pa) - (a.rec.pf - a.rec.pa) || a.id - b.id;
export const division = (L, d) => L.teams.filter((t) => t.div === d).sort(cmp);
/** Seven seeds per conference: four division winners then three wild cards. */
export function seeds(L, c) { const w = []; for (let d = 0; d < 4; d++) w.push(division(L, c * 4 + d)[0]); w.sort(cmp); const rest = L.teams.filter((t) => t.conf === c && !w.includes(t)).sort(cmp); return [...w, ...rest.slice(0, 3)]; }
export const recText = (r) => `${r.w}-${r.l}${r.t ? '-' + r.t : ''}`;

// ---------------------------------------------------------------- results
const SK = ['pa', 'pc', 'pyd', 'ptd', 'pi', 'sk', 'ra', 'ry', 'rtd', 'fu', 'rc', 'rcy', 'rctd', 'tg', 'tk', 'sck', 'int', 'pd', 'ff', 'fr', 'dtd', 'fga', 'fgm', 'xpa', 'xpm', 'pn', 'py', 'kr', 'kry'];
function addStats(t, pst, side) { for (const p of t.roster) { const s = pst[p.id]; if (!s || s.t !== side) continue; p.st.gp = (p.st.gp || 0) + 1; for (const k of SK) if (s[k]) p.st[k] = (p.st[k] || 0) + s[k]; } }
export function perf(s) { return (s.pyd || 0) * .06 + (s.ptd || 0) * 6 - (s.pi || 0) * 5 + ((s.ry || 0) + (s.rcy || 0)) * .13 + ((s.rtd || 0) + (s.rctd || 0)) * 7 + (s.tk || 0) * 1.6 + (s.sck || 0) * 7 + (s.int || 0) * 9 + (s.pd || 0) * 2.5 + (s.ff || 0) * 4 + (s.dtd || 0) * 8 + (s.fgm || 0) * 4 - (s.fu || 0) * 4; }
/** Applies a finished game to records, stats, XP, morale, reputation and money. */
export function applyResult(L, g, res) {
  g.hs = res.score[0]; g.as = res.score[1]; g.done = 1; g.ot = res.ot ? 1 : 0; const T = [L.teams[g.h], L.teams[g.a]], reg = L.phase === 'season', tie = g.hs === g.as;
  T.forEach((t, i) => {
    const o = T[1 - i], my = res.score[i], ot = res.score[1 - i], win = my > ot, r = t.rec;
    if (reg) { r[win ? 'w' : tie ? 't' : 'l']++; r.pf += my; r.pa += ot; if (!tie) { if (t.div === o.div) r[win ? 'dw' : 'dl']++; if (t.conf === o.conf) r[win ? 'cw' : 'cl']++; r.st = win ? Math.max(1, r.st + 1) : Math.min(-1, r.st - 1); } }
    addStats(t, res.pst, i); const tr = 1 + (t.staff.tr.r - 65) * .008 + t.fac.training * .03, me = t.id === L.me, mode = me ? { light: .7, normal: 1, hard: 1.5 }[L.train.mode] : 1, lead = t.roster.some((p) => p.tr === 'leader') ? 1 : 0;
    for (const pos of POS_LIST) depthList(t, pos).forEach((p, d) => {
      const s = res.pst[p.id], played = !!s && s.t === i; let xp = 7 + (played ? 9 + clamp(perf(s), 0, 34) * .8 : ['OL'].includes(pos) && d < 5 ? 14 : 0); if (p.age > 29) xp *= .55;
      if (me && L.train.ids.includes(p.id)) xp += 22 * mode; const f = me && L.train.focus[p.id], up = addXp(p, xp * tr * mode, f); if (up && me) L.lvl.push({ id: p.id, n: p.n, pos: p.pos, o: ovr(p) });
      let m = win ? 1.6 : tie ? 0 : -1.6; m += lead * .4; const st = { OL: 5, WR: 3, DL: 4, LB: 3, CB: 2, S: 2 }[pos] || 1; if (d >= st && ovr(p) >= 76 && !p.inj) m -= p.tr === 'diva' ? 3 : 1.4; else if (d < st) m += .4; p.mor = clamp(p.mor + m + (68 - p.mor) * .03, 5, 100);
      if (me && L.train.mode === 'hard' && !p.inj && chance(.004)) { p.inj = irange(1, 3); p.injN = 'PRACTICE STRAIN'; p.injNew = 1; }
    });
    t.rep = clamp(t.rep + (win ? 1.3 + t.fac.market * .08 : tie ? 0 : -1.4) + (reg ? 0 : win ? 2 : 0) + (52 - t.rep) * .012, 5, 100);
    if (i === 0) { const rv = homeRevenue(t) * (17 / L.season) * (reg ? 1 : 1.8); t.funds = Math.round((t.funds + rv) * 10) / 10; if (me) L.lastRev = rv; }
    if (me) { const exp = clamp((teamOvr(t) - teamOvr(o)) * .04 + .5 + (i ? -.05 : .05), .1, .9); L.own = clamp(L.own + ((win ? 1 : tie ? .5 : 0) - exp) * (reg ? 7 : 10) * 17 / Math.max(12, L.season), 0, 100); if (win) L.career.w++; else if (tie) L.career.t++; else L.career.l++; }
  });
}
export function injuries(L, t, k = 1) { for (const p of t.roster) if (!p.inj && chance(.0055 * k * (p.tr === 'glass' ? 2 : p.tr === 'iron' ? .3 : 1) * (1 - t.fac.medical * .035))) { p.inj = irange(1, chance(.15) ? 14 : 5); p.injN = pick(['ANKLE SPRAIN', 'HAMSTRING', 'KNEE SPRAIN', 'SHOULDER', 'CONCUSSION']); p.injNew = 1; } }
export function simOne(L, g) { const h = L.teams[g.h], a = L.teams[g.a], A = mods(h), B = mods(a), r = simGame(h, a, { playoff: L.phase === 'playoffs', qlen: L.qlen, mods: [(A.o + A.d) / 2, (B.o + B.d) / 2] }); applyResult(L, g, r); injuries(L, h); injuries(L, a); return r; }

/** Finishes the current week once the user's game (if any) is in the books. */
export function endWeek(L) {
  const games = L.phase === 'season' ? L.sched[L.week] : L.po.games; for (const g of games) if (!g.done) simOne(L, g); const me = L.teams[L.me];
  for (const t of L.teams) for (const p of t.roster) { if (p.injNew) { p.injNew = 0; if (t === me) say(L, `INJURY: ${p.pos} ${p.n} - ${p.injN} (${p.inj} WK)`, 'bad'); } else if (p.inj) { p.inj = Math.max(0, p.inj - 1 - (chance((t.staff.md.r - 60) * .006 + t.fac.medical * .02) ? 1 : 0)); if (!p.inj && t === me) say(L, `${p.pos} ${p.n} HAS RETURNED FROM INJURY`); } }
  for (const p of L.fa) if (p.inj) p.inj--;
  L.inbox = L.inbox.filter((m) => m.w === undefined || L.week - m.w < 2);
  if (L.phase === 'season') {
    for (const t of L.teams) if (t !== me && (t.roster.length < 41 || POS_LIST.some((p) => t.roster.filter((q) => q.pos === p && !q.inj).length < NEED[p] - 3))) fillRoster(L, t);
    if (chance(.4)) { const a = pick(L.teams.filter((t) => t !== me)), b = pick(L.teams.filter((t) => t !== me && t !== a)); cpuTrade(L, a, b); }
    L.week++; L.scoutPts = (L.scoutPts || 0) + 1 + Math.ceil(me.fac.scouting / 2); if (L.week < totalWeeks(L)) { if (L.week <= tradeDeadline(L) && chance(.3)) { const o = cpuOffer(L); if (o) L.inbox.push({ k: 'trade', ...o }); } if (chance(.45)) { const e = rollEvent(L); if (e) L.inbox.push(e); } } else startPlayoffs(L);
  } else advancePlayoffs(L);
}
export const tradeDeadline = (L) => Math.round(L.season * .7);
export const tradesOpen = (L) => L.phase !== 'playoffs' && L.phase !== 'review' && (L.phase !== 'season' || L.week <= tradeDeadline(L));
function cpuTrade(L, a, b) { const x = a.roster.filter((p) => tradeValue(p) > 6 && need(a, p.pos) < .95), y = b.roster.filter((p) => tradeValue(p) > 6 && need(b, p.pos) < .95); for (const p of x) for (const q of y) if (need(b, p.pos) > 1 && need(a, q.pos) > 1 && Math.abs(tradeValue(p) - tradeValue(q)) < 4) { const e = evalTrade(L, a, [p], [q], b); if (!e.why) { doTrade(L, a, b, [p], [q]); return; } } }

// ---------------------------------------------------------------- playoffs
export const ROUNDS = ['WILD CARD', 'DIVISIONAL', 'CONFERENCE FINAL', TROPHY];
function startPlayoffs(L) {
  L.phase = 'playoffs'; const S = [0, 1].map((c) => seeds(L, c).map((t) => t.id)); L.po = { round: 0, seeds: S, alive: S.map((s) => [...s]), games: [], log: [] }; for (const c of [0, 1]) for (const [a, b] of [[1, 6], [2, 5], [3, 4]]) L.po.games.push({ h: S[c][a], a: S[c][b], c });
  const i = S.flat().indexOf(L.me); if (i >= 0) { L.career.poff++; L.teams[L.me].rep = clamp(L.teams[L.me].rep + 4, 0, 100); L.own = clamp(L.own + 10, 0, 100); say(L, `PLAYOFF BERTH! SEED ${i % 7 + 1} IN THE ${CONFS[L.teams[L.me].conf]}`, 'good'); } else { say(L, 'YOUR SEASON ENDS WITHOUT A PLAYOFF BERTH.', 'bad'); L.own = clamp(L.own - 6, 0, 100); }
}
function advancePlayoffs(L) {
  const P = L.po; P.log.push(P.games); for (const g of P.games) { const lose = g.hs > g.as ? g.a : g.h; P.alive = P.alive.map((c) => c.filter((x) => x !== lose)); if (lose === L.me) say(L, `ELIMINATED IN THE ${ROUNDS[P.round]} ROUND.`, 'bad'); }
  P.round++; if (P.round === 4) { const g = P.games[0], w = g.hs > g.as ? g.h : g.a, l = g.hs > g.as ? g.a : g.h; L.champ = w; say(L, `${L.teams[w].city} ${L.teams[w].name} WIN THE ${TROPHY}!`, 'good'); if (w === L.me) { L.career.titles++; L.own = 100; L.teams[w].rep = clamp(L.teams[w].rep + 15, 0, 100); L.teams[w].funds += 15; } L.runner = l; L.phase = 'review'; L.awards = awards(L); return; }
  if (P.round === 3) { P.games = [{ h: P.alive[0][0], a: P.alive[1][0], c: 2, neutral: 1 }]; return; }
  P.games = []; for (const c of [0, 1]) { const s = P.alive[c].slice().sort((a, b) => P.seeds[c].indexOf(a) - P.seeds[c].indexOf(b)); while (s.length > 1) P.games.push({ h: s.shift(), a: s.pop(), c }); }
}
export const seedOf = (L, id) => { const i = L.po ? L.po.seeds.flat().indexOf(id) : -1; return i < 0 ? 0 : i % 7 + 1; };

// ---------------------------------------------------------------- leaders and awards
export const allPlayers = (L) => L.teams.flatMap((t) => t.roster.map((p) => ({ p, t })));
export function leaders(L, key, n = 10) { const f = key === 'rate' ? (p) => (p.st.pa >= 8 * (p.st.gp || 1) ? qbRating(p.st) : 0) : (p) => p.st[key] || 0; return allPlayers(L).map((o) => ({ ...o, v: f(o.p) })).filter((o) => o.v > 0).sort((a, b) => b.v - a.v).slice(0, n); }
export function awards(L) {
  const A = allPlayers(L), best = (f, k) => { const x = A.filter((o) => f(o.p)).map((o) => ({ o, v: perf(o.p.st) * (k === 'mvp' ? (o.p.pos === 'QB' ? 1.15 : 1) * (.6 + pct(o.t.rec) * .8) : 1) })).sort((a, b) => b.v - a.v)[0]; return x ? { n: x.o.p.n, pos: x.o.p.pos, t: x.o.t.id, id: x.o.p.id } : null; }, D = ['DL', 'LB', 'CB', 'S'];
  const a = { MVP: best((p) => !D.includes(p.pos), 'mvp'), 'OFFENSIVE PLAYER': best((p) => ['RB', 'WR', 'TE'].includes(p.pos)), 'DEFENSIVE PLAYER': best((p) => D.includes(p.pos)), 'ROOKIE OF THE YEAR': best((p) => p.rook) }; for (const k in a) if (a[k]) { const o = A.find((x) => x.p.id === a[k].id); o.p.aw = (o.p.aw || 0) + 1; o.p.mor = clamp(o.p.mor + 10, 0, 100); } return a;
}
