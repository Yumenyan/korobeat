// 作曲エンジンの入口。spec(設計図) → 音。収録曲もアプリ内の作曲もここを通る
import { arrange, laws } from './melody.js'; import { invent as draft } from './invent.js'; import { Song, SR } from './synth.js'; import { play, STYLES } from './styles.js'; import { finale, gatesOf, levelsOf } from './finale.js';
export { STYLES }; export { laws }; export { wav, SR } from './synth.js'; export { MOODS, nameOf } from './invent.js';
// 伴奏の反復音形。歌と同じ法則(隣へ進む/跳ぶのは主和音の音だけ)で書き、ドミソを並べない
export const RIFFS = ['1.3 1.3 2.2 1.2 -.2 1.4', '5.2 5.1 5.1 -.2 5.2 6.2 5.2 5.4', '3.3 3.3 3.3 2.3 1.4', '1.2 -.2 1.2 1.2 -.2 1.2 2.4', '5.4 5.2 6.2 5.2 -.2 5.4', '-.2 5.2 5.2 -.2 5.2 5.2 4.2 5.2', '1.6 1.2 2.4 -.4', '8.2 -.4 8.2 7.2 -.2 8.4', '5.3 6.3 5.2 -.2 5.2 4.4', '1.1 1.1 -.2 1.2 2.2 1.1 1.1 -.2 1.2 2.2'];
const RIFF3 = ['5.2 5.2 6.4 5.4', '1.4 2.2 1.2 -.4', '3.2 -.2 3.2 2.2 1.4'];
// 物語の組み立て: 前奏でフックを予告 → 語り(V) → せり上がり(P) → サビ(C) → 静かなサビ(Q) → いちばん高いサビ(C+転調) → 余韻(O)
export function formFor(s, target = 94) {
  if (s.parts.D) {
    // サビは16小節: 前半C → 後半D。最後は静かなサビ(Q)から、いちばん高いサビE(終わりを裏切って伸ばす)へ
    const { tr = 3, trE = tr } = s.peak || {}, I = ['I', 'C', 0, { half: 1 }], V = ['V', 'V', 2], P = ['P', 'P', 1], C = ['C', 'C', 3], D = ['C', 'D', 4, { tr }], Q = ['Q', 'C', 0], Qh = ['Q', 'C', 0, { half: 1 }], E = ['C', 'E', 4, { tr: trE }];
    const all = [[I, V, C, E], [I, V, P, C, E], [I, V, P, C, D, Qh, E], [I, V, P, C, D, Q, E], [I, V, P, C, D, V, Qh, E], [I, V, P, C, D, V, Q, E], [I, V, P, C, D, V, P, Q, E], [I, V, P, C, D, V, P, C, Q, E], [I, V, P, C, D, V, P, C, D, Q, E]].map(f => f.filter(x => s.parts[x[1]])), len = f => f.reduce((a, [, p, , o]) => a + s.parts[p].ch.trim().split(/\s+/).length * (s.feel || 1) * (o?.half ? 0.5 : 1), 0) * s.bpb * 60 / s.bpm;
    return all.sort((a, b) => Math.abs(len(a) - target) - Math.abs(len(b) - target))[0];
  }
  const I = ['I', 'C', 0, { half: 1 }], V = ['V', 'V', 2], P = ['P', 'P', 1], C = ['C', 'C', 3], Q = ['Q', 'C', 0], Qh = ['Q', 'C', 0, { half: 1 }], L = ['C', 'C', 4], T = ['C', 'C', 4, { tr: s.lift ?? 2 }], O = ['O', 'C', 4, { from: 1, tr: s.lift ?? 2 }];
  const all = [[I, V, C, Qh, T], [I, V, P, C, Qh, T], [I, V, P, C, Q, T, O], [I, V, P, C, Q, L, T, O], [I, V, P, C, V, P, C, Q, T, O], [I, V, P, C, V, P, C, Q, L, T, O], [I, V, V, P, C, V, P, C, Q, P, L, T, O]].map(f => f.filter(x => s.parts[x[1]]));
  const len = f => f.reduce((a, [, p, , o]) => a + s.parts[p].ch.trim().split(/\s+/).length * (s.feel || 1) * (o?.half || o?.from ? 0.5 : 1), 0) * s.bpb * 60 / s.bpm; return all.sort((a, b) => Math.abs(len(a) - target) - Math.abs(len(b) - target))[0];
}
// 最後のサビ = 後半Dの6小節目まで + 終わりを裏切る結び。結びを書いていない曲は、ここから選ぶ
const END = {
  major: [['F_G Ab Bb C C', '15.4 14.4 12.4 14.4 | 15.12 -.4 | 14.6 15.2 16.8 | 15.12 -.4 | 15.12 -.4'], ['Dm7_G Am7 F_G C C', '13.4 15.4 14.4 12.4 | 12.12 -.4 | 13.6 15.2 14.8 | 15.12 -.4 | 15.12 -.4'], ['F_Fm C/E_Am7 Dm7_G C C', '15.8 13.8 | 12.6 14.2 15.8 | 13.4 15.4 14.8 | 15.12 -.4 | 15.12 -.4']],
  minor: [['F_G F G Am Am', '15.8 14.4 12.4 | 15.12 -.4 | 14.8 14.4 12.4 | 15.12 -.4 | 15.12 -.4'], ['Dm7_E7 F G Am Am', '13.4 15.4 14.8 | 15.12 -.4 | 14.6 15.2 16.8 | 15.12 -.4 | 15.12 -.4'], ['F_G E7/G#_Am F_G Am Am', '13.4 15.4 14.8 | 14.6 16.2 15.8 | 13.4 15.4 14.8 | 15.12 -.4 | 15.12 -.4']],
};
const END3 = { major: [['Dm7 G Ab Bb C C', '13.4 15.4 14.4 | 14.8 12.4 | 15.12 | 14.4 15.4 16.4 | 15.10 -.2 | 15.8 -.4']], minor: [['F G F G Am Am', '15.8 13.4 | 14.8 12.4 | 15.12 | 14.4 15.4 16.4 | 15.10 -.2 | 15.8 -.4']] };
export const ending = (D, [ch, m]) => ({ ...D, ch: D.ch.trim().split(/\s+/).slice(0, 6).join(' ') + ' ' + ch, m: D.m.split('|').slice(0, 6).map(x => x.trim()).join(' | ') + ' | ' + m });
export function setup(o) { const st = STYLES[o.style], s = { bpb: st.bpb || 4, feel: st.feel || 1, mode: st.mode, bpm: st.bpm, seed: 1, ...o }; if (s.parts.D && !s.parts.E) s.parts = { ...s.parts, E: ending(s.parts.D, s.end || (k => k[s.seed % k.length])((s.bpb === 3 ? END3 : END)[s.mode === 'minor' ? 'minor' : 'major'])) }; s.riff ||= (s.bpb === 3 ? RIFF3 : RIFFS)[s.seed % (s.bpb === 3 ? RIFF3 : RIFFS).length]; s.form ||= formFor(s, s.target); return s; }
export function compose(o) { const spec = setup(o), F = arrange(spec); return { spec, F }; }
export function produce(o, only) { // only=[始まり, 小節数]: 試し聴き用に一部だけ作る
  const { spec, F } = compose(o), S = new Song(spec.bpm, F.end, spec.bpb, spec.parts.D ? 3.6 : 3.4), more = gatesOf(S, F, spec); let g = []; Object.defineProperty(S, 'gates', { get: () => g, set: v => { g = [...more, ...v]; } });
  const opt = play(S, F, spec.style); finale(S, F, spec); S.levels = levelsOf(S, F, spec, SR); return { S, F, spec, opt };
}
// 主旋律を1列(16分)1文字で書き出す。効果音の音程を、その瞬間の旋律に合わせるのに使う。0=56番の音(ラ♭)、.=休み
export function tuneOf(F) {
  const t = Array(F.end * F.N).fill('.'); for (const q of F.secs) for (const n of q.ev || []) for (let k = 0; k < n.L; k++) { const r = q.at * F.N + n.st + k; if (r >= 0 && r < t.length) t[r] = Math.max(0, Math.min(35, n.m - 56)).toString(36); } return t.join('');
}
export const render = (o, prog) => { const r = produce(o); prog?.(0.7); const pcm = r.S.render(r.opt); prog?.(1); return { ...r, pcm }; };
// サビだけを短く作る(聴き比べ用)。倍の長さで数える曲は、前半だけにして待ち時間を抑える
export const preview = o => render({ ...o, form: [['C', 'C', 3], ...(o.parts.D && !(o.feel > 1) ? [['C', 'D', 4, { tr: o.peak?.tr ?? 3 }]] : [])] });
export const sectionsOf = F => F.secs.map(q => ({ bar: q.at, len: q.n, label: q.part === 'D' || q.part === 'E' ? 'D' : q.nm, energy: [0.2, 0.42, 0.62, 0.88, 1][q.e] }));
// おまかせ作曲。通しで並べた時にも法則が守られているかを確かめ、破れていたら歌(V)とせり上がり(P)を引き直す。サビは hook で決まるので変わらない
export function invent(o) { let s; for (let i = 0; i < 6; i++) { s = draft({ ...o, retry: i }); const { spec, F } = compose(s); if (!laws(spec, F).length) break; } return s; }
