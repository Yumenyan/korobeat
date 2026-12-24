// 音名・和音・音階の基礎。作曲(melody)・編曲(styles)・音源(synth)で共通に使う
const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export const NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
export const mod = (a, n) => ((a % n) + n) % n;
export const midi = s => { const m = /^([A-G])([#b]?)(-?\d)$/.exec(s); if (!m) throw new Error('note ' + s); return NOTE[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + (+m[3] + 1) * 12; };
export const name = m => NAMES[mod(m, 12)] + (Math.floor(m / 12) - 1);
const pcOf = s => mod(NOTE[s[0]] + (s[1] === '#' ? 1 : s[1] === 'b' ? -1 : 0), 12);
const CH = { '': [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], M7: [0, 4, 7, 11], m7: [0, 3, 7, 10], m9: [0, 3, 7, 10, 14], M9: [0, 4, 7, 11, 14], sus4: [0, 5, 7], sus2: [0, 2, 7], add9: [0, 4, 7, 14], madd9: [0, 3, 7, 14], dim: [0, 3, 6], dim7: [0, 3, 6, 9], m6: [0, 3, 7, 9], 6: [0, 4, 7, 9], m7b5: [0, 3, 6, 10], '7sus4': [0, 5, 7, 10], 9: [0, 4, 7, 10, 14], aug: [0, 4, 8], mM7: [0, 3, 7, 11], 5: [0, 7] };
const split = s => { const m = /^([A-G][#b]?)([^/]*)(?:\/([A-G][#b]?))?$/.exec(s); if (!m || !CH[m[2]]) throw new Error('chord ' + s); return m; };
// 和音名を半音単位で移す(分数和音の低音も)
export const shift = (c, n) => { const m = split(c), t = x => NAMES[mod(pcOf(x) + n, 12)]; return t(m[1]) + m[2] + (m[3] ? '/' + t(m[3]) : ''); };
export function chord(s, oct = 4) { const m = split(s), r = pcOf(m[1]) + (oct + 1) * 12; return CH[m[2]].map(i => r + i); }
export const pcs = s => chord(s).map(x => x % 12);
// 低音: 分数和音なら指定の音。33〜44 (A1〜G#2) に収める
export const low = s => { const m = split(s); let r = pcOf(m[3] || m[1]) + 36; return r > 43 ? r - 12 : r; };
export const isDom = s => /^[A-G][#b]?(7|9|7sus4)(\/|$)/.test(s);
export const SCALE = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10] };
// 音階の度数(1=主音, 8=1オクターブ上, 0=すぐ下の音)を音の高さにする
export const degree = (tonic, scale, d) => { const k = d - 1; return tonic + Math.floor(k / 7) * 12 + scale[mod(k, 7)]; };
// 和音の連結: 前の和音から最小の動きで移る配置を選ぶ。最上声は特に滑らかに(これだけで伴奏が「歌う」)
export function voice(c, prev, lo = 53, hi = 72, n = 4) {
  let p = [...new Set(pcs(c))]; if (p.length > n) p.splice(p.length > 4 ? 2 : 0, 1); while (p.length > n) p.splice(1, 1); const out = [];
  for (let r = 0; r < p.length; r++) for (let b = lo; b < lo + 12; b++) if (b % 12 === p[r]) { const v = [b]; for (let k = 1; k < p.length; k++) { let x = v.at(-1) + 1; const rest = p.filter(q => !v.some(y => y % 12 === q)); while (!rest.includes(x % 12)) x++; v.push(x); } out.push(v); if (v.length > 2) { const o = [...v]; o[o.length - 2] -= 12; o.sort((a, b) => a - b); if (o[0] >= lo - 3) out.push(o); } }
  const mid = (lo + hi) / 2, cost = v => { let s = Math.max(0, v.at(-1) - hi) * 4 + Math.max(0, lo - v[0]) * 2 + Math.abs(v.reduce((a, b) => a + b, 0) / v.length - mid) * 0.35; if (v.some((x, i) => i && x - v[i - 1] === 1 && x < 60)) s += 5; if (prev) { s += Math.abs(v.at(-1) - prev.at(-1)) * 1.5; for (const x of v) s += Math.min(...prev.map(y => Math.abs(x - y))); } return s; };
  return out.sort((a, b) => cost(a) - cost(b))[0];
}
export const rng = seed => { let s = (seed * 2654435761 >>> 0) || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; };
// 和音の構成音のすぐ上の半音は濁る。伸ばす音・拍の頭では避ける(9度・13度などの色気は残す)
export const clash = (pc, c) => { const p = pcs(c); return !p.includes(pc) && p.some(x => mod(pc - x, 12) === 1); };
// 調の外の音を含む和音の上で、音階の何番目を半音動かすか。属和音の3度や減七は上げ(ソ→ソ♯)、借りてきた和音は下げる(シ→シ♭)
const AL = new Map();
export function alter(c, { tonic, scale }) {
  const key = c + '|' + mod(tonic, 12) + scale.join(); let o = AL.get(key); if (o) return o; o = Array(7).fill(0); const m = split(c), r = pcOf(m[1]), q = m[2], rel = mod(r - tonic, 12), out = !scale.includes(rel), dim = /^dim|m7b5/.test(q), flat = out && !dim && (scale[2] === 4 ? [3, 8, 10] : [1, 8, 3]).includes(rel);
  for (const i of CH[q]) { const x = mod(r + i - tonic, 12); if (scale.includes(x)) continue; const up = flat ? false : out ? true : i === 4 || i === 11 || i === 7 || (dim && i !== 3); const k = scale.indexOf(mod(x + (up ? -1 : 1), 12)); if (k >= 0) o[k] = up ? 1 : -1; }
  AL.set(key, o); return o;
}
