import { PLAYS, layout } from '../src/football/playbook.js';
import { Sim, DT } from '../src/football/sim.js';
import { genPlayer } from '../src/franchise/players.js';
import { seed } from '../src/core/util.js';
seed(3); const C = {}, run = process.argv[2]; let X = 0, n = 0;
for (let i = 0; i < 200; i++) {
  const ps = PLAYS.filter((p) => p.run === run || p.id === run), play = ps[i % ps.length];
  const sim = new Sim({ play, call: { front: ['43', 'nickel'][i % 2], cover: ['c3', 'c1'][i >> 1 & 1], blitz: 'none' }, los: 40, ballY: 26, o: layout(play).map((e) => ({ ...e, p: genPlayer(e.pos, 74) })), dp: (l) => l.map((p) => genPlayer(p, 74)) });
  for (let g = 0; g < 300 && !sim.isSet; g++) sim.update(DT); if (!sim.snap()) { console.log('noset', play.id); continue; }
  for (let g = 0; g < 2000 && sim.phase !== 'dead'; g++) sim.update(DT);
  const r = sim.res, d = r.st.tackler; const k = d ? d.pos + (d.role === 'rush' ? 'r' : '') + (d.eng ? 'E' : '') + (sim.blockers.some((b) => b.tgt === d) ? ' tgt' : ' free') + (r.x < 40 ? ' BEHIND' : ' past') : r.kind; C[k] = (C[k] || 0) + 1; X += r.x - 40; n++;
  if (i < 4 && r.x < 41) console.log(play.id, r.kind, (r.x - 40).toFixed(1), 'y', (r.y - 26).toFixed(1), 't', r.t.toFixed(1), d && [d.pos, (d.hx - 40).toFixed(1), (d.hy - 26).toFixed(1)].join());
}
console.log(run, (X / n).toFixed(2), Object.entries(C).sort((a, b) => b[1] - a[1]).map((e) => e.join(':')).join('  '));
