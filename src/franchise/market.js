// Contracts, free agency, trades, staff and facility economics.
import { chance, clamp, gauss, pick, range, irange, by, rnd, money } from '../core/util.js';
import { ovr, askSalary, tradeValue, genPlayer, NEED, STARTERS, MIN_POS, ROSTER_MAX, POS_LIST } from './players.js';
import { payroll, syncDepth, autoDepth, teamOvr } from './team.js';
import { FIRST, LAST } from '../data/names.js';

export const capRoom = (L, t) => L.cap - payroll(t);
export const winPct = (t) => { const r = t.rec, n = r.w + r.l + r.t; return n ? (r.w + r.t / 2) / n : .5; };
/** What a player asks for from a given team. */
export function demand(L, p, t) {
  const own = t.roster.includes(p); let k = 1 + (50 - t.rep) * .002 + (.5 - winPct(t)) * .15; if (own) k += (65 - p.mor) * .004;
  if (p.tr === 'money') k += .12; if (p.tr === 'loyal' && own) k -= .14; if (p.tr === 'diva') k += .06; if (L.phase === 'season' || L.phase === 'playoffs') k -= own ? 0 : .12; if (L.faRound >= 2 && !own) k -= .1 * (L.faRound - 1);
  const yrs = p.age <= 26 ? 3 : p.age <= 30 ? 4 : p.age <= 33 ? 2 : 1; return { sal: Math.max(.8, Math.round(askSalary(p) * L.cap / 200 * clamp(k, .65, 1.4) * 10) / 10), yrs };
}
/** Player response to an offer: accept | counter | insulted. */
export function negotiate(L, p, t, sal, yrs) {
  const d = demand(L, p, t); const s = sal / d.sal + (p.age >= 29 ? (yrs - d.yrs) * .025 : -Math.abs(yrs - d.yrs) * .03) + gauss(0, .015);
  if (s >= .985) return { r: 'accept' }; if (s < .72) { p.mor = clamp(p.mor - 6, 0, 100); return { r: 'insulted', d }; } return { r: 'counter', d };
}
export function sign(L, t, p, sal, yrs) {
  L.fa = L.fa.filter((q) => q.id !== p.id); if (!t.roster.includes(p)) t.roster.push(p); p.sal = sal; p.yrs = yrs; p.off = undefined; syncDepth(t);
}
export const cutCost = (p) => (p.yrs > 1 ? Math.round(p.sal * Math.min(.6, .2 * (p.yrs - 1)) * 10) / 10 : 0);
export function release(L, t, p) { t.dead = Math.round(((t.dead || 0) + cutCost(p)) * 10) / 10; t.roster = t.roster.filter((q) => q !== p); p.yrs = 0; p.mor = 60; if (ovr(p) >= 50) L.fa.push(p); syncDepth(t); }
export const canCut = (t, p) => t.roster.filter((q) => q.pos === p.pos).length > MIN_POS[p.pos];
export const count = (t, pos) => t.roster.filter((p) => p.pos === pos).length;
/** How badly a team wants help at a position (roughly 0.6 - 1.6). */
export function need(t, pos) { const l = t.roster.filter((p) => p.pos === pos).map(ovr).sort((a, b) => b - a), n = STARTERS[pos]; let s = 0; for (let i = 0; i < n; i++) s += l[i] || 40; return clamp(1 + (74 - s / n) * .035 + (l.length < NEED[pos] ? .15 : 0), .55, 1.7); }

