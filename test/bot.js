// Injected into the page: plays matches through real UI zones and key state, faster than real time.
window.__bot = (() => {
  const A = window.__app, I = A.input, ui = A.ui, R = Math.random; let rec = null;
  const tap = (re) => { const l = ui.items.filter((i) => re.test(i.lab || '') || re.test(i.id)); if (!l.length) return false; const i = l[Math.floor(R() * l.length)]; I.x = I.sx = i.x + i.w / 2; I.y = I.sy = i.y + i.h / 2; I.moved = 0; I.justUp = true; return true; };
  const press = (k) => { I.pressed.add(k); };
  const rng = (n) => Math.floor(R() * n);
  function step(o) {
    const M = A.match, m = M.m, s = m.sim, u = m.user; I.keys.clear(); if (A.modal) return;
    if (m.phase === 'start') return void (M.intro > 0 && press('Space'));
    if (m.phase === 'pat') return void tap(R() < .8 ? /EXTRA/ : /GO FOR/); if (m.phase === 'pen') return void (m.askPen && tap(/ACCEPT|DECLINE/));
    if (m.phase === 'kickset') { if (!m.userOff || !s.isSet || !M.meter) return; const k = M.meter; if (k.st === 0 && Math.abs(k.aim) < .1 && k.t > .3) press('Space'); else if (k.st === 1 && k.pow > (o.good ? .93 : .85) && k.pow < 1.01) press('Space'); return; }
    if (m.phase === 'play') { if (R() < .2) { if (m.userOff) { if (M.special) return void tap(/PUNT|FIELD GOAL|BACK TO/); if (m.down === 4 && !m.twoPt && m.los < 103) return void tap(/^spec/); if (R() < .15) return void tap(/^cat|^form|^tempo|^pgn|FLIP/); tap(o.coach && R() < .6 ? new RegExp('^pl' + (M.sug && M.sug.play ? M.sug.play.id : '')) : /^pl/); } else tap(R() < .5 ? /CALL IT/ : R() < .5 ? /COACH/ : /BLITZ|COVER|4-3|3-4|NICKEL|DIME|PRESS/); } return; }
    if (m.phase === 'pre') { if (!s.isSet) return; const f = s.f_ = (s.f_ || 0) + 1; if (m.userOff) { if (M.mode) { if (R() < .15) tap(/^au|^rt|^\d |CANCEL|BACK|^hr/); if (R() < .03) press('Escape'); return; } if (f > 6 && R() < .02) return press(['KeyQ', 'KeyH', 'KeyM', 'KeyP', 'KeyF'][rng(5)]); if (f > 20 && R() < .08) press('Space'); } else if (R() < .04) press(['Space', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5'][rng(6)]); return; }
    if (m.phase === 'live') { const c = s.carrier; if (s.kick) return void (R() < .01 && press('KeyF'));
      if (m.userOff && c && c === s.qb && s.play && /pass|pa|screen|rpo/.test(s.play.type) && c.x < m.los) { const D = s.ents.filter((e) => e.side === 1); let b = null, bs = o.good ? 2.6 : 1.4; const near = Math.min(...D.map((d) => Math.hypot(d.x - c.x, d.y - c.y))); if (s.t > .9) for (const e of s.elig) { if (e.route === 'block') continue; const sep = Math.min(...D.map((d) => Math.hypot(d.x - e.x, d.y - e.y))); const v = sep + (e.x - m.los) * .06; if (sep > 1.6 && v > bs) { bs = v; b = e; } } if (b && (s.t > 1.3 || bs > 4)) { press('Digit' + b.num); } else if (near < 2) I.keys.add('KeyA'); else if (s.t > 4) press('KeyT'); return; }
      if (c && (m.userOff ? c.side === 0 : c.side === 1)) { const D = s.ents.filter((e) => e.side !== c.side).map((e) => [Math.hypot(e.x - c.x, e.y - c.y), e]).sort((a, b) => a[0] - b[0])[0]; I.keys.add('ShiftLeft'); if (D && D[0] < 3.2 && R() < .15) press(R() < .5 ? 'KeyJ' : 'KeyK'); return; }
      if (!m.userOff && s.uent && c) { const e = s.uent; if (o.def && R() < .9) { const fl = M.view.flip ? -1 : 1, dx = (c.x - e.x) * fl, dy = c.y - e.y; if (Math.hypot(dx, dy) < 9 && c.x > m.los - 1) { if (dx > .4) I.keys.add('KeyD'); if (dx < -.4) I.keys.add('KeyA'); if (dy > .4) I.keys.add('KeyS'); if (dy < -.4) I.keys.add('KeyW'); if (Math.hypot(dx, dy) < 1.3 && R() < .03) press('KeyL'); } } if (R() < .006) press('Space'); } }
  }
  /** Runs up to `ms` of wall time. Returns progress; call until done. */
  function run(o, ms) {
    const t0 = performance.now(); rec ||= { f: 0, stuck: 0, k: '', plays: 0, bad: [], ph: {} }; let slow = 0; while (performance.now() - t0 < ms) {
      const M = A.match; if (!M) return { done: 1, rec, last: A.last && { sc: A.last.score, st: A.last.stats } }; const m = M.m; if (!M.view.__s) { M.view.__s = 1; M.view.__d = M.view.draw; M.view.draw = () => {}; }
      const k = m.phase + m.poss + m.down + '/' + Math.round(m.los) + '/' + m.score; rec.ph[m.phase] = 1; if (k === rec.k) rec.stuck++; else { rec.k = k; rec.stuck = 0; rec.plays++; } if (rec.stuck > 60 * 45) { return { done: 1, stuck: k, rec, ui: ui.items.map((i) => i.lab || i.id).slice(0, 20), mode: M.mode, sim: m.sim && [m.sim.phase, m.sim.isSet, m.sim.pt, m.sim.ents.filter((e) => !(Math.hypot(e.x - e.hx, e.y - e.hy) < .8)).map((e) => [e.pos, e.side, e.x, e.y, e.hx, e.hy, e.role, e.anim, m.sim.los]), m.sim.dopt, m.sim.call] }; }
      if ([m.los, m.clock, m.toGo, m.score[0], m.score[1]].some((v) => !Number.isFinite(v))) rec.bad.push(k);
      if (m.phase === 'final') { tap(/CONTINUE/); } else step(o); I.touch = false; A.tick(1 / 60); rec.f++; }
    return { done: 0, q: A.match.m.quarter, sc: A.match.m.score };
  }
  return { run, reset: () => { rec = null; }, tap };
})();
