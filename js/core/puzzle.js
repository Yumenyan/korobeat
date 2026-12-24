// 配置の型の倉庫(第2世代の譜面で使う)。振り付けで決まった「動き」1つずつに、型を1つ着せる。
//  SKILL  : 腕前の配置。見えているが、正確に速く動かないと当たる
//  STUDY  : 研究配置。見えているものが嘘をつく。場所を覚えれば必ず通れる
//  LAND   : 跳んだ先の研究配置   AIR : 空中の配置
// どの型も、左右・仕掛けの種類・刻み・長さ・片側か両側かが曲と世界で変わるので、同じ型でも同じ姿にはなりにくい。
// 約束: 本当の通り道(path)には、当たる物を絶対に置かない。だから覚えれば必ず解ける
import { LANES, FLOOR, OBJ } from './format.js';
let N = LANES; // dress() の頭で、その譜面のレーン数にする
// q: s=動き始め t=着く列 end=次の動きの前 from,to,dir / v: a,b,c=0〜1の乱数 k=仕掛け cad=刻み two=両側か
const adj = (q, r) => { const p = q.path[r]; return [p.lo - 1, p.hi + 1]; };
export const SKILL = {
  halls: [1.6, 1, (q, v) => q.each(q.s, q.end, r => { const [a, b] = adj(q, r); if (v.two || v.a < 0.5) q.ob(r, a, 'L'); if (v.two || v.a >= 0.5) q.ob(r, b, 'L'); })],               // 光の回廊
  outer: [1, 1, (q, v) => q.each(q.t, q.end, r => { for (let l = 0; l < N; l++) if (Math.abs(l - q.to) >= (v.two ? 1 : 2)) q.ob(r, l, 'L'); })],                                         // 着いた先だけが暗い
  chase: [1.5, 1, (q, v) => q.each(q.t, Math.min(q.end, q.t + q.sec(0.25 + v.b * 0.4)), r => { q.ob(r, q.from, 'L'); if (v.two && q.span > 1) q.ob(r, q.from + q.dir, 'L'); })],          // 居残ると撃たれる
  over: [1.1, 1, (q, v) => q.each(q.t - (v.a < 0.5 ? 1 : 0), Math.min(q.end, q.t + q.sec(0.35)), r => q.ob(r, q.to + q.dir, 'L'))],                                                       // 行き過ぎると撃たれる
  pinch: [1.2, 2, (q, v) => q.each(q.t, Math.min(q.end, q.t + q.sec(0.2 + v.b * 0.3)), r => { q.ob(r, q.to - 1, 'L'); q.ob(r, q.to + 1, 'L'); })],
  bar: [1.6, 1, (q, v) => q.row(q.t, 'l', v.two ? 0 : 1)],                                                                                                                             // 横の光線の切れ目
  bars: [1.4, 1, (q, v) => q.step(q.t, q.end, v.cad, r => q.row(r, 'l', v.two ? 0 : 1))],
  ladder: [1.1, 2, (q, v) => q.step(q.s, q.end, v.cad, (r, i) => q.row(r, i & 1 ? 'l' : v.k, 1))],
  volley: [1.3, 2, (q, v) => q.step(q.t, q.end, v.cad, (r, i) => { q.ob(r, i & 1 ? q.to + 1 : q.to - 1, 'E'); if (v.two) q.ob(r, i & 1 ? q.to - 1 : q.to + 1, 'E'); })],                  // 弾が耳元をかすめる
  cross: [1.2, 2, (q, v) => { q.ob(q.t, q.from, 'E'); q.ob(q.t, q.to + q.dir, v.two ? 'E' : v.k); q.ob(q.t + 1, q.from, 'E'); }],
  drop: [1.2, 1, (q, v) => q.row(q.t, 'F', v.two ? 0 : 1)],                                                                                                                             // 一斉に落ちてくる
  rain: [1.2, 2, (q, v) => q.step(q.t, q.end, v.cad, (r, i) => { const [a, b] = adj(q, r); q.ob(r, i & 1 ? a : b, 'F'); if (v.two) q.ob(r, i & 1 ? b : a, 'F'); })],
  mixed: [1.2, 1, (q, v) => { let i = Math.floor(v.b * 5); for (let l = 0; l < N; l++) if (l !== q.to && (v.two || l !== q.to + q.dir)) q.ob(q.t, l, ['F', 'l', q.kit[0], 'E', q.kit[1] || 'P', 'D'][(i += 1 + (v.c * 3 | 0)) % 6]); }], // 寄せ集めの関所
  twin: [1, 2, (q, v) => { const h = Math.max(1, v.cad); q.row(q.t, v.k, v.two ? 0 : 1); if (q.t + h < q.end) q.row(q.t + h, v.a < 0.5 ? 'l' : 'F', v.two ? 0 : 1); }],                     // 二枚重ねの関所
  hammer: [0.8, 1, (q, v) => { q.row(q.t, 'H', 1); q.each(q.t + 1, Math.min(q.end, q.t + q.sec(0.3)), r => q.ob(r, q.from, 'L')); }],
  fence: [1, 1, (q, v) => q.step(q.t, q.end, v.cad, r => { q.ob(r, q.to - 1, v.k); if (v.two) q.ob(r, q.to + 1, v.k); })],
  posts: [0.9, 1, (q, v) => q.step(q.s, q.end, v.cad, r => { const [a, b] = adj(q, r); q.ob(r, v.a < 0.5 ? a : b, 'P'); if (v.two) q.ob(r, v.a < 0.5 ? b : a, v.k); })],
  weaveL: [1.1, 2, (q, v) => q.each(q.s, q.end, r => { const i = Math.floor((r - q.s) / Math.max(1, v.cad)), [a, b] = adj(q, r); q.ob(r, (i + (v.a < 0.5 ? 0 : 1)) & 1 ? a : b, 'L'); })], // 左右交互に光る回廊
  void: [1, 1, (q, v) => { q.each(q.s, q.end, r => { for (let l = 0; l < N; l++) if (!q.real(r, l)) q.road(r, l, '.'); }); q.ob(q.t, q.from, 'E'); if (v.two) q.ob(q.t, q.to + q.dir, 'E'); }], // 何もない所に弾だけ
  rot: [0.9, 1, (q, v) => { q.paint(q.s, q.end, 'c'); q.each(q.t, q.end, r => q.ob(r, q.from, 'L')); }],                                                                                    // 崩れる道と追う光
  shift: [0.8, 2, (q, v) => { q.paint(q.t, q.end, 'm'); q.row(q.t, 'l', v.two ? 0 : 1); }],
  roll: [0.9, 1, (q, v) => { q.ob(q.t, q.from, 'O'); if (v.two && q.span > 1) q.ob(q.t, q.from + q.dir, 'O'); q.ob(q.t + 1, q.to + q.dir, v.k); }],
  swing: [0.8, 1, (q, v) => { q.ob(q.t, q.to - 1, 'S'); q.ob(q.t, q.to + 1, 'S'); if (v.two) q.ob(q.t, q.from, 'F'); }],
  crown: [0.9, 2, (q, v) => { q.row(q.t, 'l', 0); q.each(q.t + 1, Math.min(q.end, q.t + q.sec(0.25)), r => { q.ob(r, q.to - 1, 'L'); q.ob(r, q.to + 1, 'L'); }); }],                       // 横→縦の光
  comb: [0.9, 2, (q, v) => q.step(q.s, q.end, 2, (r, i) => { for (let l = (i + (v.a < 0.5 ? 0 : 1)) & 1; l < N; l += 2) q.ob(r, l, v.two ? 'F' : 'l'); })],                               // 市松の光
  squeeze: [0.9, 2, (q, v) => q.each(q.t, q.end, r => { const k = r - q.t; for (let l = 0; l < N; l++) if (Math.abs(l - q.to) >= Math.max(1, 3 - k)) q.ob(r, l, k < 2 ? v.k : 'L'); })],     // だんだん狭まる
};
export const STUDY = {
  fork: [1.4, 1, (q, v) => { q.late(); q.ghost(l => l === q.from); }],                                                                              // まっすぐは幻、本物は沈んでいる
  twinfork: [1.2, 2, (q, v) => { q.late(); q.ghost((l, r) => l === q.from || (r < q.t ? q.between(l, q.from, q.back) : l === q.back)); }],             // 反対側に鏡写しの偽の道
  carpet: [1, 1, (q, v) => { q.late(); q.ghost(() => true); }],                                                                                     // 全部見えて、全部消える
  blackout: [0.8, 1, (q, v) => { q.late(); q.ghost(() => false); }],                                                                                 // 何も見えない所へ跳び出す
  checker: [0.8, 1, (q, v) => { q.late(); q.ghost((l, r) => (l + r) & 1); }],
  silent: [1.1, 1, (q, v) => { q.wide(); q.row(q.t, 'Z', 0); }],                                                                                    // 広い床の、見えない関所
  silent2: [0.8, 2, (q, v) => { q.wide(); q.row(q.t, 'Z', 0); if (q.t + 2 < q.end) q.row(q.t + 2, 'Z', 0); }],
  wrongdoor: [1.3, 1, (q, v) => { q.wide(); q.row(q.t, v.k, 0); const l = q.decoy(v); q.set(q.t, l, 'Z'); q.fake(q.t, q.to); }],                       // 開いて見える扉が罠、壁が正解
  twodoors: [1.1, 1, (q, v) => { q.wide(); q.row(q.t, v.k, 0); q.set(q.t, q.decoy(v), 'Z'); }],                                                      // 二つの扉、片方は罠
  allwalls: [1, 1, (q, v) => { q.wide(); q.row(q.t, v.a < 0.5 ? 'P' : v.k, 0); q.fake(q.t, q.to); }],                                               // 全部壁。一枚だけ嘘
  wallrun: [0.9, 1, (q, v) => { q.wide(); q.step(q.t, q.end, 2, r => { q.fake(r, q.to); q.row(r, 'Z', 0); }); }],                                   // 壁の並ぶ列こそが道
  deadend: [1.1, 1, (q, v) => { q.wide(); q.each(q.t, q.end, r => { q.ob(r, q.from - 1, 'L'); q.ob(r, q.from + 1, 'L'); }); q.set(q.end - 1, q.from, 'Z'); q.late(q.t); }], // 光の袋小路
  overshoot: [1, 1, (q, v) => { q.late(q.t); q.each(q.t - 1, q.end, r => q.road(r, q.to + q.dir, '#')); q.set(Math.min(q.end - 1, q.t + 1), q.to + q.dir, 'Z'); }],
  undershoot: [1, 2, (q, v) => { q.late(q.t); q.each(q.s, q.end, r => q.road(r, q.to - q.dir, r < q.t ? '#' : 'v')); q.set(q.t, q.to - q.dir, 'Z'); }],
  vise: [1, 1, (q, v) => { q.wide(); q.each(q.t, Math.min(q.end, q.t + 3), r => { q.set(r, q.to - 1, 'Z'); q.set(r, q.to + 1, 'Z'); }); q.set(q.t, q.from, 'Z'); }],       // 左右の見えない壁
  betray: [1, 1, (q, v) => { q.late(q.t); q.each(q.s, q.end, r => q.road(r, q.from, r < q.t + 1 ? '#' : 'v')); }],                                      // 途中まで本物の床
  shots: [1, 1, (q, v) => { q.late(q.t); q.ghost(l => l === q.from || l === q.back); for (let l = 0; l < N; l++) q.ob(q.t, l, 'E'); }],                 // 弾と幻
  meteor: [1, 1, (q, v) => { q.late(q.t); q.ghost(() => true); q.row(q.t, 'F', 0); }],
  gatepair: [0.9, 1, (q, v) => { q.wide(); q.row(q.t, 'l', 0); const h = Math.min(q.end - 1, q.t + Math.max(2, v.cad)); if (h > q.t) { q.row(h, v.k, 0); q.set(h, q.decoy(v), 'Z'); q.fake(h, q.to); } }], // 一枚目は正直、二枚目は嘘
  sunken: [0.9, 1, (q, v) => { q.each(q.s, q.end, r => { for (let l = 0; l < N; l++) if (q.real(r, l) && l !== q.from && r & 1) q.floor[r][l] = 'n'; else if (!q.real(r, l)) q.road(r, l, 'v'); }); }],
  lightlie: [1, 1, (q, v) => { q.late(q.t); q.each(q.s, q.end, r => { q.road(r, q.from, 'v'); q.ob(r, q.back, 'L'); }); q.row(q.t, 'Z', 0); }],
  mirrorgate: [0.9, 2, (q, v) => { q.wide(); q.row(q.t, 'E', 0); q.set(q.t, q.back, 'Z'); q.set(q.t, q.from, 'Z'); }],
  crumblelie: [0.8, 1, (q, v) => { q.paint(q.t, q.end, 'c'); q.ghost(l => l === q.from || l === q.back); q.set(q.t, q.from, 'Z'); }],
  hush: [0.9, 1, (q, v) => { q.late(q.t); q.each(q.s, q.end, r => { for (let l = 0; l < N; l++) q.road(r, l, l === q.from || l === q.back ? '#' : 'v'); }); q.set(q.t, q.from, 'Z'); q.set(q.t, q.back, 'Z'); }],
  comblie: [0.8, 1, (q, v) => { q.wide(); q.step(q.t, q.end, 2, (r, i) => { for (let l = 0; l < N; l++) q.set(r, l, l === q.to ? '.' : (l + i) & 1 ? 'Z' : 'l'); }); }],
  riselie: [0.8, 1, (q, v) => { q.paint(q.s, q.end, 'r', q.from); q.ghost(l => l === q.from || l === q.to + q.dir); q.set(q.t, q.to + q.dir, 'Z'); }],
};
// 着地。J=踏切 t=着く列 l0=真下 to=本当の着地
export const LAND = {
  mirage: [1.4, (q, v) => { q.late(q.t, q.t + 1); q.each(q.t, q.t + q.sec(0.3), r => q.road(r, q.l0, 'v')); }],
  allpads: [1, (q, v) => { q.late(q.t, q.t + 1); q.each(q.t, q.t + 2, r => { for (let l = 0; l < N; l++) q.road(r, l, 'v'); }); }],
  trapdoor: [1, (q, v) => { q.each(q.t, q.t + 3, r => { for (let l = 0; l < N; l++) q.road(r, l, '#'); }); q.row(q.t, 'Z', 0); }],
  wallpad: [1, (q, v) => { q.each(q.t, q.t + 3, r => { for (let l = 0; l < N; l++) q.road(r, l, '#'); }); q.row(q.t, v.k, 0); q.set(q.t, q.l0, 'Z'); q.fake(q.t, q.to); }],
  bombard: [1, (q, v) => { q.each(q.t, q.t + 2, r => { for (let l = 0; l < N; l++) q.road(r, l, 'v'); }); q.row(q.t, 'F', 0); }],
  beamed: [1, (q, v) => { q.each(q.t, q.t + 3, r => { for (let l = 0; l < N; l++) if (l !== q.to) q.ob(r, l, 'L'); }); }],
};
export const AIR = { tunnel: 1.2, bolts: 1, wall: 1.2, mixed: 1 };
const pick = (T, rng, used, ok) => { let t = 0; const w = {}; for (const k in T) if (ok(T[k])) t += w[k] = T[k][0] * Math.pow(0.35, used[k] || 0); if (!t) return null; let u = rng() * t; for (const k in w) if ((u -= w[k]) <= 0) { used[k] = (used[k] || 0) + 1; return k; } return null; };
const cool = used => { for (const k in used) used[k] *= 0.9; };

