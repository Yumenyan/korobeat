// 記録・設定(localStorage)と制作データ(IndexedDB)
const KEY = 'korobeat.v1'; const def = { courses: {}, skin: 'koro', trail: 'auto', diff: {}, filter: { ai: false, short: false, lv: [1, 30], bpm: [0, 500] }, level: 'n', sort: 'order', seen: {}, settings: { music: 0.9, sfx: 0.8, latency: 0, sens: 1, quality: 'auto', motion: true, vibrate: true, fx: 'calm', mouse: 'follow' } };
let S; try { S = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { S = {}; } S = { ...def, ...S, settings: { ...def.settings, ...(S.settings || {}) } };
export const store = S; export const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { } };
// 記録はコース×難易度ごと。id は diffKey() の結果(NORMALはコースidそのまま)
const blank = { best: 0, gems: 0, checks: 0, plays: 0, clears: 0, perfect: false, score: 0, combo: 0, stars: 0 };
export const rec = id => { const o = { ...blank, ...S.courses[id] }; if (!o.stars && o.clears) o.stars = o.perfect ? 3 : 1; return o; };
export const totalGems = () => Object.values(S.courses).reduce((a, c) => a + (c.gems || 0), 0);
export function record(id, r) {
  const o = rec(id), n = { ...o, plays: o.plays + 1, best: Math.max(o.best, r.progress), gems: Math.max(o.gems, r.gems), checks: Math.max(o.checks, r.checks), clears: o.clears + (r.clear ? 1 : 0), perfect: o.perfect || r.stars === 3, score: Math.max(o.score, r.score), combo: Math.max(o.combo, r.combo), stars: Math.max(o.stars, r.stars) };
  S.courses[id] = n; rev++; save(); return { newBest: r.progress > o.best + 0.0005, newScore: r.score > o.score, old: o, now: n };
}
// 前回のチェックポイント。譜面が作り直されていたら(sigが違ったら)使わない。クリアすると消える
S.cp ||= {}; export const cpSig = c => { let g = 0; for (const r of c.obj) for (const o of r) if (o !== '.') g++; return `${c.rows}.${g}.${c.level}`; };
export const cpGet = (key, c) => { const p = S.cp[key]; return p && (!c || p.sig === cpSig(c)) ? p : null; };
export const cpPut = (key, c, r) => { if (r.clear) { if (S.cp[key]) { delete S.cp[key]; save(); } return; } if (r.checkRow == null) return; delete S.cp[key]; S.cp[key] = { row: r.checkRow, pc: Math.floor(r.checkRow / c.rows * 100), sig: cpSig(c), got: r.keep.got.filter(id => Math.floor(id / c.floor[0].length) <= r.checkRow), checks: r.keep.checks }; const k = Object.keys(S.cp); if (k.length > 250) delete S.cp[k[0]]; save(); };
let rev = 0; export const revision = () => rev;
let dbp; const db = () => dbp ||= new Promise((ok, ng) => { const q = indexedDB.open('korobeat', 1); q.onupgradeneeded = () => q.result.createObjectStore('projects', { keyPath: 'id' }); q.onsuccess = () => ok(q.result); q.onerror = () => ng(q.error); });
const tx = async (m, f) => { const d = await db(); return new Promise((ok, ng) => { const t = d.transaction('projects', m), r = f(t.objectStore('projects')); t.oncomplete = () => ok(r?.result); t.onerror = () => ng(t.error); t.onabort = () => ng(t.error); }); };
export const projects = { all: () => tx('readonly', s => s.getAll()), get: id => tx('readonly', s => s.get(id)), put: p => tx('readwrite', s => s.put(p)), del: id => tx('readwrite', s => s.delete(id)) };