// ---------------------------------------------------------------- draft picks and trades
export const pickName = (L, k) => `${k.y} RD ${k.r}${k.o !== undefined ? ' (' + L.teams[k.o].abbr + ')' : ''}`;
export function pickValue(L, k) { const s = teamOvr(L.teams[k.o]), early = clamp((78 - s) / 14, 0, 1), base = [0, 26, 12, 6, 3, 1.5][k.r]; return base * (1 + early * (k.r === 1 ? .9 : .35)) * (k.y > L.year ? .85 : 1); }
const worth = (L, x, t) => (x.r ? pickValue(L, x) : tradeValue(x) * (t ? clamp(.6 + need(t, x.pos) * .4, .8, 1.25) : 1));
/** get/give from the CPU's point of view. */
export function evalTrade(L, cpu, give, get, user) {
  const g = give.reduce((a, x) => a + worth(L, x), 0), v = get.map((x) => worth(L, x, cpu)).sort((a, b) => b - a); let r = 0; v.forEach((x, i) => { r += x * (i ? .85 : 1); }); // quantity never equals quality
  const cpuPay = payroll(cpu) + get.reduce((a, p) => a + (p.sal || 0), 0) - give.reduce((a, p) => a + (p.sal || 0), 0), myPay = payroll(user) + give.reduce((a, p) => a + (p.sal || 0), 0) - get.reduce((a, p) => a + (p.sal || 0), 0);
  const size = (t, i, o) => t.roster.length + i.filter((p) => !p.r).length - o.filter((p) => !p.r).length; let why = '';
  const short = (t, i, o) => POS_LIST.find((pos) => count(t, pos) + i.filter((p) => p.pos === pos).length - o.filter((p) => p.pos === pos).length < MIN_POS[pos]);
  if (!give.length && !get.length) why = 'ADD PLAYERS OR PICKS'; else if (myPay > L.cap) why = 'YOU ARE OVER THE CAP'; else if (cpuPay > L.cap + 8) why = 'THEY CANNOT FIT THE SALARY'; else if (size(user, give, get) > ROSTER_MAX) why = 'YOUR ROSTER IS FULL'; else if (size(cpu, get, give) > ROSTER_MAX + 2) why = 'THEIR ROSTER IS FULL'; else if (short(user, give, get)) why = 'YOU NEED A ' + short(user, give, get); else if (short(cpu, get, give)) why = 'THEY NEED A ' + short(cpu, get, give);
  const ratio = r / Math.max(.5, g); return { ratio, ok: !why && ratio >= 1.04, why, g, r };
}
export function doTrade(L, a, b, fromA, fromB) {
  const move = (x, s, d) => { if (x.r) { s.picks = s.picks.filter((k) => k !== x); d.picks.push(x); } else { s.roster = s.roster.filter((p) => p !== x); d.roster.push(x); x.mor = clamp(x.mor - 4, 0, 100); } };
  fromA.forEach((x) => move(x, a, b)); fromB.forEach((x) => move(x, b, a)); syncDepth(a); syncDepth(b);
  const nm = (l) => l.map((x) => (x.r ? pickName(L, x) : `${x.pos} ${x.n}`)).join(', ') || 'NOTHING'; L.news.unshift({ w: L.week, t: `TRADE: ${a.abbr} SEND ${nm(fromA)} TO ${b.abbr} FOR ${nm(fromB)}` });
}
/** A CPU team approaches the user with a sensible proposal. */
export function cpuOffer(L) {
  const me = L.teams[L.me], cands = L.teams.filter((t) => t !== me); for (let n = 0; n < 25; n++) {
    const t = pick(cands), want = pick(me.roster.filter((p) => tradeValue(p) > 5 && !p.inj)); if (!want || need(t, want.pos) < 1.02) continue; const v = tradeValue(want), pool = [...t.roster.filter((p) => tradeValue(p) > v * .25 && p.pos !== want.pos && need(me, p.pos) > .95), ...t.picks.filter((k) => k.r <= 3)];
    const give = []; let s = 0; for (const x of pool.sort(() => rnd() - .5)) { const w = worth(L, x); if (s + w <= v * 1.12) { give.push(x); s += w; } if (s > v * .88 || give.length >= 3) break; }
    if (s > v * .82) { const e = evalTrade(L, t, give, [want], me); if (e.why || e.ratio < .9) continue; return { t: L.teams.indexOf(t), give: give.map(ref), get: [ref(want)], w: L.week }; }
  } return null;
}
const ref = (x) => (x.r ? { pk: [x.y, x.r, x.o] } : { id: x.id });
export const deref = (t, r) => (r.pk ? t.picks.find((k) => k.y === r.pk[0] && k.r === r.pk[1] && k.o === r.pk[2]) : t.roster.find((p) => p.id === r.id));

