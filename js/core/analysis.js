// 楽曲解析: 帯域別アタック検出 / テンポ・拍頭推定 / 調 / 構成(セクション)分割。純粋な数値処理のみ。
export const SR = 22050, N = 1024, HOP = 256, FPS = SR / HOP;
const LAT = -0.0015; // 窓関数によるアタック検出の遅れ補正(秒)。合成クリックで校正済み

function fftPlan(n) {
  const cos = new Float32Array(n / 2), sin = new Float32Array(n / 2), rev = new Uint16Array(n), bits = Math.log2(n);
  for (let i = 0; i < n / 2; i++) { cos[i] = Math.cos(2 * Math.PI * i / n); sin[i] = -Math.sin(2 * Math.PI * i / n); }
  for (let i = 0; i < n; i++) { let r = 0; for (let b = 0; b < bits; b++) r |= (i >> b & 1) << (bits - 1 - b); rev[i] = r; }
  return (re, im) => {
    for (let i = 0; i < n; i++) { const j = rev[i]; if (j > i) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
    for (let sz = 2; sz <= n; sz <<= 1) {
      const h = sz >> 1, st = n / sz;
      for (let i = 0; i < n; i += sz) for (let k = 0, q = 0; k < h; k++, q += st) {
        const a = i + k, b = a + h, tr = re[b] * cos[q] - im[b] * sin[q], ti = re[b] * sin[q] + im[b] * cos[q];
        re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
      }
    }
  };
}

export function analyze(x, progress = () => {}) {
  const fft = fftPlan(N), win = Float32Array.from({ length: N }, (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / N));
  const F = Math.max(1, Math.floor((x.length - N) / HOP) + 1), H = N / 2;
  const binHz = SR / N;
  // 40帯域(対数)
  const NB = 40, bandOf = new Int16Array(H), bandN = new Float32Array(NB);
  for (let k = 1; k < H; k++) { const f = k * binHz, b = Math.max(0, Math.min(NB - 1, Math.floor(Math.log2(f / 30) / Math.log2(10500 / 30) * NB))); bandOf[k] = b; bandN[b]++; }
  const bHz = b => 30 * Math.pow(10500 / 30, (b + 0.5) / NB);
  const low = new Float32Array(F), mid = new Float32Array(F), high = new Float32Array(F), all = new Float32Array(F), rms = new Float32Array(F), pitch = new Float32Array(F);
  const chroma = new Float32Array(F * 12), bands = new Float32Array(F * 8);
  const re = new Float32Array(N), im = new Float32Array(N);
  let prev = new Float32Array(NB), prev2 = new Float32Array(NB), cur = new Float32Array(NB);
  const pcOf = new Int8Array(H); for (let k = 1; k < H; k++) pcOf[k] = ((Math.round(12 * Math.log2(k * binHz / 440)) + 69) % 12 + 12) % 12;
  for (let f = 0; f < F; f++) {
    const o = f * HOP; let e = 0;
    for (let i = 0; i < N; i++) { const v = x[o + i] || 0; re[i] = v * win[i]; im[i] = 0; e += v * v; }
    rms[f] = Math.sqrt(e / N);
    fft(re, im); cur.fill(0);
    let ps = 0, pw = 0;
    for (let k = 1; k < H; k++) {
      const m = Math.sqrt(re[k] * re[k] + im[k] * im[k]), hz = k * binHz; cur[bandOf[k]] += m;
      if (hz > 180 && hz < 2000) { chroma[f * 12 + pcOf[k]] += m * m; const w = m * m * m; ps += w * Math.log2(hz); pw += w; }
    }
    pitch[f] = pw > 1e-6 ? ps / pw : 0;
    for (let b = 0; b < NB; b++) {
      const v = Math.log1p(8 * cur[b] / (bandN[b] || 1)); cur[b] = v;
      bands[f * 8 + (b / 5 | 0)] += v / 5;
      const d = Math.max(0, v - Math.max(prev[b], prev2[b])), hz = bHz(b);
      if (hz < 160) low[f] += d; else if (hz < 2400) mid[f] += d; else high[f] += d;
    }
    all[f] = low[f] * 1.5 + mid[f] * 0.6 + high[f] * 0.5;
    [prev2, prev, cur] = [prev, cur, prev2];
    if (f % 1500 === 0) progress(f / F * 0.8);
  }
  const res = { duration: x.length / SR, frames: F, low, mid, high, all, rms, pitch, chroma, bands };
  Object.assign(res, detectTempo(res)); progress(0.95);
  Object.assign(res, detectKey(chroma, F)); progress(1);
  return res;
}
const frameTime = f => (f * HOP + N / 2) / SR - LAT;
const timeFrame = t => ((t + LAT) * SR - N / 2) / HOP;
const at = (a, f) => { const i = Math.floor(f); if (i < 0 || i + 1 >= a.length) return 0; const q = f - i; return a[i] * (1 - q) + a[i + 1] * q; };

function novelty(all) { // 局所平均を引いて正規化
  const F = all.length, o = new Float32Array(F), W = 43; let s = 0;
  for (let i = 0; i < Math.min(W, F); i++) s += all[i];
  for (let f = 0; f < F; f++) { if (f + W < F) s += all[f + W]; if (f - W - 1 >= 0) s -= all[f - W - 1]; const m = s / (2 * W + 1); o[f] = Math.max(0, all[f] - m * 1.1) / (m + 0.15); }
  for (let f = 0; f < F; f++) o[f] = Math.min(o[f], 4);
  return o;
}
function phaseScan(nov, bpm, from = 0, to = nov.length) {
  const p = 60 / bpm * FPS, K = Math.max(24, Math.round(p)); let best = -1, bo = 0;
  for (let k = 0; k < K; k++) {
    const ph = from + k * p / K; let s = 0, n = 0;
    for (let f = ph; f < to; f += p) { s += at(nov, f); n++; }
    s /= n || 1; if (s > best) { best = s; bo = ph; }
  }
  return [best, bo];
}
// 音の立ち上がりを1つずつ拾う: [[秒, 強さ]]
export function onsets(res) {
  const n = res.nov || novelty(res.all), o = []; for (let f = 2; f < n.length - 2; f++) { const v = n[f]; if (v > 0.25 && v >= n[f - 1] && v > n[f + 1] && v >= n[f - 2] && v >= n[f + 2]) { const a = n[f - 1], b = n[f + 1]; o.push([frameTime(f + (a - b) / (2 * (a - 2 * v + b) || 1)), Math.min(v, 2)]); } } return o;
}
// 周期Tの格子に、立ち上がりがどれだけ揃うか(0〜1)と、そのずれ
export function align(o, T) { let c = 0, s = 0, w = 0; for (const [t, v] of o) { const a = 2 * Math.PI * t / T; c += v * Math.cos(a); s += v * Math.sin(a); w += v; } return [Math.hypot(c, s) / (w || 1), Math.atan2(s, c) / 2 / Math.PI * T]; }
// 16分・8分・4分の格子への揃い具合からテンポを決める。倍・半分・3:2 の取り違えが起きにくい。[{bpm,score}]を良い順に返す
export function gridTempo(o, lo = 70, hi = 215) {
  if (o.length < 8) return []; const d = o[o.length - 1][0] - o[0][0], W = 25, parts = []; for (let t = o[0][0]; t < o[0][0] + d; t += W) { const q = o.filter(z => z[0] >= t && z[0] < t + W); if (q.length > 5) parts.push(q); } if (!parts.length) parts.push(o);
  const val = (sets, b) => { const T = 60 / b; let s = 0, n = 0; for (const q of sets) { s += (align(q, T / 4)[0] + align(q, T / 2)[0] * 0.7 + align(q, T)[0] * 0.5) * q.length; n += q.length; } return s / n * Math.exp(-0.5 * (Math.log2(b / 140) / 0.7) ** 2); };
  const step = Math.min(1, 20 / Math.min(W, d)) * 0.0006, c = []; for (let b = lo; b <= hi; b *= 1 + step) c.push([b, val(parts, b)]); c.sort((a, b) => b[1] - a[1]); const top = []; for (const q of c) if (top.every(z => Math.abs(z[0] / q[0] - 1) > 0.02)) { top.push(q); if (top.length > 5) break; }
  return top.map(([b0]) => { const all = [o]; let best = [b0, -1]; for (let r = 0.004, k = 0; k < 3; k++, r /= 8) { const m = best[0]; for (let i = -16; i <= 16; i++) { const b = m * (1 + r * i / 16), v = val(all, b); if (v > best[1]) best = [b, v]; } } return { bpm: best[0], score: best[1] }; }).sort((a, b) => b.score - a.score);
}
// きりのよい値に近ければ寄せる
export const snapBpm = (b, dur) => { const r = Math.round(b * 2) / 2; return Math.abs(r - b) < Math.max(0.06, 1.6 / dur) ? r : Math.round(b * 100) / 100; };
// 拍の頭: 16分の格子のうち、低音・強い音・最初の音が集まる所
export function gridOffset(res, o, bpm) {
  const T = 60 / bpm, u = T / 4, ph = align(o, u)[1], sc = [0, 0, 0, 0], first = o[0]?.[0] ?? 0; for (const [t, v] of o) { const k = Math.round((t - ph) / u); if (Math.abs((t - ph) / u - k) < 0.25) sc[((k % 4) + 4) % 4] += v * 0.5 + peak(res.low, timeFrame(t), 2) * 0.5; }
  const k0 = ((Math.round((first - ph) / u) % 4) + 4) % 4; sc[k0] *= 1.25; for (let i = 0; i < 4; i++) { const z = ph + i * u - 0.014, e = z - Math.round(z / T) * T; if (Math.abs(e) < 0.03) sc[i] *= 1.7; } /* 書き出した音源は、拍の頭ちょうどから始まることが多い */ let bi = 0; for (let i = 1; i < 4; i++) if (sc[i] > sc[bi]) bi = i; let off = ph + bi * u; while (off - T > -0.03) off -= T; while (off < -0.03) off += T; return off;
}
export function detectTempo(res) {
  const nov = novelty(res.all), F = nov.length;
  const ac = [], L1 = Math.round(FPS * 60 / 50), L0 = Math.round(FPS * 60 / 220);
  for (let l = 0; l <= L1 * 2; l++) { let s = 0; if (l >= L0) for (let f = 0; f + l < F; f++) s += nov[f] * nov[f + l]; ac[l] = s / Math.max(1, F - l); }
  const scored = [];
  for (let b = 60; b <= 200; b += 0.5) {
    const l = 60 / b * FPS, w = Math.exp(-0.5 * Math.pow(Math.log2(b / 126) / 0.55, 2));
    scored.push([b, (at(ac, l) + 0.5 * at(ac, l * 2) + 0.25 * at(ac, l / 2)) * w]);
  }
  scored.sort((a, b) => b[1] - a[1]);
  const cands = []; for (const [b] of scored) if (cands.every(c => Math.abs(c - b) / b > 0.04)) { cands.push(b); if (cands.length >= 4) break; }
  // 全曲コームで精密化
  const refined = cands.map(b0 => {
    let best = [-1, 0, b0];
    const step = Math.max(0.01, b0 * 0.12 / (F / FPS)); // 曲全体で数十msしかずれない刻み
    for (let b = b0 * 0.975; b <= b0 * 1.025; b += Math.max(step, 0.02)) { const [s, o] = phaseScan(nov, b); if (s > best[0]) best = [s, o, b]; }
    for (let b = best[2] - 0.05; b <= best[2] + 0.05; b += 0.005) { const [s, o] = phaseScan(nov, b); if (s > best[0]) best = [s, o, b]; }
    for (const q of [1, 2]) { const ib = Math.round(best[2] * q) / q; if (Math.abs(ib - best[2]) < 0.12) { const [s, o] = phaseScan(nov, ib); if (s > best[0] * 0.96) { best = [s, o, ib]; break; } } }
    const prior = Math.exp(-0.5 * Math.pow(Math.log2(best[2] / 126) / 0.6, 2));
    return { bpm: Math.round(best[2] * 1000) / 1000, phase: best[1], score: best[0] * (0.35 + 0.65 * prior) };
  }).sort((a, b) => b.score - a.score);
  // 3:2 や 4:3 の取り違え(付点の多い曲)は、小節頭の低音がはっきり揃うほうを採る。倍・半分の関係は触らない
  const bar = q => { const c = [0, 0, 0, 0], p = 60 / q.bpm * FPS; let b = 0; for (let f = q.phase; f < F; f += p) c[b++ % 4] += peak(res.low, f, 2); return Math.max(...c) / ((c[0] + c[1] + c[2] + c[3]) / 4 || 1); };
  const top = refined[0], tb = bar(top), alt = refined.slice(1).filter(q => { const x = Math.max(q.bpm, top.bpm) / Math.min(q.bpm, top.bpm); return (Math.abs(x - 1.5) < 0.02 || Math.abs(x - 4 / 3) < 0.02) && q.score > top.score * 0.8 && bar(q) > tb * 1.3; }).sort((a, b) => bar(b) - bar(a))[0];
  if (alt) { refined.splice(refined.indexOf(alt), 1); refined.unshift(alt); }
  const { bpm, phase } = refined[0];
  { const o = onsets({ ...res, nov }), g = gridTempo(o)[0]; if (g && g.score > 0.55) { const b = snapBpm(g.bpm, res.duration), { offset: q } = findDownbeat(res, b, gridOffset(res, o, b), 4); return { bpm: b, offset: q, candidates: [b, ...refined.map(r => r.bpm).filter(v => Math.abs(v / b - 1) > 0.02)], nov }; } }
  let beat = 60 / bpm, offset = frameTime(phase);
  // 位相の微調整: アタックピークの加重平均
  offset += refinePhase(nov, bpm, phase);
  while (offset - beat > -0.03) offset -= beat;
  while (offset < -0.03) offset += beat;
  const { offset: o2 } = findDownbeat(res, bpm, offset, 4);
  return { bpm, offset: o2, candidates: refined.map(r => r.bpm), nov };
}
function refinePhase(nov, bpm, phase) {
  const p = 60 / bpm * FPS; let s = 0, w = 0;
  for (let f = phase; f < nov.length; f += p) for (let d = -3; d <= 3; d++) { const v = nov[Math.round(f) + d] || 0; s += v * v * (Math.round(f) + d - f); w += v * v; }
  return w ? Math.max(-2, Math.min(2, s / w)) / FPS * 0.8 : 0;
}
// 小節頭: 低音アタックと和音の変わり目が集まる拍を選ぶ
export function findDownbeat(res, bpm, offset, bpb) {
  const beat = 60 / bpm, nB = Math.floor((res.duration - offset) / beat), sc = new Float32Array(bpb), cn = new Float32Array(bpb);
  const chr = b => { const v = new Float32Array(12); const f0 = Math.max(0, timeFrame(offset + b * beat) | 0), f1 = Math.min(res.frames, timeFrame(offset + (b + 1) * beat) | 0); for (let f = f0; f < f1; f++) for (let k = 0; k < 12; k++) v[k] += res.chroma[f * 12 + k]; let n = 0; for (const q of v) n += q * q; n = Math.sqrt(n) || 1; return v.map(q => q / n); };
  let pc = null;
  for (let b = 0; b < nB; b++) {
    const f = timeFrame(offset + b * beat), c = chr(b); let ch = 0; if (pc) for (let k = 0; k < 12; k++) ch += Math.abs(c[k] - pc[k]);
    sc[b % bpb] += peak(res.low, f, 2) * 0.35 + ch * 1.2 + peak(res.all, f, 2) * 0.05; cn[b % bpb]++; pc = c;
  }
  // 曲は小節頭から鳴り始めることが多いので、最初の音が乗る拍を少しだけ優先する
  let mx = 0; for (const v of res.all) if (v > mx) mx = v; let f0 = 0; while (f0 < res.frames && res.all[f0] < mx * 0.12) f0++; const fb = (frameTime(f0) - offset) / beat, fi = Math.round(fb); if (Math.abs(fb - fi) < 0.2) sc[((fi % bpb) + bpb) % bpb] *= 1.2;
  let bi = 0; for (let i = 1; i < bpb; i++) if (sc[i] / cn[i] > sc[bi] / cn[bi] * 1.02) bi = i;
  let o = offset + bi * beat; const bar = beat * bpb; while (o - bar > -0.03) o -= bar;
  return { offset: o };
}
// 拍子: 低音の強さと和音の変わり目が3拍ごと・4拍ごとのどちらで揃うかを比べる。はっきり3拍子の時だけ3を返す
export function findMeter(res, bpm, offset) {
  const beat = 60 / bpm, n = Math.floor((res.duration - offset) / beat); if (n < 24) return { bpb: 4, m3: 0, m4: 0 };
  const lo = [], ch = []; let pv = null;
  for (let b = 0; b < n; b++) {
    const f = timeFrame(offset + b * beat), v = new Float32Array(12), f0 = Math.max(0, f | 0), f1 = Math.min(res.frames, timeFrame(offset + (b + 1) * beat) | 0); let q = 0, d = 0;
    for (let i = f0; i < f1; i++) for (let k = 0; k < 12; k++) v[k] += res.chroma[i * 12 + k]; for (const x of v) q += x * x; q = Math.sqrt(q) || 1;
    for (let k = 0; k < 12; k++) { v[k] /= q; if (pv) d += Math.abs(v[k] - pv[k]); } pv = v; lo.push(peak(res.low, f, 2)); ch.push(d);
  }
  const cor = (a, l) => { const m = a.reduce((x, y) => x + y, 0) / a.length; let u = 0, w = 1e-9; for (let i = 0; i < a.length; i++) { w += (a[i] - m) ** 2; if (i + l < a.length) u += (a[i] - m) * (a[i + l] - m); } return u / w * a.length / Math.max(1, a.length - l); };
  const sc = p => [lo, ch].reduce((t, a) => t + cor(a, p) + cor(a, p * 2) * 0.5, 0), m3 = sc(3), m4 = sc(4);
  return { bpb: m3 > 0.5 && m3 > m4 + 0.35 ? 3 : 4, m3, m4 };
}
const peak = (a, f, w) => { let m = 0; for (let i = Math.max(0, Math.floor(f - w)); i <= Math.min(a.length - 1, Math.ceil(f + w)); i++) if (a[i] > m) m = a[i]; return m; };

// テンポが揺れる曲用: 動的計画法で拍を追跡して tempoMap を作る
export function trackBeats(res, bpm, offset) {
  const nov = novelty(res.all), F = nov.length, p = 60 / bpm * FPS, D = new Float32Array(F), B = new Int32Array(F).fill(-1);
  for (let f = 0; f < F; f++) {
    let best = 0, bi = -1;
    for (let q = Math.max(0, Math.round(f - p * 1.8)); q <= f - p * 0.55; q++) { const s = D[q] - 90 * Math.pow(Math.log((f - q) / p), 2); if (s > best) { best = s; bi = q; } }
    D[f] = nov[f] + best; B[f] = bi;
  }
  let e = F - 1; for (let f = Math.max(0, F - Math.round(p * 1.5)); f < F; f++) if (D[f] > D[e]) e = f;
  const beats = []; for (let f = e; f >= 0; f = B[f]) beats.unshift(frameTime(f));
  if (beats.length < 8) return null;
  const sm = beats.map((t, i) => i < 2 || i > beats.length - 3 ? t : (beats[i - 2] + beats[i - 1] + t * 2 + beats[i + 1] + beats[i + 2]) / 6);
  let k = 0; for (let i = 0; i < sm.length; i++) if (Math.abs(sm[i] - offset) < Math.abs(sm[k] - offset)) k = i;
  return sm.map((t, i) => [i - k, Math.round(t * 1e4) / 1e4]);
}

function detectKey(chroma, F) {
  const M = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88], m = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
  const h = new Float64Array(12); for (let f = 0; f < F; f++) { let s = 1e-6; for (let k = 0; k < 12; k++) s += chroma[f * 12 + k]; for (let k = 0; k < 12; k++) h[k] += Math.sqrt(chroma[f * 12 + k] / s); }
  const cor = (p, r) => { let mh = 0, mp = 0; for (let i = 0; i < 12; i++) { mh += h[i] / 12; mp += p[i] / 12; } let a = 0, b = 0, c = 0; for (let i = 0; i < 12; i++) { const u = h[(i + r) % 12] - mh, v = p[i] - mp; a += u * v; b += u * u; c += v * v; } return a / Math.sqrt(b * c || 1); };
  let best = [-2, 0, 0]; for (let r = 0; r < 12; r++) { const a = cor(M, r), b = cor(m, r); if (a > best[0]) best = [a, r, 0]; if (b > best[0]) best = [b, r, 1]; }
  return { key: best[1], minor: best[2] };
}
export const KEY_NAMES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];

