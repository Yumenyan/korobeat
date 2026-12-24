import { analyze } from './analysis.js';
onmessage = async e => {
  const { type, id } = e.data; try {
    if (type === 'analyze') { const r = analyze(e.data.x, p => postMessage({ id, p })); postMessage({ id, r }); }
    if (type === 'mp3') { const { Mp3Encoder } = await import('../../vendor/lamejs.min.js'); const { L, R, rate, kbps } = e.data, enc = new Mp3Encoder(2, rate, kbps), N = 1152 * 20, out = [], c = a => { const o = new Int16Array(a.length); for (let i = 0; i < a.length; i++) { const v = Math.max(-1, Math.min(1, a[i])); o[i] = v * 32767; } return o; }; for (let i = 0; i < L.length; i += N) { const b = enc.encodeBuffer(c(L.subarray(i, i + N)), c(R.subarray(i, i + N))); if (b.length) out.push(new Uint8Array(b)); if (i / N % 8 === 0) postMessage({ id, p: i / L.length }); } const f = enc.flush(); if (f.length) out.push(new Uint8Array(f)); const n = out.reduce((a, b) => a + b.length, 0), u = new Uint8Array(n); let o = 0; for (const b of out) { u.set(b, o); o += b.length; } postMessage({ id, r: u }, [u.buffer]); }
  } catch (err) { postMessage({ id, err: String(err?.message || err) }); }
};
