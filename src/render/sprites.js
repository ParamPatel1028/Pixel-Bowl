// Procedural pixel-art footballers. A tiny skeleton is posed per frame, rasterised to a
// 30x30 grid, shaded and outlined, then packed into an atlas per uniform + skin + build.
import { dark, light, lum, mix, hex } from './color.js';
export const FR = 30, OX = 15, OY = 27; // frame size and foot anchor
const SKIN = [['#f0b88a', '#c98a5e'], ['#c98a55', '#9c6539'], ['#8d5a34', '#693f22'], ['#5f3a22', '#432614']];
// leg: [foot x, foot y(up)], arm: [elbow x, elbow y, hand x, hand y] relative to shoulder
const run = [], N = 8; for (let i = 0; i < N; i++) { const a = i / N * 6.283, s = Math.sin(a), c = Math.cos(a); run.push({ lean: 2, bob: Math.abs(c) > .7 ? 1 : 0, l: [[Math.round(s * 5), c > .2 ? Math.round(c * 3.4) : 0], [Math.round(-s * 5), c < -.2 ? Math.round(-c * 3.4) : 0]], a: [[-s * 2.4, 2, -s * 4 + 1, 3 - Math.abs(s)], [s * 2.4, 2, s * 4 + 1, 3 - Math.abs(s)]] }); }
const P = {
  idle0: { l: [[-2, 0], [2, 0]], a: [[-1, 2, 0, 4], [1, 2, 1, 4]] }, idle1: { bob: 1, crouch: 1, l: [[-2, 0], [2, 0]], a: [[-1, 2, 0, 4], [1, 2, 1, 4]] },
  set0: { crouch: 3, lean: 4, l: [[-4, 0], [1, 0]], a: [[1, 3, 3, 7], [0, 2, 2, 4]] }, set1: { crouch: 2, lean: 3, l: [[-3, 0], [2, 0]], a: [[1, 2, 2, 4], [1, 2, 3, 3]] },
  ready: { crouch: 2, lean: 1, l: [[-3, 0], [3, 0]], a: [[0, 2, 3, 2], [1, 2, 4, 2]] },
  throw0: { lean: -1, l: [[-3, 0], [3, 0]], a: [[2, 0, 4, -2], [-3, -1, -4, -5]], ball: 'h1' }, throw1: { lean: 1, l: [[-3, 0], [4, 0]], a: [[-1, 2, -2, 3], [2, -3, 5, -5]] }, throw2: { lean: 3, l: [[-4, 1], [4, 0]], a: [[-1, 2, -2, 3], [3, 1, 5, 3]] },
  hold0: { l: [[-2, 0], [3, 0]], a: [[1, 2, 4, 1], [2, 2, 4, 1]], ball: 'h1', crouch: 1 },
  catch0: { lean: 1, l: [[-3, 1], [3, 0]], a: [[2, -2, 4, -6], [3, -2, 6, -5]] }, catch1: { bob: 3, lean: 0, l: [[-3, 2], [2, 1]], a: [[1, -3, 3, -8], [2, -3, 5, -7]] },
  block0: { crouch: 1, lean: 3, l: [[-4, 0], [2, 0]], a: [[3, 0, 6, -1], [3, 1, 6, 1]] }, block1: { crouch: 2, lean: 3, l: [[-3, 0], [3, 1]], a: [[3, 0, 5, -1], [3, 1, 5, 1]] },
  juke0: { crouch: 2, lean: -2, l: [[-5, 0], [4, 1]], a: [[-2, 1, -4, 1], [2, 1, 3, 2]] }, stiff0: { lean: 2, l: [[-4, 1], [4, 0]], a: [[4, 0, 8, -1], [0, 2, 1, 3]] },
  cele0: { l: [[-2, 0], [2, 0]], a: [[-3, -2, -4, -7], [3, -2, 4, -7]] }, cele1: { bob: 4, l: [[-3, 1], [3, 2]], a: [[-3, -3, -5, -7], [3, -3, 5, -7]] },
  kick0: { lean: -2, l: [[-6, 3], [1, 0]], a: [[2, 1, 4, 0], [-2, 1, -4, 1]] }, kick1: { lean: -3, l: [[7, 5], [-1, 0]], a: [[2, 1, 4, 2], [-3, 0, -5, -2]] }, kneel0: { crouch: 4, l: [[-5, 0], [3, 0]], a: [[2, 2, 4, 5], [1, 2, 3, 5]] },
  stum0: { crouch: 2, lean: 5, l: [[-5, 1], [1, 0]], a: [[3, 2, 6, 3], [2, 3, 4, 5]] },
  fall0: { rot: 45, l: [[-4, 1], [3, 1]], a: [[3, -1, 6, -2], [2, 0, 5, 1]] }, down0: { rot: 90, l: [[-2, 1], [2, 0]], a: [[2, -2, 3, -5], [2, 0, 4, 0]] }, dive0: { rot: 80, l: [[-3, 1], [2, 1]], a: [[2, -3, 3, -7], [3, -2, 4, -6]] },
  walk0: { l: [[-3, 0], [3, 1]], a: [[1, 2, 2, 4], [-1, 2, -1, 4]] }, walk1: { l: [[0, 1], [0, 0]], a: [[0, 2, 1, 4], [0, 2, 1, 4]], bob: 1 },
};
run.forEach((r, i) => { P['run' + i] = r; P['car' + i] = { ...r, a: [r.a[0], [2, 2, 4, 1]], ball: 'h1' }; });
P.carjuke = { ...P.juke0, a: [P.juke0.a[0], [2, 2, 4, 1]], ball: 'h1' }; P.carstiff = { ...P.stiff0, a: [P.stiff0.a[0], [1, 2, 3, 2]], ball: 'h1' }; P.carcele = { ...P.cele0, ball: 'h1' };
export const POSES = Object.keys(P); const IDX = Object.fromEntries(POSES.map((k, i) => [k, i]));

