// 1つのコースから4段階の譜面を作る。曲の音の強さ(env)と構成(sections)が保存されているので、
// 追加のデータなしで、いつ誰が作っても同じ譜面になる。NORMALは製作者が作ったものそのまま。
import { generate, rate, toLevel, DEFAULT_PARAMS } from './generator.js';
export const DIFFS = [
  { id: 'e', name: 'EASY', key: '#e', mul: 0.8 }, { id: 'n', name: 'NORMAL', key: '', mul: 1 },
  { id: 'h', name: 'HARD', key: '#h', mul: 1.4 }, { id: 'x', name: 'EXPERT', key: '#x', mul: 1.9 },
];
export const diffKey = (id, d) => id + (DIFFS.find(x => x.id === d)?.key || '');
export const SCALE = 33; // レベルの測り方の版
const lim = v => Math.max(0, Math.min(1, v));
// k: 作り直すたびに増える寄せ幅。HARD は道が絞られ、EXPERT は一筆書きの道に不意打ちが重なる
function shape(p, d, k) {
  if (d === 'e') return { ...p, level: Math.max(-3, Math.min(p.level * 0.45, 1.2) - k * 0.6), obstacles: p.obstacles * Math.max(0.1, 0.55 - k * 0.1), narrow: p.narrow * Math.max(0, 0.3 - k * 0.1), moving: p.moving * 0.4, jumps: p.jumps * 0.8 };
  if (d === 'h') return { ...p, level: Math.max(3.9, Math.min(5, p.level + 1.5)) + k * 0.3, obstacles: lim(p.obstacles + 0.15 + k * 0.06), narrow: lim(p.narrow + 0.2 + k * 0.08), moving: lim(p.moving + 0.15) };
  return { ...p, level: Math.max(5.6, Math.min(6.6, p.level + 2.8)) + k * 0.3, obstacles: lim(p.obstacles + 0.35 + k * 0.05), narrow: lim(p.narrow + 0.4 + k * 0.05), moving: lim(p.moving + 0.4) };
}
const cache = new WeakMap();
export function charts(c) { // {e,n,h,x}: 必要になった段階だけ作る
  let m = cache.get(c); if (!m) cache.set(c, m = { n: c }); return m;
}
export function chartFor(c, d = 'n') {
  if (c.scale !== SCALE && c.floor?.length) { c.level = rate(c); c.scale = SCALE; } // 古い測り方のデータ
  const m = charts(c); if (m[d]) return m[d]; if (!c.env?.low?.length || !c.sections?.length) return c;
  const base = c.floatLv ??= rate(c, true), p = { ...DEFAULT_PARAMS, ...c.params }, low = d === 'h' ? base : d === 'x' ? (chartFor(c, 'h').floatLv ?? base) : 0; let best = null, k = 0;
  // 目標: EASY は標準の7割以下、HARD は標準の1.35倍以上、EXPERT はさらに1.3倍以上。離れすぎも避ける
  const lo = d === 'h' ? Math.max(low * 1.35, 1.7) : Math.max(low * 1.3, 2.8), hi = lo * 1.45, top = Math.min(0.95, base * 0.72);
  for (let it = 0; it < 7; it++) {
    const q = shape(p, d, k); q.seed = (p.seed || 1) * 31 + { e: 101, h: 202, x: 303 }[d] + it * 7;
    const { floor, obj, route, routeY, issues, plan, timing, events, level, floatLv, ...rest } = c, g = generate({ music: c.music, grid: c.env, sections: c.sections, rows: c.rows, params: q, base: rest });
    g.env = c.env; if (c.events?.length) { g.events = c.events; } delete g.plan; g.diff = d; const v = g.floatLv = rate(g, true), far = d !== 'e' && v > hi, ok = d === 'e' ? v <= top : v >= lo && !far; k += far ? -1 : 1;
    if (g.issues.length) continue; const s = ok ? 9 : d === 'e' ? -v : far ? 1 - v / hi : v / lo - 1; if (!best || s > best.s) best = { g, s }; if (ok) break;
  }
  const g = best?.g || c; if (g !== c) { const n = c.level || 1, L = toLevel(g.floatLv); g.level = d === 'e' ? Math.max(1, Math.min(n - (n > 1 ? 1 : 0), L)) : Math.min(30, Math.max((d === 'x' ? chartFor(c, 'h').level : n) + 1, L)); } return m[d] = g;
}
// 左右を入れ替えた譜面
export function mirror(c) {
  const f = c.floor.map(r => [...r].reverse()), o = c.obj.map(r => [...r].reverse());
  return { ...c, floor: f, obj: o, route: c.route && Float32Array.from(c.route, v => -v), events: c.events.map(e => e[1] === 'curve' || e[1] === 'tilt' ? [e[0], e[1], -e[2]] : e), mirrored: true };
}
export const countGems = c => c.obj.reduce((a, r) => a + r.filter(o => o === '*').length, 0);