// 列(=1拍をsub分割した格子)ごとの音の強さに変換
export function toGrid(res, timing, rows) {
  const g = { low: new Float32Array(rows), mid: new Float32Array(rows), high: new Float32Array(rows), pitch: new Float32Array(rows), loud: new Float32Array(rows) };
  const w = FPS / timing.rowsPerSec(0) * 0.42;
  for (let r = 0; r < rows; r++) {
    const f = timeFrame(timing.rowToTime(r));
    for (const k of ['low', 'mid', 'high']) g[k][r] = peak(res[k], f, Math.min(w, 3.5));
    let s = 0, n = 0, ps = 0, pn = 0; for (let i = Math.max(0, Math.round(f)); i < Math.min(res.frames, Math.round(f + w * 2.4)); i++) { s += res.rms[i]; n++; if (res.pitch[i]) { ps += res.pitch[i]; pn++; } }
    g.loud[r] = n ? s / n : 0; g.pitch[r] = pn ? ps / pn : 0;
  }
  // 帯域ごとに「周囲の最大」と「曲全体の最大」を混ぜて正規化し、格子上の局所ピークを強調
  const bar = timing.sub * timing.bpb;
  for (const k of ['low', 'mid', 'high']) {
    const a = g[k], srt = Float32Array.from(a).sort(), G = srt[Math.floor(rows * 0.97)] || 1, o = new Float32Array(rows);
    for (let r = 0; r < rows; r++) {
      let lm = 0; for (let q = Math.max(0, r - bar * 2); q < Math.min(rows, r + bar * 2); q++) if (a[q] > lm) lm = a[q];
      let v = a[r] / (lm * 0.55 + G * 0.45 + 1e-6);
      if (a[r] < (a[r - 1] || 0) * 0.8 || a[r] < (a[r + 1] || 0) * 0.55) v *= 0.45;
      o[r] = Math.max(0, Math.min(1, (v - 0.12) * 1.15));
    }
    g[k] = o;
  }
  const lv = Float32Array.from(g.loud).sort(), LM = lv[Math.floor(rows * 0.95)] || 1; g.loud = g.loud.map(v => Math.min(1, v / LM));
  const pv = Float32Array.from(g.pitch).filter(v => v > 0).sort(), p0 = pv[Math.floor(pv.length * 0.08)] || 0, p1 = pv[Math.floor(pv.length * 0.92)] || 1;
  g.pitch = g.pitch.map(v => v ? Math.max(0, Math.min(1, (v - p0) / (p1 - p0 + 1e-6))) : 0.5);
  return g;
}

