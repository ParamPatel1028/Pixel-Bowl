// Offensive playbook. Coordinates are relative to the ball: +x upfield, y negative = offence's left.
// Route points are [upfield, out] where "out" is toward the nearest sideline (negative = inside).
export const FIELD_W = 53.33;

/** end: 'go' keep running the last heading, 'sit' settle and face the QB. t = rough seconds until the break. */
export const ROUTES = {
  flat: { n: 'FLAT', pts: [[1.5, 2], [3, 8]], end: 'go', t: 1.0 },
  slant: { n: 'SLANT', pts: [[2.5, 0], [9, -7]], end: 'go', t: .9 },
  out: { n: 'QUICK OUT', pts: [[5, 0], [5.5, 7]], end: 'go', t: 1.2 },
  hitch: { n: 'HITCH', pts: [[6, 0], [4.8, -.6]], end: 'sit', t: 1.2 },
  curl: { n: 'CURL', pts: [[11, 0], [9, -1.5]], end: 'sit', t: 2.0 },
  comeback: { n: 'COMEBACK', pts: [[14, 0], [11.5, 3.5]], end: 'sit', t: 2.5 },
  deepout: { n: 'DEEP OUT', pts: [[11, 0], [12, 9]], end: 'go', t: 2.1 },
  dig: { n: 'DIG', pts: [[11, 0], [11.5, -14]], end: 'go', t: 2.2 },
  post: { n: 'POST', pts: [[11, 0], [26, -8]], end: 'go', t: 2.7 },
  corner: { n: 'CORNER', pts: [[10.5, 0], [22, 9]], end: 'go', t: 2.5 },
  go: { n: 'GO', pts: [[40, 0]], end: 'go', t: 2.8 },
  fade: { n: 'FADE', pts: [[4, 1.5], [18, 4.5], [40, 4.5]], end: 'go', t: 2.4 },
  seam: { n: 'SEAM', pts: [[6, -.5], [40, -1]], end: 'go', t: 2.3 },
  cross: { n: 'CROSS', pts: [[2, -1], [6.5, -12], [8, -28]], end: 'go', t: 1.5 },
  deepcross: { n: 'DEEP CROSS', pts: [[8, 0], [15, -13], [17, -28]], end: 'go', t: 2.5 },
  mesh: { n: 'MESH', pts: [[1, -1], [4.5, -9], [5, -26]], end: 'go', t: 1.3 },
  whip: { n: 'WHIP', pts: [[4, -2.5], [4.5, -4], [5, 5]], end: 'go', t: 1.7 },
  angle: { n: 'ANGLE', pts: [[2.5, 4], [9, -3]], end: 'go', t: 1.6 },
  sluggo: { n: 'SLUGGO', pts: [[3, 0], [6, -2.5], [40, -1.5]], end: 'go', t: 2.6 },
  outup: { n: 'OUT & UP', pts: [[6, 0], [6.5, 3], [40, 4]], end: 'go', t: 2.8 },
  wheel: { n: 'WHEEL', pts: [[1, 5], [4, 8.5], [40, 9.5]], end: 'go', t: 2.6 },
  swing: { n: 'SWING', pts: [[-1, 5], [1, 10]], end: 'go', t: 1.0 },
  stick: { n: 'STICK', pts: [[5.5, 0], [5.5, 1.8]], end: 'sit', t: 1.2 },
  check: { n: 'CHECKDOWN', pts: [[3, 1], [5, 0]], end: 'sit', t: 1.3 },
  bubble: { n: 'BUBBLE', pts: [[-1.5, 2], [-1, 5]], end: 'go', t: .6 },
  screen: { n: 'SCREEN', pts: [[-.5, 1], [-1, 6.5]], end: 'sit', t: 1.4, delay: .55 },
  tunnel: { n: 'TUNNEL', pts: [[1, 0], [-1, -4]], end: 'sit', t: .9 },
  block: { n: 'BLOCK', pts: [], end: 'block', t: 9 },
};
export const HOT_ROUTES = ['slant', 'out', 'hitch', 'curl', 'comeback', 'dig', 'post', 'corner', 'go', 'fade', 'cross', 'wheel', 'flat', 'sluggo', 'outup', 'block'];

