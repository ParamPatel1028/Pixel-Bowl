// Local persistence: three franchise slots, settings, custom plays and file backup.
const K = 'fourthpixel.'; let mem = {}; let ok = true;
try { localStorage.setItem(K + 't', '1'); localStorage.removeItem(K + 't'); } catch { ok = false; }
const get = (k) => { try { return ok ? localStorage.getItem(K + k) : mem[k] ?? null; } catch { return mem[k] ?? null; } };
const set = (k, v) => { mem[k] = v; if (!ok) return false; try { localStorage.setItem(K + k, v); return localStorage.getItem(K + k) === v; } catch { return false; } };
export const persistent = () => ok;
const pack = (L) => JSON.stringify(L, (k, v) => (k === 'en' || k === 'injNew' && !v ? undefined : v));
export function saveSlot(i, L) {
  L.savedAt = Date.now(); const t = L.teams[L.me], good = set('slot' + i, pack(L)); // header lets the menu list saves without parsing everything
  set('head' + i, JSON.stringify({ city: t.city, name: t.name, abbr: t.abbr, c1: t.c1, c2: t.c2, year: L.year, week: L.week, phase: L.phase, rec: `${t.rec.w}-${t.rec.l}${t.rec.t ? '-' + t.rec.t : ''}`, titles: L.career.titles, at: L.savedAt })); return good;
}
export function loadSlot(i) { const s = get('slot' + i); if (!s) return null; try { const L = JSON.parse(s); return L && L.teams && L.teams.length === 32 ? L : null; } catch { return null; } }
export function slotHead(i) { try { return JSON.parse(get('head' + i)); } catch { return null; } }
export function deleteSlot(i) { delete mem['slot' + i]; delete mem['head' + i]; try { localStorage.removeItem(K + 'slot' + i); localStorage.removeItem(K + 'head' + i); } catch { /* storage unavailable */ } }
export const DEFAULTS = { music: .5, sfx: .8, crowd: .6, diff: 1, qlen: 180, defense: 'play', penalties: true, injuries: true, slow: true, reads: true, aim: 'auto', speed: 1, shake: true, fps: false, autorun: true, custom: [] };
export function loadSettings() { try { return { ...DEFAULTS, ...JSON.parse(get('settings') || '{}') }; } catch { return { ...DEFAULTS }; } }
export const saveSettings = (s) => set('settings', JSON.stringify(s));
/** Downloads a save. Inside a sandboxed frame, where downloads are blocked, it copies the save to the clipboard instead. */
export async function exportSlot(i) {
  const s = get('slot' + i), h = slotHead(i); if (!s) return 'NOTHING TO EXPORT'; if (window.top !== window) { try { await navigator.clipboard.writeText(s); return 'SAVE COPIED - PASTE IT INTO A .JSON FILE'; } catch { return 'EXPORT IS BLOCKED IN THIS WINDOW'; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([s], { type: 'application/json' })); a.download = `fourthpixel-${h ? h.abbr + '-' + h.year : 'save'}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); return 'SAVE FILE DOWNLOADED';
}
export function importSlot(i, done) { const f = document.createElement('input'); f.type = 'file'; f.accept = '.json,.txt,application/json,text/plain'; f.onchange = async () => { try { const L = JSON.parse(await f.files[0].text()); if (!L.teams || L.teams.length !== 32 || L.me === undefined || !L.sched) throw 0; done(saveSlot(i, L)); } catch { done(false); } }; f.click(); }
