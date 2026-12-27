// Two hand-drawn bitmap fonts (7px display, 5px small) with a cached text blitter.
const BIG = 'A0E11111F111111 B1E11111E11111E C0E11101010110E D1E11111111111E E1F10101E10101F F1F10101E101010 G0E11101711110F H1111111F111111 I07020202020207 J0702020202120C K11121418141211 L1010101010101F M111B1515111111 N11191513111111 O0E11111111110E P1E11111E101010 Q0E11111115120D R1E11111E141211 S0F10100E01011E T1F040404040404 U1111111111110E V11111111110A04 W111111151B1B11 X11110A040A1111 Y11110A04040404 Z1F01020408101F 00E11131519110E 1040C040404040E 20E11010608101F 31F02040201110E 402060A121F0202 51F101E0101110E 60608101E11110E 71F010204080808 80E11110E11110E 90E11110F01020C .00000000000303 ,00000000030102 !01010101010001 ?0E110106040004 -00000007000000 +0004041F040400 :00030300030300 /01010204081010 (01020202020201 )02010101010102 %18190204081303 \'01010200000000 "05050000000000 $040F140E051E04 &08140815120D00 #0A0A1F0A1F0A0A *00150E1F0E1500 =00000F000F0000 <00010204020100 >00040201020400 _0000000000001F ^040E1F00000000 ~001F0E04000000 @0E11171517100E |01010101010101 [03020202020203 ]03010101010103 ;00030300030102';
const SM = 'A699F99 BE9E9E C78887 DE999E EF8E8F FF8E88 G78B97 H99F99 I72227 J11196 K9ACA9 L8888F N9DBB9 O69996 PE9E88 Q699A5 RE9EA9 S7861E T72222 U99996 X99699 Y55222 ZF168F 069996 126227 2E168F 3E161E 499F11 5F8E1E 668E96 7F1244 869696 969716 .00001 ,00012 !11101 ?E1602 -00700 +02720 :01010 /11244 (12221 )21112 %91249 \'11000 "55000 $7C73E &4A4A5 #5F5F5 *52725 =07070 <12421 >42124 _0000F ^27000 ~72000 @69B87 |11111 [32223 ]31113 ;01012';
const parse = (src, n, h) => { const m = {}; for (const t of src.split(' ')) { const c = t[0], rows = []; for (let i = 0; i < h; i++) rows.push(parseInt(t.substr(1 + i * n, n), 16)); let mx = 0, mn = 31; for (const r of rows) for (let b = 0; b < 5; b++) if (r >> b & 1) { mx = Math.max(mx, b); mn = Math.min(mn, b); } if (mn > mx) mn = mx = 0; m[c] = { rows: rows.map((r) => r >> mn), w: mx - mn + 1 }; } return m; };
const F = { big: { g: parse(BIG, 2, 7), h: 7, sp: 3 }, sm: { g: parse(SM, 1, 5), h: 5, sp: 3 } };
const five = (rows) => ({ rows, w: 5 }); Object.assign(F.sm.g, { M: five([17, 27, 21, 17, 17]), V: five([17, 17, 10, 10, 4]), W: five([17, 17, 21, 27, 17]) });
F.sm.g['1'] = { rows: [2, 6, 2, 2, 7], w: 3 }; for (const d of '0123456789') if (F.big.g[d].w < 5) F.big.g[d] = { rows: F.big.g[d].rows, w: Math.max(3, F.big.g[d].w) };
export function textW(s, f = 'big', k = 1) { const g = F[f]; let w = 0; s = String(s).toUpperCase(); for (const c of s) w += (g.g[c] ? g.g[c].w : c === ' ' ? g.sp - 1 : 3) + 1; return Math.max(0, (w - 1) * k); }
const cache = new Map();
function render(s, col, f, k, shadow) {
  const g = F[f], w = textW(s, f), cv = document.createElement('canvas'), pad = shadow ? 1 : 0; cv.width = Math.max(1, (w + pad) * k); cv.height = (g.h + pad) * k; const c = cv.getContext('2d');
  const pass = (color, o) => { c.fillStyle = color; let x = o; for (const ch of s) { const q = g.g[ch]; if (!q) { x += (ch === ' ' ? g.sp - 1 : 3) + 1; continue; } for (let r = 0; r < g.h; r++) for (let b = 0; b < q.w; b++) if (q.rows[r] >> (q.w - 1 - b) & 1) c.fillRect((x + b) * k, (r + o) * k, k, k); x += q.w + 1; } };
  if (shadow) pass(shadow, 1); pass(col, 0); return cv;
}
/** align: 0 left, .5 centre, 1 right */
export function text(ctx, s, x, y, col = '#f4f1e4', { f = 'big', k = 1, a = 0, sh = null } = {}) {
  s = String(s).toUpperCase(); if (!s) return 0; const key = f + k + col + (sh || '') + '|' + s; let cv = cache.get(key);
  if (!cv) { if (cache.size > 1400) { let n = 500; for (const q of cache.keys()) { cache.delete(q); if (!--n) break; } } cv = render(s, col, f, k, sh); cache.set(key, cv); }
  ctx.drawImage(cv, Math.round(x - (cv.width - (sh ? k : 0)) * a), Math.round(y)); return cv.width;
}
export function wrap(s, w, f = 'big') { const out = []; let l = ''; for (const q of String(s).toUpperCase().split(' ')) { const t = l ? l + ' ' + q : q; if (textW(t, f) > w && l) { out.push(l); l = q; } else l = t; } if (l) out.push(l); return out; }
export function fit(s, w, f = 'big') { s = String(s).toUpperCase(); if (textW(s, f) <= w) return s; while (s.length > 1 && textW(s + '.', f) > w) s = s.slice(0, -1); return s.trim() + '.'; }
