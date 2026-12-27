// Weekly decisions with trade-offs. Effects are plain data so the UI can preview them.
import { pick, clamp, chance } from '../core/util.js';
import { ovr, bump, POS } from './players.js';
// effect keys: fans, own(er), fun(ds), mor(ale team), pm (player morale), xp (player), inj (player weeks)
const EV = [
  { t: 'PRESS CONFERENCE', q: 'REPORTERS ASK WHO DESERVES CREDIT FOR THE TEAM\'S FORM.', o: [['PRAISE THE LOCKER ROOM', { mor: 4 }], ['PRAISE THE FANS', { fans: 4 }], ['PRAISE THE OWNER', { own: 5, mor: -1 }]] },
  { t: 'STAR WANTS A SAY', who: (p) => ovr(p) >= 78, q: '{P} WANTS MORE INPUT IN THE GAME PLAN.', o: [['LISTEN TO THE STAR', { pm: 14, mor: -2 }], ['TEAM COMES FIRST', { pm: -10, mor: 3 }]] },
  { t: 'LATE TO MEETINGS', who: (p) => p.tr === 'diva' || p.mor < 60, q: '{P} HAS MISSED TWO TEAM MEETINGS.', o: [['FINE THE PLAYER', { pm: -14, mor: 3, fun: .5 }], ['TALK IT OUT', { pm: 5, mor: -2 }], ['IGNORE IT', { mor: -4 }]] },
  { t: 'CHARITY WEEKEND', q: 'A LOCAL HOSPITAL ASKS THE TEAM TO HOST AN EVENT.', o: [['FUND IT ($2M)', { fun: -2, fans: 7, mor: 2 }], ['SEND A FEW PLAYERS', { fans: 3 }], ['STAY FOCUSED', { fans: -2, own: 1 }]] },
  { t: 'SPONSOR OFFER', q: 'AN ENERGY DRINK BRAND WANTS ITS LOGO EVERYWHERE.', o: [['SIGN IT (+$5M)', { fun: 5, fans: -5 }], ['MODEST DEAL (+$2M)', { fun: 2, fans: -1 }], ['DECLINE', { fans: 2 }]] },
  { t: 'EXTRA PRACTICE', who: (p) => p.age <= 25 && p.pot > ovr(p) + 2, q: '{P} WANTS EXTRA WORK AFTER PRACTICE.', o: [['PUSH HARD', { xp: 90, risk: .12 }], ['KEEP IT LIGHT', { xp: 35, pm: 3 }], ['GO REST', { pm: -4 }]] },
  { t: 'TICKET PRICES', q: 'THE FRONT OFFICE SUGGESTS RAISING TICKET PRICES.', o: [['RAISE THEM (+$4M)', { fun: 4, fans: -7 }], ['HOLD STEADY', { fans: 1 }], ['FAN APPRECIATION DAY', { fun: -2, fans: 7 }]] },
  { t: 'RIVALRY WEEK TALK', q: 'A RIVAL COACH CALLED YOUR TEAM SOFT.', o: [['FIRE BACK', { fans: 5, mor: 3, own: -3 }], ['LET THE PLAY TALK', { own: 3 }]] },
  { t: 'TEAM DINNER', q: 'THE CAPTAINS ASK FOR A TEAM DINNER.', o: [['PAY FOR IT ($1M)', { fun: -1, mor: 6 }], ['NOT THIS WEEK', { mor: -2 }]] },
  { t: 'NAGGING PAIN', who: (p) => !p.inj && ovr(p) >= 72, q: '{P} IS PLAYING THROUGH A SORE KNEE.', o: [['SIT ONE WEEK', { inj: 1, pm: 2 }], ['PLAY THROUGH IT', { pm: 2, risk: .22 }]] },
  { t: 'YOUTH CAMP', q: 'MARKETING PROPOSES A FREE YOUTH CAMP.', o: [['HOST IT ($1.5M)', { fun: -1.5, fans: 6 }], ['SKIP IT', {}]] },
  { t: 'OWNER VISIT', q: 'THE OWNER ASKS ABOUT YOUR PLAN FOR THIS TEAM.', o: [['WIN NOW', { own: 6, mor: 2, press: 1 }], ['BUILD THROUGH YOUTH', { own: -2, fans: 2, mor: 1 }], ['PROMISE A TITLE', { own: 12, press: 2 }]] },
];
export function rollEvent(L) {
  const t = L.teams[L.me], seen = L.evSeen ||= [], c = EV.map((e, i) => i).filter((i) => !seen.includes(i) && (!EV[i].who || t.roster.some((p) => !p.inj && EV[i].who(p)))); if (!c.length) { L.evSeen = []; return null; }
  const i = pick(c), e = EV[i]; seen.push(i); if (seen.length > 8) seen.shift(); const p = e.who ? pick(t.roster.filter((x) => !x.inj && e.who(x))) : null; return { k: 'event', i, pid: p ? p.id : 0, w: L.week };
}
export function eventInfo(L, m) { const e = EV[m.i], p = m.pid && L.teams[L.me].roster.find((x) => x.id === m.pid); return { t: e.t, q: e.q.replace('{P}', p ? `${p.pos} ${p.n}` : 'A PLAYER'), o: e.o.map(([n, f]) => ({ n, d: describe(f) })) }; }
function describe(f) { const s = (v) => (v > 0 ? '+' : ''), l = []; if (f.fans) l.push(`FANS ${s(f.fans)}${f.fans}`); if (f.own) l.push(`OWNER ${s(f.own)}${f.own}`); if (f.mor) l.push(`MORALE ${s(f.mor)}${f.mor}`); if (f.pm) l.push(`PLAYER ${s(f.pm)}${f.pm}`); if (f.fun) l.push(`${s(f.fun)}$${Math.abs(f.fun)}M`.replace('$', f.fun < 0 ? '-$' : '$')); if (f.xp) l.push(`XP +${f.xp}`); if (f.inj) l.push(`OUT ${f.inj} WK`); if (f.risk) l.push('INJURY RISK'); if (f.press) l.push('RAISES THE STAKES'); return l.join('  ') || 'NO EFFECT'; }
export function resolveEvent(L, m, c) {
  const f = EV[m.i].o[c][1], t = L.teams[L.me], p = t.roster.find((x) => x.id === m.pid); let note = '';
  if (f.fans) t.rep = clamp(t.rep + f.fans, 0, 100); if (f.own) L.own = clamp(L.own + f.own, 0, 100); if (f.fun) t.funds = Math.round((t.funds + f.fun) * 10) / 10; if (f.mor) for (const x of t.roster) x.mor = clamp(x.mor + f.mor, 0, 100);
  if (p) { if (f.pm) p.mor = clamp(p.mor + f.pm, 0, 100); if (f.xp) p.xp += f.xp; if (f.inj) { p.inj = f.inj; p.injN = 'REST'; } if (f.risk && chance(f.risk)) { p.inj = 2 + Math.floor(Math.random() * 3); p.injN = 'OVERUSE'; note = `${p.n} GOT HURT (${p.inj} WK)`; } }
  if (f.press) L.press = (L.press || 0) + f.press; L.inbox = L.inbox.filter((x) => x !== m); return note;
}
