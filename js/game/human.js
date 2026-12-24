// オートの走り方。最短の道すじをなぞるのではなく、人が指で動かしているように走る。
//  1. 列ごとに「当たらず、落ちず、ジェムも逃さない幅」を出す
//  2. その幅が続くかぎり動かず、続かなくなる少し手前で、ひと息に動かす(人の手の動きは、なめらかな一動作の重ね合わせでよく表せる)
//  3. 狙いは少しずれ、少しあとで直す。仕掛けの中では、風に押される・行き過ぎる・逆へ動かしかける・見えずにためらう
//  4. 最後に 1 の幅へ収める。だからオートは、どれだけ揺れても当たらない
// 同じ譜面では、いつも同じ走りになる
import { laneX, WIND, windAt, zone, mulberry, BLIND } from '../core/format.js'; import { lanesOf } from '../core/width.js';
const lim = (v, a, b) => Math.max(a, Math.min(b, v)), ease = u => u <= 0 ? 0 : u >= 1 ? 1 : u * u * u * (10 - 15 * u + 6 * u * u);
// 戻り値は 列(小数)→横位置 の関数。plain=仕掛けのかからない場面(一覧の後ろで流す見本)。制作画面では盤面が書き換わるので、毎回作る
export function human(c, { plain = false, dark = false, rate = 1 } = {}) {
  const R = c.rows, sub = c.timing.sub, rps = c.timing.rowsPerSec(0) * rate, { lo, hi } = lanesOf(c), rnd = mulberry(R * 31 + (c.params?.seed || 7) * 17 + (c.no || 0)), g = () => (rnd() + rnd() + rnd() - 1.5) * 1.15; // だいたい標準偏差0.55の、なだらかなばらつき
  const Z = {}; if (!plain) for (const k of ['swap', 'slip', 'wind', 'lag', 'near', 'memo', 'bolt', 'fade', 'slide', 'over', 'twin', 'mute', 'flip', 'spin']) Z[k] = zone(c, k);
  const inz = (k, r) => !!Z[k]?.[lim(Math.floor(r), 0, R)], bl = new Uint8Array(R + 1); if (!plain) { const n = (c.blind || BLIND) * sub, X = laneX(0, c.floor[0].length); for (let r = 0; r < R; r++) if (!(c.routeY[r] > 0) && c.floor[r][Math.round(c.route[r] - X)] === 'b') bl.fill(1, r, Math.min(R + 1, Math.ceil(r + n))); }
  const unseen = r => dark || inz('near', r) || inz('memo', r) || inz('bolt', r) || inz('fade', r) || !!bl[lim(Math.floor(r), 0, R)];
  // 動かずにいられる区間へ分け、それぞれで落ち着く場所を決める
  const S = []; for (let r = 0; r < R;) {
    let a = lo[r], b = hi[r], q = r + 1, sum = c.route[r]; while (q < R && Math.min(b, hi[q]) - Math.max(a, lo[q]) >= Math.min(0.12, b - a)) { a = Math.max(a, lo[q]); b = Math.min(b, hi[q]); sum += c.route[q]; q++; }
    const k = Math.min(0.34, (b - a) / 2), was = S.at(-1)?.x ?? 0, stay = lim(was, a + k, b - k), mid = lim(sum / (q - r), a + k, b - k); S.push({ r, e: q - 1, a, b, x: stay + (mid - stay) * (0.35 + rnd() * 0.4) }); r = q;
  }
  // 手の動き {t: 中心の時刻(秒), d: かかる秒数, v: 動く量}
  const H = [], T = r => r / rps; let x = 0, n = { swap: 0, lag: 0 }, was = { swap: false, lag: false };
  for (const s of S) {
    const r0 = Math.max(0, s.r - 1), dx = s.x - x, w = Math.abs(dx); for (const k of ['swap', 'lag']) { const v = inz(k, r0); if (v !== was[k]) { was[k] = v; n[k] = 0; } }
    if (w < 0.06) continue; let q = s.r; while (q > 0 && s.r - q < rps * 0.5 && s.x >= lo[q - 1] && s.x <= hi[q - 1]) q--; const room = (s.r - q + 0.95) / rps, blind = unseen(r0), tw = inz('twin', r0);
    let d = (0.13 + 0.055 * w) * (0.85 + rnd() * 0.35) * (tw ? 1.2 : 1), lead = 0.02 + rnd() * 0.1 * (inz('mute', r0) ? 1.7 : 1), miss = g() * (0.05 + 0.05 * w) * (tw ? 0.6 : blind ? 1.9 : inz('lag', r0) || inz('flip', r0) || inz('spin', r0) ? 1.5 : 1);
    if (blind) { lead *= 0.4; d *= 1.15; } d = Math.min(d, Math.max(0.05, room * 1.25)); let t = T(s.r) - Math.min(d / 2 + lead, Math.max(room / 2, room - d / 2));
    // 時間差操作: かかり始めは、いつもの間合いで動かして遅れる。慣れると早めに出す
    if (was.lag && n.lag < 4) { t += [0.12, 0.08, 0.05, 0.03][n.lag]; miss += Math.sign(dx) * 0.1; }
    // 逆操作: 切り替わった直後(戻った直後も)は、つい元の向きへ動かしかけてから直す
    if (Z.swap && (n.swap < 2 ? n.swap || was.swap || s.r > sub * 2 && [...Array(sub * 4)].some((_, i) => inz('swap', r0 - i)) : was.swap && rnd() < 0.16)) { const b = Math.min(0.34, 0.14 + w * 0.13) * (n.swap ? 0.7 : 1); H.push({ t: t - 0.15, d: 0.11, v: -Math.sign(dx) * b }, { t: t + 0.01, d: Math.min(d, 0.13), v: Math.sign(dx) * b }); t += 0.02; }
    // 裏返る道・ずれる道: 先に見えた嘘の形へ寄りかけて、正しい姿に戻ってから動く
    if ((inz('over', r0) || inz('slide', r0)) && rnd() < 0.45) { const b = 0.16 + rnd() * 0.12; H.push({ t: t - 0.34, d: 0.2, v: -Math.sign(dx) * b }, { t: t - 0.06, d: 0.16, v: Math.sign(dx) * b }); }
    // 見えない所の大きな動きは、探るように2回に分ける
    if (blind && w > 0.8 && room > 0.2 && rnd() < 0.6) { const p = 0.55 + rnd() * 0.2; H.push({ t: t - 0.07, d: d * 0.75, v: dx * p }, { t: t + 0.05, d: d * 0.75, v: dx * (1 - p) + miss }); } else H.push({ t, d, v: dx + miss });
    H.push({ t: t + d / 2 + 0.11 + rnd() * 0.12, d: 0.14 + rnd() * 0.08, v: -miss }); n.swap++; n.lag++; x = s.x;
  }
  // 細かい時間の升目(約15ミリ秒)に起こす
  const K = Math.max(2, Math.ceil(1 / rps / 0.015)), L = sub * 4, M = (R + L) * K + 1, h = 1 / rps / K, p = new Float32Array(M), A = new Float32Array(M), B = new Float32Array(M), rowOf = i => i / K - L, ix = t => Math.round((t * rps + L) * K);
  { const J = new Float32Array(M + 1); for (const s of H) { const a = ix(s.t - s.d / 2), n = Math.max(1, Math.round(s.d / h)); let z = 0; for (let j = 1; j <= n; j++) { const e = ease(j / n); J[lim(a + j, 0, M)] += (e - z) * s.v; z = e; } } let v = 0; for (let i = 0; i < M; i++) p[i] = v += J[i]; }
  // 指の細かい揺れ。見えない所では少し大きい
  { const ph = [rnd() * 6, rnd() * 6, rnd() * 6]; for (let i = 0; i < M; i++) { const t = i * h; p[i] += (Math.sin(t * 1.9 + ph[0]) * 0.02 + Math.sin(t * 4.7 + ph[1]) * 0.012 + Math.sin(t * 11 + ph[2]) * 0.004) * (unseen(rowOf(i)) ? 2 : 1); } }
  // 横風: 押され、少し遅れて押し返す。向きが変わった直後は、押し返していた分だけ余計に流れる
  if (Z.wind) { const D = Math.round(0.17 / h), E = new Float32Array(M), W = new Float32Array(M); let e = 0; for (let i = 0; i < M; i++) { const r = rowOf(i); W[i] = r >= 0 && inz('wind', r) ? windAt(r, sub) * WIND : 0; const j = i - D; e += (W[i] + (j >= 0 ? -W[j] * 0.92 - E[j] * 3.2 : 0)) * h; E[i] = e; p[i] += e; } }
  // 氷: 指の動きをばねに通す。少し早めに出しても、動き出しは遅れ、止まる所では行き過ぎる
  if (Z.slip) { const D = Math.round(0.055 / h), n = Math.max(1, Math.ceil(h / 0.006)), q = p.slice(); let y = q[0], v = 0, k = 0; for (let i = 0; i < M; i++) { const on = inz('slip', rowOf(i)); k = lim(k + (on ? h : -h) * 6, 0, 1); if (!k) { y = q[i]; v = 0; continue; } const to = q[Math.min(M - 1, i + D)]; for (let j = 0; j < n; j++) { v += ((to - y) * 150 - v * 15) * h / n; y += v * h / n; } p[i] = q[i] + (y - q[i]) * k; } }
  // 通ってよい幅へ収める。はみ出した分を前後へなだらかに配って直す
  for (let i = 0; i < M; i++) { const s = rowOf(i), r = Math.round(s), f = Math.abs(s - r); if (r < 0) { A[i] = -1.5; B[i] = 1.5; continue; } const j = Math.min(R - 1, r), o = lim(s < j ? j - 1 : j + 1, 0, R - 1), u = Math.max(0, f - 0.12) / 0.38; A[i] = lo[j] + Math.min(0, (lo[o] - lo[j])) * u; B[i] = hi[j] + Math.max(0, hi[o] - hi[j]) * u; }
  const W = Math.max(2, Math.round(0.075 / h)), w = Float32Array.from({ length: W + 1 }, (_, j) => 0.5 + 0.5 * Math.cos(Math.PI * j / (W + 1))), up = new Float32Array(M), dn = new Float32Array(M);
  for (let it = 0; it < 14; it++) {
    let bad = 0; up.fill(0); dn.fill(0); for (let i = 0; i < M; i++) { const v = p[i] < A[i] ? A[i] - p[i] : p[i] > B[i] ? B[i] - p[i] : 0; if (Math.abs(v) < 0.004) continue; bad++; const q = v > 0 ? up : dn; for (let j = -W; j <= W; j++) { const k = i + j; if (k < 0 || k >= M) continue; const z = v * w[Math.abs(j)]; if (Math.abs(z) > Math.abs(q[k])) q[k] = z; } }
    if (!bad) break; for (let i = 0; i < M; i++) p[i] += up[i] + dn[i]; if (it > 10) for (let i = 0; i < M; i++) p[i] = lim(p[i], A[i], B[i]);
  }
  { const q = p.slice(); for (let k = 0; k < 2; k++) { for (let i = 1; i < M - 1; i++) q[i] = (p[i - 1] + 2 * p[i] + p[i + 1]) / 4; for (let i = 0; i < M; i++) p[i] = lim(q[i], A[i], B[i]); } }
  const path = row => { const s = lim((row + L) * K, 0, M - 1), i = Math.floor(s), f = s - i; return p[i] + ((p[i + 1] ?? p[i]) - p[i]) * f; }; path.lo = lo; path.hi = hi; return path;
}
