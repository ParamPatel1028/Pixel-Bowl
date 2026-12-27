// Balance lab: runs many plays headlessly and reports football-shaped numbers.
import { PLAYS, layout, isRun, flipPlay } from '../src/football/playbook.js';
import { FRONTS, COVERS, BLITZ } from '../src/football/defense.js';
import { Sim, DT, newCtl } from '../src/football/sim.js';
import { genPlayer } from '../src/franchise/players.js';
import { pick, seed, weighted, chance } from '../src/core/util.js';
seed(+process.argv[3] || 7);
const N = +process.argv[2] || 3000, S = {}, bucket = (k) => (S[k] ??= { n: 0, y: 0, a: 0, c: 0, i: 0, sk: 0, f: 0, td: 0, t: 0, big: 0, st: 0, awy: 0 });
const defCall = () => ({ front: weighted([['43', 3], ['34', 2], ['nickel', 4], ['dime', 1]]), cover: weighted([['c1', 3], ['c2', 2], ['c3', 4], ['c4', 2], ['c2m', 1], ['c0', .3]]), blitz: weighted([['none', 7], ['mike', 2], ['cross', .5], ['corner', .5], ['safety', .5], ['zone', .5]]) });
const t0 = Date.now(); let steps = 0;
for (let i = 0; i < N; i++) {
  let play = pick(PLAYS); if (play.con === 'hail') continue; if (chance(.5)) play = flipPlay(play);
  const call = defCall(), q = +process.argv[4] || 74;
  const sim = new Sim({ play, call, los: 40, ballY: 26, o: layout(play).map((e) => ({ ...e, p: genPlayer(e.pos, q) })), dp: (l) => l.map((p) => genPlayer(p, 74)) });
  let g = 0; while (!sim.isSet) { sim.update(DT); if (g++ > 600) { console.log("STUCK PRE", play.id, call); break; } } sim.phase = "pre"; if (!sim.snap()) continue;
  g = 0; while (sim.phase !== "dead") { if (g++ > 3000) { console.log("STUCK LIVE", play.id, sim.ball.st); break; } sim.update(DT); steps++; }
  const r = sim.res; if (!r) continue; const gx = r.st.away ? 0 : r.x - 40;
  for (const k of ['ALL ' + (isRun(play) ? 'RUN' : 'PASS'), 'cat ' + play.cat, isRun(play) ? 'run ' + play.run : 'con ' + play.con, (isRun(play) ? 'R ' : 'P ') + call.cover, (isRun(play) ? 'R ' : 'P ') + 'bl ' + call.blitz]) {
    const b = bucket(k); b.n++; b.t += r.t; if (r.side === 0) { b.y += gx; if (gx > 20) b.big++; if (gx < 0.5) b.st++; }
    if (r.st.att) { b.a++; if (r.st.catcher) b.c++; if (r.st.int) b.i++; if (r.st.away) b.awy++; } if (r.kind === 'sack') b.sk++; if (r.st.fum) b.f++; if (r.td) b.td++;
  }
}
for (const k of Object.keys(S).sort()) { if (process.argv[5] && !k.match(process.argv[5])) continue; const b = S[k]; console.log(k.padEnd(16), 'n', String(b.n).padStart(5), 'yd/pl', (b.y / b.n).toFixed(2).padStart(6), 'cmp%', (100 * b.c / (b.a || 1)).toFixed(0).padStart(3), 'int%', (100 * b.i / (b.a || 1)).toFixed(1).padStart(4), 'sack%', (100 * b.sk / b.n).toFixed(1).padStart(4), 'away', (100 * b.awy / b.n).toFixed(0).padStart(2), 'fum%', (100 * b.f / b.n).toFixed(1), 'big%', (100 * b.big / b.n).toFixed(0), 'stuff%', (100 * b.st / b.n).toFixed(0), 't', (b.t / b.n).toFixed(1)); }
console.log('ms/step', ((Date.now() - t0) / steps).toFixed(4));
