// Fast statistical game simulation for the 15 matchups you do not play (and for "sim game").
import { chance, gauss, clamp, rnd, weighted, irange, pick } from '../core/util.js';
import { ovr, attr } from './players.js';
import { depthList, unit } from './team.js';

/** Returns {score:[h,a], pst, ot, q} shaped like a finished Match. */
export function simGame(home, away, { playoff = false, qlen = 180, mods = [0, 0] } = {}) {
  const T = [home, away], O = T.map((t, i) => unit(t, 'off') + mods[i]), D = T.map((t, i) => unit(t, 'def') + mods[i]), vol = .5 + .5 * qlen / 180, score = [0, 0], q = [[0, 0, 0, 0, 0], [0, 0, 0, 0, 0]];
  const tds = [0, 0], fgs = [0, 0], tos = [0, 0], mr = T.map((t) => (t.roster.reduce((a, p) => a + p.mor, 0) / t.roster.length - 70) * .05);
  const drive = (t, qi) => {
    const e = O[t] + mr[t] - D[1 - t] - mr[1 - t] + (t === 0 ? 1.6 : 0), td = clamp(.235 + e * .0125, .05, .6), fg = clamp(.15 + e * .002, .06, .24), to = clamp(.12 - e * .003, .03, .25), r = rnd();
    let n = 0; if (r < td) { n = chance(.04) ? 6 : chance(.05) ? 8 : 7; tds[t]++; } else if (r < td + fg) { n = 3; fgs[t]++; } else if (r < td + fg + to) { tos[t]++; if (chance(.08)) { score[1 - t] += 7; q[1 - t][qi] += 7; } }
    score[t] += n; q[t][qi] += n; return n;
  };
  const dr = Math.max(4, Math.round((8 + rnd() * 2) * (.45 + .55 * qlen / 180)));
  for (let i = 0; i < dr; i++) { const qi = Math.min(3, Math.floor(i / dr * 4)); drive(0, qi); drive(1, qi); }
  let ot = 0; if (score[0] === score[1]) { ot = 1; for (let g = 0; g < (playoff ? 40 : 2) && score[0] === score[1]; g++) { drive(g % 2, 4); if (g % 2 === 0 && score[0] !== score[1]) drive(1 - g % 2, 4); } }
  const pst = {}; for (const t of [0, 1]) box(T[t], T[1 - t], t, pst, { td: tds[t], fg: fgs[t], to: tos[t], vol, pts: score[t], e: O[t] - D[1 - t] });
  return { score, pst, ot, q };
}
function box(team, opp, t, pst, g) {
  const S = (p, k, v = 1) => { if (!v) return; const o = pst[p.id] ??= { t, n: p.n, pos: p.pos }; o[k] = (o[k] || 0) + v; }, up = (pos, n, tm = team) => depthList(tm, pos).filter((p) => !p.inj).slice(0, n);
  const [qb] = up('QB', 1), rbs = up('RB', 2), wr = [...up('WR', 4), ...up('TE', 2)], [k] = up('K', 1), [pu] = up('P', 1), d = [...up('DL', 5, opp), ...up('LB', 4, opp), ...up('CB', 3, opp), ...up('S', 2, opp)], D = 1 - t;
  if (!qb || !rbs.length || !wr.length) return; const pr = { power: .5, option: .5, vertical: .65, spread: .63, west: .62 }[team.off] || .57;
  const pl = Math.max(16, Math.round(gauss(37, 4) * g.vol)), att = Math.round(pl * clamp(pr + gauss(0, .05), .35, .8)), ra = pl - att, qo = ovr(qb);
  const sk = Math.min(att, Math.max(0, Math.round(gauss(1.3 - g.e * .05, 1) * g.vol))), pa = att - sk, cp = clamp(.63 + (qo - 74) * .005 + g.e * .003 + gauss(0, .06), .35, .85), pc = Math.round(pa * cp);
  let ptd = 0, rtd = 0; for (let i = 0; i < g.td; i++) chance(.64) ? ptd++ : rtd++; ptd = Math.min(ptd, pc); const pi = Math.min(pa - pc, Math.round(g.to * .65)), fu = g.to - pi;
  S(qb, 'pa', pa); S(qb, 'pc', pc); S(qb, 'ptd', ptd); S(qb, 'pi', pi); S(qb, 'sk', sk); const wt = wr.map((p) => [p, Math.pow(Math.max(1, ovr(p) - 45), 1.4) * (p.pos === 'TE' ? .7 : 1)]); for (const b of rbs) wt.push([b, 260 / 5]);
  let py = 0; for (let i = 0; i < pc; i++) { const w = weighted(wt), y = Math.round(clamp((w.pos === 'RB' ? 6 : 11.5) * Math.exp(gauss(0, .55)) * (1 + g.e * .008), -2, 80)); py += y; S(w, 'rc'); S(w, 'tg'); S(w, 'rcy', y); const o = pst[w.id]; o.rcl = Math.max(o.rcl || 0, y); }
  for (let i = 0; i < pa - pc; i++) S(weighted(wt), 'tg'); S(qb, 'pyd', py); for (let i = 0; i < ptd; i++) S(weighted(wt), 'rctd');
  const rw = [[rbs[0], 70], [qb, clamp(qb.a.mob - 48, 2, 40)]]; if (rbs[1]) rw.push([rbs[1], 26]);
  for (let i = 0; i < ra; i++) { const r = weighted(rw), y = Math.round(clamp(gauss(4.2 + (ovr(r) - 74) * .04 + g.e * .05, 4.5) + (chance(.05) ? rnd() * 22 : 0), -5, 75)); S(r, 'ra'); S(r, 'ry', y); const o = pst[r.id]; o.rl = Math.max(o.rl || 0, y); } for (let i = 0; i < rtd; i++) S(weighted(rw), 'rtd'); for (let i = 0; i < fu; i++) S(weighted(rw), 'fu');
  if (k) { S(k, 'fga', g.fg + (chance(.25) ? 1 : 0)); S(k, 'fgm', g.fg); S(k, 'xpa', g.td); S(k, 'xpm', g.td - (chance(.05) && g.td ? 1 : 0)); if (g.fg) pst[k.id].fgl = irange(24, 52); } if (pu) { const n = irange(1, 5); S(pu, 'pn', n); S(pu, 'py', n * irange(39, 47)); }
  if (d.length) { const dw = (key, posW) => d.map((p) => [p, Math.pow(Math.max(5, attr(p, key) - 40), 1.5) * (posW[p.pos] || .2)]); const tk = dw('tkl', { LB: 1.5, S: 1.2, CB: .8, DL: .8 }), rs = dw('rsh', { DL: 1.6, LB: .8, CB: .05, S: .08 }), cv = dw('cov', { CB: 1.4, S: 1, LB: .4, DL: .02 }); const mk = (w, key, n) => { for (let i = 0; i < n; i++) { const p = weighted(w), o = pst[p.id] ??= { t: D, n: p.n, pos: p.pos }; o[key] = (o[key] || 0) + 1; } }; mk(tk, 'tk', pc + ra); mk(rs, 'sck', sk); mk(cv, 'int', pi); mk(cv, 'pd', Math.round((pa - pc) * .4)); mk(tk, 'ff', fu); mk(tk, 'fr', fu); }
}
/** Passer rating on the familiar 0-158.3 scale. */
export function qbRating(s) { const a = s.pa; if (!a) return 0; const c = (v) => clamp(v, 0, 2.375); return (c(((s.pc || 0) / a - .3) * 5) + c(((s.pyd || 0) / a - 3) * .25) + c((s.ptd || 0) / a * 20) + c(2.375 - (s.pi || 0) / a * 25)) / 6 * 100; }
