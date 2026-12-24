// 道の幅。最短の道すじのまわりで、列ごとに「当たらず、落ちず、ジェムも逃さない」横の範囲を出す。オートの走り(human.js)と、配置の素直さの測定に使う
import { laneX } from './format.js'; import { supported, padAt, hitAt, fold, ringMiss, airProfile, airWalls, WALL_X, BALL_R } from './rules.js';
const HIT = BALL_R * 0.5;
// 列ごとの通ってよい幅
export function lanesOf(c) {
  const f = fold(c), R = c.rows, N = c.floor[0].length, rt = c.route, ry = c.routeY, air = airProfile(c), wall = airWalls(c, air), WX = WALL_X(N), E = laneX(N - 1, N), lo = new Float32Array(R), hi = new Float32Array(R), at = (r, x) => c.floor[r][Math.round(x - laneX(0, N))];
  for (let r = 0; r < R; r++) {
    const y = ry[r], ob = f.obj[r], fl = f.floor[r], x0 = rt[r], pad = y > 0 ? 0 : padAt(fl, x0), dim = at(r, x0) === 'b', gems = []; for (let l = 0; l < N; l++) if (c.obj[r][l] === '*' && Math.abs(x0 - laneX(l, N)) < 0.67 && Math.abs(air[r] - y) < 1.1) gems.push(laneX(l, N));
    const gap = hitAt(ob, x0, y, HIT + 0.17) < 0 ? 0.17 : 0.09; /* 余裕がある所では、球が見た目にも触れない所まで離れる */ const ok = x => { if (Math.abs(x) > N / 2 - 0.02 || (y > 0 && wall[r] && Math.abs(x) > WX)) return false; if (!(y > 0) && (!supported(fl, x, -0.04) || padAt(fl, x) !== pad)) return false; if ((at(r, x) === 'b') !== dim) return false; const e = Math.abs(x) > E ? Math.sign(x) * E : x; return hitAt(ob, x, y, HIT + gap) < 0 && (e === x || hitAt(ob, e, y, 0.05) < 0) && !ringMiss(ob, x) && gems.every(g => Math.abs(x - g) < 0.48); };
    let a = x0, b = x0; while (a > x0 - N && ok(a - 0.05)) a -= 0.05; while (b < x0 + N && ok(b + 0.05)) b += 0.05; lo[r] = a; hi[r] = b;
  }
  return { lo, hi };
}
// 配置の素直さ。一定の速さで滑らせ続けるだけで通れる区間をできるだけ長く取り、何区間に分かれるかを数える。
// 規則正しい斜めの並びは、何マス動いても1区間。turns=向きや速さを変えさせられる回数(1秒あたり) wild=その間隔と向きの不ぞろいさ(0〜1)
export function slides(c) {
  const { lo, hi } = lanesOf(c), R = c.rows, rps = c.timing.rowsPerSec(0), max = 16 / rps, S = []; let a = lo[0], b = hi[0], r = 0;
  while (r < R - 1) { // 始点は前の区間の終わりに居られる範囲。傾きの範囲がなくなるまで延ばす
    const x = Math.max(a, Math.min(b, c.route[r])); let p = -max, q = max, e = r + 1; for (; e < R; e++) { const n = e - r, u = (lo[e] - x) / n, v = (hi[e] - x) / n; if (Math.max(p, u) > Math.min(q, v)) break; p = Math.max(p, u); q = Math.min(q, v); }
    e = Math.max(r + 1, e - 1); const m = p > 0 ? p : q < 0 ? q : 0; S.push({ n: e - r, v: m * rps }); a = Math.max(lo[e], x + p * (e - r)); b = Math.min(hi[e], x + q * (e - r)); if (a > b) { a = lo[e]; b = hi[e]; } r = e;
  }
  const at = []; let t = 0; for (const s of S) { at.push(t); t += s.n; } const top = Math.max(2, Math.round(rps * 3)); let peak = 0; for (let i = 0, j = 0; i < at.length; i++) { while (at[i] - at[j] > top) j++; peak = Math.max(peak, i - j + 1); }
  let w = 0, k = 0; for (let i = 2; i < S.length; i++) { const d = Math.abs(S[i].n - S[i - 2].n) / Math.max(S[i].n, S[i - 2].n), v = Math.min(1, Math.abs(S[i].v - S[i - 2].v) / 8); w += (d + v) / 2; k++; }
  // 空中避け: 通れる幅の中をいちばん動かずに進む線を引き、跳んでいる間に動かされる量(sweep マス/秒)と、すぐ反対へ切り返す回数(dodge 回/秒)を数える
  let sweep = 0, dodge = 0, was = 0, wt = -99, x = c.route[0]; for (let r = 0; r < R;) { let a = lo[r], b = hi[r], q = r + 1; while (q < R && Math.min(b, hi[q]) >= Math.max(a, lo[q])) { a = Math.max(a, lo[q]); b = Math.min(b, hi[q]); q++; } const to = Math.max(a, Math.min(b, x)), d = to - x; if (r && Math.abs(d) > 0.15) { if (c.routeY[r] > 0 || c.routeY[r - 1] > 0) { sweep += Math.abs(d); if (d * was < 0 && (r - wt) / rps < 0.7) dodge++; } was = d; wt = r; } x = to; r = q; }
  return { sweep: sweep / (R / rps), dodge: dodge / (R / rps), count: S.length, turns: S.length / (R / rps), peak: peak / 3, wild: k ? w / k : 0 };
}
