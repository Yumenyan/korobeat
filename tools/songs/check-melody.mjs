// 収録曲の旋律を点検する: node tools/songs/check-melody.mjs [曲名...]。鳴る順に全部の音を見て、法則(着地・跳躍・和音とのぶつかり・後半の持ち上がり)を破った所と、似すぎた曲を挙げる
import { SONGS } from './songs.mjs'; import { compose, laws } from '../../js/compose/index.js';
const only = process.argv.slice(2), NM = ['ド', 'レ', 'ミ', 'ファ', 'ソ', 'ラ', 'シ'], hooks = []; let bad = 0;
const solfa = (ev, N, minor) => { let o = '', bar = 0; for (const e of ev) { while (Math.floor(e.st / N) > bar) { o += ' | '; bar++; } o += NM[((e.d - 1 + (minor ? 5 : 0)) % 7 + 7) % 7] + (e.d > (minor ? 9 : 7) ? '\'' : '') + (e.L >= 6 ? 'ーー' : e.L >= 4 ? 'ー' : ''); } return o; };
for (const [id, s] of Object.entries(SONGS)) {
  if (only.length && !only.includes(id)) continue; const { spec, F } = compose(s), w = laws(spec, F), q = F.secs.find(q => q.part === 'C' && !q.mute), ev = q.ev.filter(e => e.st >= 0), m = ev.map(e => e.m), hi = Math.max(...m, ...F.secs.filter(q => q.nm === 'C').flatMap(q => q.ev.map(e => e.m))), lo = Math.min(...F.secs.filter(q => q.part !== 'C').flatMap(q => q.ev.map(e => e.m))), len = F.end * spec.bpb * 60 / spec.bpm;
  if (hi > 91 || lo < 56) w.push(`音域 ${lo}-${hi}`); if (len < 74 || len > 114) w.push(`長さ${len.toFixed(0)}秒`); const h = ev.filter(e => e.st < F.N * 2).map((e, i, a) => [e.st, i ? e.d - a[i - 1].d : 0].join()); for (const [o, g] of hooks) { const c = h.filter(x => g.includes(x)).length / Math.max(h.length, g.length); if (c > 0.72) w.push(`フックが${o}と似ている ${(c * 100).toFixed(0)}%`); } hooks.push([id, h]); bad += w.length;
  console.log(id.padEnd(13), len.toFixed(0) + '秒', F.secs.map(q => q.nm).join('').padEnd(12), `${lo}-${hi}`, solfa(ev, F.N, spec.mode === 'minor'), w.length ? '\n   ✗ ' + w.join(' / ') : '✓');
}
process.exitCode = bad ? 1 : 0;
