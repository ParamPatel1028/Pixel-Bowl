export const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const to = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
export const mix = (a, b, t) => { const x = hex(a), y = hex(b); return '#' + x.map((v, i) => to(v + (y[i] - v) * t)).join(''); };
export const dark = (c, t = .3) => mix(c, '#0c0a18', t);
export const light = (c, t = .3) => mix(c, '#ffffff', t);
export const lum = (c) => { const [r, g, b] = hex(c); return (r * .3 + g * .59 + b * .11) / 255; };
export const dist3 = (a, b) => { const x = hex(a), y = hex(b); return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]); };
/** A readable ink for text on colour c. */
export const ink = (c) => (lum(c) > .55 ? '#15131f' : '#ffffff');
