// 作曲は重いので画面とは別の場所で行う
import { invent, preview, render, sectionsOf, tuneOf } from './index.js';
onmessage = e => {
  const { id, type, opt } = e.data; try {
    const o = invent(opt), full = type === 'full'; postMessage({ id, p: 0.08 }); const r = full ? render(o, p => postMessage({ id, p })) : preview(o), F = r.F, C = full ? [F.secs.find(q => q.nm === 'C')] : F.secs, { spec } = r;
    const notes = C.flatMap(q => q.ev.map(n => [n.st + (q.at - C[0].at) * F.N, n.L, n.m])).filter(n => n[0] >= 0), N = F.N * C.reduce((a, q) => a + q.n, 0); postMessage({ id, r: { L: r.pcm[0], R: r.pcm[1], notes, steps: N, sections: full ? sectionsOf(F) : null, tune: full ? tuneOf(F) : null, bars: F.end, spec: { v: 2, style: spec.style, mode: spec.mode, key: spec.key, bpm: spec.bpm, bpb: spec.bpb, seed: opt.seed, hook: opt.hook } } }, [r.pcm[0].buffer, r.pcm[1].buffer]);
  } catch (err) { postMessage({ id, err: String(err?.message || err) }); }
};
