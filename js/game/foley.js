// 仕掛けの効果音。コースの列から「いつ・どこで・何が鳴るか」の譜面を作っておき、曲と同じ時計で少し先に予約して鳴らす。
// 画面の更新を待たないので、フレームの揺れや出力の遅れがあっても曲とずれない。
// 音程は、作曲データがある曲ではその瞬間の主旋律の音(c.tune)、なければ曲の調に合う音を使う。
import { FLOOR, LANES, laneX, OBJ } from '../core/format.js';
const BASE = 56; // tune の 0 が指す音
// 世界ごとの素材。o=波形 p=[倍音の比, 強さ, 長さ(秒)]… n=打つ瞬間の雑音[中心, 鋭さ, 強さ, 長さ] w=風を切る音の高さ b=低い打撃の高さ
const MAT = {
  garden: { o: 'sine', p: [[1, 1, 0.3], [3.9, 0.35, 0.07]], n: [1500, 2, 0.5, 0.03], w: 1500, b: 95 },             // 木琴
  paper: { o: 'triangle', p: [[1, 0.9, 0.42], [2, 0.25, 0.2]], n: [2600, 1.2, 0.8, 0.035], w: 2400, b: 80 },      // 琴と拍子木
  abyss: { o: 'sine', p: [[1, 1, 0.5], [2.01, 0.3, 0.3]], n: [700, 3, 0.4, 0.05], w: 600, b: 62, bend: 1.5 },      // 水滴
  clock: { o: 'triangle', p: [[1, 0.7, 0.35], [2.76, 0.4, 0.22], [5.4, 0.22, 0.09]], n: [4200, 4, 0.6, 0.02], w: 2000, b: 90 }, // 歯車と鈴
  neon: { o: 'sawtooth', p: [[1, 0.42, 0.16], [2, 0.25, 0.1]], n: [5200, 1, 0.8, 0.03], w: 3000, b: 70, up: 1.3 },          // 短い電子音
  aurora: { o: 'sine', p: [[1, 0.9, 0.7], [2.99, 0.35, 0.4], [6.1, 0.14, 0.15]], n: [7000, 2, 0.35, 0.02], w: 4200, b: 85 }, // 氷とガラス
  dune: { o: 'triangle', p: [[1, 0.9, 0.24], [1.5, 0.3, 0.14]], n: [3400, 0.8, 0.9, 0.05], w: 1800, b: 105 },     // 弦と砂の鈴
  candy: { o: 'square', p: [[1, 0.32, 0.12], [2, 0.2, 0.07]], n: [2800, 2, 0.35, 0.02], w: 2600, b: 115, bend: 0.8, up: 1.3 }, // はじける粒
  orbit: { o: 'square', p: [[1, 0.28, 0.2], [1.5, 0.16, 0.2]], n: [3800, 3, 0.35, 0.02], w: 1200, b: 58, up: 1.4 },         // 計器の信号
  forge: { o: 'triangle', p: [[1, 0.7, 0.4], [1.51, 0.4, 0.3], [4.2, 0.35, 0.16]], n: [2400, 1, 0.95, 0.045], w: 900, b: 70 }, // 金床
  library: { o: 'triangle', p: [[1, 0.9, 0.5], [2, 0.35, 0.3], [4, 0.14, 0.12]], n: [1900, 1, 0.55, 0.03], w: 2100, b: 82 }, // 小さなピアノと頁
  circus: { o: 'triangle', p: [[1, 0.8, 0.3], [2.4, 0.35, 0.22], [4.8, 0.2, 0.1]], n: [3200, 0.7, 0.95, 0.06], w: 2300, b: 98 }, // 鐘と小太鼓
};
const SOLID = 'RDSOHPBALlEFZ';
// 譜面。r=鳴る列 k=種類 v=強さ(0〜1) x=左右 q=音程を取る列
export function score(c) {
  const N = c.floor[0]?.length || LANES, R = c.rows, sub = c.timing.sub, half = Math.max(1, sub >> 1), e = c.env || {}, rt = c.route || [], ry = c.routeY || [], cue = new Map();
  const acc = r => Math.max(e.low?.[r] || 0, e.mid?.[r] || 0, e.high?.[r] || 0), put = (r, k, v, x = 0, q = r) => { if (r < 0 || r >= R) return; const id = r + k, a = cue.get(id); if (!a || a.v < v) cue.set(id, { r, k, v, x, q }); };
  let last = -9;
  for (let r = 0; r < R; r++) {
    const a = acc(r), on = r % sub === 0, w = Math.min(1, 0.35 + a * 0.65 + (on ? 0.12 : 0)), X = rt[r] ?? 0, musical = on || a > 0.4 || (r % half === 0 && a > 0.2);
    for (let l = 0; l < N; l++) {
      const o = c.obj[r][l], x = laneX(l, N), d = Math.abs(x - X), near = d < 1.6;
      if (o === 'G') put(r, 'G', 0.9); else if (o === 'T') put(r - sub * 4, 'T', w); else if (o === 'W') { put(r, 'W', w); put(r - sub, 'W', w * 0.4); }
      if (!OBJ[o]?.solid || !SOLID.includes(o)) continue;
      if (o === 'L') { const st = !(r && c.obj[r - 1][l] === 'L'); if (d < 2.7 && (st || (on && near))) put(r, 'L', st ? w : w * 0.5, x); if (st && d < 2.7) put(r - sub * 2, 'q', w * 0.6, x); continue; }
      if (o === 'l') { if (musical || near) put(r, 'l', w, X); continue; }
      if (o === 'F' && d < 2.7) put(r - Math.round(sub * 1.15), 'F', w * (near ? 0.9 : 0.6), x);
      if (o === 'B') { if (d < 0.7 && ry[r] > 0) put(r, 'B', w); continue; }
      if (o === 'H' && d < 2.7) { put(r, 'H', near ? w : w * 0.55, x); if (on) put(r - sub, 'H', w * 0.35, x); }
      // 現れる瞬間。すれ違う2拍前なので、曲の拍とそろう
      if (d < 2.7 && (o === 'R' || o === 'D') && (musical || near && r - last >= half)) put(r - sub * 2, o === 'R' ? 'r' : 'd', w * (near ? 0.75 : 0.5), x);
      // すれ違う瞬間。音の鳴っていない細かい列は飛ばし、曲のリズムだけを残す
      if (near && o !== 'H' && (musical || r - last >= sub)) { put(r, o, w, x); last = r; }
    }
    const l = Math.max(0, Math.min(N - 1, Math.round(X + (N - 1) / 2))), f = c.floor[r][l], air = ry[r] > 0;
    if (f === 'r') { if (r % half === 0 && c.floor[r - 1]?.[l] !== 'r' || on) put(r - sub, 'u', 0.6, laneX(l, N), r); } else if (f === 'm') { if (on) put(r - sub, 'm', 0.55, laneX(l, N), r); } else if (f === 'c' && !air && musical) put(r, 'c', w * 0.8, laneX(l, N));
    // 横へ移った先の床。ここが動きの着地点なので、曲の音に合わせて鳴らす
    if (r && !air && f !== '.' && !FLOOR[f].jump) { let k = 0; for (let q = Math.max(1, r - half); q <= r; q++) k += rt[q] - rt[q - 1]; const still = r + 1 >= R || Math.abs(rt[r + 1] - X) < 0.2; if (Math.abs(k) > 0.6 && still && a > 0.25) put(r, 't', w, X); else if (f === '+' && musical && a > 0.5 && c.obj[r][l] !== '*') put(r, 't', w * 0.55, X); }
  }
  // 同じ列に集まりすぎたら、大きい物から3つまで
  const by = new Map(); for (const q of cue.values()) (by.get(q.r) || by.set(q.r, []).get(q.r)).push(q); return [...by.keys()].sort((a, b) => a - b).flatMap(r => by.get(r).sort((a, b) => b.v - a.v).slice(0, 3));
}
export function pitchAt(a, c, r) { // その列で鳴っている主旋律の高さ(Hz)
  const t = c.tune; if (t) for (let q = r; q >= Math.max(0, r - 6); q--) { const ch = t[q]; if (ch && ch !== '.') return 440 * Math.pow(2, (parseInt(ch, 36) + BASE - 69) / 12); }
  return a.note(Math.round((c.env.pitch?.[r] ?? 0.5) * 7), 4);
}
const LOUD = { L: 0.8, l: 0.8, q: 0.5, E: 0.9, F: 0.9, Z: 1,  A: 0.9, P: 0.75, R: 1, D: 0.95, S: 1, O: 0.9, B: 1, t: 0.8, c: 0.7, u: 0.6, m: 0.55, r: 0.7, d: 0.65, G: 0.9, H: 1, T: 0.95, W: 0.9 };
// 1つ鳴らす。t=いまから何秒後か
export function strike(a, c, { k, v, x, q }, t) {
  const M = MAT[c.world] || MAT.garden, g = LOUD[k] * v * 1.4 * (M.up || 1), pan = Math.max(-0.7, Math.min(0.7, x * 0.35)), at = { t, pan, bus: 1 };
  const hit = (f, z = 1, len = 1) => { while (f < 330) f *= 2; while (f > 1400) f /= 2; for (const [m, s, d] of M.p) if (f * m < 12000) a.tone(f * m, { ...at, d: d * len, type: M.o, g: 0.2 * g * z * s, a: 0.0015, rev: s > 0.6, f2: M.bend ? f * m * M.bend : undefined }); }, tick = (z = 1) => a.hiss({ ...at, d: M.n[3] + 0.02, f: M.n[0], q: M.n[1], g: 0.42 * g * z * M.n[2] }), whoosh = (d, f, f2, z = 1) => a.hiss({ ...at, t: Math.max(0, t - d * 0.6), d, f, f2, q: 1.4, g: 0.24 * g * z }), thump = (z = 1, m = 1) => a.tone(M.b * 2.1 * m, { ...at, d: 0.24, f2: M.b * 0.5 * m, g: 0.42 * g * z, a: 0.002 }), f = pitchAt(a, c, q);
  switch (k) {
    case 'P': hit(f, 0.8, 0.7); tick(0.8); break;
    case 'L': a.tone(f * 2, { ...at, d: 0.16, f2: f, type: 'sawtooth', g: 0.05 * g, a: 0.002 }); hit(f, 0.7, 0.8); break;
    case 'l': a.tone(f * 3, { ...at, d: 0.12, f2: f * 1.5, type: 'sawtooth', g: 0.045 * g, a: 0.002 }); hit(f * 2, 0.6, 0.6); break;
    case 'q': a.tone(f, { ...at, t: Math.max(0, t - 0.1), d: 0.2, f2: f * 2, type: 'triangle', g: 0.08 * g }); break;
    case 'E': whoosh(0.2, M.w * 2, M.w * 0.5, 1.2); hit(f, 0.7, 0.6); break;
    case 'F': whoosh(0.22, 1600, 300, 1.1); thump(0.9, 0.9); break;
    case 'Z': thump(0.6, 1.3); hit(f, 0.9, 0.8); tick(1); break;
    case 'A': whoosh(0.14, M.w * 1.5, M.w * 0.8); hit(f * 2, 0.7, 0.8); break;
    case 'R': hit(f); hit(f * 2, 0.45, 0.6); tick(); break;
    case 'D': whoosh(0.18, M.w * 0.6, M.w * 1.8); hit(f, 0.9); break;
    case 'S': whoosh(0.34, M.w * 0.5, M.w * 1.5, 1.4); hit(f / 2, 0.9, 1.2); break;
    case 'O': whoosh(0.26, 420, 140, 1.8); thump(0.6); hit(f, 0.7); break;
    case 'B': hit(f * 2, 0.9, 0.8); tick(0.6); break;
    case 't': hit(f, 0.95, 0.9); tick(0.45); break;
    case 'c': a.hiss({ ...at, d: 0.12, f: 1100, f2: 380, q: 0.8, g: 0.3 * g }); hit(f, 0.4, 0.5); break;
    case 'u': a.tone(f / 2, { ...at, t: Math.max(0, t - 0.08), d: 0.16, f2: f, g: 0.1 * g, type: 'triangle' }); tick(0.7); break;
    case 'm': tick(0.8); thump(0.3, 1.6); break;
    case 'r': a.tone(M.b * 1.5, { ...at, t: Math.max(0, t - 0.03), d: 0.12, f2: M.b * 5, g: 0.2 * g, type: 'triangle' }); tick(0.9); break;
    case 'd': whoosh(0.16, M.w * 1.4, M.w * 0.5, 1.1); thump(0.45, 1.4); break;
    case 'H': thump(1, 1); tick(1.1); break;
    case 'W': thump(0.95, 0.85); a.hiss({ ...at, d: 0.14, f: M.n[0] * 0.5, q: 0.7, g: 0.16 * g }); break;
    case 'T': thump(0.95, 0.7); whoosh(0.3, 200, 900, 0.8); break;
    case 'G': hit(f, 0.7, 1.6); hit(f * 1.5, 0.45, 1.6); hit(f * 2, 0.4, 1.6); a.hiss({ ...at, d: 0.5, f: M.w, f2: M.w * 3, q: 0.8, g: 0.1 * g }); break;
  }
}
