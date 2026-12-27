// Team helpers: depth charts, unit ratings, line-up selection.
import { ovr, ovrAt, NEED, genPlayer, POS_LIST } from './players.js';
import { gauss, clamp, by } from '../core/util.js';

export function autoDepth(team) {
  team.depth = {};
  for (const pos of POS_LIST) team.depth[pos] = team.roster.filter((p) => p.pos === pos).sort(by(ovr)).map((p) => p.id);
}
/** Keeps a user-ordered chart valid after transactions. */
export function syncDepth(team) {
  if (!team.depth) return autoDepth(team);
  for (const pos of POS_LIST) {
    const ids = team.roster.filter((p) => p.pos === pos).sort(by(ovr)).map((p) => p.id), old = (team.depth[pos] || []).filter((i) => ids.includes(i));
    team.depth[pos] = [...old, ...ids.filter((i) => !old.includes(i))];
  }
}
export const byId = (team, id) => team.roster.find((p) => p.id === id);
export function depthList(team, pos) { return (team.depth[pos] || []).map((id) => byId(team, id)).filter(Boolean); }
const CLOSE = { TE: ['WR', 'RB'], RB: ['WR', 'TE'], WR: ['TE', 'RB', 'CB'], OL: ['DL', 'TE'], DL: ['LB', 'OL'], LB: ['S', 'DL'], CB: ['S', 'WR'], S: ['CB', 'LB'], QB: ['WR', 'RB'], K: ['P'], P: ['K'] };
/** Picks players for a list of positions. Healthy starters first; tired backs, receivers and linemen rotate. */
export function lineup(team, list) {
  const used = new Set(), out = new Array(list.length);
  const avail = (pos) => depthList(team, pos).filter((p) => !p.inj && !used.has(p.id));
  list.forEach((pos, i) => {
    let c = avail(pos);
    if (!c.length) for (const alt of CLOSE[pos]) { c = avail(alt); if (c.length) break; }
    if (!c.length) c = team.roster.filter((p) => !used.has(p.id) && !p.inj);
    if (!c.length) c = team.roster.filter((p) => !used.has(p.id));
    let p = c[0];
    if (c[1] && c[1].pos === p.pos && (p.en ?? 100) < ({ RB: 62, DL: 58, WR: 50, LB: 48, TE: 46 }[pos] || 0) && (c[1].en ?? 100) > (p.en ?? 100) + 12 && ovr(c[1]) > ovr(p) - 16) p = c[1];
    used.add(p.id); out[i] = p;
  });
  return out;
}
const UNIT = { off: { QB: [1, .3], RB: [1, .12], WR: [3, .22], TE: [1, .07], OL: [5, .29] }, def: { DL: [4, .32], LB: [3, .22], CB: [3, .26], S: [2, .2] }, st: { K: [1, .6], P: [1, .4] } };
export function unit(team, side) {
  let t = 0;
  for (const pos in UNIT[side]) { const [n, w] = UNIT[side][pos], l = depthList(team, pos).filter((p) => !p.inj).slice(0, n); let s = 0; for (let i = 0; i < n; i++) s += l[i] ? ovr(l[i]) : 45; t += s / n * w; }
  return Math.round(t);
}
export const teamOvr = (team) => Math.round(unit(team, 'off') * .48 + unit(team, 'def') * .46 + unit(team, 'st') * .06);
export function genRoster(q) {
  const r = [];
  for (const pos of POS_LIST) for (let i = 0; i < NEED[pos]; i++) {
    const start = i < ({ OL: 5, DL: 4, WR: 3, LB: 3, CB: 2, S: 2 }[pos] || 1);
    r.push(genPlayer(pos, clamp(gauss(q + (start ? 2 : -9), 5.5), 45, 94)));
  }
  return r;
}
export const payroll = (team) => team.roster.reduce((t, p) => t + p.sal, 0) + (team.dead || 0);
export { ovrAt };
