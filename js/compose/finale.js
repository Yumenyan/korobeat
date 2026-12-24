// サビの見せ場。前半(C)で主題を言い切り、後半(D)と最後のサビ(E)では同じ主題が違う景色で戻る。その前後の「抜き」と「爆発」をここで付ける
//  peak = { tr:後半の転調, trE:最後の転調, br:[伴奏が消える小節], hit:爆発する小節 }  (小節は後半の中で0から数える)
import { mod, pcs } from './theory.js';
const SOFT = new Set(['ballad', 'lofi', 'bossa', 'waltz', 'wa', 'sand']);
export const isPeak = q => q.part === 'D' || q.part === 'E';
export function gatesOf(S, F, spec) {
  const N = F.N, f = spec.feel || 1, { br = [], hit = 6 } = spec.peak || {}, o = [], t = (b, x = 0) => S.t(b, x), wide = N === 12 ? [6, 5] : [8, 6];
  F.secs.forEach(q => { if (q.nm !== 'C' || !q.at || !spec.parts.D) return; o.push([t(q.at, -wide[isPeak(q) ? 1 : 0] * f), t(q.at), 0.03]); if (isPeak(q)) for (const b of br) if (b < hit) o.push([t(q.at + b * f, 0.5), t(q.at + (b + 1) * f), 0.05]); }); return o;
}
export function finale(S, F, spec) {
  if (!spec.parts.D) return; const N = F.N, f = spec.feel || 1, { hit = 6 } = spec.peak || {}, soft = SOFT.has(spec.style), k0 = soft ? 0.6 : 1, t = (b, x = 0) => S.t(b, x), big = [];
  F.secs.forEach(q => { if (q.nm !== 'C') return; big.push([q.at, isPeak(q) ? 0.28 : 0.2]); if (isPeak(q)) { big.push([q.at + hit * f, 0.28]); if (q.part === 'E') for (const [b, g] of spec.peak?.tail || [[7, 0.26], [9, 0.32]]) if (b * f < q.n) big.push([q.at + b * f, g]); } });
  for (const [b, k] of big) { S.crash(t(b), k * k0); S.tom(t(b), { f: 40, g: (k > 0.25 ? 0.95 : 0.7) * k0, dec: 0.9 }); if (k > 0.25) S.noise(t(b - 1), t(1), { g: 0.2 * k0 }); }
  for (const q of F.secs) if (isPeak(q)) {
    if (!soft) S.steps(q.at + hit * f - 1, N === 12 ? '......x.XXXX' : '........x.x.XXXX', (x, v, i) => S.snare(x, { g: 0.12 + i * 0.012, dec: 0.08 }));
    // 対旋律: 和音の音だけを、いちばん近い動きでつなぐ長い線。高い声と、1オクターブ下の厚い弦
    let pv = q.K.tonic + 16; while (pv > 84) pv -= 12; while (pv < 70) pv += 12; const line = q.sg.map(z => { const cs = []; for (let m = pv - 5; m <= pv + 5; m++) if (m >= 70 && m <= 84 && pcs(z.c).includes(mod(m, 12))) cs.push(m); const w = a => Math.abs(a - pv) + (a === pv ? 1.5 : 0), n = cs.sort((a, b) => w(a) - w(b))[0] ?? pv; pv = n; return { st: z.st, L: z.L - 1, m: n }; });
    S.sing(q.at, line, { tone: 'vox', g: 0.17 * (soft ? 0.7 : 1), rev: 0.7, dly: 0.1, a: 0.06, pan: -0.4 }); S.sing(q.at, line.map(e => ({ ...e, m: e.m - 12 })), { tone: 'saw', cut: 1500, g: 0.11 * (soft ? 0.7 : 1), rev: 0.6, a: 0.08, pan: 0.4 });
  }
}
// 区間ごとの音量(サビ前半を基準)。静かな所から最後のサビまで、階段を上るように大きくする
export function levelsOf(S, F, spec, SR) {
  const f = spec.feel || 1, { hit = 6 } = spec.peak || {}, D = !!spec.parts.D, t = b => S.t(b), end = S.len / SR;
  return F.secs.flatMap((q, i) => { const a = t(q.at), z = i === F.secs.length - 1 ? end : t(q.at + q.n); if (!D) return [[a, z, { I: -7, V: -3, P: -2, B: -3, C: q.e > 3 ? 0.6 : 0, Q: -6, O: 0 }[q.nm] ?? 0, q.nm === 'C']]; if (isPeak(q)) { const up = q.part === 'E' ? 0.5 : 0, h = t(q.at + hit * f); return [[a, h, 1.2 + up], [h, z, 2.2 + up]]; } return [[a, z, { I: -7, V: -4, P: -3.2, C: -0.8, Q: -7 }[q.nm] ?? -4, q.nm === 'C']]; });
}
