// 体感レベル(HARD・EXPERT用)。1曲を通して、どれだけのことを要求されるかを6つに分けて測る
//  exact : 正確さ。動きが何ミリ秒ずれたら失敗するかを、全部の動きについて調べ、「1曲で1回くらい失敗する人」のずれの大きさに直す(長い曲ほど自然に厳しくなる)
//  move  : 動きの量と切り返し。苦しい所ほど重く見る
//  fine  : 動きの細かさ。2秒あたりに何回、向きや位置を変えさせられるか
//  study : 初見で読めない床・壁の数。見て分からない所がいくつあり、どれだけ詰まっているか
//  sight : 視認難。仕掛けの混み具合、見えない着地、だます脇道
//  long  : 集中を切らせない時間
import { laneX } from './format.js'; import { hitAt, supported, fold, ringMiss, BALL_R } from './rules.js'; import { strain } from './strain.js'; import { burden } from './master.js'; import { slides } from './width.js';
const phi = z => { const t = 1 / (1 + 0.2316419 * z), d = 0.3989423 * Math.exp(-z * z / 2); return d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); };
// F=列ごとの仕掛けの重さ(MASTERだけ)。反転や暗闇の中では、同じ猶予でも何割か短く感じるものとして測る
export function measure(c, F = null) {
  const S = strain(c); c = fold(c); const R = c.rows, rps = c.timing.rowsPerSec(0), rt = c.route, ry = c.routeY, N = c.floor[0].length, ms = 1000 / rps;
  const ok = (r, x) => Math.abs(x) <= N / 2 + 0.25 && (ry[r] > 0 || supported(c.floor[r], x)) && hitAt(c.obj[r], x, ry[r], BALL_R * 0.5) < 0 && !ringMiss(c.obj[r], x), at = q => { q = Math.max(0, Math.min(R - 1, q)); const i = Math.floor(q), f = q - i; return rt[i] + ((rt[i + 1] ?? rt[i]) - rt[i]) * f; };
  // 各列で、早すぎ・遅すぎに何ミリ秒まで耐えられるか
  const tol = [], maxD = 0.3 * rps, st = Math.max(0.1, 0.008 * rps); let moves = [], lastX = rt[0];
  for (let r = 1; r < R - 1; r++) { let a = 0, b = 0; while (a < maxD && ok(r, at(r + a + st))) a += st; while (b < maxD && ok(r, at(r - b - st))) b += st; tol[r] = Math.min(a, b) * ms; } let min = 999; for (let r = 2; r < R - 2; r++) min = Math.min(min, tol[r]); const raw = F && tol.slice(); if (F) for (let r = 1; r < R - 1; r++) tol[r] /= F[r];
  for (let r = 1; r < R; r++) if (Math.abs(rt[r] - lastX) > 0.55) { moves.push(r); lastX = rt[r]; }
  // 近い列は1つの出来事とみなし、いちばん厳しい所だけを数える
  const ev = [], W = Math.max(2, Math.round(rps * 0.16)); for (let r = 1; r < R - 1; r += W) { let m = 999; for (let q = r; q < Math.min(R - 1, r + W); q++) m = Math.min(m, tol[q]); if (m < 290) ev.push(m); }
  const H = s => ev.reduce((a, t) => a + 2 * phi((t + 6) / s), 0); let lo = 4, hi = 400; for (let i = 0; i < 26; i++) { const m = Math.sqrt(lo * hi); H(m) > 0.9 ? hi = m : lo = m; } const sd = Math.sqrt(lo * hi), risk = H(25);
  // 見ても分からない所のかたまり
  let hid = 0, last = -99, hr = 0; for (let r = 0; r < R; r++) { let k = 0; const x = rt[r]; for (let l = 0; l < N; l++) { const d = Math.abs(laneX(l, N) - x); if ((c.floor[r][l] === 'n' && d < 0.7) || (c.floor[r][l] === 'v' && d < 2.6) || (c.obj[r][l] === 'Z' && d < 2.6) || (c.obj[r][l] === 'z' && d < 0.7)) k = 1; } if (k) { hr++; if (r - last > rps * 0.35) hid++; last = r; } }
  const sec = R / rps, q4 = a => { const s = Float32Array.from(a).sort(), n = Math.max(1, s.length >> 2); let t = 0; for (let i = s.length - n; i < s.length; i++) t += s[i]; return t / n; }, avg = a => a.reduce((x, y) => x + y, 0) / a.length, top = a => { const s = Float32Array.from(a).sort(), n = Math.max(1, Math.round(s.length * 0.12)); let t = 0; for (let i = s.length - n; i < s.length; i++) t += s[i]; return t / n; }; const dens = []; for (let t = 0; t < R; t += Math.max(1, Math.round(rps / 2))) dens.push(moves.filter(m => m >= t && m < t + rps * 2).length / 2);
  return { raw, lo: F && S.lo, hi: F && S.hi, exact: Math.log2(200 / sd), sd, move: Math.max(q4(S.rows.move) * 0.6 + avg(S.rows.move) * 0.4, top(S.rows.move) * 0.72), fine: Math.max(q4(dens) * 0.6 + avg(dens) * 0.4, top(dens) * 0.72), /* 山場だけが難しい曲は、その山場の重さで見る */ min, risk, mind: F ? F.reduce((a, v) => a + Math.log2(v), 0) / R : 0, study: Math.log2(1 + hid) * 0.6 + Math.min(4, hid / sec * 10) * 0.6, sight: q4(S.rows.load) + avg(S.rows.blind) * 0.8 + avg(S.rows.jolt) * 0.5, long: Math.log2(Math.max(10, sec) / 25), hid, sec, old: S.value, parts: S.parts };
}
// 6つを重み付きで足し、折れ線で 1〜30 の目盛りにする。30を越えた分はそのまま伸びる(MASTER用に31以上を取ってある)
const WT = { exact: [0.5888, 3.386], move: [0.2905, 3.053], fine: [0.1398, 4.005], study: [0.1137, 1.117], sight: [0.324, 1.217], long: [0.0354, 1.421] };
const MAP = [[-3.2, 6], [-1.863, 11], [-0.963, 14], [-0.742, 15], [-0.406, 17.875], [-0.135, 19.5], [0.368, 22], [0.701, 24], [1.018, 27], [1.16, 29.5], [1.3, 29.7], [3.3, 34]];
export function gradeOf(c) { const m = measure(c); let z = 0; for (const k in WT) z += (m[k] - WT[k][1]) * WT[k][0]; let i = 0; while (i < MAP.length - 2 && z > MAP[i + 1][0]) i++; const [a, u] = MAP[i], [b, v] = MAP[i + 1]; return { level: Math.max(1, u + (z - a) / (b - a) * (v - u)), z, ...m }; }
// HARDとEXPERTの本当の強さ。gradeOf の目盛りだけでは、桁違いの譜面も、短くて素直な譜面も、同じ数字に見えてしまう。
//  risk : そこそこ上手な人が1曲で失敗しそうな回数。同じくらいの譜面よりずっと多いもの(長い曲に多い)は上げる
//  turns: 滑らせ続けるだけでは通れず、向きや速さを変えさせられる回数。素直な配置は少なく、その分だけ下げる(width.js の slides)
//  air  : 空中で大きく動かされ、不規則に切り返させられる度合い。これが濃い譜面は、短くても難しい
//  短さ : 25秒より短い曲は、覚えることも集中を保つ時間も少ないので下げる。ただし空中避けが濃いほど下げない
//  世界 : 光が多く、仕掛けが背景にまぎれやすい世界は少し上げる
// 譜面作りは gradeOf だけを見るので、ここを変えても譜面は変わらない
const DAZZLE = { neon: 0.4 };
export function realOf(G, c, d = 'x') {
  const X = d === 'x', r = Math.log2(G.risk + 0.5) - (0.84 + 0.99 * Math.min(G.z, 1.3)), base = (G.z > 1.16 ? 29.5 + (G.z - 1.16) * 4.6 : G.level) + (r > 0.35 ? (r - 0.35) * 1.05 : 0), k = Math.max(0.3, Math.min(1, (base - 14) / 14)), cut = (v, a, b) => Math.max(a, Math.min(b, v));
  const s = slides(c), flow = Math.log2(s.turns * Math.min(1, 0.6 + 0.8 * s.wild) / (2 + (Math.min(30, base) - 20) * 0.07)), air = s.sweep / 2.6 + s.dodge / 1.62, mid = X ? 1.1 : 0.6;
  const v = base + k * ((flow < 0 ? 6 : 1) * cut(flow + (flow < 0 ? 0.08 : 0), -0.8, 0.6) + cut(air - mid, X ? -0.5 : -0.2, 0.8) - 3.6 * cut((mid + 0.4 - air) / 0.8, 0.1, 1) * Math.max(0, Math.log2(25 / Math.max(6, G.sec)))) + (DAZZLE[c.world] || 0);
  return v > 32 ? 32 + (v - 32) * 0.62 : v;
}
// MASTERの体感レベル。EXPERTと同じ物差し(z)を、上へまっすぐ延ばす。EXPERTで一番難しい譜面が z=2.16 なので、そのはっきり上を31とする。
// この辺りでは猶予が1割縮むだけで通しの成功率が何分の1にもなるので、1レベルの幅は EXPERT までより細かい
export const M_AT = 2.2, M_STEP = 0.16;
// bare=仕掛けの重さを一切数えない(仕掛けに慣れきった人にとっての、配置だけの難しさ)
export function gradeMaster(c, bare) { const F = burden(c), m = measure(c, bare ? F.fill(1) : F.map(Math.sqrt)); /* 仕掛けは慣れるので、重さは半分だけ数える。残りは配置の難しさで満たす */ let z = 0; for (const k in WT) z += (m[k] - WT[k][1]) * WT[k][0]; z += m.mind * 1.6 + (m.exact - 4) * 0.35; /* 猶予の短さは、EXPERTまでより重く見る */ return { level: 31 + (z - M_AT) / M_STEP, z, ...m }; }
// EASYとNORMALの表示レベル。この2つには空中避けがなく、1回ごとの動きもやさしいので、難しさの差は「どれだけ長く、休みなく動かされるか」で付く。
// 30秒を基準に、長さが倍になるごとに上げる(動きの多い譜面ほど大きく)。15秒より短い曲は少し下げる。17より上は伸びを緩める。
// 譜面作りは元の値(level)だけを見るので、ここを変えても譜面は変わらない
export function tireOf(c, lv = c.level || 1) {
  const R = c.rows, sec = R / c.timing.rowsPerSec(0); let n = 0, x = c.route?.[0] ?? 0; for (let r = 1; r < R; r++) if (Math.abs((c.route?.[r] ?? x) - x) > 0.55) { n++; x = c.route[r]; }
  const busy = Math.max(0.55, Math.min(1.3, n / sec)), v = lv + (sec > 30 ? 2.4 * Math.log2(sec / 30) * busy : sec < 15 ? -1.5 * Math.log2(15 / Math.max(6, sec)) * Math.min(1, lv / 12) : 0);
  return Math.max(1, Math.min(30, Math.round(v > 17 && v > lv ? Math.max(lv, 17 + (v - 17) * 0.6) : v)));
}
