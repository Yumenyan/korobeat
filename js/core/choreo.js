// 振り付け式のコース作り(HARDとEXPERT)。型を並べるのではなく、先に曲の音へ「動き」を割り当て、その動きをしないと通れない道をあとから敷く。
//  HARD   : 8分音符まで拾う。端から端への大きな振り、広い蛇行、跳んだ先での着地ずらし。仕掛けは少なく、道そのもので動かす
//  EXPERT : 16分音符まで拾う。細かい刻みと大振りの切り返し、空中の浮き壁を縫う跳躍、滑空中の連続避け
//  trick  : 0〜1。上のレベルほど増える、初見殺しの度合い。行き止まりの脇道、行き過ぎると当たる柱、直前に現れる床、着地直後の切り返し
// 同じ名前の区間は同じ振り付け(左右は反転)で帰ってくるので、覚えれば必ず解ける
import { LANES, emptyGrid, mulberry, OBJ, FLOOR } from './format.js';
import { solve } from './rules.js';
import { dress } from './puzzle.js'; import { accents, checkpoints, finishGems, accentTiles, stage } from './generator.js';
// N=レーンの数 M=中央 E=右端。MASTERだけが7レーン以上で、choreograph() の頭で決める(途中で待たない処理なので、混ざることはない)
let N = LANES, M = (LANES - 1) / 2, E = LANES - 1; const lanes = n => { N = n; M = Math.floor((n - 1) / 2); E = n - 1; };
const cl = l => Math.max(0, Math.min(E, l)), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const hash = (s, n) => { let h = 2166136261 ^ n; for (const ch of String(s)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return (h ^ h >>> 15) >>> 0; };
const GIM = { garden: 'RPD', paper: 'DRP', abyss: 'OSR', clock: 'SHD', neon: 'DHR', aurora: 'RPS', dune: 'ROD', candy: 'ORS', orbit: 'ODR', forge: 'HDR', library: 'HDP', circus: 'SOR' };
// 動きの種類。[HARDでの出やすさ, EXPERTでの出やすさ, 盛り上がりとの相性]
export const MOVES = {
  sweep: [1.3, 0.8, 0], flick: [1.5, 1.2, 0.5], zig: [1.3, 0.9, 0.5], stairs: [0.8, 0.5, -0.4], sway: [0.9, 0.2, -0.6], leap: [1.1, 0.9, 0.3], hops: [0.6, 0.6, 0.2],
  stream: [0, 1.3, 0.6], trill: [0, 0.9, 0.7], burst: [0, 1.2, 0.8], thread: [0.25, 1.3, 0.5], hopdodge: [0, 1.0, 0.6], glide: [0.2, 0.7, 0.3],
};
// 第2世代(c.gen>=2)の譜面だけで使う動き
export const MOVES2 = { anchor: [1, 0.7, 0.2], echo: [0.9, 0.9, 0.3], tresillo: [0.8, 1, 0.5], widen: [0.6, 0.9, 0.4], ricochet: [0.7, 1, 0.6], gallop: [0, 1.1, 0.6], tumble: [0, 0.9, 0.6] };
// MASTERだけの動き。広い道を使い切る
export const MOVES3 = { spiral: [0, 1.2, 0.5], feint: [0, 1.3, 0.6], cascade: [0, 1.1, 0.5], cannon: [0, 1, 0.9] };
// MASTERで激しさを上げるほど増える動き。休みなく動かされ、端で止まって待つことができないもの
const SKY = new Set(['leap', 'thread', 'hopdodge', 'glide']); // 空中で避ける動き。MASTERでは何度でも出してよい
const RUSH = { sweep: 2.4, stream: 2.4, gallop: 2.4, cascade: 2.6, burst: 1.6, feint: 1.6, tumble: 1.4, sway: 6, stairs: 2, glide: 4, flick: 0.9, cannon: 0.8, thread: 6, leap: 4, hopdodge: 3, hops: 0.6 };
// 局所難の山場。曲がいちばん鳴っている所から、数小節のかたまりを選ぶ → 小節ごとの true/false
export function peaks(c, L) {
  const bar = c.timing.sub * c.timing.bpb, n = Math.ceil(c.rows / bar), sec = bar / c.timing.rowsPerSec(0), e = c.env, S = c.sections, E = Array.from({ length: n }, (_, b) => { let s = 0; for (let r = b * bar; r < Math.min(c.rows, (b + 1) * bar); r++) s += e.low[r] * 0.4 + e.mid[r] * 0.35 + e.high[r] * 0.25; let q = S[0]; for (const z of S) if (z.bar <= b) q = z; return s / bar + q.energy * 0.45 + (q.bar === b ? 0.06 : 0) + (b / n) * 0.12; });
  const tot = n * sec, len = Math.max(1, Math.min(Math.max(1, Math.floor(n * 0.34)), Math.round((L.sec || 4.5) / sec))), k = tot < 28 ? 1 : tot < 75 ? 2 : 3, hot = Array(n + 1).fill(false); let left = Math.max(len, Math.floor(n * 0.4)); for (let i = 0; i < k && left >= len; i++) { let bi = -1, bv = -1; for (let a = 1; a + len <= n; a++) { let v = 0, ok = 1; for (let b = a - 1; b <= a + len; b++) if (hot[b]) ok = 0; if (!ok) continue; for (let b = a; b < a + len; b++) v += E[b]; if (v > bv) { bv = v; bi = a; } } if (bi < 0) break; for (let b = bi; b < bi + len; b++) hot[b] = true; left -= len; } return hot;
}
export function choreograph(c, { d = 'h', power: P0 = 0.5, trick = 0, seed = 1, lanes: LN = LANES, ease = null, calm = null }) {
  // ease(列)=その列で激しさをどれだけ引くか calm(列a,列b)=その間は動かしてはいけない(反転の切り替わり)。どちらもMASTER用
  lanes(LN); const Z = d === 'm', G2 = Z || (c.gen || 1) >= 2, ALL = Z ? { ...MOVES, ...MOVES2, ...MOVES3 } : G2 ? { ...MOVES, ...MOVES2 } : MOVES, X = d === 'x' || Z, music = c.music, timing = c.timing, sub = timing.sub, bpb = timing.bpb, bar = sub * bpb, rows = c.rows, rps = timing.rowsPerSec(0), grid = c.env, sections = c.sections, half = Math.max(1, sub >> 1);
  const g = { floor: emptyGrid(rows, N), obj: emptyGrid(rows, N), events: c.events?.length ? c.events : [], sections, music, timing, rows };
  // 激しさ。局所難の曲(c.local)では、山場の数小節だけ一気に上げ、ほかは控えめにする
  const unit = X ? 1 : half; let power, V, gapS, revS, dens, gapR; const setP = p => { power = p; V = X ? 8.2 + power * 4.2 : 6 + power * 2.6; gapS = X ? Math.max(0.1, 0.17 - power * 0.05) : Math.max(0.18, 0.27 - power * 0.07); revS = X ? 0.2 - power * 0.06 : 0.33 - power * 0.09; dens = X ? 2.7 + power * 3 : 1.9 + power * 1.3; if (Z) { V = Math.min(14, 10.5 + power * 2.9); gapS = Math.max(0.08, 0.14 - power * 0.04); revS = Math.max(0.08, 0.16 - power * 0.05); dens = 3.4 + power * 3.6; } gapR = Math.max(unit, Math.round(gapS * rps)); };
  const LC = G2 ? c.local : null, hot = LC ? peaks(c, LC) : null, at = LC ? r => { const b = Math.floor(r / bar); return hot[b] ? Math.min(1.7, P0 + LC.up) : Math.max(-0.55, P0 - LC.down * (hot[b + 1] ? 1.15 : 1)); } : ease ? r => P0 - ease(r) : () => P0, tune = r => { const p = at(r); if (p !== power) setP(p); }; setP(P0); const Vmax = LC ? (setP(P0 + LC.up), V) : V; setP(P0);
  const f = (r, l, ch = '#') => { if (r >= 0 && r < rows && l >= 0 && l < N) g.floor[r][l] = ch; }, o = (r, l, ch) => { if (r >= 0 && r < rows && l >= 0 && l < N) g.obj[r][l] = ch; }, pave = (r, a, b, ch) => { for (let l = Math.min(a, b); l <= Math.max(a, b); l++) f(r, l, ch); }, free = (r, a, b) => { for (let l = Math.min(a, b); l <= Math.max(a, b); l++) if (r >= 0 && r < rows && OBJ[g.obj[r][l]].solid) g.obj[r][l] = '.'; };
  const acc = accents(grid, rows, sub, bpb), P = grid.pitch;
  // --- 1. 音を拾う。区間ごとに、旋律・低音・刻みのうち一番はっきり鳴っているものを主役にする
  const voice = (r0, r1) => { let a = 0, b = 0, h = 0; for (let r = r0; r < r1; r++) { a += grid.mid[r]; b += grid.low[r]; h += grid.high[r]; } return a >= b && a >= h * 0.8 ? [0.25, 0.65, 0.2] : b >= h ? [0.6, 0.35, 0.15] : [0.3, 0.25, 0.55]; };
  const listen = (r0, r1, e) => {
    const w = voice(r0, r1), s = r => w[0] * grid.low[r] + w[1] * grid.mid[r] + w[2] * grid.high[r] + Math.abs(P[r] - (P[r - 1] ?? P[r])) * 0.35 + (r % bar === 0 ? 0.3 : r % sub === 0 ? 0.16 : r % half === 0 ? 0.05 : 0), q = []; for (let r = r0; r < r1; r++) if ((r % unit === 0) && s(r) > (Z ? Math.max(0.04, 0.2 - power * 0.09) : X ? 0.2 : 0.24)) q.push([r, s(r)]);
    q.sort((a, b) => b[1] - a[1] || a[0] - b[0]); const out = [], max = Math.ceil((r1 - r0) / rps * dens * (0.55 + e * 0.65)); for (const n of q) { if (out.length >= max) break; if (out.every(m => Math.abs(m[0] - n[0]) >= gapR)) out.push(n); } return out.sort((a, b) => a[0] - b[0]);
  };
  // --- 2. 振り付け。path[r] = {lo,hi} 通れる幅, air = 空中, notes = 動く瞬間
  const path = Array.from({ length: rows }, () => null), notes = [], jumps = []; let cur = M, last = 0, dirL = 0, revT = -99;
  const reach = (from, to) => Math.max(1, Math.ceil(Math.abs(to - from) / V * rps)), hold = (a, b, l, air) => { for (let r = a; r < b && r < rows; r++) path[r] = { lo: l, hi: l, air }; };
  // t列目までに n レーンへ。間に合わない距離は詰める
  let wild = mulberry(seed); const go = (t, n, info = {}) => {
    n = cl(n); const room = t - last, can = Math.floor((room - 0.2) / rps * V + 1e-6); if (!info.big && !info.air && !info.land && Math.abs(n - cur) < 3 && can >= 3 && wild() < (Z ? Math.min(0.8, 0.42 + power * 0.2) : X ? 0.42 : 0.38)) { n = far(wild, cur); info = { ...info, big: 1 }; } let span = Math.abs(n - cur); const dir = Math.sign(n - cur); if (!span) return false; if (!info.free && dir && dirL && dir !== dirL && (t - revT) / rps < revS) return false;
    if (can < 1 || (info.big && can < Math.min(3, span))) return false; /* 大振りは、振り切れるだけの間が空くまで待つ */ if (span > can) { n = cur + dir * can; span = can; } const w = Math.min(room, reach(cur, n)); if (calm?.(t - w, t)) return false; for (let r = t - w; r < t; r++) path[r] = { lo: Math.min(cur, n), hi: Math.max(cur, n), air: path[r]?.air }; notes.push({ t, from: cur, to: n, w, air: !!info.air, ...info }); if (dir !== dirL) revT = t; dirL = dir; cur = n; last = t; return true;
  };
  const far = (rng, l) => l < M ? (rng() < 0.6 ? E : E - 1) : l > M ? (rng() < 0.6 ? 0 : 1) : rng() < 0.5 ? 0 : E, melody = (r, m) => { let a = 0, b = 0; for (let k = 1; k <= 3; k++) { a += P[Math.max(0, r - k)]; b += P[Math.min(rows - 1, r + k - 1)]; } return Math.abs(b - a) > 0.12 ? Math.sign(b - a) * m : 0; };
  const runs = { // 地上の動き。ns=[列,強さ]の並び
    sweep(ns, rng, m) { let dr = cur < M ? 1 : cur > M ? -1 : m; for (const [t] of ns) { if (cur + dr < 0 || cur + dr > E) dr = -dr; go(t, cur + dr * (X && rng() < 0.4 ? 2 : (t - last) / rps > 0.3 ? 2 : 1)); } },
    flick(ns, rng, m) { const s = [...ns].sort((a, b) => b[1] - a[1]).slice(0, Math.max(1, Math.ceil(ns.length * 0.6))).map(n => n[0]); for (const [t] of ns) s.includes(t) ? go(t, far(rng, cur), { big: 1 }) : (X || rng() < 0.4) && go(t, cur + (cur < M ? -1 : cur > M ? 1 : melody(t, m) || m)); },
    zig(ns, rng, m) { const n = Z ? 3 + Math.floor(rng() * (E - 2)) : X || rng() < 0.4 + power * 0.5 ? 3 : 2; let A = cl(cur), B = cur + n <= E && (m > 0 || cur - n < 0) ? cur + n : cur - n; if (B < 0 || B > E) B = far(rng, cur); let k = 0; for (const [t] of ns) if (go(t, k % 2 ? A : B, { big: n > 2 })) k++; },
    stairs(ns, rng, m) { let dr = m, k = 0; for (const [t] of ns) { if (k && k % 3 === 0) dr = -dr; if (cur + dr < 0 || cur + dr > E) dr = -dr; if (go(t, cur + dr)) k++; } },
    sway(ns, rng, m) { for (const [t] of ns) { const dr = melody(t, m) || (rng() < 0.5 ? 1 : -1); go(t, cur + (cur + dr < 0 || cur + dr > E ? -dr : dr)); } },
    // 16分で一気に端まで駆け、拍の頭で反対へ振る
    stream(ns, rng, m) { let dr = cur < M ? 1 : cur > M ? -1 : m; for (const [t, s] of ns) { if (cur + dr < 0 || cur + dr > E) { dr = -dr; go(t, cur + dr * 3, { big: 1 }) || go(t, cur + dr); continue; } go(t, cur + dr); } },
    trill(ns, rng, m) { const B = cl(cur + (cur + m < 0 || cur + m > E ? -m : m)), A = cur; let k = 0; ns.forEach(([t], i) => { if (i === ns.length - 1) go(t, far(rng, cur), { big: 1 }); else if (go(t, k % 2 ? A : B)) k++; }); },
    // 真ん中へ戻りながら左右へ振る
    anchor(ns, rng, m) { let k = 0, sd = m; for (const [t] of ns) { if (cur !== M) { go(t, M); continue; } if (go(t, M + sd * (k % 3 === 2 && !X ? 1 : M))) { sd = rng() < 0.75 ? -sd : sd; k++; } } },
    // 3手の形を、そのまま繰り返して聞かせる
    echo(ns, rng, m) { const A = [far(rng, cur)]; A.push(cl(A[0] + (A[0] < M ? 1 : -1) * (1 + Math.floor(rng() * 2)))); A.push(rng() < 0.5 ? cl(E - A[1]) : cur); let k = 0; for (const [t] of ns) if (go(t, A[k % 3])) k++; },
    // 3・3・2 の弾みで大きく振る
    tresillo(ns, rng, m) { const r0 = Math.floor(ns[0]?.[0] / bar) * bar, u = Math.max(1, sub >> 2), S = [0, 3, 6, 8, 11, 14].map(q => r0 + q * u * (bar >= 12 ? 1 : 0.5)); let sd = cur < M ? 1 : cur > M ? -1 : m; for (const t of S) if (t > last && t < r0 + bar) if (go(t, cur + sd * 2 < 0 || cur + sd * 2 > E ? cur + sd : cur + sd * 2)) sd = -sd; },
    // 振れ幅が1・2・3・4と広がる
    widen(ns, rng, m) { let k = 1, sd = cur < M ? 1 : cur > M ? -1 : m; for (const [t] of ns) { const n = cur + sd * k; if (go(t, n < 0 ? 0 : n > E ? E : n, k > 2 ? { big: 1 } : {})) { sd = -sd; k = k % E + 1; } } },
    // 壁から壁へ跳ね返る
    ricochet(ns, rng, m) { let k = 0; for (const [t] of ns) { if (go(t, k % 4 === 3 ? M : cur < M ? E : cur > M ? 0 : m > 0 ? E : 0, k % 4 === 3 ? {} : { big: 1 })) k++; } },
    // 3つ刻んで1つ溜める
    gallop(ns, rng, m) { let k = 0, dr = m; for (const [t] of ns) { if (k % 4 === 3) { k++; dr = -dr; continue; } if (cur + dr < 0 || cur + dr > E) dr = -dr; if (go(t, cur + dr)) k++; } },
    // 2歩進んで、大きく戻る
    tumble(ns, rng, m) { let k = 0, dr = m; for (const [t] of ns) { if (cur + dr < 0 || cur + dr > E) dr = -dr; if (k % 3 === 2 ? go(t, cur - dr * 3 < 0 ? 0 : cur - dr * 3 > E ? E : cur - dr * 3, { big: 1 }) : go(t, cur + dr)) k++; } },
    // 中央から左右へ、だんだん外へ広がり、端まで来たら閉じる
    spiral(ns, rng, m) { let k = 1, g = 1, sd = m; for (const [t] of ns) if (go(t, M + sd * k, k > 1 ? { big: 1 } : {})) { if (sd !== m) { k += g; if (k >= M) { k = M; g = -1; } if (k < 1) { k = 1; g = 1; } } sd = -sd; } },
    // 小さく逃げると見せて、反対へ大きく振る
    feint(ns, rng, m) { let k = 0, s = m; for (const [t] of ns) { if (k % 2 === 0) { s = cur < M ? -1 : cur > M ? 1 : m; if (cur + s < 0 || cur + s > E) s = -s; if (go(t, cur + s)) k++; } else if (go(t, cur - s * (3 + Math.floor(rng() * 3)), { big: 1 })) k++; } },
    // 2マスずつ駆け下り、一気に戻る
    cascade(ns, rng, m) { let dr = cur < M ? 1 : cur > M ? -1 : m; for (const [t] of ns) { if (cur + dr < 0 || cur + dr > E) { if (go(t, dr > 0 ? 0 : E, { big: 1 })) continue; dr = -dr; } go(t, cur + dr * 2); } },
    // 端から端へ
    cannon(ns, rng, m) { for (const [t] of ns) go(t, cur < M ? E : cur > M ? 0 : m > 0 ? E : 0, { big: 1 }); },
    // 短い刻み→3〜4マスの大振り、を繰り返す
    burst(ns, rng, m) { let k = 0; for (const [t, s] of ns) { const room = (t - last) / rps; if (room * V >= 3.2 && (s > 0.42 || k >= 2)) { if (go(t, far(rng, cur), { big: 1 })) k = 0; } else if (go(t, cur + (melody(t, m) || (k % 2 ? -m : m)))) k++; } },
  };
  const leap = (J, ch, ns, rng, m, dodge) => { // 踏切J。滑空中の音に浮き壁を置き、着地も別のレーンへ
    const len = FLOOR[ch].jump * sub, t = J + len; if (t >= rows - 4 || calm?.(J, t)) return false; hold(last, J + 1, cur); jumps.push({ J, t, ch, l: cur }); last = J; dirL = 0; for (let r = J + 1; r <= t; r++) path[r] = { lo: cur, hi: cur, air: r < t };
    const min = Math.max(1, Math.round(rps * (X ? 0.15 : 0.26))); let q = ns.filter(n => n[0] >= J + Math.max(2, min) && n[0] <= t - Math.max(2, min)); if (dodge && !q.length) q = [[J + (len >> 1), 1]]; if (Z && dodge) { const gap = Math.max(1, Math.round(rps * (0.27 - Math.max(0, Math.min(1.5, power)) * 0.05))); q = q.filter((n, i, a) => !i || n[0] - a[i - 1][0] >= Math.max(1, Math.round(rps * 0.14))); for (let r = J + half * 2; r <= t - Math.max(2, min); r += half) if (r >= J + Math.max(2, min) && q.every(n => Math.abs(n[0] - r) >= gap)) q.push([r, 0.3]); q.sort((a, b) => a[0] - b[0]); } /* MASTERの空中は、音のない所も半拍ごとに避けさせる */ if (!dodge) q = [];
    for (const [r] of q) { const a = cur, big = Math.floor((r - last) / rps * V), k = Math.max(1, Math.min(big, X ? 3 : 2)), dr = cur < M ? 1 : cur > M ? -1 : m; if (!go(r, cur + dr * k, { air: true, free: 1 })) go(r, cur - dr, { air: true, free: 1 }); if (cur === a) continue; for (let u = r; u <= t; u++) path[u] = { lo: cur, hi: cur, air: u < t }; }
    const room = (t - last) / rps * V, to = room >= 3 ? far(rng, cur) : cur + (cur < M ? 1 : cur > M ? -1 : -m) * Math.max(1, Math.min(2, Math.floor(room))); go(t, to, { land: true, free: 1 }); hold(t, t + 1, cur); last = t; dirL = 0; return t;
  };
  const wt = (e, ban) => { const w = {}; for (const k in ALL) { const m = ALL[k]; w[k] = (Z ? 1 + ((RUSH[k] ?? 0.5) - 1) * clamp(0.35 + power * 0.55, 0.35, 1) : 1) * Math.max(0, m[X ? 1 : 0] * (1 + m[2] * (e - 0.5) * 2)) * (0.35 + (k === 'thread' || k === 'hopdodge' || k === 'burst' ? trick * 0.6 : 0) + 0.65) * (ban[k] ? Math.pow(Z && SKY.has(k) ? 0.85 : 0.45, ban[k]) : 1); } return w; }, draw = (w, rng) => { let t = 0; for (const k in w) t += w[k]; let u = rng() * t; for (const k in w) if ((u -= w[k]) <= 0) return k; return 'flick'; };
  const mem = {}, used = {}, styleAt = []; hold(0, bar >> 1, M); last = Math.max(1, bar >> 1);
  sections.forEach((s, si) => {
    const r0 = s.bar * bar, r1 = Math.min(rows, si === sections.length - 1 ? rows : (s.bar + s.len) * bar), old = mem[s.label], list = [], lead = sections[si + 1]?.energy ?? 0; let prev = '';
    for (let b = 0, r = r0; r < r1; b++, r += bar) {
      tune(r); const e = Math.min(r1, r + bar), fr = old?.[b], sd = fr ? fr.s : hash(s.label + d, seed * 977 + b * 31 + si), rng = mulberry(sd), m = (fr ? -1 : 1) * (sd & 1 ? 1 : -1); let kind = fr?.k; if (!kind) { const w = wt(s.energy, used); if (b % 4 === 1 && prev) w[prev] = (w[prev] || 0) * 4; else delete w[prev]; kind = draw(w, rng); } else rng(); wild = mulberry(sd ^ 0x5bd1); used[kind] = (used[kind] || 0) + 1; if (b % 4 === 3) for (const k in used) used[k] *= 0.7; prev = kind; list.push({ s: sd, k: kind });
      if (b % 2 === 0) { const z = mulberry(hash(s.label, seed + b * 7)); styleAt.push([r, z(), z(), z()]); }
      if (last >= e) continue; const a = Math.max(r, last + 1), ns = listen(a, e, s.energy), J0 = Math.ceil(Math.max(a, last + 2) / sub) * sub;
      const ends = b === s.len - 1 && lead > s.energy + 0.15 && bar >= 4 * sub; // 盛り上がる手前は滑空で渡す
      if (ends || kind === 'glide') { const J = ends ? e - 4 * sub : J0; if (J >= J0 && J + 4 * sub <= rows - bar) { for (const n of ns) if (n[0] < J - gapR) go(n[0], cur + (melody(n[0], m) || (cur < M ? 1 : -1))); if (leap(J, 'K', listen(J, J + 4 * sub, Math.max(0.6, s.energy)), rng, m, X || power > 0.3)) continue; } }
      if (kind === 'leap' || kind === 'thread') { let J = J0; while (J + 2 * sub <= Math.min(rows - bar, e + (kind === 'thread' ? sub : 0))) { const t = leap(J, 'J', listen(J, J + 2 * sub, 0.9), rng, m, Z || kind === 'thread' || (X && rng() < 0.5)); if (!t) { if (Z) { J += sub; continue; } break; } J = t + (Z || (X && power > 0.4 && kind === 'thread') ? sub : 2 * sub); const mid = ns.filter(n => n[0] > t + gapR - 1 && n[0] < J - 1); for (const n of mid) go(n[0], cur < M ? cur + 2 : cur > M ? cur - 2 : cur + m); } continue; }
      if (kind === 'hops' || kind === 'hopdodge') { let J = J0; while (J + sub < Math.min(e, rows - bar)) { const len = sub / rps, dodge = kind === 'hopdodge' && len > 0.34; const t = leap(J, 'j', dodge ? [[J + half, 1]] : [], rng, J / sub & 1 ? m : -m, dodge); if (!t) { if (Z) { J += sub; continue; } break; } J = t; if (rng() < 0.25) J += sub; } continue; }
      (runs[kind] || runs.flick)(ns, rng, m);
    }
    if (!old) mem[s.label] = list; });
  { let p = { lo: M, hi: M }, i = 0; const at = notes.slice().sort((a, b) => a.t - b.t); let l = M; for (let r = 0; r < rows; r++) { while (at[i] && at[i].t <= r) l = at[i++].to; if (!path[r]) path[r] = { lo: l, hi: l }; void p; } }
  // --- 3. 道を敷く。2小節ごとに景色を変える: void=何もない所に細い道 / gate=広い床に関所 / side=片側だけ壁 / crumble・rise・drift=床そのものが仕掛け
  const kit = [...(GIM[c.world] || 'RDP')], sec = r => { let i = 0; while (sections[i + 1] && sections[i + 1].bar * bar <= r) i++; return sections[i]; };
  const look = r => { let q = styleAt[0]; for (const s of styleAt) if (s[0] <= r) q = s; const [, a, b, z] = q, e = sec(r).energy, w = X ? { void: 1.5, gate: 1, side: 0.7, crumble: 0.4, rise: 0.15 + trick * 0.8, drift: 0.1 + trick * 0.5 } : { void: 1.1, gate: 1.3, side: 0.7, crumble: 0.45, rise: 0.15, drift: 0.2 }; let t = 0; for (const k in w) t += w[k]; let u = a * t, st = 'void'; for (const k in w) if ((u -= w[k]) <= 0) { st = k; break; } return { st, ty: kit[Math.floor(b * kit.length)], wide: z > (X ? 0.35 + power * 0.65 : 0.25 + power * 0.5) - (e < 0.35 ? 0.3 : 0) ? 1 : 0 }; };
  const looks = new Map(), lk = r => { const k = Math.floor(r / (bar * 2)); if (!looks.has(k)) looks.set(k, look(r)); return looks.get(k); };
  for (let r = 0; r < rows; r++) {
    tune(r); const p = path[r]; if (p.air) continue; const L = lk(r), sd = p.lo < M ? 1 : p.hi > M ? -1 : (Math.floor(r / bar) & 1 ? 1 : -1), a = L.wide && sd < 0 ? cl(p.lo - 1) : p.lo, b = L.wide && sd > 0 ? cl(p.hi + 1) : p.hi, ch = L.st === 'crumble' ? 'c' : L.st === 'rise' ? 'r' : L.st === 'drift' ? 'm' : '#';
    if (r < bar >> 1) { pave(r, 1, E - 1); continue; } if (L.st === 'gate') pave(r, 0, E); else { pave(r, a, b, ch); if (L.st === 'side') { const q = sd > 0 ? p.lo - 1 : p.hi + 1; if (q >= 0 && q < N) { f(r, q); if (r % half === 0) o(r, q, 'P'); } } }
  }
  const ghosts = [], late = [];
  // 関所と、行き過ぎ・戻り遅れを止める物
  const T = mulberry(seed * 7919 + (X ? 5 : 3)); notes.sort((a, b) => a.t - b.t);
  notes.forEach((n, i) => { tune(n.t);
    const { t, from, to, air } = n, dir = Math.sign(to - from), L = lk(t), nx = notes[i + 1], soon = nx ? (nx.t - nx.w) - t : 99; if (t >= rows - 2) return;
    if (air) { const soft = !X && power < 0.6 ? to + (to < M ? 1 : -1) : -1; for (let l = 0; l < N; l++) if (l !== to && l !== soft) o(t, l, 'A'); return; }
    if (n.land) return;
    if (L.st === 'gate') { const ease = !X && power < 0.55 ? to + dir : -1; for (let l = 0; l < N; l++) if (l !== to && l !== ease) o(t, l, L.ty); }
    else {
      const over = to + dir; if (over >= 0 && over < N && (n.big ? T() < 0.35 + trick * 0.5 : T() < trick * (Z ? 0.35 + power * 0.3 : 0.35))) { f(t, over); o(t, over, X && T() < 0.4 + trick * 0.4 ? L.ty : 'P'); if (t > 0) f(t - 1, over); } // 振りすぎると当たる
      if (T() < (X ? 0.1 + trick * 0.75 : 0.12) && soon > 1) { const len = Math.min(soon, 1 + Math.round(rps * (0.12 + T() * 0.2))); for (let k = 0; k < len; k++) f(t + k, from); if (T() < trick * 0.6) o(t + len - 1, from, 'R'); } // まっすぐ続くように見えて、すぐ途切れる
      const fake = from - dir * Math.min(2, Math.abs(to - from)); if (X && n.big && fake >= 0 && fake < N && T() < trick * 0.7) { const s = Math.max(0, t - n.w); for (let r = s; r < t; r++) if (!path[r].air) pave(r, from, fake); for (let k = 0; k < Math.min(3, Math.max(1, soon)); k++) f(t + k, fake); } // 反対側にも同じ形の偽の道
    }
  });
  // 譜面を知らないと抜けられない分かれ道。本物の道は直前まで沈んでいて、まっすぐ(または反対側)に続く偽の道だけが見えている。同じ名前の区間では同じ所に出る
  const know = clamp((trick - 0.4) / 0.42, 0, 1); /* レベル23あたりから少しずつ、27以上で全面的に */
  let dressed = null; if (G2) { const D = mulberry(seed * 613 + 11), memo = {}; // 同じ区間の同じ所には、同じ型(左右は反転)が帰ってくる
    g.keep = new Set(); dressed = dress(g, { path, notes, jumps, rows, rps, sub, bar, half, kit, rng: D, hard: Z, know, knowAt: r => LC && !hot[Math.floor(r / bar)] ? know * 0.3 : know, skillAt: r => { tune(r); return clamp(X ? 0.42 + power * 0.42 : 0.36 + power * 0.4, LC ? 0.06 : 0.15, 0.95); }, wideAt: r => { tune(r); return X ? 0.35 + power * 0.6 : power * 0.45; }, rngAt: n => { const s = sec(n.t), k = s.label + ':' + (n.t - s.bar * bar); return mulberry(memo[k] ??= hash(k, seed * 31 + 5)); } }); }
  else if (know > 0) {
    let lastQ = -99; const F = mulberry(seed * 131 + 7), gapB = Math.round(rps * (4.6 - know * 3)); notes.forEach((n, i) => {
      const { t, from, to, w } = n, span = Math.abs(to - from), dir = Math.sign(to - from), nx = notes[i + 1], end = Math.min(rows - 3, nx ? nx.t - nx.w : rows, t + Math.round(rps * 0.45)), s = t - w; if (n.air || span < 2 || s < bar * 2 || t - lastQ < gapB || end - t < 1 || F() > know * 0.92) return;
      for (let r = s; r < end; r++) if (path[r].air || g.floor[r].some(q => FLOOR[q].jump)) return; lastQ = t; const flip = know > 0.5 && F() < know * 0.55, back = cl(from - dir * span);
      for (let r = s; r < end; r++) for (let l = 0; l < N; l++) {
        const p = path[r], real = l >= p.lo && l <= p.hi, stand = r < t && l === from, fake = l === from || (flip && back !== from && (r < t ? l >= Math.min(from, back) && l <= Math.max(from, back) : l === back)); if (stand) { f(r, l); continue; }
        if (real) g.floor[r][l] = 'n'; else { g.floor[r][l] = fake ? 'v' : '.'; if (OBJ[g.obj[r][l]].solid || g.obj[r][l] === '*') g.obj[r][l] = '.'; }
      }
    });
    // 着地: 真下に見える床は幻で、本物は離れた所に遅れて現れる
    for (const { J, t } of jumps) { const q = path[t], l0 = path[J].lo; if (t < bar * 2 || Math.abs(q.lo - l0) < 1 || jumps.some(j => j.J === t) || F() > know * 0.62) continue; for (let r = t; r < Math.min(rows - 3, t + Math.round(rps * 0.3)); r++) { if (path[r].air || (l0 >= path[r].lo && l0 <= path[r].hi)) break; ghosts.push([r, l0]); if (r === t) late.push([r, q.lo]); } }
  }
  // 跳躍: 踏切と着地
  for (const { J, t, ch } of jumps) { tune(J); const p = path[J]; for (let r = J + 1; r < t; r++) for (let l = 0; l < N; l++) { g.floor[r][l] = '.'; if (g.obj[r][l] !== 'A' && !(G2 && g.obj[r][l] === 'L')) g.obj[r][l] = '.'; } for (let l = 0; l < N; l++) { g.floor[J][l] = l >= p.lo && l <= p.hi ? ch : '.'; g.obj[J][l] = '.'; } if (!X && power < 0.7) f(J, cl(p.lo + (p.lo < M ? 1 : -1)), ch); const q = path[t]; if (!g.keep?.has(t)) for (let l = 0; l < N; l++) if (l < q.lo || l > q.hi) { g.floor[t][l] = '.'; g.obj[t][l] = '.'; } if (!X || power < 0.35) f(t, cl(q.lo + (q.lo < M ? 1 : -1))); }
  for (const { t } of jumps) { const again = jumps.find(j => j.J === t); if (again) for (let l = 0; l < N; l++) if (g.floor[t][l] !== '.' && !FLOOR[g.floor[t][l]].jump) g.floor[t][l] = again.ch; }
  for (const [r, l] of ghosts) if (g.floor[r][l] === '.' || g.floor[r][l] === '#') { g.floor[r][l] = 'v'; g.obj[r][l] = '.'; } for (const [r, l] of late) if (!FLOOR[g.floor[r][l]].jump) g.floor[r][l] = 'n';
  for (let r = 0; r < rows; r++) if (!path[r].air) free(r, path[r].lo, path[r].hi);
  for (const n of notes) if (g.obj[n.t]?.[n.to] === '.') g.obj[n.t][n.to] = '*';
  // --- 4. 通れるかを確かめ、詰まった所だけ緩める
  delete g.keep; const out = { ...c, ...g, diff: d, speed: Z ? 14 : Math.min(9.2, Vmax * 1.35) }; delete out.plan; delete out.level; delete out.dl; delete out.floatLv; mend(out, path); out.gridX = undefined;
  finishGems(out, { rps, grid, sub }); checkpoints(out, sections, bar); accentTiles(out, grid); stage(out, sections, bar); out.moves = notes.map(n => [n.t, n.from, n.to, n.air ? 1 : 0]); out.used = Object.keys(used); if (dressed) out.dressed = dressed; return out;
}
export function mend(c, path) {
  lanes(c.floor[0].length); for (let it = 0; it < 16; it++) {
    const s = solve(c, { speed: c.speed }); c.route = s.route; c.routeY = s.routeY; c.issues = s.issues; if (!s.issues.length) return true;
    for (const i of s.issues) for (let r = Math.max(0, i - 1 - (it >> 1)); r <= Math.min(c.rows - 1, i + 1 + (it >> 1)); r++) { const p = path[r], a = cl(p.lo - (it > 3 ? 1 : 0) - (it > 8 ? 2 : 0)), b = cl(p.hi + (it > 3 ? 1 : 0) + (it > 8 ? 2 : 0)); for (let l = a; l <= b; l++) { if (OBJ[c.obj[r][l]].solid) c.obj[r][l] = '.'; if ((c.floor[r][l] === '.' || c.floor[r][l] === 'v') && !p.air) c.floor[r][l] = '#'; } }
  } return false;
}
