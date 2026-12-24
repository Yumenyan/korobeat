// 小さなソフトシンセ(まとめて書き出す方式)。収録曲の制作とアプリ内の作曲で同じものを使う
export const SR = 44100;
import { midi } from './theory.js';
const TAU = Math.PI * 2;
let seed = 1; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
export const hz = m => 440 * Math.pow(2, (m - 69) / 12);
export class Song {
  constructor(bpm, bars, bpb = 4, tail = 2.5) {
    Object.assign(this, { bpm, bars, bpb, s16: 60 / bpm / 4 }); this.len = Math.ceil((bars * bpb * 60 / bpm + tail) * SR);
    const b = () => [new Float32Array(this.len), new Float32Array(this.len)]; this.dry = b(); this.duckd = b(); this.rev = b(); this.dly = b(); this.kicks = [];
  }
  t(bar, st = 0) { return (bar * this.bpb * 4 + st) * this.s16; }
  // 文の切れ目で伴奏を引く窓: gates = [[始まり秒, 終わり秒, 残す量]]。歌・合いの手・フィル(fill)は引かない
  gate(t) { for (const [a, b, k] of this.gates || []) if (t >= a - 0.004 && t < b - 0.004) return k; return 1; }
  // 歌の音は hold にためておき、伴奏との音量差を測ってから混ぜる(どの曲調でも歌が埋もれず、うるさくもならない)
  lead(t0, t1, db, fn) {
    this.hold = []; fn(); const H = this.hold; this.hold = null; const a = Math.max(0, t0 * SR | 0), n = Math.min(this.len, t1 * SR | 0) - a; if (!H.length || n <= 0) return 1; const x = new Float32Array(n);
    for (const [t, buf, g, , , , , v] of H) { const o = Math.round(t * SR) - a, st = Array.isArray(buf), L = st ? buf[0] : buf, R = st ? buf[1] : buf, k = g * v * 0.5; for (let i = Math.max(0, -o); i < L.length && o + i < n; i++) x[o + i] += (L[i] + R[i]) * k; }
    let l = 0, h = 0, m = 0, w = 0, p = 0, q = 0; for (let i = 0; i < n; i++) { const y = (this.dry[0][a + i] + this.dry[1][a + i] + (this.duckd[0][a + i] + this.duckd[1][a + i]) * 0.8) * 0.5, z = x[i]; l += 0.045 * (z - l); h += 0.35 * (z - l - h); m += 0.045 * (y - m); w += 0.35 * (y - m - w); if (Math.abs(z) > 1e-4) { p += h * h; q += w * w; } }
    const gain = p ? Math.max(0.35, Math.min(3.2, Math.sqrt(q / p) * 10 ** (db / 20))) : 1; for (const [t, b, g, pan, rev, dly, duck, v] of H) { this.v = v; this.solo = true; this.mix(t, b, g * (q ? gain : 1), pan, rev, dly, duck); } this.v = 1; this.solo = false; return gain;
  }
  mix(t, buf, g, pan = 0, rev = 0, dly = 0, duck = false) {
    if (this.hold) { this.hold.push([t, buf, g, pan, rev, dly, duck, this.v ?? 1]); return; }
    if (this.gates && !this.solo && !this.fill) { g *= this.gate(t); if (!g) return; } g *= this.v ?? 1; const o = Math.round(t * SR), l = g * Math.cos((pan + 1) * Math.PI / 4) * 1.414, r = g * Math.sin((pan + 1) * Math.PI / 4) * 1.414, st = Array.isArray(buf), L = st ? buf[0] : buf, R = st ? buf[1] : buf, D = duck ? this.duckd : this.dry;
    for (let i = 0; i < L.length; i++) { const k = o + i; if (k < 0 || k >= this.len) continue; const a = L[i] * l, b = R[i] * r; D[0][k] += a; D[1][k] += b; if (rev) { this.rev[0][k] += a * rev; this.rev[1][k] += b * rev; } if (dly) { this.dly[0][k] += a * dly; this.dly[1][k] += b * dly; } }
  }
  // 減算シンセ
  syn(t, m, dur, o = {}) {
    const { wave = 'saw', n = 1, det = 0.1, cut = 3000, env = 0, dec = 0.2, res = 0.2, a = 0.005, d = 0.1, s = 0.8, r = 0.08, g = 0.2, sub = 0, vib = 0, glide = 0, spread = 0.7, pan = 0, rev = 0, dly = 0, duck = false, track = 0.3, hp = 0 } = o;
    const N = Math.ceil((dur + r * 4) * SR), L = new Float32Array(N), R = new Float32Array(N), f0 = hz(m), ph = [], inc = [], pl = [];
    for (let v = 0; v < n; v++) { ph[v] = rnd(); const x = n > 1 ? v / (n - 1) * 2 - 1 : 0; inc[v] = f0 * Math.pow(2, x * det / 12) / SR; pl[v] = 0.5 + x * spread * 0.5; }
    let sp = 0, l1 = 0, b1 = 0, l2 = 0, b2 = 0, h1 = 0, h2 = 0; const q = 1 - res * 0.95, nr = 1 / Math.sqrt(n);
    for (let i = 0; i < N; i++) {
      const tt = i / SR; let amp = tt < a ? tt / a : tt < a + d ? 1 - (1 - s) * (tt - a) / d : s; if (tt > dur) amp *= Math.exp(-(tt - dur) / r); if (amp < 1e-4 && tt > dur) break;
      const pm = (vib ? 1 + vib * 0.006 * Math.sin(TAU * 5.3 * tt) * Math.min(1, tt * 3) : 1) * (glide ? Math.pow(2, -glide * Math.exp(-tt * 28) / 12) : 1); let x = 0, y = 0;
      for (let v = 0; v < n; v++) {
        const dt = inc[v] * pm; let p = ph[v] += dt; if (p >= 1) p = ph[v] = p - 1; let w;
        if (wave === 'sin') w = Math.sin(TAU * p); else if (wave === 'tri') w = 1 - 4 * Math.abs(p - 0.5);
        else { const bl = z => z < dt ? (z /= dt, z + z - z * z - 1) : z > 1 - dt ? (z = (z - 1) / dt, z * z + z + z + 1) : 0; w = 2 * p - 1 - bl(p); if (wave === 'sq') { const p2 = (p + 0.5) % 1; w = (w - (2 * p2 - 1 - bl(p2))) * 0.6; } }
        x += w * (1 - pl[v]) * 2; y += w * pl[v] * 2;
      }
      x *= nr; y *= nr; if (sub) { sp += f0 * 0.5 / SR; const z = Math.sin(TAU * sp) * sub; x += z; y += z; }
      const fc = Math.min(16000, cut + env * Math.exp(-tt / dec) + track * f0), k = 2 * Math.sin(Math.PI * Math.min(0.24, fc / SR / 1)); // 2倍オーバーサンプルSVF
      for (let u = 0; u < 2; u++) { const kk = k * 0.5 + 0.0; l1 += kk * b1; b1 += kk * (x - l1 - q * b1 * 1.4); l2 += kk * b2; b2 += kk * (y - l2 - q * b2 * 1.4); }
      let ol = l1, or = l2; if (hp) { const c = hp / SR * 6; h1 += c * (ol - h1); h2 += c * (or - h2); ol -= h1; or -= h2; } L[i] = ol * amp; R[i] = or * amp;
    }
    this.mix(t, [L, R], g, pan, rev, dly, duck);
  }
  // FMベル / エレピ / マリンバ
  fm(t, m, dur, { ratio = 3.5, idx = 2, dec = 0.8, idec = 0.25, g = 0.2, pan = 0, rev = 0.3, dly = 0, duck = false, r2 = 0, trem = 0 } = {}) {
    const N = Math.ceil(Math.min(dur + dec * 4, 6) * SR), b = new Float32Array(N), f = hz(m);
    for (let i = 0; i < N; i++) { const tt = i / SR, e = Math.exp(-tt / dec) * Math.min(1, tt * 700); let x = Math.sin(TAU * f * tt + idx * Math.exp(-tt / idec) * Math.sin(TAU * f * ratio * tt)); if (r2) x += r2 * Math.exp(-tt / (dec * 0.25)) * Math.sin(TAU * f * 3.93 * tt); b[i] = x * e * (trem ? 1 - trem * (0.5 + 0.5 * Math.sin(TAU * 5 * tt)) : 1); }
    this.mix(t, b, g, pan, rev, dly, duck);
  }
  // 撥弦(Karplus-Strong)
  ks(t, m, dur, { damp = 0.5, br = 0.6, g = 0.4, pan = 0, rev = 0.25, dly = 0, dec = 0.996, bend = 0, body = 1 } = {}) {
    const f = hz(m), N = Math.ceil(Math.min(dur + 1.2, 4) * SR), P = SR / f - damp - 1, M = Math.floor(P), fr = P - M, d = new Float32Array(M + 2), b = new Float32Array(N); let z = 0;
    for (let i = 0; i < M + 2; i++) { const w = rnd() * 2 - 1; z += br * (w - z); d[i] = z; } let i0 = 0, lp = 0, ap = 0, lb = 0;
    for (let i = 0; i < N; i++) { const L = M + 1, x = d[i0], n = d[(i0 + 1) % L]; const y = (1 - damp) * x + damp * lp; lp = x; const u = y * dec; const v = u * (1 - fr) + ap * fr; ap = u; d[i0] = v; i0 = (i0 + 1) % L; lb += 0.12 * (x - lb); const tt = i / SR; b[i] = (x * 0.8 + lb * body) * Math.min(1, tt * 900) * (tt > dur ? Math.exp(-(tt - dur) * 7) : 1); }
    this.mix(t, b, g, pan, rev, dly);
  }
  // 笛・口笛
  flute(t, m, dur, { g = 0.2, breath = 0.12, vib = 1, pan = 0, rev = 0.4, dly = 0.2, harm = 0.25, a = 0.05, scoop = 0.6 } = {}) {
    const N = Math.ceil((dur + 0.25) * SR), b = new Float32Array(N), f = hz(m); let p = 0, n1 = 0, n2 = 0;
    for (let i = 0; i < N; i++) { const tt = i / SR, e = Math.min(1, tt / a) * (tt > dur ? Math.exp(-(tt - dur) * 22) : 1), v = 1 + vib * 0.007 * Math.sin(TAU * 5.2 * tt) * Math.min(1, Math.max(0, tt - 0.12) * 4), sc = Math.pow(2, -scoop * Math.exp(-tt * 30) / 12); p += f * v * sc / SR; const w = rnd() * 2 - 1; n1 += 0.25 * (w - n1); n2 += 0.03 * (n1 - n2); b[i] = e * (Math.sin(TAU * p) + harm * Math.sin(TAU * 2 * p) * 0.7 + harm * 0.4 * Math.sin(TAU * 3 * p) + breath * (n1 - n2) * 3 * (1 + Math.exp(-tt * 40) * 2)); }
    this.mix(t, b, g, pan, rev, dly);
  }
  // 譜面を人の歌い方に直す。句ごとの山なりの強弱、裏拍・跳躍先・長い音のアクセント、
  // 長い音の前のわずかなタメ、細かい音の前のめり、語尾の抜き。ずれは最大でも約12ミリ秒(譜面と合う範囲)
  phrase(bar, str, tr = 0) {
    const ev = []; if (Array.isArray(str)) for (const e of str) ev.push({ t: this.t(bar, e.st), m: e.m + tr, d: e.L * this.s16, st: e.st, L: e.L }); else this.seq(bar, str, (t, m, d, st, L) => ev.push({ t, m: m + tr, d, st, L })); if (!ev.length) return []; const ms = ev.map(e => e.m), hi = Math.max(...ms), lo = Math.min(...ms), phr = [], b0 = Math.round(this.t(bar) / this.s16), cl = ev.reduce((a, e) => e.m > a.m || e.m === a.m && e.L > a.L ? e : a), bl = this.bpb * 4; let cur = [];
    ev.forEach((e, i) => { cur.push(e); const nx = ev[i + 1]; if (!nx || nx.t - (e.t + e.d) > 0.02) { phr.push(cur); cur = []; } });
    phr.forEach((P, pi) => {
      const top = Math.max(...P.map(e => e.m)); P.forEach((e, i) => {
        const u = P.length > 1 ? i / (P.length - 1) : 0.5, pos = (b0 + e.st + 64) % 4, up = i ? e.m - P[i - 1].m : 0, w = Math.sin((e.st * 12.9898 + e.m * 78.233 + pi) * 1.7) * 0.5;
        e.v = 0.7 + 0.13 * (e.m - lo) / (hi - lo || 1) + 0.09 * Math.sin(Math.min(1, u * 1.1 + 0.1) * Math.PI) + (e.m === top && e.L >= 3 ? 0.07 : 0) + (pos && e.L >= 3 ? 0.07 : pos === 0 ? 0.04 : -0.05) + (e.L <= 1 ? -0.1 : 0) + w * 0.05 - (i === P.length - 1 && e.L < 4 ? 0.06 : 0);
        e.v += 0.1 * Math.exp(-Math.abs(e.st - cl.st) / bl * (e.st < cl.st ? 0.7 : 1.4)) - 0.03; // 区間の頂点へ向けて膨らみ、過ぎたら静まる
        const dt = (e.L >= 5 && i ? 0.007 : e.L <= 1 ? -0.004 : 0) + (up >= 5 ? 0.004 : 0) + w * 0.006; e.t += dt; if (i) P[i - 1].d += dt; e.d -= dt; e.gl = up >= 4 && e.L >= 4 ? 1.9 : e.L <= 1 ? 0.6 : 1;
      });
    }); return phr;
  }
  // 撥弦・ベルなど、1音ずつ鳴らす楽器で同じ歌い方をなぞる
  mel(bar, str, fn, tr = 0) { for (const P of this.phrase(bar, str, tr)) for (const e of P) { this.v = (e.v / 0.88) ** 1.4; this.solo = true; fn(e.t, e.m, e.d, e.st, e.L); } this.v = 1; this.solo = false; }
  // 1フレーズを1本の声として歌わせる。音符の間は滑らかに音程を渡し、長い音には遅れてビブラート、句の山に向けて強く
  // tone: saw(太いシンセ) sq(チップ) vox(母音) reed(笛・ヴァイオリン系) whistle(口笛)
  sing(bar, str, { tone = 'saw', g = 0.16, tr = 0, n = 5, det = 0.14, cut = 3600, vib = 1, glide = 0.022, rev = 0.35, dly = 0.28, pan = 0, a = 0.012, r = 0.09, gate = 0.94, duck = true, hp = 0, breath = 0, vel = 1 } = {}) {
    const phr = this.phrase(bar, str, tr); const beat = 60 / this.bpm; if (!phr.length) return;
    for (const P of phr) {
      const s0 = P[0].t, end = P.at(-1).t + P.at(-1).d, N = Math.ceil((end - s0 + r * 6) * SR), L = new Float32Array(N), R = new Float32Array(N), ph = Array.from({ length: n }, rnd), ph2 = [0, 0]; let k = 0, p = P[0].m - 0.5, l1 = 0, b1 = 0, l2 = 0, b2 = 0, am = 0, hx = 0, hy = 0, n1 = 0, n2 = 0; const nr = 1 / Math.sqrt(n), F = [[0, 0], [0, 0], [0, 0]];
      P.forEach(e => { e.v *= vel; e.o = e.t - s0; });
      const V = { a: [800, 1180, 2800], o: [470, 860, 2750], e: [430, 1850, 2650], i: [320, 2250, 2950] }, vs = ['a', 'o', 'a', 'e', 'o', 'a', 'i'];
      for (let i = 0; i < N; i++) {
        const tt = i / SR; while (k + 1 < P.length && tt >= P[k + 1].o) k++; const e = P[k], u = tt - e.o, long = e.d > beat * 0.85 ? 1 : 0.35, off = tt > end - s0 - (1 - gate) * e.d;
        p += (e.m - p) * (1 - Math.exp(-1 / SR / (glide * e.gl))); const vb = vib * long * 0.22 * Math.min(1, Math.max(0, u - 0.17) * 3.2) * Math.sin(TAU * 5.4 * tt), f = hz(p + vb);
        // 同じ音の連打は必ず切り、違う音はひと息でつなぐ
        const same = k > 0 && P[k - 1].m === e.m, nxs = P[k + 1]?.m === e.m, cutE = nxs && u > e.d * 0.8, tg = off || cutE ? 0 : e.v * (0.9 + 0.22 * Math.exp(-u * 9)) * (e.d > beat * 1.6 ? 0.9 + 0.16 * Math.min(1, u / e.d * 1.4) : 1); am += (tg - am) * (1 - Math.exp(-1 / SR / (tg < am ? (off ? r : 0.02) : same ? 0.004 : a))); let x = 0, y = 0;
        if (tone === 'whistle' || tone === 'reed') { ph2[0] += f / SR; const h = tone === 'reed' ? [1, 0.55, 0.38, 0.22, 0.14, 0.09] : [1, 0.1, 0.05]; for (let q = 0; q < h.length; q++) if (f * (q + 1) < 14000) x += h[q] * Math.sin(TAU * ph2[0] * (q + 1)); x *= tone === 'reed' ? 0.55 : 0.95; const w = rnd() * 2 - 1; n1 += 0.3 * (w - n1); n2 += 0.04 * (n1 - n2); x += (n1 - n2) * (breath + 0.5 * Math.exp(-u * 45)) * 2; y = x; }
        else { for (let v = 0; v < n; v++) { const xx = n > 1 ? v / (n - 1) * 2 - 1 : 0, dt = f * Math.pow(2, xx * det / 12) / SR; let q = ph[v] += dt; if (q >= 1) q = ph[v] = q - 1; const bl = z => z < dt ? (z /= dt, z + z - z * z - 1) : z > 1 - dt ? (z = (z - 1) / dt, z * z + z + z + 1) : 0; let w = 2 * q - 1 - bl(q); if (tone === 'sq') { const q2 = (q + 0.5 - 0.12 * Math.sin(tt * 4)) % 1; w = (w - (2 * q2 - 1 - bl(q2))) * 0.62; } const pl = 0.5 + xx * 0.36; x += w * (1 - pl) * 2; y += w * pl * 2; } x *= nr; y *= nr; ph2[1] += f / SR; const sb = 0.35 * Math.sin(TAU * ph2[1]); x += sb; y += sb;
          if (tone === 'vox') { const A = V[vs[k % vs.length]], B = V[vs[(k + 1) % vs.length]], mx = Math.min(1, u / e.d) * 0.25; let o = 0; const z = (x + y) * 0.5; for (let q = 0; q < 3; q++) { const fc = A[q] + (B[q] - A[q]) * mx, w = 2 * Math.sin(Math.PI * fc / SR), Q = [0.13, 0.1, 0.09][q]; F[q][0] += w * F[q][1]; F[q][1] += w * (z - F[q][0] - Q * F[q][1]); o += F[q][1] * [0.42, 0.34, 0.2][q]; } x = o + z * 0.08; y = x; } }
        if (tone === 'saw' || tone === 'sq') { const fc = Math.min(14500, cut * (0.55 + 0.6 * e.v) + 2600 * Math.exp(-u * 13) + f * 0.8), kf = 2 * Math.sin(Math.PI * Math.min(0.16, fc / SR / 2)); for (let q = 0; q < 2; q++) { l1 += kf * b1; b1 += kf * (x - l1 - 1.05 * b1); l2 += kf * b2; b2 += kf * (y - l2 - 1.05 * b2); } x = l1; y = l2; if (hp) { const c = hp / SR * 6; hx += c * (x - hx); hy += c * (y - hy); x -= hx; y -= hy; } }
        L[i] = x * am; R[i] = y * am; if (tt > end - s0 && am < 1e-4) break;
      }
      this.solo = true; this.mix(s0, [L, R], g, pan, rev, dly, duck); this.solo = false;
    }
  }
  // ピアノ: 倍音ごとに減衰の違う弦の響きと、打鍵の音
  pno(t, m, dur, { g = 0.2, pan = 0, rev = 0.25, dly = 0, br = 0.72, dec = 1, duck = false } = {}) {
    const f = hz(m), N = Math.ceil(Math.min(dur + 0.45, 6) * SR), b = new Float32Array(N), T = 3.4 * Math.pow(2, (60 - m) / 22) * dec; let nz = 0;
    for (let k = 1; k <= 9; k++) { const fk = f * k * Math.sqrt(1 + 0.00035 * k * k); if (fk > 15000) break; const a = Math.pow(br, k - 1) * (k === 1 ? 1 : 0.8) / Math.sqrt(k), w = TAU * fk / SR, c = 2 * Math.cos(w), d1 = Math.exp(-1 / SR / (T / (1 + k * 0.45))); let y1 = 0, y2 = -Math.sin(w), e = a; for (let i = 0; i < N; i++) { const y = c * y1 - y2; y2 = y1; y1 = y; b[i] += y * e; e *= d1; } }
    for (let i = 0; i < N; i++) { const tt = i / SR; nz += 0.2 * (rnd() * 2 - 1 - nz); b[i] = (b[i] * (0.75 + 0.5 * Math.exp(-tt * 9)) + nz * 1.2 * Math.exp(-tt * 90)) * Math.min(1, tt * 600) * (tt > dur ? Math.exp(-(tt - dur) * 9) : 1) * 0.6; } this.mix(t, b, g, pan, rev, dly, duck);
  }
  // 歪んだギター: 複数の弦を一緒に歪ませ、箱鳴りで角を取る。左右で別々に弾いたように重ねる
  gtr(t, ms, dur, { g = 0.2, mute = false, drive = 7, cut = 3400, rev = 0.12, dly = 0, wide = 0.85, duck = false } = {}) {
    const N = Math.ceil((dur + 0.12) * SR), out = [0, 1].map(s => { const b = new Float32Array(N), ph = ms.map(() => [rnd(), rnd()]), inc = ms.map((m, i) => [hz(m + (s ? 0.05 : -0.04) + i * 0.012) / SR, hz(m + (s ? -0.03 : 0.06)) / SR]); let l1 = 0, l2 = 0, l3 = 0, h = 0, pre = 0; const k = 1 - Math.exp(-TAU * (mute ? 1300 : cut) / SR), dl = s ? 0.009 : 0;
      for (let i = 0; i < N; i++) { const tt = i / SR - dl; if (tt < 0) continue; let x = 0; for (let v = 0; v < ms.length; v++) for (let q = 0; q < 2; q++) { let p = ph[v][q] += inc[v][q]; if (p >= 1) p = ph[v][q] = p - 1; x += 2 * p - 1; } x /= Math.sqrt(ms.length) * 1.6; pre += 0.5 * (x - pre); const e = (mute ? Math.exp(-tt * 16) : 0.72 + 0.28 * Math.exp(-tt * 3)) * Math.min(1, tt * 900) * (tt > dur ? Math.exp(-(tt - dur) * 60) : 1); let y = Math.tanh(pre * e * drive) * (mute ? Math.exp(-tt * 9) : 1); l1 += k * (y - l1); l2 += k * (l1 - l2); l3 += k * (l2 - l3); h += 0.013 * (l3 - h); b[i] = (l3 - h) * 0.55; } return b; });
    const z = new Float32Array(N); this.mix(t, [out[0], z], g * wide, 0, rev, dly, duck); this.mix(t, [z, out[1]], g * wide, 0, rev, dly, duck);
  }
  kick(t, { g = 0.9, f = 48, p = 130, dec = 0.32, click = 0.35 } = {}) { const N = SR * 0.55 | 0, b = new Float32Array(N); let ph = 0; for (let i = 0; i < N; i++) { const tt = i / SR; ph += (f + p * Math.exp(-tt * 38) + 260 * Math.exp(-tt * 190)) / SR; b[i] = Math.tanh(Math.sin(TAU * ph) * 1.6) * Math.exp(-tt / dec * 1.6) * Math.min(1, (0.55 - tt) * 40) + click * (rnd() * 2 - 1) * Math.exp(-tt * 420); } this.mix(t, b, g); if (this.gate(t) > 0.3) this.kicks.push(t); }
  snare(t, { g = 0.5, f = 190, dec = 0.14, tone = 0.5, rev = 0.15, bright = 0.7 } = {}) { const N = SR * 0.5 | 0, b = new Float32Array(N); let lp = 0, hp = 0; for (let i = 0; i < N; i++) { const tt = i / SR, w = rnd() * 2 - 1; lp += bright * (w - lp); hp += 0.12 * (lp - hp); b[i] = (lp - hp) * Math.exp(-tt / dec) + tone * Math.sin(TAU * (f * tt + 6 * (1 - Math.exp(-tt * 50)))) * Math.exp(-tt * 26); } this.fill = true; this.mix(t, b, g, 0, rev); this.fill = false; }
  clap(t, { g = 0.4, rev = 0.25, pan = 0 } = {}) { const N = SR * 0.35 | 0, b = new Float32Array(N); let l = 0, h = 0; for (let i = 0; i < N; i++) { const tt = i / SR, w = rnd() * 2 - 1; l += 0.35 * (w - l); h += 0.1 * (l - h); let e = 0; for (const d of [0, 0.011, 0.022]) if (tt >= d) e = Math.max(e, Math.exp(-(tt - d) * 170)); if (tt > 0.022) e = Math.max(e, 0.7 * Math.exp(-(tt - 0.022) * 19)); b[i] = (l - h) * 2.4 * e; } this.mix(t, b, g, pan, rev); }
  hat(t, { g = 0.2, dec = 0.03, pan = 0.2, rev = 0 } = {}) { const N = Math.ceil(SR * Math.min(0.5, dec * 6)), b = new Float32Array(N); let l = 0, l2 = 0; for (let i = 0; i < N; i++) { const tt = i / SR, w = rnd() * 2 - 1 + 0.4 * Math.sign(Math.sin(TAU * 8300 * tt)) * Math.sign(Math.sin(TAU * 5400 * tt)); l += 0.55 * (w - l); const x = w - l; l2 += 0.5 * (x - l2); b[i] = (x - l2) * Math.exp(-tt / dec); } this.mix(t, b, g, pan, rev); }
  tom(t, { f = 90, g = 0.7, dec = 0.35, pan = 0, rev = 0.25, noise = 0.15, band = false } = {}) { const N = Math.ceil(SR * dec * 4), b = new Float32Array(N); let ph = 0, l = 0; for (let i = 0; i < N; i++) { const tt = i / SR; ph += f * (1 + 0.7 * Math.exp(-tt * 28)) / SR; l += 0.2 * (rnd() * 2 - 1 - l); b[i] = Math.sin(TAU * ph) * Math.exp(-tt / dec) + noise * l * 3 * Math.exp(-tt * 45); } this.fill = !band; this.mix(t, b, g, pan, rev); this.fill = false; }
  tick(t, { f = 2400, g = 0.15, pan = 0, dec = 0.012, rev = 0.15 } = {}) { const N = SR * 0.12 | 0, b = new Float32Array(N); for (let i = 0; i < N; i++) { const tt = i / SR; b[i] = (Math.sin(TAU * f * tt) + 0.6 * Math.sin(TAU * f * 1.52 * tt) + 0.5 * (rnd() * 2 - 1)) * Math.exp(-tt / dec); } this.mix(t, b, g, pan, rev); }
  noise(t, dur, { g = 0.2, f0 = 300, f1 = 9000, up = true, rev = 0.3, res = 0.6 } = {}) { const N = Math.ceil((dur + 0.02) * SR), L = new Float32Array(N), R = new Float32Array(N); let a = 0, b = 0, c = 0, d = 0; for (let i = 0; i < N; i++) { const u = i / N, f = f0 * Math.pow(f1 / f0, u), k = 2 * Math.sin(Math.PI * Math.min(0.2, f / SR)), e = up ? u * u : Math.pow(1 - u, 2.2); a += k * b; b += k * (rnd() * 2 - 1 - a - (1 - res) * b); c += k * d; d += k * (rnd() * 2 - 1 - c - (1 - res) * d); L[i] = b * e; R[i] = d * e; } this.fill = true; this.mix(t, [L, R], g, 0, rev); this.fill = false; }
  crash(t, g = 0.25) { this.noise(t, 1.8, { g, f0: 9000, f1: 5000, up: false, res: 0.2, rev: 0.4 }); this.hat(t, { g: g * 0.8, dec: 0.4, pan: -0.1 }); }