function raster(pose, bulk) {
  const g = new Uint8Array(FR * FR), put = (x, y, c) => { x = Math.round(x); y = Math.round(y); if (x > 0 && y > 0 && x < FR - 1 && y < FR - 1) g[y * FR + x] = c; };
  const rect = (x, y, w, h, c) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) put(x + i, y + j, c); };
  const line = (x0, y0, x1, y1, w, c, c2, at = .5) => { const n = Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))) || 1; for (let i = 0; i <= n; i++) { const t = i / n, col = c2 && t > at ? c2 : c, x = Math.round(x0 + (x1 - x0) * t), y = Math.round(y0 + (y1 - y0) * t); for (let q = 0; q < w; q++) put(x + q, y, col); } };
  // colours: 1 helmet 2 helmet shade 3 stripe 4 mask 5 skin 6 skin sh 7 jersey 8 jersey sh 9 number 10 pants 11 pants sh 12 shoe 13 ball 14 ball sh 15 sock
  const cr = pose.crouch || 0, bob = pose.bob || 0, lean = pose.lean || 0, hx = OX - Math.round(lean * .3), hy = OY - 7 + cr - bob, w = bulk ? 9 : 7, sx = hx + Math.round(lean * .7), sy = hy - 6;
  const leg = (f, back) => { const c = back ? 11 : 10, kx = hx + f[0] * .45 + (f[1] > 1 ? 1.4 : .3), ky = hy + (OY - hy) * .5 - f[1] * .3, fx = hx + f[0], fy = OY - 1 - f[1] - (pose.bob > 2 ? pose.bob : 0); line(hx - 1, hy, kx - 1, ky, bulk ? 4 : 3, c); line(kx - 1, ky, fx - 1, fy - 1, 3, c, 15, .35); rect(fx - 1, fy, 4, 2, 12); };
  const arm = (a, back) => { const x = sx + (back ? 2 : -1), y = sy + 1, c = back ? 8 : 7; line(x, y, x + a[0], y + a[1], bulk ? 3 : 2, c); line(x + a[0], y + a[1], x + a[2], y + a[3], 2, back ? 6 : 5); rect(x + a[2], y + a[3], 2, 2, back ? 6 : 5); return [x + a[2], y + a[3]]; };
  const hb = arm(pose.a[0], true); leg(pose.l[1], true); leg(pose.l[0], false);
  // torso, sheared by the lean
  for (let j = 0; j < 7; j++) { const t = 1 - j / 6, x = Math.round(hx + (sx - hx) * t - w / 2 + .5), ww = j < 2 ? w + 1 : j > 4 ? w - 1 : w; for (let i = 0; i < ww; i++) put(x + i - (j < 2 ? .4 : 0), sy + j, i < 2 || j === 6 ? 8 : 7); if (j === 6) for (let i = 0; i < ww; i++) put(x + i, sy + j, 11); }
  rect(sx - 1, sy + 2, 1, 3, 9); rect(sx + 1, sy + 2, 1, 3, 9);
  // helmet
  const X = sx - 3 + Math.round(lean * .35), Y = sy - 8, H = ['.11111..', '1111111.', '33333331', '1111111.', '2111554.', '2111544.', '.221144.']; H.forEach((r, j) => { for (let i = 0; i < r.length; i++) if (r[i] !== '.') put(X + i, Y + 1 + j, +r[i]); }); if (lum) { put(X + 2, Y + 1, 1); }
  const hf = arm(pose.a[1], false); if (pose.ball) { const [bx, by] = pose.ball === 'h1' ? hf : hb; rect(bx, by - 1, 4, 3, 13); put(bx + 1, by, 14); put(bx + 2, by, 14); put(bx - 1, by, 13); put(bx + 4, by, 13); }
  if (pose.rot) { const o = new Uint8Array(FR * FR), r = pose.rot * Math.PI / 180, c = Math.cos(r), s = Math.sin(r), cx = OX, cy = OY - 9; for (let y = 1; y < FR - 1; y++) for (let x = 1; x < FR - 1; x++) { const dy = y - (pose.rot > 60 ? OY - 4 : OY - 8), dx = x - cx, ux = Math.round(cx + dx * c + dy * s), uy = Math.round(cy - dx * s + dy * c); if (ux > 0 && uy > 0 && ux < FR && uy < FR) o[y * FR + x] = g[uy * FR + ux]; } return o; }
  return g;
}
const grids = {}; const grid = (k, bulk) => (grids[k + bulk] ??= raster(P[k], bulk));
const atlases = new Map();
export function uniform(team, away) {
  const c1 = team.c1, c2 = team.c2, white = '#f1efe6', jersey = away ? white : c1, pants = away ? (lum(c1) > .75 ? '#3a3f52' : c1) : lum(c2) > .3 ? c2 : '#d6d3c8', num = away ? (lum(c1) > .75 ? '#3a3f52' : c1) : lum(c1) > .6 ? '#1b1a26' : '#ffffff';
  return { key: jersey + pants + c1 + c2, helmet: c1, stripe: c2, jersey, pants, num, mask: lum(c2) > .8 ? '#8b90a0' : c2 };
}
export const REF = { key: 'ref', helmet: '#f1efe6', stripe: '#1b1a26', jersey: '#f1efe6', pants: '#f1efe6', num: '#1b1a26', mask: '#d8a070', ref: 1 };
export function atlas(u, skin, bulk) {
  const key = u.key + skin + (bulk ? 'b' : ''); let a = atlases.get(key); if (a) return a;
  const cv = document.createElement('canvas'); cv.width = FR * POSES.length; cv.height = FR * 2; const c = cv.getContext('2d'), im = c.createImageData(cv.width, cv.height), S = SKIN[skin % 4];
  const pal = [null, u.helmet, dark(u.helmet, .32), u.stripe, u.mask, S[0], S[1], u.jersey, dark(u.jersey, lum(u.jersey) > .7 ? .22 : .32), u.num, u.pants, dark(u.pants, lum(u.pants) > .7 ? .22 : .34), '#24222e', '#9a5426', '#f4e9d8', '#eceae0'].map((h) => h && hex(h)), out = hex('#14111d');
  POSES.forEach((k, pi) => { const g = grid(k, bulk ? 1 : 0); for (let y = 0; y < FR; y++) for (let x = 0; x < FR; x++) {
    let v = g[y * FR + x], col = v && pal[v]; if (u.ref && (v === 7 || v === 8) && x % 2) col = out; if (u.ref && (v === 10 || v === 11 || v === 15)) col = [28, 26, 38]; if (!v) { const n = (x > 0 && g[y * FR + x - 1]) || (x < FR - 1 && g[y * FR + x + 1]) || (y > 0 && g[(y - 1) * FR + x]) || (y < FR - 1 && g[(y + 1) * FR + x]); if (n) col = out; }
    if (col) for (const f of [0, 1]) { const i = ((y + f * FR) * cv.width + pi * FR + (f ? FR - 1 - x : x)) * 4; im.data[i] = col[0]; im.data[i + 1] = col[1]; im.data[i + 2] = col[2]; im.data[i + 3] = 255; } } });
  c.putImageData(im, 0, 0); if (atlases.size > 60) atlases.delete(atlases.keys().next().value); atlases.set(key, cv); return cv;
}
export function drawSprite(ctx, at, pose, x, y, face, k = 1) { const i = IDX[pose] ?? 0; ctx.drawImage(at, i * FR, face < 0 ? FR : 0, FR, FR, Math.round(x - (face < 0 ? FR - 1 - OX : OX) * k), Math.round(y - OY * k), FR * k, FR * k); }
/** Chooses the animation frame for a simulated player. */
export function poseFor(e, carrier, qb, phase, T) {
  const s = e.speed, c = e === carrier;
  if (e.down) return e.act === 'kneel' ? 'kneel0' : e.at < .13 ? 'fall0' : e.act === 'dive' ? 'dive0' : 'down0';
  if (e.act === 'throw' && e.at < .38) return e.at < .07 ? 'throw0' : e.at < .18 ? 'throw1' : 'throw2'; if (e.act === 'kick' && e.at < .5) return e.at < .1 ? 'kick0' : 'kick1'; if (e.act === 'cele') return c && e.at < .3 ? 'carcele' : (T * 3.4 + e.num * .2 | 0) % 2 ? 'cele1' : 'cele0'; if (e.act === 'dive' && e.at < .35) return 'dive0'; if (e.act === 'kneel') return 'kneel0'; if (e.act === 'stumble' && e.at < .6) return 'stum0';
  if (e.act === 'catch' && e.at < .34) return e.at < .22 ? 'catch1' : 'catch0'; if (e.jukeT > 0) return c ? 'carjuke' : 'juke0'; if (e.stiffT > 0) return 'carstiff'; if (e.eng) return (T * 5 + e.p.id | 0) % 2 ? 'block1' : 'block0';
  if (phase === 'pre' && e.act === 'set') return e.pos === 'OL' || e.pos === 'DL' ? 'set0' : e.pos === 'QB' ? 'ready' : e.side || e.pos === 'RB' ? 'ready' : 'set1';
  if (s < .8) return c ? 'hold0' : phase === 'dead' ? ((T * 1.5 + e.p.id * .37 | 0) % 2 ? 'idle1' : 'idle0') : 'ready'; if (s < 2.4) return c ? 'car' + (Math.floor(e.anim * 1.4) & 7) : (Math.floor(e.anim * 1.6) & 1 ? 'walk1' : 'walk0'); return (c ? 'car' : 'run') + (Math.floor(e.anim * 1.25) & 7);
}
export { P as POSE_DATA };
