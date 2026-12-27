// Browser helper: opens the built game and exposes small driving utilities.
import { playwright } from './pw.mjs'; const { chromium } = playwright;
export async function open(o = {}) {
  const b = await chromium.launch(), c = await b.newContext({ viewport: { width: o.w || 1280, height: o.h || 720 }, hasTouch: !!o.touch, isMobile: !!o.touch }), p = await c.newPage(), err = [];
  if (o.init) await p.addInitScript(o.init); p.on('pageerror', (e) => err.push(String(e.stack).slice(0, 500))); p.on('console', (m) => m.type() === 'error' && err.push(m.text()));
  await p.goto('file://' + new URL('../dist/fourth-and-pixel.html', import.meta.url).pathname); await p.waitForTimeout(300);
  /** Really clicks (mouse) the on-screen control whose label or id matches. */
  const find = (re, nth = 0) => p.evaluate(([re, nth]) => { const r = new RegExp(re), i = __app.ui.items.filter((q) => r.test(q.lab || '') || r.test(q.id))[nth]; if (!i) return null; const c = document.getElementById('game').getBoundingClientRect(), k = c.width / __app.ui.W; return [c.left + (i.x + i.w / 2) * k, c.top + (i.y + i.h / 2) * k]; }, [re, nth]);
  const click = async (re, nth) => { const q = await find(re, nth); if (!q) return false; if (o.touch) await p.touchscreen.tap(...q); else await p.mouse.click(...q); await p.waitForTimeout(90); return true; };
  return { find, click, scr: () => p.evaluate(() => __app.scr), b, c, p, err, shot: (n) => p.screenshot({ path: `${process.env.OUT || '.'}/${n}.png` }) };
}
