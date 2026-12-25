// 1つのコースから4段階の譜面を作る。曲の音の強さ(env)と構成(sections)が保存されているので、
// 追加のデータなしで、いつ誰が作っても同じ譜面になる。NORMALは製作者が作ったものそのまま。
import { generate, rate, toLevel, levelOf, DEFAULT_PARAMS } from './generator.js'; import { gradeOf, gradeMaster, realOf, tireOf } from './grade.js'; import { lightUp } from './puzzle.js'; import { choreograph } from './choreo.js'; import { songBpm, mulberry, unpackGrid, FLOOR, OBJ, EVENTS } from './format.js'; import { solve, supported } from './rules.js';
export const DIFFS = [
  { id: 'e', name: 'EASY', key: '#e', mul: 0.8 }, { id: 'n', name: 'NORMAL', key: '', mul: 1 },
  { id: 'h', name: 'HARD', key: '#h', mul: 1.4 }, { id: 'x', name: 'EXPERT', key: '#x', mul: 1.9 },
];
// MASTER。7レーン以上の幅広い道と、反転・透明化を使う、31以上の難易度。作り方は master.js。できた盤面そのものをコースファイルの c.master = { lanes, floor, obj, events } に入れておく。
// これを持つ曲を公開すると、その曲にだけ5つ目の難易度として現れる。作るのは制作画面の「MASTER譜面」か tools/songs/master.mjs
export const MASTER = { id: 'm', name: 'MASTER', key: '#m', mul: 2.6 }, MASTER_MIN = 31;
// 画面での書き方。MASTERだけは別の階級として Ⅰ〜Ⅹ で表す(中の数字は31〜40のまま)。EXPERTは30を越えても数字のまま。lvTag は「Lv」付き
export const ROMAN = [...'ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩ'], lvTxt = (v, d) => v == null || v === '' ? '–' : d === 'm' && +v ? ROMAN[Math.max(0, Math.min(9, v - MASTER_MIN))] : String(v), lvHtml = (v, d) => { const t = lvTxt(v, d); return d === 'm' && t !== '–' ? `<var class="rn">${t}</var>` : t; } /* 数字の書体に太さをそろえる */, lvTag = (v, d) => (d === 'm' ? '' : 'Lv') + lvTxt(v, d);
export const diffById = id => DIFFS.find(d => d.id === id) || (id === 'm' ? MASTER : DIFFS[1]);
export const diffKey = (id, d) => id + (diffById(d).key || '');
export const hasMaster = c => !!(c.master?.floor && c.master.lanes >= 7);
function masterOf(c) {
  const q = c.master, n = q.lanes, floor = unpackGrid(q.floor, FLOOR, n), obj = unpackGrid(q.obj, OBJ, n), { route, routeY, issues, plan, floatLv, master, dl, ...rest } = c, g = { ...rest, floor, obj, rows: floor.length, events: (q.events || []).filter(e => EVENTS[e[1]]), diff: 'm', lanes: n, blind: q.blind || 0 }, s = solve(g, { speed: 14 });
  g.route = s.route; g.routeY = s.routeY; g.issues = s.issues; g.level = masterLevel(g); return g;
}
// 測り方は grade.js の gradeMaster。反転・暗闇の重さも込み
export function masterLevel(g) { const G = g.grade = gradeMaster(g); return Math.max(MASTER_MIN, Math.min(MAXLV.m, Math.round(G.level))); }
// 改定表。譜面はそのままに、表示するレベルだけを動かす。[測った値, 表示する値] を小さい順に並べ、間は直線でつなぐ(空なら測った値のまま)。
// 例: x: [[1, 1], [24, 22], [30, 27]] とすると、EXPERTの30は27、24は22になる。譜面作りは「測った値」だけを見ているので、ここを書き換えても譜面は1マスも変わらない。
// 書き換える前に node tools/revise.mjs で、何曲がどう動くかを確かめられる。書き換えたら node tools/build-index.mjs
export const REVISE = { e: [], n: [], h: [], x: [], m: [] };
export function shown(v, d, T = REVISE[d]) { if (!T?.length) return v; let i = 0; while (i < T.length - 2 && v > T[i + 1][0]) i++; const [a, p] = T[i], [b, q] = T[i + 1] || T[i]; return Math.max(1, Math.round(b === a ? v + p - a : p + (v - a) / (b - a) * (q - p))); }
// 譜面の表示レベル。EASYとNORMALは、譜面作りに使う level とは別に、長さと忙しさを足した dl を持つ(tireOf)
export const lvOfChart = (g, d) => { const v = g.dl ?? g.level; return v == null ? v : shown(v, d); };
export const levelFor = (c, d) => lvOfChart(chartFor(c, d), d) ?? 1; // 画面に出すレベルは必ずここか shown() を通す
export const diffIx = id => 'enhxm'.indexOf(id), diffsOf = m => m?.ms ? [...DIFFS, MASTER] : DIFFS; // 曲の一覧情報から、選べる難易度を出す
export const SCALE = 34, MAXLV = { x: 40, m: 40 }; // m=MASTERは31以上(表示は Ⅰ〜Ⅹ) // レベルの測り方の版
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
// 激しさと種を振って試す順番
function* search2(p, seed, n) { const O = [0, 0.12, -0.12, 0.26, -0.26, 0.42, -0.42, 0.6, -0.6, 0.85]; for (let i = 0; i < n; i++) yield [Math.max(-0.45, Math.min(1.5, p + O[i % O.length])), seed + (i / O.length | 0) * 13 + (i % 3) * 7]; }
// 道すじが、床のない所を横に飛び越えている数。計算の上では通れても、手では渡れない
export function leaps(g) { let n = 0; for (let r = 1; r < g.rows; r++) { if (g.routeY[r] || g.routeY[r - 1]) continue; const m = (g.route[r] + g.route[r - 1]) / 2; if (!supported(g.floor[r], m) && !supported(g.floor[r - 1], m)) n++; } return n; }
// 曲を登録するときに1回だけ使う。広く探して、目標にいちばん近い作り方を c.fit に書く
export function tune(c, tries = 60) { for (const _ of tuning(c, tries)) void _; return c; }
export function* tuning(c, tries = 60) {
  c.fit = {}; const N = chartFor(c, 'n'); void N;
  for (const d of ['h', 'x']) { const goal = Math.min(d === 'x' && c.aim ? MAXLV.x : 30, d === 'x' ? Math.max(target(c, d), rawOf(chartFor(c, 'h')) + 4) : Math.max(target(c, d), (c.level || 1) + 2)), lvOf = g => { const G = gradeOf(g); return realOf(G, g, d); }, trick = d === 'x' ? lim((goal - 18) / 11) : 0, seed = (c.params?.seed || 1) * 31 + (d === 'x' ? 303 : 202); let p = d === 'x' ? lim((goal - 17) / 13) : lim((goal - 9) / 11), best = null, m = 0;
    for (let i = 0; i < tries; i++) { const q = Math.max(-0.45, Math.min(1.6, p + ((i * 0.618) % 1 - 0.5) * (i < 8 ? 0.35 : 0.9) + m)), sd = seed + (i % 12) * 13, g = choreograph(c, { d, power: q, trick, seed: sd }), e = lvOf(g) - goal, s = Math.abs(e) + (g.issues.length + leaps(g)) * 9; m = Math.max(-0.5, Math.min(0.6, m - e * 0.03)); if (!best || s < best.s) best = { s, at: [Math.round(q * 1000) / 1000, sd] }; if (s < 0.45) break; yield d; }
    c.fit[d] = best.at; }
  yield 'e'; c.fit.e = easy(c, 1).at; charts(c).e = null; delete c.dl; return c;
}
// ねらったレベル aim=[E,N,H,X] に近い譜面を作る。1手ごとに yield するので、画面を止めずに進められる
export function* aimAt(c, aim) {
  const goal = aim[1], P = { ...DEFAULT_PARAMS, ...c.params }, seed = P.seed || 1; let best = null, lv = Math.max(0.5, Math.min(6.4, 1 + (goal - 4) * 0.42)), k = 0;
  for (; k < 26; k++) { const push = k < 8 ? 0 : Math.min(1, (k - 7) / 12) * Math.sign(best.L < goal ? 1 : -1), bend = v => Math.max(0, Math.min(1, v + push * (push > 0 ? 1 - v : v))), params = { ...P, level: Math.round(lv * 100) / 100, seed: seed + k * 5, obstacles: bend(P.obstacles), narrow: bend(P.narrow), moving: bend(P.moving) }, { floor, obj, route, routeY, issues, plan, events, level, floatLv, fit, master, dl, ...rest } = c;
    const g = generate({ music: c.music, grid: c.env, sections: c.sections, rows: c.rows, params, base: { ...rest, gen: 2, aim } }), L = tireOf(g, toLevel(rate(g, true))), e = Math.abs(L - goal) + g.issues.length * 9; if (!best || e < best.e) best = { e, g, L, params }; if (!e) break; lv = Math.max(0.5, Math.min(6.4, lv + (goal - L) * 0.22)); yield 'n'; }
  const g = best.g; g.env = c.env; g.gen = 2; g.aim = aim; g.params = best.params; g.scale = SCALE; { const f = g.floor.map(r => [...r]), o = g.obj.map(r => [...r]); lightUp(g, { near: 0.95, seed: seed % 97 + 5, rngOf: mulberry, every: 1 }); let s = solve(g); if (s.issues.length || Math.abs(tireOf(g, toLevel(rate(g, true))) - goal) > Math.abs(best.L - goal)) { g.floor = f; g.obj = o; s = solve(g); } g.route = s.route; g.routeY = s.routeY; g.issues = s.issues; } delete g.plan; delete g.floatLv; g.level = rate(g); delete g.dl; yield 'n'; yield* tuning(g, 36); g.lv = []; for (const d of DIFFS) { g.lv.push(levelFor(g, d.id)); yield d.id; } return g;
}
const cache = new WeakMap();
export function charts(c) { // {e,n,h,x}: 必要になった段階だけ作る
  let m = cache.get(c); if (!m) cache.set(c, m = { n: c }); return m;
}
const rawOf = g => g.raw ?? g.level;
export function chartFor(c, d = 'n') {
  if (c.scale !== SCALE && c.floor?.length) { c.level = rate(c); c.scale = SCALE; } // 古い測り方のデータ
  const m = charts(c); if (d === 'n' && c.dl == null && c.floor?.length && c.level) { c.dl = tireOf(c); /* 同じ曲のHARDは必ず越えない */ if (c.dl > c.level && c.env?.low?.length && c.sections?.length) c.dl = Math.max(c.level, Math.min(c.dl, (m.h || chartFor({ ...c }, 'h')).level - 1)); } if (m[d]) return m[d]; if (d === 'm') return m.m = hasMaster(c) ? masterOf(c) : chartFor(c, 'x'); if (!c.env?.low?.length || !c.sections?.length) return c;
  c.floatLv ??= rate(c, true); if (d === 'e') { const g = easy(c), top = chartFor(c, 'n').dl ?? c.level; if (g !== c) g.dl = Math.max(1, Math.min(top - 1, tireOf(g))); return m.e = g; }
  // HARD と EXPERT は、曲から動きを振り付けて作る。目標のレベルに近づくまで、激しさを変えて作り直す
  const goal = Math.min(30, d === 'x' ? Math.max(target(c, d), rawOf(chartFor(c, 'h')) + 4) : target(c, d)), trick = d === 'x' ? lim((goal - 18) / 11) : 0, seed = (c.params?.seed || 1) * 31 + (d === 'x' ? 303 : 202); let best = null, p = d === 'x' ? lim((goal - 17) / 13) : lim((goal - 9) / 11), step = 0.3, was = 0;
  // 第2世代の譜面は、体感レベル(grade.js)そのものを目標に合わせる。それより前の曲は、同じ譜面が出るよう従来の測り方で作り、表示するレベルだけを新しく測る
  // 登録のときに探し当てた作り方(fit)があれば、それで1回で作る
  if ((c.gen || 1) >= 2) { for (const [q, sd] of c.fit?.[d] ? [c.fit[d]] : search2(p, seed, 9)) { const g = choreograph(c, { d, power: q, trick, seed: sd }), G = gradeOf(g), e = G.level - goal, s = Math.abs(e) + g.issues.length * 9; if (!best || s < best.s) best = { g, s, G, at: [q, sd] }; if (s < 0.6) break; }
  } else for (let it = 0; it < 14; it++) {
    const g = choreograph(c, { d, power: p, trick, seed: seed + (it >> 2) * 13 }), v = g.floatLv = rate(g, true), e = levelOf(v) - goal, s = Math.abs(e) + g.issues.length * 9; if (!best || s < best.s) best = { g, s }; if (s < 0.6) break;
    const dir = e > 0 ? -1 : 1; if (was && dir !== was) step *= 0.55; was = dir; p = Math.max(-0.4, Math.min(1.5, p + dir * step)); if (it % 4 === 3) { step = 0.2; was = 0; }
  }
  const g = best.g; if (best.at) g.at = best.at; delete g.dl; if (g.issues.length) return m[d] = c; const G = best.G || gradeOf(g); g.grade = G; g.raw = Math.min(30, Math.max((c.level || 1) + 1, Math.round(G.level))); /* 譜面作りの目標に使う、見直す前の値 */ g.level = Math.min(MAXLV.x, Math.max((d === 'x' ? chartFor(c, 'h').level : c.level || 1) + 1, Math.round(realOf(G, g, d)))); return m[d] = g;
}
function easy(c, wide) {
  const base = c.floatLv, p = { ...DEFAULT_PARAMS, ...c.params }, top = Math.min(0.95, base * 0.72), g2 = (c.gen || 1) >= 2, goal = g2 ? Math.min(target(c, 'e'), Math.max(1, ((wide && c.aim && c.dl) || c.level || 1) - 2)) : 0; let best = null;
  const list = g2 ? c.fit?.e ? [c.fit.e] : Array.from({ length: wide ? 22 : 6 }, (_, i) => [[0, -1, 1, -2, 2, -3, 3][i % 7], i]) : [0, 1, 2, 3, 4, 5].map(k => [k, k]);
  for (const [k, i] of list) {
    const q = shape(p, Math.max(0, k)); if (k < 0) { q.level = Math.min(2.6, Math.max(q.level, 0.6) - k * 0.55); q.obstacles = Math.min(1, q.obstacles - k * 0.12); q.narrow = Math.min(0.6, q.narrow - k * 0.12); } q.seed = (p.seed || 1) * 31 + 101 + i * 7; const { floor, obj, route, routeY, issues, plan, timing, events, level, floatLv, ...rest } = c, g = generate({ music: c.music, grid: c.env, sections: c.sections, rows: c.rows, params: q, base: rest });
    g.env = c.env; if (c.events?.length) g.events = c.events; delete g.plan; g.diff = 'e'; const v = g.floatLv = rate(g, true); g.at = [k, i]; if (g.issues.length) continue; const s = g2 ? -Math.abs((wide && c.aim ? tireOf(g, levelOf(v)) : levelOf(v)) - goal) : v <= top ? 9 : -v; if (!best || s > best.s) best = { g, s }; if (g2 ? s > -0.5 : v <= top) break;
  }
  const g = best?.g || c; if (g !== c) { const n = c.level || 1; g.level = Math.max(1, Math.min(n - (n > 1 ? 1 : 0), toLevel(g.floatLv))); if ((c.gen || 1) >= 2) lightUp(g, { near: 1.45, seed: (c.no || 1) + 3, rngOf: mulberry, every: 2 }); } return g;
}
// 左右を入れ替えた譜面
export function mirror(c) {
  const f = c.floor.map(r => [...r].reverse()), o = c.obj.map(r => [...r].reverse());
  return { ...c, floor: f, obj: o, route: c.route && Float32Array.from(c.route, v => -v), events: c.events.map(e => e[1] === 'curve' || e[1] === 'tilt' ? [e[0], e[1], -e[2]] : e), mirrored: true };
}
export const countGems = c => c.obj.reduce((a, r) => a + r.filter(o => o === '*').length, 0);