// 小節単位の特徴量から構成を推定。[{bar,len,label,energy}]
export function detectSections(res, timing, bars) {
  const D = 20, feat = []; const bpb = timing.bpb;
  for (let b = 0; b < bars; b++) {
    const f0 = Math.max(0, timeFrame(timing.beatToTime(timing.startBeat + b * bpb)) | 0), f1 = Math.min(res.frames, timeFrame(timing.beatToTime(timing.startBeat + (b + 1) * bpb)) | 0), n = Math.max(1, f1 - f0);
    const v = new Float32Array(D + 3);
    for (let f = f0; f < f1; f++) { for (let k = 0; k < 12; k++) v[k] += res.chroma[f * 12 + k]; for (let k = 0; k < 8; k++) v[12 + k] += res.bands[f * 8 + k] / n; v[20] += res.rms[f] / n; v[21] += res.all[f] / n; v[22] += res.low[f] / n; }
    let s = 1e-9; for (let k = 0; k < 12; k++) s += v[k]; for (let k = 0; k < 12; k++) v[k] = Math.sqrt(v[k] / s) * 0.5;
    feat.push(v);
  }
  for (let k = 12; k < D; k++) { let m = 1e-6; for (const v of feat) m = Math.max(m, v[k]); for (const v of feat) v[k] /= m; }
  const norm = k => { const s = feat.map(v => v[k]).sort((a, b) => a - b); return s[Math.floor(s.length * 0.92)] || 1; };
  const nr = norm(20), na = norm(21), nl = norm(22);
  const energy = feat.map(v => Math.min(1, v[20] / nr * 0.5 + v[21] / na * 0.3 + v[22] / nl * 0.2));
  const dist = (a, b) => { let s = 0; for (let k = 0; k < D; k++) s += (a[k] - b[k]) ** 2; return Math.sqrt(s); };
  const K = 4, nov = new Float32Array(bars);
  for (let b = 2; b < bars - 1; b++) { let c = 0, w = 0, n1 = 0, n2 = 0; for (let i = 1; i <= K; i++) for (let j = 0; j < K; j++) { if (b - i >= 0 && b + j < bars) { c += dist(feat[b - i], feat[b + j]); n1++; } } for (let i = 1; i <= K; i++) for (let j = i + 1; j <= K; j++) { if (b - j >= 0) { w += dist(feat[b - i], feat[b - j]); n2++; } if (b + j - 1 < bars) { w += dist(feat[b + i - 1], feat[b + j - 1]); n2++; } } nov[b] = c / n1 - w / (n2 || 1) + Math.abs(energy[b] - energy[b - 1]) * 0.3; }
  let mean = 0; for (const v of nov) mean += v / bars;
  const cuts = [0];
  const cand = [...nov.keys()].filter(b => b >= 2 && b <= bars - 2 && nov[b] >= nov[b - 1] && nov[b] >= (nov[b + 1] || 0) && nov[b] > mean * 1.15).map(b => [b, nov[b] * (b % 8 === 0 ? 1.5 : b % 4 === 0 ? 1.3 : b % 2 === 0 ? 1.05 : 0.8)]).sort((a, b) => b[1] - a[1]);
  for (const [b] of cand) if (cuts.every(c => Math.abs(c - b) >= 4) && bars - b >= 2) cuts.push(b);
  cuts.sort((a, b) => a - b);
  const out = []; // 長すぎる区間は8小節で割る
  cuts.forEach((b, i) => { const e = i + 1 < cuts.length ? cuts[i + 1] : bars; let p = b; while (e - p > 12) { out.push([p, 8]); p += 8; } out.push([p, e - p]); });
  const mf = ([b, n]) => { const v = new Float32Array(D); for (let i = b; i < b + n; i++) for (let k = 0; k < D; k++) v[k] += feat[i][k] / n; return v; };
  const reps = [], secs = [];
  const ds = []; for (let i = 0; i < out.length; i++) for (let j = 0; j < i; j++) ds.push(dist(mf(out[i]), mf(out[j]))); ds.sort((a, b) => a - b); const th = Math.min(0.42, (ds[Math.floor(ds.length * 0.35)] || 0.3) * 1.02);
  for (const s of out) {
    const v = mf(s); let li = reps.findIndex(r => dist(r, v) < th); if (li < 0) { li = reps.length; reps.push(v); }
    let e = 0; for (let i = s[0]; i < s[0] + s[1]; i++) e += energy[i] / s[1];
    secs.push({ bar: s[0], len: s[1], label: String.fromCharCode(65 + li % 26), energy: e });
  }
  const mx = Math.max(...secs.map(s => s.energy)), mn = Math.min(...secs.map(s => s.energy));
  // 音圧が高い曲でも静と動の差が出るよう、値そのものと曲中での順位を半々に混ぜる
  const rank = secs.map(s => s.energy).sort((a, b) => a - b), n = Math.max(1, secs.length - 1);
  for (const s of secs) { const v = (s.energy - mn) / (mx - mn || 1), k = (rank.indexOf(s.energy) + rank.lastIndexOf(s.energy)) / 2 / n; s.energy = Math.round((mx - mn < 0.05 ? 0.6 : 0.15 + 0.85 * (v * v * 0.5 + k * 0.5)) * 100) / 100; }
  return secs;
}