const OL = { LT: [-.3, -3.8], LG: [-.1, -1.9], C: [0, 0], RG: [-.1, 1.9], RT: [-.3, 3.8] };
export const FORMATIONS = {
  iform: { n: 'I-FORM', qb: -1.4, s: { RB: [-7, 0], FB: [-4.4, 0], TE: [-.3, 5.8], X: [-.4, -17], Z: [-1.4, 16] } },
  ace: { n: 'SINGLEBACK', qb: -1.4, s: { RB: [-6.6, 0], TE: [-.3, 5.8], Y: [-1.4, -10], X: [-.4, -18], Z: [-1.4, 17] } },
  ace2: { n: 'ACE 2-TIGHT', qb: -1.4, s: { RB: [-6.6, 0], TE: [-.3, 5.8], TE2: [-.3, -5.8], X: [-1.4, -17], Z: [-1.4, 17] } },
  spread: { n: 'GUN SPREAD', qb: -5, s: { RB: [-5, 2], X: [-.4, -19], Y: [-1.4, -10], W: [-1.4, 10], Z: [-.4, 19] } },
  trips: { n: 'GUN TRIPS', qb: -5, s: { RB: [-5, -2], X: [-.4, -18], Y: [-1.4, 8], W: [-.4, 13], Z: [-1.4, 19] } },
  bunch: { n: 'GUN BUNCH', qb: -5, s: { RB: [-5, -2], X: [-.4, -17], TE: [-1.5, 7.6], Y: [-.4, 10], Z: [-1.7, 12.4] } },
  empty: { n: 'EMPTY', qb: -5, s: { RB: [-1.4, 7], X: [-.4, -19], Y: [-1.4, -11], W: [-1.4, 13], Z: [-.4, 19] } },
  pistol: { n: 'PISTOL', qb: -4, s: { RB: [-7.2, 0], TE: [-.3, 5.8], Y: [-1.4, -10], X: [-.4, -18], Z: [-1.4, 17] } },
  goal: { n: 'GOAL LINE', qb: -1.4, s: { RB: [-6.2, 0], FB: [-4, 0], TE: [-.3, 5.8], TE2: [-.3, -5.8], Z: [-1.4, 9] } },
};
export const FORM_KEYS = Object.keys(FORMATIONS);
/** Ordered eligible receivers for a formation, top of screen to bottom. */
export const SLOT_POS = { QB: 'QB', RB: 'RB', FB: 'RB', TE: 'TE', TE2: 'TE', X: 'WR', Y: 'WR', Z: 'WR', W: 'WR', LT: 'OL', LG: 'OL', C: 'OL', RG: 'OL', RT: 'OL' };
export const OL_SLOTS = OL;

// type: pass | pa | screen | run | option | rpo.   cat groups plays in the menu.
const plays = [];
const P = (n, f, r, x = {}) => plays.push({ id: f + ':' + n, n, f, type: 'pass', cat: 'SHORT', r, ...x });
const R = (n, f, run, x = {}) => plays.push({ id: f + ':' + n, n, f, type: 'run', cat: 'RUN', run, side: 1, r: {}, ...x });