  // "A4.4 -.2 C5.2" 形式。数値は16分音符の長さ
  seq(bar, str, fn, tr = 0) { let st = 0, h = null; const go = () => { if (h) fn(this.t(bar, h.st), h.m, h.L * this.s16, h.st, h.L); h = null; }; for (const k of str.trim().split(/\s+/)) { if (k === '|') continue; const [n, l = '1'] = k.split('.'); const L = +l; if (n === '~') { if (h) h.L += L; } else { go(); if (n !== '-') h = { st, m: midi(n) + tr, L }; } st += L; } go(); return st; }
  steps(bar, str, fn) { [...str.replace(/[|\s]/g, '')].forEach((c, i) => { if (c !== '.' && c !== '-') fn(this.t(bar, i), c === 'X' ? 1 : c === 'x' ? 0.7 : 0.42, i); }); }

  render({ prog = null, room = 0.84, revG = 0.9, dlySteps = 3, fb = 0.42, dlyG = 0.8, duckAmt = 0.6, drive = 1.15, duckRel = 0.2 } = {}) {
    const n = this.len, out = [new Float32Array(n), new Float32Array(n)];
    const env = new Float32Array(n).fill(1); for (const k of this.kicks) { const o = Math.round(k * SR); for (let i = 0; i < SR * 0.4 && o + i < n; i++) { const v = 1 - duckAmt * Math.exp(-i / SR / duckRel * 1.6); if (v < env[o + i]) env[o + i] = v; } }
    const D = Math.round(dlySteps * this.s16 * SR), dl = this.dly[0], dr = this.dly[1], el = new Float32Array(n), er = new Float32Array(n); let lp1 = 0, lp2 = 0;
    for (let i = 0; i < n; i++) { const a = i >= D ? er[i - D] : 0, b = i >= D ? el[i - D] : 0; lp1 += 0.35 * (a - lp1); lp2 += 0.35 * (b - lp2); el[i] = (dl[i] + dr[i]) * 0.5 + lp1 * fb; er[i] = lp2 * fb * 1.05 + 0; }
    for (let i = 0; i < n; i++) { const w = i >= D ? 1 : 1; this.rev[0][i] += el[i] * 0.15 * w; this.rev[1][i] += er[i] * 0.15 * w; }
    const fv = (inp, off) => { // Freeverb
      const cs = [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617].map(v => ({ b: new Float32Array(v + off), i: 0, s: 0 })), as = [556, 441, 341, 225].map(v => ({ b: new Float32Array(v + off), i: 0 })), o = new Float32Array(n), pre = 900; let hp = 0;
      for (let k = 0; k < n; k++) { let x = (k >= pre ? inp[k - pre] : 0); hp += 0.025 * (x - hp); x = (x - hp) * 0.03; let y = 0; for (const c of cs) { const v = c.b[c.i]; c.s = v * 0.72 + c.s * 0.28; c.b[c.i] = x + c.s * room; if (++c.i >= c.b.length) c.i = 0; y += v; } for (const c of as) { const v = c.b[c.i]; c.b[c.i] = y + v * 0.5; y = v - y; if (++c.i >= c.b.length) c.i = 0; } o[k] = y; } return o;
    };
    const rl = fv(this.rev[0], 0), rr = fv(this.rev[1], 23);
    for (let i = 0; i < n; i++) { const e = env[i], w = 0.55 + 0.45 * e; out[0][i] = this.dry[0][i] + this.duckd[0][i] * e + rl[i] * 3 * revG * w + (el[i] * 0.75 + er[i] * 0.25) * dlyG * w; out[1][i] = this.dry[1][i] + this.duckd[1][i] * e + rr[i] * 3 * revG * w + (er[i] * 0.75 + el[i] * 0.25) * dlyG * w; }
    // DCカット→ラウドネス合わせ→先読みリミッタ
    let sum = 0; for (const c of out) { let h = 0; for (let i = 0; i < n; i++) { h += 0.0035 * (c[i] - h); c[i] -= h; sum += c[i] * c[i]; } }
    // 区間ごとの音圧を物語に合わせる: levels = [[始まり秒, 終わり秒, サビとの差dB, 基準か]]
    if (this.levels) { const E = this.levels.map(([a, b]) => { let e = 0; const i0 = a * SR | 0, i1 = Math.min(n, b * SR | 0); for (let i = i0; i < i1; i += 3) e += out[0][i] ** 2 + out[1][i] ** 2; return e / Math.max(1, (i1 - i0) / 3); }), rf = this.levels.map((l, i) => l[3] ? E[i] : 0).filter(Boolean), ref = rf.reduce((a, b) => a + b, 0) / rf.length, G = this.levels.map((l, i) => Math.max(0.5, Math.min(1.8, Math.sqrt(ref / (E[i] || ref)) * 10 ** (l[2] / 20)))); let q = 0, k = G[0]; sum = 0; for (let i = 0; i < n; i++) { while (q < G.length - 1 && i >= this.levels[q + 1][0] * SR - 400) q++; k += (G[q] - k) * 0.0012; for (const c of out) { c[i] *= k; sum += c[i] * c[i]; } } }
    const gain = 0.2 / Math.sqrt(sum / n / 2) * drive; let g = 1; const LA = 180, pk = new Float32Array(n); for (let i = 0; i < n; i++) pk[i] = Math.max(Math.abs(out[0][i]), Math.abs(out[1][i])) * gain;
    const fade = SR * 1.6; const L = new Float32Array(n), R = new Float32Array(n);
    for (let i = 0; i < n; i++) { const p = pk[Math.min(n - 1, i + LA)], tg = p > 0.92 ? 0.92 / p : 1; g += tg < g ? (tg - g) * 0.04 : (tg - g) * 0.00012; const f = Math.min(1, (n - i) / fade); for (const [s, d] of [[out[0], L], [out[1], R]]) { const v = s[i] * gain * g; d[i] = (Math.abs(v) < 0.8 ? v : Math.sign(v) * (0.8 + 0.2 * Math.tanh((Math.abs(v) - 0.8) / 0.2))) * 0.97 * f; } }
    return [L, R];
  }
}
export function wav([L, R]) {
  const n = L.length, b = new ArrayBuffer(44 + n * 4), v = new DataView(b), w = (o, x) => [...x].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0))); w(0, 'RIFF'); v.setUint32(4, 36 + n * 4, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 2, true); v.setUint32(24, SR, true); v.setUint32(28, SR * 4, true); v.setUint16(32, 4, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 4, true);
  const p = new Int16Array(b, 44); for (let i = 0; i < n; i++) { p[i * 2] = Math.max(-1, Math.min(1, L[i])) * 32767; p[i * 2 + 1] = Math.max(-1, Math.min(1, R[i])) * 32767; } return new Uint8Array(b);
}
