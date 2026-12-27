import { PLAYS, layout, isRun } from '../src/football/playbook.js';
import { Sim, DT } from '../src/football/sim.js';
import { genPlayer } from '../src/franchise/players.js';
import { seed, dist } from '../src/core/util.js';
seed(5); const ps = PLAYS.filter((p) => !isRun(p) && p.con !== 'hail' && p.type !== 'screen'), A = {};
const add = (k, v) => { const a = A[k] ??= [0, 0]; a[0] += v; a[1]++; }, TT = {};
for (let i = 0; i < 900; i++) {
  const play = ps[i % ps.length], cover = ['c1', 'c2', 'c3', 'c4', 'c2m'][(i * 7 >> 2) % 5];
  const sim = new Sim({ play, call: { front: ['43', 'nickel'][i % 2], cover, blitz: 'none' }, los: 40, ballY: 26, o: layout(play).map((e) => ({ ...e, p: genPlayer(e.pos, 74) })), dp: (l) => l.map((p) => genPlayer(p, 74)) });
  for (let g = 0; g < 300 && !sim.isSet; g++) sim.update(DT); if (!sim.snap()) continue;
  let first = 0, thr = 0, close = 9, sep = null;
  for (let g = 0; g < 2000 && sim.phase !== 'dead'; g++) {
    sim.update(DT); if (!first && sim.def.some((d) => d.role === 'rush' && !d.eng && d.et > .5)) first = sim.t;
    if (!thr && sim.throwInfo) { thr = sim.t; close = Math.min(...sim.def.map((d) => dist(d, sim.qb))); }
    if (sim.throwInfo && sim.ball.st === 'air') sep = Math.min(...sim.def.map((d) => Math.hypot(d.x - sim.throwInfo.tx, d.y - sim.throwInfo.ty)));
  }
  if (first) add('firstwin', first); if (thr) { add('throwT', thr); add('closest', close); add('sep ' + cover, sep); add('sep', sep); add('air', sim.st.air); if (sim.st.catcher) add('yac', sim.res.x - 40 - sim.st.air); add('comp ' + cover, sim.st.catcher ? 1 : 0); add('sep<1', sep < 1 ? 1 : 0); add('sep>3', sep > 3 ? 1 : 0); if (!sim.st.catcher) TT[sim.st.why || (sim.st.int ? 'int' : '?')] = (TT[sim.st.why || 'int'] || 0) + 1; }
}
for (const k of Object.keys(A).sort()) console.log(k, (A[k][0] / A[k][1]).toFixed(2), A[k][1]); console.log(TT);
