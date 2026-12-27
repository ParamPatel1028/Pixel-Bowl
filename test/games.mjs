// Plays complete CPU-vs-CPU games through the real physics engine and checks invariants.
import { Match } from '../src/match/match.js';
import { TEAMS } from '../src/data/names.js';
import { genRoster, autoDepth } from '../src/franchise/team.js';
import { seed, gauss } from '../src/core/util.js';
import { DT } from '../src/football/sim.js';
const N = +process.argv[2] || 6, sd = +process.argv[3] || 1, qlen = +process.argv[4] || 180, verbose = process.argv[5]; seed(sd);
const A = {}, add = (k, v) => { A[k] = (A[k] || 0) + v; }; let bad = 0; const t0 = Date.now();
for (let g = 0; g < N; g++) {
  const teams = [0, 1].map((i) => { const T = TEAMS[(g * 2 + i + sd * 5) % 32], t = { ...T, roster: genRoster(74) }; autoDepth(t); return t; });
  const m = new Match({ teams, user: -1, qlen, playoff: g % 2 === 0, weather: { type: ['clear', 'rain', 'snow'][g % 3], wind: gauss(0, 6) } });
  let n = 0, last = '', stuck = 0;
  while (m.phase !== 'final') {
    m.update(DT); if (!(m.los >= 10 && m.los <= 110) || !(m.toGo > 0) || m.down < 1 || m.down > 4 || !isFinite(m.clock)) { console.log('INVARIANT', m.los, m.toGo, m.down, m.clock); bad++; break; }
    const k = m.phase + m.score + m.los + m.down + m.quarter + Math.round(m.clock); if (k === last) { if (++stuck > 60 * 40) { console.log('STUCK', m.phase, m.sim && [m.sim.phase, m.sim.kick, m.sim.play.id, m.sim.t, m.sim.ball.st, m.sim.isSet], m.next); bad++; break; } } else { stuck = 0; last = k; }
    for (const e of m.ev) { add('ev ' + e.n, 1); if (verbose && e.n === 'banner') console.log(m.quarter, m.clock.toFixed(0), e.text, e.sub, m.score.join('-')); } m.ev.length = 0; if (n++ > 3e6) { console.log('TOO LONG'); bad++; break; }
  }
  const q = m.stats.map((s) => s.q.reduce((a, b) => a + b, 0)); if (q[0] !== m.score[0] || q[1] !== m.score[1]) { bad++; console.log('SCORE MISMATCH', q, m.score); }
  if (m.opt.playoff && m.winner < 0) { bad++; console.log('PLAYOFF TIE'); }
  if (sd < 3) console.log(teams[1].abbr, m.score[1], teams[0].abbr, m.score[0], 'Q' + m.quarter, 'plays', m.stats[0].plays + m.stats[1].plays);
  for (const s of m.stats) for (const k of ['plays', 'pass', 'rush', 'fd', 'd3', 'd3c', 'to', 'pen', 'penY', 'sacks']) add(k, s[k]); add('pts', m.score[0] + m.score[1]); add('OT', m.quarter > 4 ? 2 : 0); for (const id in m.pst) for (const k in m.pst[id]) if (typeof m.pst[id][k] === 'number' && k !== 't') add('p.' + k, m.pst[id][k]);
  for (const d of m.drives || []) add('drive ' + d.res, 1); add('inj', m.injured.length); add('minutes', n / 3600 * 2);
}
console.log('bad', bad, 'ms', Date.now() - t0); console.log(Object.keys(A).sort().map((k) => k + ' ' + (A[k] / N / 2).toFixed(2)).join('\n').replace(/\n(?=(ev|p\.|drive))/g, ' | '));
process.exit(bad ? 1 : 0);