// ---- quick / short
P('SLANTS', 'spread', { X: 'slant', Y: 'slant', W: 'slant', Z: 'slant', RB: 'swing' }, { con: 'slant', hot: 'X' });
P('QUICK OUTS', 'spread', { X: 'hitch', Y: 'out', W: 'out', Z: 'hitch', RB: 'check' }, { con: 'out', hot: 'Y' });
P('ALL CURLS', 'spread', { X: 'curl', Y: 'hitch', W: 'hitch', Z: 'curl', RB: 'check' }, { con: 'curl', hot: 'Y' });
P('STICK', 'trips', { X: 'slant', Y: 'stick', W: 'out', Z: 'fade', RB: 'swing' }, { con: 'stick', hot: 'Y' });
P('SNAG', 'bunch', { X: 'dig', TE: 'flat', Y: 'corner', Z: 'slant', RB: 'swing' }, { con: 'snag', hot: 'Z' });
P('SPACING', 'empty', { X: 'hitch', Y: 'stick', RB: 'stick', W: 'hitch', Z: 'out' }, { con: 'hitch', hot: 'Y' });
P('SLANT FLAT', 'ace', { X: 'slant', Y: 'flat', TE: 'flat', Z: 'slant', RB: 'check' }, { con: 'slant', hot: 'X' });
P('TE QUICK OUT', 'ace2', { X: 'curl', TE2: 'out', TE: 'out', Z: 'curl', RB: 'check' }, { con: 'out', hot: 'TE' });
P('WHIP OPTION', 'pistol', { X: 'curl', Y: 'whip', TE: 'stick', Z: 'comeback', RB: 'angle' }, { con: 'whip', hot: 'Y' });
P('PICK SLANT', 'goal', { TE2: 'flat', TE: 'slant', Z: 'slant', FB: 'flat', RB: 'block' }, { con: 'slant', hot: 'Z' });
P('GL FADE', 'goal', { TE2: 'corner', TE: 'cross', Z: 'fade', FB: 'flat', RB: 'block' }, { con: 'fade', hot: 'Z' });
// ---- medium
P('MESH', 'spread', { X: 'corner', Y: 'mesh', W: 'mesh', Z: 'dig', RB: 'wheel' }, { cat: 'MEDIUM', con: 'mesh', hot: 'Y' });
P('MESH SIT', 'bunch', { X: 'mesh', TE: 'hitch', Y: 'mesh', Z: 'corner', RB: 'swing' }, { cat: 'MEDIUM', con: 'mesh', hot: 'X' });
P('CROSSERS', 'ace', { X: 'deepcross', Y: 'cross', TE: 'cross', Z: 'go', RB: 'check' }, { cat: 'MEDIUM', con: 'cross', hot: 'Y' });
P('SHALLOW DIG', 'trips', { X: 'dig', Y: 'cross', W: 'dig', Z: 'go', RB: 'swing' }, { cat: 'MEDIUM', con: 'cross', hot: 'Y' });
P('COMEBACKS', 'ace', { X: 'comeback', Y: 'seam', TE: 'hitch', Z: 'comeback', RB: 'check' }, { cat: 'MEDIUM', con: 'comeback', hot: 'TE' });
P('FLOOD', 'trips', { X: 'post', Y: 'flat', W: 'deepout', Z: 'go', RB: 'block' }, { cat: 'MEDIUM', con: 'flood', hot: 'Y' });
P('BUNCH FLOOD', 'bunch', { X: 'dig', TE: 'flat', Y: 'corner', Z: 'deepout', RB: 'block' }, { cat: 'MEDIUM', con: 'flood', hot: 'TE' });
P('SMASH', 'spread', { X: 'hitch', Y: 'corner', W: 'corner', Z: 'hitch', RB: 'check' }, { cat: 'MEDIUM', con: 'corner', hot: 'X' });
P('DAGGER', 'pistol', { X: 'dig', Y: 'seam', TE: 'cross', Z: 'curl', RB: 'swing' }, { cat: 'MEDIUM', con: 'dig', hot: 'TE' });
P('LEVELS', 'empty', { X: 'dig', Y: 'cross', RB: 'cross', W: 'dig', Z: 'go' }, { cat: 'MEDIUM', con: 'dig', hot: 'Y' });
P('TEXAS', 'ace', { X: 'post', Y: 'dig', TE: 'seam', Z: 'curl', RB: 'angle' }, { cat: 'MEDIUM', con: 'angle', hot: 'RB' });
P('DBL CURL FLAT', 'iform', { X: 'curl', TE: 'flat', Z: 'curl', FB: 'flat', RB: 'block' }, { cat: 'MEDIUM', con: 'curl', hot: 'FB' });
P('Y CORNER', 'ace2', { X: 'dig', TE2: 'cross', TE: 'corner', Z: 'hitch', RB: 'swing' }, { cat: 'MEDIUM', con: 'corner', hot: 'Z' });
P('DEEP OUTS', 'empty', { X: 'deepout', Y: 'seam', RB: 'flat', W: 'seam', Z: 'deepout' }, { cat: 'MEDIUM', con: 'out', hot: 'RB' });
// ---- deep
P('FOUR VERTS', 'spread', { X: 'go', Y: 'seam', W: 'seam', Z: 'go', RB: 'check' }, { cat: 'DEEP', con: 'go', hot: 'RB' });
P('DEEP POSTS', 'ace', { X: 'post', Y: 'deepcross', TE: 'hitch', Z: 'post', RB: 'swing' }, { cat: 'DEEP', con: 'post', hot: 'TE' });
P('POST CORNER', 'trips', { X: 'post', Y: 'cross', W: 'post', Z: 'corner', RB: 'check' }, { cat: 'DEEP', con: 'post', hot: 'Y' });
P('SLUGGO SEAM', 'spread', { X: 'sluggo', Y: 'seam', W: 'slant', Z: 'sluggo', RB: 'check' }, { cat: 'DEEP', con: 'go', hot: 'W' });
P('BUNCH WHEEL', 'bunch', { X: 'post', TE: 'wheel', Y: 'deepcross', Z: 'slant', RB: 'check' }, { cat: 'DEEP', con: 'wheel', hot: 'Z' });
P('OUT & UP', 'empty', { X: 'outup', Y: 'hitch', RB: 'stick', W: 'post', Z: 'outup' }, { cat: 'DEEP', con: 'go', hot: 'Y' });
P('YANKEE SHOT', 'pistol', { X: 'post', Y: 'block', TE: 'block', Z: 'deepcross', RB: 'flat' }, { cat: 'DEEP', con: 'post', hot: 'RB', type: 'pa' });
P('HAIL MARY', 'trips', { X: 'go', Y: 'go', W: 'go', Z: 'go', RB: 'block' }, { cat: 'DEEP', con: 'hail', hot: 'W' });
// ---- play action
P('PA BOOT', 'iform', { X: 'deepcross', TE: 'flat', Z: 'comeback', FB: 'flat', RB: 'block' }, { cat: 'P-ACTION', type: 'pa', con: 'flood', hot: 'TE', boot: 1 });
P('PA DEEP POST', 'iform', { X: 'post', TE: 'cross', Z: 'go', FB: 'block', RB: 'block' }, { cat: 'P-ACTION', type: 'pa', con: 'post', hot: 'TE' });
P('PA CROSSERS', 'ace2', { X: 'deepcross', TE2: 'block', TE: 'cross', Z: 'post', RB: 'block' }, { cat: 'P-ACTION', type: 'pa', con: 'cross', hot: 'TE' });
P('PA SEAMS', 'ace', { X: 'go', Y: 'seam', TE: 'seam', Z: 'curl', RB: 'block' }, { cat: 'P-ACTION', type: 'pa', con: 'go', hot: 'Z' });
P('PA GUN CORNER', 'pistol', { X: 'curl', Y: 'corner', TE: 'corner', Z: 'dig', RB: 'flat' }, { cat: 'P-ACTION', type: 'pa', con: 'corner', hot: 'RB' });
P('PA GL ROLLOUT', 'goal', { TE2: 'cross', TE: 'flat', Z: 'corner', FB: 'flat', RB: 'block' }, { cat: 'P-ACTION', type: 'pa', con: 'flat', hot: 'TE', boot: 1 });
// ---- screens and RPO
P('RB SCREEN', 'spread', { X: 'go', Y: 'block', W: 'block', Z: 'go', RB: 'screen' }, { cat: 'SCREEN', type: 'screen', con: 'screen', hot: 'RB' });
P('BUBBLE SCREEN', 'trips', { X: 'slant', Y: 'bubble', W: 'block', Z: 'block', RB: 'block' }, { cat: 'SCREEN', type: 'screen', con: 'screen', hot: 'Y', quick: 1 });
P('TUNNEL SCREEN', 'bunch', { X: 'tunnel', TE: 'go', Y: 'go', Z: 'curl', RB: 'swing' }, { cat: 'SCREEN', type: 'screen', con: 'screen', hot: 'X', quick: 1 });
P('SLIP SCREEN', 'ace', { X: 'go', Y: 'dig', TE: 'block', Z: 'go', RB: 'screen' }, { cat: 'SCREEN', type: 'screen', con: 'screen', hot: 'RB' });
P('RPO SLANT', 'spread', { X: 'slant', Y: 'slant', W: 'bubble', Z: 'hitch' }, { cat: 'SCREEN', type: 'rpo', run: 'iz', side: 1, con: 'rpo', hot: 'X' });
P('RPO STICK', 'trips', { X: 'slant', Y: 'stick', W: 'flat', Z: 'hitch' }, { cat: 'SCREEN', type: 'rpo', run: 'iz', side: -1, con: 'rpo', hot: 'Y' });
// ---- runs
R('INSIDE ZONE', 'ace', 'iz'); R('OUTSIDE ZONE', 'ace', 'oz'); R('POWER', 'iform', 'power'); R('COUNTER', 'iform', 'counter');
R('ISO DIVE', 'iform', 'dive'); R('TOSS SWEEP', 'iform', 'toss'); R('FB DIVE', 'iform', 'dive', { car: 'FB' });
R('POWER O', 'ace2', 'power'); R('COUNTER TREY', 'ace2', 'counter'); R('STRETCH', 'ace2', 'oz'); R('CRACK TOSS', 'ace2', 'toss');
R('GUN ZONE', 'spread', 'iz'); R('DRAW', 'spread', 'draw'); R('GUN STRETCH', 'spread', 'oz'); R('QB DRAW', 'spread', 'qbdraw', { car: 'QB' });
R('TRIPS DRAW', 'trips', 'draw', { side: -1 }); R('JET SWEEP', 'trips', 'jet', { car: 'Y', side: -1 }); R('TRIPS POWER', 'trips', 'power');
R('BUNCH TOSS', 'bunch', 'toss'); R('BUNCH ZONE', 'bunch', 'iz'); R('QB POWER', 'empty', 'qbpower', { car: 'QB' }); R('EMPTY QB DRAW', 'empty', 'qbdraw', { car: 'QB' });
R('PISTOL ZONE', 'pistol', 'iz'); R('PISTOL COUNTER', 'pistol', 'counter'); R('PISTOL SWEEP', 'pistol', 'sweep');
R('GL POWER', 'goal', 'power'); R('GL DIVE', 'goal', 'dive', { car: 'FB' }); R('GL TOSS', 'goal', 'toss'); R('QB SNEAK', 'goal', 'sneak', { car: 'QB' });
R('ACE SWEEP', 'ace', 'sweep'); R('ACE DRAW', 'ace', 'draw');
R('READ OPTION', 'spread', 'read', { type: 'option', cat: 'OPTION' }); R('PISTOL READ', 'pistol', 'read', { type: 'option', cat: 'OPTION' });
R('SPEED OPTION', 'pistol', 'speed', { type: 'option', cat: 'OPTION' }); R('TRIPS OPTION', 'trips', 'speed', { type: 'option', cat: 'OPTION' });
R('I TRIPLE OPT', 'iform', 'speed', { type: 'option', cat: 'OPTION' });