// g={floor,obj} に配置を着せる。know=研究配置の濃さ(0〜1) skill=腕前の配置の濃さ(0〜1) wide=両側を塞ぐ割合
export function dress(g, { path, notes, jumps, rows, rps, sub, bar, half, kit, rng, rngAt, know, knowAt, skillAt, wideAt, hard = false }) {
  N = g.floor[0].length; const { floor, obj } = g, uS = {}, uK = {}, uL = {}, uA = {}, used = {}, inR = r => r >= 0 && r < rows - 3, busy = r => path[r].air || floor[r].some(c => FLOOR[c].jump), sec = v => Math.max(1, Math.round(v * rps));
  const base = { path, floor, obj, kit, sec,
    real: (r, l) => l >= path[r].lo && l <= path[r].hi,
    each(a, b, f) { for (let r = Math.max(0, a); r < b && inR(r); r++) if (!busy(r)) f(r); },
    step(a, b, n, f) { let i = 0; for (let r = Math.max(0, a); r < b && inR(r); r += Math.max(1, n)) { if (!busy(r)) f(r, i); i++; } },
    road(r, l, c) { if (l < 0 || l >= N || !inR(r) || busy(r) || this.real(r, l)) return; floor[r][l] = c; if (c === '.' || c === 'v') { if (obj[r][l] !== 'E' && obj[r][l] !== 'L') obj[r][l] = '.'; } },
    // 当たる物。光線と弾は宙に浮くので床がなくてもよい
    ob(r, l, c) { if (l < 0 || l >= N || !inR(r) || busy(r) || this.real(r, l)) return; if (!'LlE'.includes(c) && (floor[r][l] === '.' || floor[r][l] === 'v')) floor[r][l] = '#'; obj[r][l] = c; },
    set(r, l, c) { if (c === '.') { if (l >= 0 && l < N && inR(r) && !busy(r)) obj[r][l] = '.'; } else this.ob(r, l, c); },
    fake(r, l) { if (l < 0 || l >= N || !inR(r) || busy(r)) return; obj[r][l] = 'z'; },
    row(r, c, ease) { if (!inR(r) || busy(r)) return; for (let l = 0; l < N; l++) if (!(ease && l === this.to + (this.dir || 1))) this.ob(r, l, c); },
    paint(a, b, c, skip = -1) { this.each(a, b, r => { for (let l = path[r].lo; l <= path[r].hi; l++) if (l !== skip || r >= this.t) if (!FLOOR[floor[r][l]].jump) floor[r][l] = c; }); },
    between: (l, a, b) => l >= Math.min(a, b) && l <= Math.max(a, b),
    wide() { this.each(this.s, this.end, r => { for (let l = 0; l < N; l++) { if (!this.real(r, l)) { floor[r][l] = '#'; obj[r][l] = '.'; } else floor[r][l] = '#'; } }); },
    late(a = this.s, b = this.end) { this.each(a, b, r => { for (let l = path[r].lo; l <= path[r].hi; l++) if (!(r < this.t && l === this.from)) floor[r][l] = 'n'; else floor[r][l] = '#'; }); },
    ghost(f) { this.each(this.s, this.end, r => { for (let l = 0; l < N; l++) if (!this.real(r, l)) { floor[r][l] = f(l, r) ? 'v' : '.'; obj[r][l] = '.'; } }); },
    decoy(v) { const c = [this.from, this.to + this.dir, this.to - this.dir, this.back].filter(l => l >= 0 && l < N && l !== this.to); return c[Math.floor(v.b * c.length)] ?? (this.to + 1) % N; } };
  const vary = z => { const a = z(), b = z(), c = z(), K = [...kit, 'F', 'E', 'l']; return { a, b, c, k: K[Math.floor(z() * K.length)], cad: [1, half, half, sub][Math.floor(z() * 4)], two: z() < wideAt(z.at) }; };
  let lastQ = -999; 
  notes.forEach((n, i) => {
    const nx = notes[i + 1], { t, from, to } = n, skill = skillAt(t), kn = knowAt(t), gapQ = Math.round(rps * (hard ? 0.7 : 4.4 - kn * 3)); /* hard=MASTER。初見殺しをEXPERTの倍の間隔まで詰める */ if (!inR(t)) return; const lim = nx ? nx.t - nx.w : rows, z = rngAt(n); z.at = t;
    if (n.air) { // 空中: 通る列以外を、光線の筒・弾・浮き壁で囲む
      const tp = jumps.find(j => j.J < t && j.t > t)?.t ?? t + 1, e = Math.min(tp, nx && nx.air ? lim : tp), k = pick(Object.fromEntries(Object.entries(AIR).map(([k, w]) => [k, [w]])), z, uA, () => true); if (z() > 0.35 + skill * 0.6 && !hard) return; const len = Math.max(1, Math.min(e - t, sec(0.12 + z() * 0.2)));
      for (let r = t; r < t + len; r++) for (let l = 0; l < N; l++) { if (l === path[r].lo) continue; if (r === t && obj[r][l] !== 'A') continue; const open = r > t && obj[t][l] !== 'L'; if (k === 'tunnel') { if (!open) obj[r][l] = 'L'; } else if (k === 'mixed' && (l + t) & 1) { if (!open) obj[r][l] = 'L'; } } if (k === 'bolts') for (let l = 0; l < N; l++) if (obj[t][l] === 'A' && (l + t) & 1) obj[t][l] = 'L'; used['空' + k] = (used['空' + k] || 0) + 1; return;
    }
    if (n.land) return; const dir = Math.sign(to - from), span = Math.abs(to - from), s = Math.max(0, t - n.w), q = Object.assign(Object.create(base), { s, t, from, to, dir, span, back: Math.max(0, Math.min(N - 1, from - dir * span)) }); if (s < bar) return;
    for (let r = s; r <= t; r++) if (busy(r)) return;
    if (kn > 0 && s >= bar * 2 && t - lastQ >= gapQ && z() < kn * 0.94) {
      q.end = Math.min(rows - 3, lim, t + sec(0.45)); for (let r = t; r < q.end; r++) if (busy(r)) { q.end = r; break; } if (q.end - t >= 1) { const k = pick(STUDY, z, uS, T => span >= T[1]); if (k) { STUDY[k][2](q, vary(z)); used['研' + k] = (used['研' + k] || 0) + 1; lastQ = t; cool(uS); return; } } }
    if (z() < skill) { q.end = Math.min(rows - 3, lim, t + sec(0.6)); for (let r = t; r < q.end; r++) if (busy(r)) { q.end = r; break; } if (q.end <= t) q.end = t + 1; if (busy(t)) return; const room = q.end - t, k = pick(SKILL, z, uK, T => room >= T[1]); if (k) { SKILL[k][2](q, vary(z)); used['腕' + k] = (used['腕' + k] || 0) + 1; cool(uK); } }
  });
  for (const { J, t } of jumps) { if (know <= 0 || t < bar * 2 || !inR(t + 3) || jumps.some(j => j.J === t) || rng() > knowAt(t) * (hard ? 0.95 : 0.7)) continue; rng.at = t; const l0 = path[J].lo, to = path[t].lo; if (l0 === to) continue; const q = Object.assign(Object.create(base), { s: t, t, end: t + 3, from: l0, to, l0, dir: Math.sign(to - l0), span: Math.abs(to - l0), back: l0 }); let ok = true; for (let r = t; r < t + 3; r++) if (path[r].air) ok = false; if (!ok) continue; const k = pick(LAND, rng, uL, () => true); LAND[k][1](q, vary(rng)); used['着' + k] = (used['着' + k] || 0) + 1; g.keep?.add(t); }
  return used;
}

