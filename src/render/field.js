// Pre-rendered turf, markings, end zones, stands and goal posts.
import { text, textW } from './font.js';
import { dark, light, mix, lum, ink } from './color.js';
export const PX = 8, PY = 5, PZ = 6, MX = 56, TOP = 104, BOT = 46, FH = Math.round(53.33 * PY), WW = 120 * PX + MX * 2, WH = TOP + FH + BOT;
export const wx = (x) => MX + x * PX, wy = (y) => TOP + y * PY;
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
let seed = 1; const R = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const TURF = { clear: ['#3f8f3a', '#37822f', '#4a9b43', '#2d7027'], rain: ['#35793a', '#2d6c33', '#3f8642', '#255c2b'], snow: ['#dfe8ee', '#d0dce6', '#f3f8fb', '#a9bcc9'], night: ['#2f7d3c', '#286f34', '#3a8c48', '#1f5a2a'] };
export function buildField(home, wtype, night, level = 3, title) {
  seed = 77 + home.abbr.charCodeAt(0) * 31; const [cv, c] = mk(WW, WH), G = TURF[wtype === 'clear' && night ? 'night' : wtype] || TURF.clear, snow = wtype === 'snow', line = snow ? '#ffffff' : '#eaf2e2';
  c.fillStyle = snow ? '#b9c6cf' : '#2a5c2c'; c.fillRect(0, 0, WW, WH);
  for (let i = -1; i < 25; i++) { c.fillStyle = G[i & 1]; c.fillRect(wx(i * 5), TOP - 14, 5 * PX, FH + 28); }
  for (let i = 0; i < 9000; i++) { const x = R() * WW, y = TOP - 14 + R() * (FH + 28); c.fillStyle = G[R() < .5 ? 2 : 3]; c.fillRect(x | 0, y | 0, R() < .3 ? 2 : 1, 1); }
  // mown shading where stripes meet
  c.globalAlpha = .06; c.fillStyle = '#000'; for (let i = 0; i < 24; i += 2) for (let y = 0; y < FH; y += 2) c.fillRect(wx(i * 5), TOP + y, 5 * PX, 1); c.globalAlpha = 1;
  // end zones
  for (const s of [0, 1]) { const x = wx(s ? 110 : 0), w = 10 * PX, c1 = snow ? mix(home.c1, '#ffffff', .45) : home.c1; c.fillStyle = c1; c.fillRect(x, TOP, w, FH); c.fillStyle = dark(c1, .16); for (let k = -FH; k < w; k += 16) for (let y = 0; y < FH; y++) { const q = k + y, a = Math.max(0, q), b = Math.min(w, q + 7); if (b > a && (y & 1)) c.fillRect(x + a, TOP + y, b - a, 1); }
    const nm = home.name, k = textW(nm, 'big', 5) < FH - 14 ? 5 : textW(nm, 'big', 4) < FH - 10 ? 4 : 3, [tc, t] = mk(FH, 7 * k + 4); const ic = Math.abs(lum(home.c2) - lum(home.c1)) > .22 ? home.c2 : ink(home.c1); text(t, nm, FH / 2, 1, ic, { k, a: .5, sh: dark(home.c1, .55) }); c.save(); c.translate(x + w / 2, TOP + FH / 2); c.rotate(s ? Math.PI / 2 : -Math.PI / 2); c.drawImage(tc, -FH / 2 | 0, -(7 * k + 4) / 2 | 0); c.restore(); }
  // markings
  c.fillStyle = line; c.fillRect(wx(0) - 3, TOP - 3, 120 * PX + 6, 3); c.fillRect(wx(0) - 3, TOP + FH, 120 * PX + 6, 3); c.fillRect(wx(0) - 3, TOP, 3, FH); c.fillRect(wx(120), TOP, 3, FH);
  for (let y = 10; y <= 110; y += 5) { c.fillRect(wx(y) - (y % 100 === 10 ? 1 : 0), TOP, y % 100 === 10 ? 3 : 1, FH); }
  for (let y = 11; y < 110; y++) { if (y % 5 === 0) continue; for (const h of [0.4, 23.58, 29.75, 52.2]) c.fillRect(wx(y), wy(h), 1, h > 1 && h < 50 ? 4 : 3); } for (let y = 15; y < 110; y += 5) for (const h of [23.58, 29.75]) c.fillRect(wx(y) - 1, wy(h) + 1, 3, 1);
  c.globalAlpha = snow ? .5 : .85; const nc = snow ? '#7f95a5' : '#e8f0de'; for (let y = 20; y <= 100; y += 10) { const n = String(y <= 60 ? y - 10 : 110 - y); for (const yy of [wy(9) - 7, wy(44) - 7]) { text(c, n[0], wx(y) - 4, yy, nc, { k: 2, a: 1 }); text(c, n[1], wx(y) + 5, yy, nc, { k: 2 }); if (y !== 60) { const d = y < 60 ? -1 : 1; for (let q = 0; q < 4; q++) c.fillRect(wx(y) + d * (17 + q), yy + 4 + q, 1, 7 - q * 2); } } } c.globalAlpha = 1;
  // midfield crest
  const cx = wx(60), cy = TOP + FH / 2, a1 = snow ? .55 : .92; c.globalAlpha = a1; for (let y = -26; y <= 26; y++) { const w = Math.round(Math.sqrt(1 - (y / 26.5) ** 2) * 40); c.fillStyle = Math.abs(y) > 22 || false ? home.c2 : home.c1; c.fillRect(cx - w, cy + y, w * 2, 1); if (Math.abs(y) <= 22) { c.fillStyle = home.c2; c.fillRect(cx - w, cy + y, 4, 1); c.fillRect(cx + w - 4, cy + y, 4, 1); } } text(c, home.abbr, cx, cy - 10, ink(home.c1), { k: 3, a: .5, sh: dark(home.c1, .6) }); c.globalAlpha = 1; if (title) text(c, title, cx, cy + 32, home.c2, { a: .5, sh: '#14111d' });
  // sideline aprons, wall with boards
  c.fillStyle = snow ? '#c3ced6' : '#a35a3a'; c.fillRect(0, TOP - 24, WW, 10); c.fillStyle = snow ? '#aebbc5' : '#8d4a2f'; c.fillRect(0, TOP - 24, WW, 2); for (let x = 0; x < WW; x += 1) if (x % 3 === 0) c.fillRect(x, TOP - 19, 1, 1);
  c.fillStyle = dark(home.c1, .45); c.fillRect(0, TOP - 38, WW, 14); c.fillStyle = light(home.c1, .1); c.fillRect(0, TOP - 38, WW, 2); const ads = ['BOLT COLA', 'MEGABYTE TV', home.city, 'IRON OAT BARS', 'PIXEL MOTORS', home.name, 'RADIO 88.8', 'GRIDIRON FM']; for (let x = 10, i = 0; x < WW - 60; i++) { const t = ads[i % ads.length], w = textW(t) + 14; c.fillStyle = i % 2 ? '#e9e4d2' : home.c2; c.fillRect(x, TOP - 35, w, 10); text(c, t, x + 7, TOP - 33, i % 2 ? '#2a2438' : ink(home.c2)); x += w + 12; }
  // near side: apron, wall lip
  c.fillStyle = snow ? '#c3ced6' : '#a35a3a'; c.fillRect(0, TOP + FH + 14, WW, 8); c.fillStyle = dark(home.c1, .45); c.fillRect(0, TOP + FH + 22, WW, 5); c.fillStyle = light(home.c1, .1); c.fillRect(0, TOP + FH + 22, WW, 1);
  return cv;
}
/** Three crowd frames: calm, half up, everybody up. Attendance follows fan support. */
export function buildCrowd(home, away, fill, night) {
  const H = TOP - 38, out = []; const shirts = [home.c1, home.c1, home.c1, home.c2, light(home.c1, .35), '#d8d3c4', '#5a607a', away.c1, '#8e3a3a', '#3b5d8a'], skin = ['#e8b088', '#c48a58', '#8a5834', '#5c3822'];
  const people = []; seed = 991; for (let r = 0; r < Math.ceil(H / 8) + 1; r++) for (let x = (r & 1) * 4; x < WW; x += 8) { const ais = (x / 8 | 0) % 24; if (ais === 0 || ais === 1) continue; if (R() > fill) continue; people.push([x + (R() * 2 | 0), H - r * 8 - 9, shirts[R() * shirts.length | 0], skin[R() * 4 | 0], R(), R()]); }
  for (let f = 0; f < 4; f++) { const [cv, c] = mk(WW, H); c.fillStyle = night ? '#1a1b30' : '#4c5068'; c.fillRect(0, 0, WW, H); for (let y = 0; y < H; y += 8) { c.fillStyle = night ? '#24263f' : '#5d627d'; c.fillRect(0, H - y - 3, WW, 2); } c.fillStyle = night ? '#2f3150' : '#767b96'; for (let x = 0; x < WW; x += 192) c.fillRect(x, 0, 14, H);
    for (const [x, y, s, k, a, b] of people) { const up = f === 3 ? 3 : f === 2 ? (a < .6 ? 2 : 0) : f === 1 ? (a < .18 ? 1 : 0) : 0, arms = f >= 2 && b < (f === 3 ? .7 : .4), Y = y - up; c.fillStyle = '#14111d'; c.fillRect(x, Y - 1, 6, 10); c.fillStyle = s; c.fillRect(x + 1, Y + 4, 4, 5); c.fillStyle = k; c.fillRect(x + 1, Y, 4, 4); if (arms) { c.fillRect(x, Y - 1, 1, 5); c.fillRect(x + 5, Y - 1, 1, 5); } if (b > .8) { c.fillStyle = home.c2; c.fillRect(x + 1, Y - 1, 4, 2); } else if (b > .35) { c.fillStyle = a > .5 ? '#2a2026' : '#6b4526'; c.fillRect(x + 1, Y - 1, 4, 1); } } if (night) { c.globalAlpha = .28; c.fillStyle = '#0a0c24'; c.fillRect(0, 0, WW, H); c.globalAlpha = 1; } out.push(cv); }
  return out;
}
export function drawPost(ctx, sx, sy, far) { // sx,sy: screen position of the post base
  const y = '#ffd84a', d = '#c99a1e', o = '#14111d', H = Math.round(3.33 * PZ), half = Math.round(3.08 * PY), up = 58, k = far ? 1 : -1; const r = (c, x, yy, w, h) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(yy), w, h); };
  r(o, sx - 2, sy - H - 1, 5, H + 2); r(y, sx - 1, sy - H, 3, H); r(d, sx + 1, sy - H, 1, H);
  for (let i = -half; i <= half; i++) { const x = sx - i * k * .32; r(o, x - 1, sy - H + i - 1, 4, 3); } for (let i = -half; i <= half; i++) { const x = sx - i * k * .32; r(y, x, sy - H + i, 2, 1); }
  for (const s of [-1, 1]) { const x = sx - s * half * k * .32, b = sy - H + s * half; r(o, x - 1, b - up - 1, 4, up + 2); r(s < 0 ? d : y, x, b - up, 2, up); r('#e8503a', x + 2 , b - up, 3, 2); }
}
