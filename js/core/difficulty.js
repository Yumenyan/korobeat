// 1つのコースから4段階の譜面を作る。曲の音の強さ(env)と構成(sections)が保存されているので、
// 追加のデータなしで、いつ誰が作っても同じ譜面になる。NORMALは製作者が作ったものそのまま。
import { generate, rate, toLevel, levelOf, DEFAULT_PARAMS } from './generator.js'; import { choreograph } from './choreo.js'; import { songBpm } from './format.js';
export const DIFFS = [
  { id: 'e', name: 'EASY', key: '#e', mul: 0.8 }, { id: 'n', name: 'NORMAL', key: '', mul: 1 },
  { id: 'h', name: 'HARD', key: '#h', mul: 1.4 }, { id: 'x', name: 'EXPERT', key: '#x', mul: 1.9 },
];
export const diffKey = (id, d) => id + (DIFFS.find(x => x.id === d)?.key || '');
export const SCALE = 34; // レベルの測り方の版
const lim = v => Math.max(0, Math.min(1, v));
// EASY は散歩道: 広い床、1マスずつのゆったりした動き、動かない物だけ
function shape(p, k) { return { ...p, kind: 'stroll', level: Math.max(-3, Math.min(p.level * 0.45, 1.2) - k * 0.6), obstacles: p.obstacles * Math.max(0.1, 0.55 - k * 0.1), narrow: p.narrow * Math.max(0, 0.3 - k * 0.1), moving: 0, jumps: p.jumps * 0.7 }; }
// 曲そのものの激しさ(0〜1)。音の詰まり具合を中心に、速さと、盛り上がる区間の多さを足す
export function heat(c) {
  const e = c.env, rps = c.timing.rowsPerSec(0); let n = 0, k = 0; for (let r = 0; r < c.rows; r++) { const v = Math.max(e.low[r], e.mid[r], e.high[r] * 0.9); if (v > 0.42 && v >= (Math.max(e.low[r - 1] || 0, e.mid[r - 1] || 0)) * 0.7) n++; }
  for (const s of c.sections) k += s.energy * s.len; k /= c.sections.reduce((a, s) => a + s.len, 0) || 1; return lim((n / (c.rows / rps) - 2.4) / 5) * 0.55 + lim((songBpm(c.music) - 85) / 115) * 0.25 + lim((k - 0.3) / 0.5) * 0.2;
}
// 目標のレベル。aim=[E,N,H,X] が書いてあるコースはそれに従う
export function target(c, d) { if (c.aim) return c.aim[DIFFS.findIndex(q => q.id === d)]; const h = lim((heat(c) - 0.16) / 0.42), n = c.level || 1; return d === 'h' ? Math.max(n + 3, Math.round(10.5 + h * 8)) : Math.max(n + 7, Math.round(18.5 + h * 10.5)); }
const cache = new WeakMap();
export function charts(c) { // {e,n,h,x}: 必要になった段階だけ作る
  let m = cache.get(c); if (!m) cache.set(c, m = { n: c }); return m;
}
export function chartFor(c, d = 'n') {
  if (c.scale !== SCALE && c.floor?.length) { c.level = rate(c); c.scale = SCALE; } // 古い測り方のデータ
  const m = charts(c); if (m[d]) return m[d]; if (!c.env?.low?.length || !c.sections?.length) return c;
  c.floatLv ??= rate(c, true); if (d === 'e') return m.e = easy(c);
  // HARD と EXPERT は、曲から動きを振り付けて作る。目標のレベルに近づくまで、激しさを変えて作り直す
  const goal = Math.min(30, d === 'x' ? Math.max(target(c, d), chartFor(c, 'h').level + 4) : target(c, d)), trick = d === 'x' ? lim((goal - 18) / 11) : 0, seed = (c.params?.seed || 1) * 31 + (d === 'x' ? 303 : 202); let best = null, p = d === 'x' ? lim((goal - 17) / 13) : lim((goal - 9) / 11), step = 0.3, was = 0;
  for (let it = 0; it < 14; it++) {
    const g = choreograph(c, { d, power: p, trick, seed: seed + (it >> 2) * 13 }), v = g.floatLv = rate(g, true), e = levelOf(v) - goal, s = Math.abs(e) + g.issues.length * 9; if (!best || s < best.s) best = { g, s }; if (s < 0.6) break;
    const dir = e > 0 ? -1 : 1; if (was && dir !== was) step *= 0.55; was = dir; p = Math.max(-0.4, Math.min(1.5, p + dir * step)); if (it % 4 === 3) { step = 0.2; was = 0; }
  }
  const g = best.g; if (g.issues.length) return m[d] = c; g.level = Math.max((d === 'x' ? chartFor(c, 'h').level : c.level || 1) + 1, toLevel(g.floatLv)); g.level = Math.min(30, g.level); return m[d] = g;
}
function easy(c) {
  const base = c.floatLv, p = { ...DEFAULT_PARAMS, ...c.params }, top = Math.min(0.95, base * 0.72); let best = null;
  for (let k = 0; k < 6; k++) {
    const q = shape(p, k); q.seed = (p.seed || 1) * 31 + 101 + k * 7; const { floor, obj, route, routeY, issues, plan, timing, events, level, floatLv, ...rest } = c, g = generate({ music: c.music, grid: c.env, sections: c.sections, rows: c.rows, params: q, base: rest });
    g.env = c.env; if (c.events?.length) g.events = c.events; delete g.plan; g.diff = 'e'; const v = g.floatLv = rate(g, true); if (g.issues.length) continue; const s = v <= top ? 9 : -v; if (!best || s > best.s) best = { g, s }; if (v <= top) break;
  }
  const g = best?.g || c; if (g !== c) { const n = c.level || 1; g.level = Math.max(1, Math.min(n - (n > 1 ? 1 : 0), toLevel(g.floatLv))); } return g;
}
// 左右を入れ替えた譜面
export function mirror(c) {
  const f = c.floor.map(r => [...r].reverse()), o = c.obj.map(r => [...r].reverse());
  return { ...c, floor: f, obj: o, route: c.route && Float32Array.from(c.route, v => -v), events: c.events.map(e => e[1] === 'curve' || e[1] === 'tilt' ? [e[0], e[1], -e[2]] : e), mirrored: true };
}
export const countGems = c => c.obj.reduce((a, r) => a + r.filter(o => o === '*').length, 0);