// EASY と NORMAL の光線。通り道から離れた所に置き、道しるべと見せ場にする。near=道からどれだけ離すか(マス)
export function lightUp(c, { near, seed, rngOf, every }) {
  N = LANES; const sub = c.timing.sub, bar = sub * c.timing.bpb, R = c.rows, rps = c.timing.rowsPerSec(0), rt = c.route, ry = c.routeY, clear = (r, l, d) => { const x = l - 2; for (let k = -1; k <= 1; k++) if (Math.abs((rt[r + k] ?? rt[r]) - x) < d) return false; return true; }, can = (r, l) => c.obj[r][l] === '.' && !FLOOR[c.floor[r][l]].jump; let n = 0;
  const secs = c.sections, at = r => { let s = secs[0]; for (const q of secs) if (q.bar * bar <= r) s = q; return s; };
  for (let u = bar; u < R - bar; u += bar * every) { const s = at(u), z = rngOf(seed * 131 + s.label.charCodeAt(0) * 17 + ((u / bar - s.bar) % 4) * 7), kind = z(), len = Math.max(2, Math.round(bar * (0.5 + z() * 0.5) * (0.6 + s.energy * 0.6)));
    if (kind < 0.62) { // 縦の光線。1レーンを選び、近づきすぎる所で切る
      const L = [0, 1, 2, 3, 4].map(l => { let k = 0; while (k < len && u + k < R - 2 && can(u + k, l) && clear(u + k, l, near) && !(ry[u + k] > 0)) k++; return [l, k]; }).filter(a => a[1] >= Math.max(2, sub >> 1)); if (!L.length) continue; const top = Math.max(...L.map(a => a[1])), P = L.filter(a => a[1] >= top * 0.7), first = P[Math.floor(z() * P.length)], put = [first]; const other = P.find(a => (a[0] - 2 - rt[u]) * (first[0] - 2 - rt[u]) < 0); if (other && s.energy > 0.5) put.push(other); for (const [l, k] of put) for (let q = 0; q < k; q++) { c.obj[u + q][l] = 'L'; n++; }
    } else for (let r = u; r < Math.min(R - 2, u + bar); r += sub * 2) { if (ry[r] > 0) continue; for (let l = 0; l < N; l++) if (can(r, l) && clear(r, l, near + 0.15)) { c.obj[r][l] = 'l'; n++; } }
  }
  // 跳躍の下をくぐる横の光線。跳べば必ず越えられる
  for (let r = 2; r < R - 2; r++) if (ry[r] > 0.9 && ry[r] >= ry[r - 1] && ry[r] > ry[r + 1] - 1e-6 && rngOf(seed + r)() < 0.6 && c.obj[r].every(o => !OBJ[o].solid)) for (let l = 0; l < N; l++) if (c.obj[r][l] === '.') { c.obj[r][l] = 'l'; n++; }
  void rps; return n;
}
export const VARIANTS = () => { const m = 2 * 7 * 3 * 2; return { skill: Object.keys(SKILL).length, study: Object.keys(STUDY).length, land: Object.keys(LAND).length, air: Object.keys(AIR).length, combos: (Object.keys(SKILL).length + Object.keys(STUDY).length) * m }; };