// ---------------------------------------------------------------- CPU roster upkeep
export function fillRoster(L, t, limitCap = true) {
  const missing = () => POS_LIST.reduce((n, pos) => n + Math.max(0, MIN_POS[pos] - count(t, pos)), 0);
  while (t.roster.length + missing() > ROSTER_MAX) { const c = t.roster.filter((p) => count(t, p.pos) > MIN_POS[p.pos]).sort((a, b) => ovr(a) + a.pot * .3 - ovr(b) - b.pot * .3)[0]; if (!c) break; release(L, t, c); }
  for (const [pos, want] of [...POS_LIST.map((x) => [x, MIN_POS[x]]), ...POS_LIST.map((x) => [x, NEED[x]])]) {
    while (count(t, pos) < want && t.roster.length < ROSTER_MAX) {
      const room = capRoom(L, t), c = L.fa.filter((p) => p.pos === pos && !(p.inj > 6)).sort((a, b) => ovr(b) - ovr(a)).find((p) => !limitCap || demand(L, p, t).sal <= Math.max(1.4, room * .5));
      if (c) sign(L, t, c, Math.min(demand(L, c, t).sal, Math.max(.8, room)), c.age < 29 ? irange(1, 3) : 1); else { const p = genPlayer(pos, gauss(56, 3), irange(22, 28)); p.sal = .8; p.yrs = 1; t.roster.push(p); }
    }
  }
  while (t.roster.length > ROSTER_MAX || (payroll(t) > L.cap && t.roster.length > 40)) {
    const over = payroll(t) > L.cap, c = t.roster.filter((p) => count(t, p.pos) > Math.min(NEED[p.pos], MIN_POS[p.pos] + 1)).sort((a, b) => (over ? (tradeValue(a) + 1) / (a.sal - cutCost(a) + .3) - (tradeValue(b) + 1) / (b.sal - cutCost(b) + .3) : ovr(a) - ovr(b)))[0]; if (!c) break; release(L, t, c);
  }
  autoDepth(t);
}

// ---------------------------------------------------------------- staff and facilities
export const ROLES = { oc: ['OFF. COORDINATOR', 'OFFENSE RATINGS'], dc: ['DEF. COORDINATOR', 'DEFENSE RATINGS'], tr: ['PLAYER DEV COACH', 'XP GAINS'], md: ['HEAD PHYSICIAN', 'INJURY RECOVERY'], sc: ['HEAD SCOUT', 'DRAFT ACCURACY'] };
export function genStaff(role, r = clamp(gauss(68, 10), 45, 97)) { r = Math.round(r); return { role, n: pick(FIRST) + ' ' + pick(LAST), r, sal: Math.round((.4 + Math.pow(Math.max(0, r - 45) / 50, 1.8) * 5) * 10) / 10, yrs: irange(1, 3) }; }
export const FAC = { stadium: ['STADIUM', 'TICKET REVENUE, HOME CROWD'], training: ['TRAINING CENTER', 'XP AND COACHING SLOTS'], medical: ['MEDICAL WING', 'FEWER, SHORTER INJURIES'], scouting: ['SCOUTING DEPT', 'MORE SCOUT POINTS'], market: ['MARKETING', 'FAN GROWTH, MERCH SALES'] };
export const facCost = (lv) => Math.round(4 + lv * 3.2 + lv * lv * .35); export const FAC_MAX = 10;
export const mods = (t) => ({ o: (t.staff.oc.r - 68) * .07, d: (t.staff.dc.r - 68) * .07 });
export function homeRevenue(t) { return Math.round((1.4 + t.fac.stadium * .55) * (.45 + t.rep / 90) * (1 + t.fac.market * .04) * 10) / 10; }