for (const p of plays) {
  if (p.type === 'run' || p.type === 'option') { p.con = p.run; for (const s in FORMATIONS[p.f].s) if (!p.r[s]) p.r[s] = 'block'; }
  if (!p.car) p.car = 'RB';
}
export const PLAYS = plays;
export const CATS = ['ALL', 'RUN', 'OPTION', 'SHORT', 'MEDIUM', 'DEEP', 'P-ACTION', 'SCREEN'];
export const SPECIAL = {
  kneel: { id: 'kneel', n: 'KNEEL DOWN', f: 'goal', type: 'kneel', cat: 'CLOCK', r: {}, car: 'QB' },
  spike: { id: 'spike', n: 'SPIKE BALL', f: 'spread', type: 'spike', cat: 'CLOCK', r: {}, car: 'QB' },
};
export const isRun = (p) => p.type === 'run' || p.type === 'option';
export const playById = (id, custom = []) => custom.find((p) => p.id === id) || plays.find((p) => p.id === id);
/** Mirror a play left/right. */
export const flipPlay = (p) => ({ ...p, flip: !p.flip });

/** Absolute offsets of every slot for a play. Returns [{slot,pos,x,y,route}] */
export function layout(play) {
  const f = FORMATIONS[play.f], m = play.flip ? -1 : 1, out = [{ slot: 'QB', pos: 'QB', x: f.qb, y: 0 }];
  for (const s in OL) out.push({ slot: s, pos: 'OL', x: OL[s][0], y: OL[s][1] * m });
  for (const s in f.s) out.push({ slot: s, pos: SLOT_POS[s], x: f.s[s][0], y: f.s[s][1] * m, route: play.r[s] || 'block' });
  return out;
}
/** Converts a named route to absolute way-points from a start position. */
export function routePath(route, x0, y0, ballY, los) {
  const r = ROUTES[route]; if (!r || !r.pts.length) return [];
  const o = y0 >= ballY ? 1 : -1;
  // Depth is measured from the line, so motion or backfield alignment does not shorten a route.
  const bx = Math.max(x0, los - 3);
  return r.pts.map(([u, w]) => ({ x: bx + u, y: Math.max(1.2, Math.min(FIELD_W - 1.2, y0 + w * o)) }));
}
/** Where the run is designed to hit, relative to the ball. */
export const RUN_HOLES = {
  iz: [[1, 1], [5, 1.5]], oz: [[-1.5, 5], [2, 8.5]], power: [[0, 3.4], [4, 4.6]], counter: [[0, 3.6], [4, 4.8]], dive: [[1, .7], [5, .6]],
  toss: [[-3.4, 7], [1, 10.5]], sweep: [[-3, 6.5], [2, 10.5]], draw: [[0, .8], [5, 1]], qbdraw: [[0, .6], [5, 0]], qbpower: [[0, 3.4], [4, 4.4]],
  jet: [[-3, 7], [2, 12]], sneak: [[1, .4], [3, .4]], read: [[1, -1], [5, -1.5]], speed: [[-3, 7], [2, 9]],
};
