// Keyboard + multi-touch pointer state in virtual (pixel-art) coordinates.
export const input = { keys: new Set(), pressed: new Set(), released: new Set(), typed: '', wheel: 0, x: -99, y: -99, down: false, justDown: false, justUp: false, sx: 0, sy: 0, moved: 0, touch: false, ptrs: new Map(), scale: 1, left: 0, top: 0, any: false, right: false };
const PREVENT = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab', 'Backspace']);
export function initInput(cv) {
  const pos = (e) => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * cv.width / r.width, (e.clientY - r.top) * cv.height / r.height]; };
  addEventListener('keydown', (e) => { if (e.metaKey || e.ctrlKey) return; if (document.activeElement && document.activeElement.tagName === 'INPUT') return; if (PREVENT.has(e.code)) e.preventDefault(); input.any = true; if (!e.repeat) { input.keys.add(e.code); input.pressed.add(e.code); } else if (e.code.startsWith('Arrow')) input.pressed.add(e.code); });
  addEventListener('keyup', (e) => { input.keys.delete(e.code); input.released.add(e.code); });
  addEventListener('blur', () => { input.keys.clear(); input.ptrs.clear(); input.down = false; input.blurred = true; });
  cv.addEventListener('pointerdown', (e) => { e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch { /* synthetic pointers cannot be captured */ } const [x, y] = pos(e); input.any = true; input.touch = e.pointerType === 'touch'; input.right = e.button === 2; input.ptrs.set(e.pointerId, { x, y, sx: x, sy: y, t: performance.now(), id: e.pointerId, role: null, fresh: true }); Object.assign(input, { x, y, sx: x, sy: y, down: true, justDown: true, moved: 0, t0: performance.now() }); }, { passive: false });
  cv.addEventListener('pointermove', (e) => { const [x, y] = pos(e), p = input.ptrs.get(e.pointerId); if (p) { p.x = x; p.y = y; } if (input.down) input.moved = Math.max(input.moved, Math.hypot(x - input.sx, y - input.sy)); input.dx = x - input.x; input.dy = y - input.y; input.x = x; input.y = y; });
  const up = (e) => { const [x, y] = pos(e); const p = input.ptrs.get(e.pointerId); if (p) { p.up = true; input.ptrs.delete(e.pointerId); (input.ups ||= []).push(p); } input.x = x; input.y = y; if (!input.ptrs.size) { input.down = false; input.justUp = true; } };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('wheel', (e) => { e.preventDefault(); input.wheel += Math.sign(e.deltaY) * Math.min(40, Math.abs(e.deltaY)); }, { passive: false }); cv.addEventListener('contextmenu', (e) => e.preventDefault());
}
export function endFrame() { input.pressed.clear(); input.released.clear(); input.justDown = input.justUp = false; input.wheel = 0; input.any = false; input.blurred = false; input.ups = []; for (const p of input.ptrs.values()) p.fresh = false; }
export const key = (...c) => c.some((k) => input.keys.has(k));
export const hit = (...c) => c.some((k) => input.pressed.has(k));
