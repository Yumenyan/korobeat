// おまかせ作曲。主題のリズムと和音を選び、その上を歩く線を何本も引いて、いちばん耳に残るものを採る。同じ種(seed)からは必ず同じ曲ができる。
//  作り方: ①2小節の主題を決める(歌い出しの跳躍・同じ音の連打・休み・もたれかかる音のどれかを顔にする) ②3・5小節目で、同じ形を高さを変えて繰り返す
//  ③サビの後半(D)では、同じ主題が違う和音・違う調・違う高さで戻り、頂点は後ろに来る ④語り(V)は主題のリズムを低い所で先に匂わせ、せり上がり(P)は一段ずつ上る
//  音の動き: 基本は隣へ進む。跳ぶ時は和音の音へ。和音の外の音は、すぐ隣へほどける時だけ強く鳴らす
import { alter, clash, degree, mod, pcs, rng, SCALE } from './theory.js'; import { home, rung } from './melody.js'; import { STYLES } from './styles.js';
export const MOODS = [
  { id: 'bright', name: '明るい', mode: 'major', styles: ['house', 'chip', 'future', 'city'] }, { id: 'sad', name: '切ない', mode: 'minor', styles: ['future', 'trance', 'ballad', 'liquid', 'city'] },
  { id: 'cool', name: 'かっこいい', mode: 'minor', styles: ['electro', 'euro', 'rock', 'ice', 'trance'] }, { id: 'fierce', name: '激しい', mode: 'minor', styles: ['hard', 'iron', 'rock', 'euro'] },
  { id: 'calm', name: 'おだやか', mode: 'major', styles: ['lofi', 'bossa', 'ballad', 'city'] }, { id: 'mystic', name: 'ふしぎ', mode: 'minor', styles: ['deep', 'wa', 'sand', 'waltz', 'liquid'] },
  { id: 'grand', name: '壮大', mode: 'minor', styles: ['epic', 'trance', 'ice', 'wa'] }, { id: 'funny', name: 'おどけた', mode: 'minor', styles: ['circus', 'chip', 'waltz'] },
];
export const pickOf = (r, a) => a[Math.floor(r() * a.length)];

// 和音はハ長調/イ短調で書く。サビは [前半, 後半, 後半の転調の候補]。後半は同じ主題の下で和音の行き先が変わる
const PRG = {
  major: {
    C: [['C G Am7 F C/E F Dm7 G', 'F G E7/G# Am7 F F#dim7 C/G_G7 C', [2, 3]], ['FM7 G Em7 Am7 FM7 C/E D7 G', 'FM7 G/F Em7 C7 F Fm C/G_G7 C', [0, 2, 3]], ['C E7 Am C7 F C/E Dm7 G', 'C G/B Am7 C/G F G/F Dm7_G7 C', [1, 2, 4]], ['F C/E Dm7 C F C/E Bb G', 'Dm7 Em7 F G F/A G/B F_G C', [2, 4]], ['Am7 Em7 F C Am7 Em7 F G', 'F G C/E Am7 Dm7 E7 F_G C', [2, 3, 5]], ['C Bb F C Am7 Bb F G', 'F G Am7 Em7 F Fm Ab_Bb C', [2, 3]], ['Dm7 G Em7 A7 Dm7 G F G', 'F Em7 Dm7 C/E F F#dim7 C/G_G C', [1, 2, 4]], ['C Dm7 C/E F G Am7 F G', 'Am7 G F C/E Dm7 E7 F_G C', [2, 4]]],
    V: ['C Em7 F C Am7 Em7 Dm7 G', 'C F C G Am7 F Dm7 G', 'CM7 A7 Dm7 G7 CM7 Am7 Dm7 G7', 'Am7 F C G Am7 F Dm7 G', 'C G/B Am7 Em7 F C/E Dm7 G', 'C Am7 F G C Am7 F G'], P: ['F G Em7 Am7', 'Dm7 Em7 F G', 'Am7 Em7 F Gsus4', 'F Fm Em7 G7', 'F G F/A G/B'],
  },
  minor: {
    C: [['Am F Dm7 E7 Am C F E7', 'F G Am C Dm7 F E7 Am', [0, 1, 2]], ['F G Am Em F G C E7', 'Dm7 G C F Dm7 E7 F_G Am', [0, 2, 3]], ['Am G F C Dm7 Am F G', 'F C G Am F C E7/G# Am', [0, 1, 3]], ['Dm7 G C Am Dm7 G F E7', 'F G Em7 Am F C/E Bm7b5_E7 Am', [1, 2, 3]], ['Am Em7 F G Am Em7 Dm7 E7', 'F Em7 Dm7 C F G E7 Am', [0, 2, 4]], ['Am C G F Am C Dm7 E7', 'Am Em F C Dm7 F E7/G# Am', [1, 2, 3]], ['F C G Am F C Bm7b5 E7', 'Am F C G/B F G F_E7 Am', [2, 3, 4]], ['Am Dm7 G C F Dm7 Bm7b5 E7', 'F G C E7/B Am F G_E7 Am', [0, 1, 2]]],
    V: ['Am F Am G Am F Dm7 E7', 'Am Em7 F C Dm7 Am F E7', 'Am G F E7 Am G F G', 'Am Dm7 Am E7 Am Dm7 F E7', 'Am Am F F C C G E7'], P: ['F G Am E7', 'Dm7 Em7 F E7', 'F F G G', 'Dm7 F G E7'],
  },
};
// リズムの部品(16分音符の数)。- は休み、! はそこへ跳び上がる、~ はもたれかかる音(次で隣へほどける)、= は同じ音の連打
const HOOK = {
  4: [
    { k: 'leap', a: '2 6! 2= 2 2 2', b: '10 -6' }, { k: 'leap', a: '4 8! 2 2', b: '6~ 2 4 -4' }, { k: 'leap', a: '2 2 6! 2 4', b: '4 2 2 4 -4' }, { k: 'rep', a: '2 2= 2= 2 4! 4', b: '6~ 2 4 -4' }, { k: 'rep', a: '4 2= 2= 4! 4', b: '4~ 8 -4' }, { k: 'rep', a: '2 2= -2 2= 2 2 4', b: '4 2 2 4 -4' },
    { k: 'long', a: '8 4 4', b: '12 -4' }, { k: 'long', a: '6 6 4', b: '6 6~ -4' }, { k: 'long', a: '6 2 8!', b: '10 -2 2 2' }, { k: 'call', a: '-2 2 2= 2 4! 4', b: '6 2 4 -4' }, { k: 'call', a: '-4 2 2 4! 4', b: '4~ 4 4 -4' }, { k: 'call', a: '-2 2 2 2 6! 2', b: '8 -8' },
    { k: 'syn', a: '3 3 2 4! 4', b: '3 3 6~ -4' }, { k: 'syn', a: '3 3= 2 6! 2', b: '4 -2 2 4 -4' }, { k: 'syn', a: '3 1= 2 2 4! 4', b: '4~ 2 2 4 -4' }, { k: 'stab', a: '2 -2 2= 4! -2 2 2', b: '2 -2 2 4 -6' }, { k: 'stab', a: '3 1= -2 2 -2 4! -2', b: '2 2 -2 6 -4' }, { k: 'stab', a: '2 2= -4 2= 2 4', b: '8 -8' },
  ],
  3: [{ k: 'long', a: '6! 2 4', b: '8 -4' }, { k: 'leap', a: '4 8!', b: '4~ 4 -4' }, { k: 'rep', a: '4 4= 4!', b: '6 2 4' }, { k: 'syn', a: '2 -2 2= -2 4!', b: '6~ 2 4' }, { k: 'call', a: '2 2 2 2 4!', b: '8 -4' }, { k: 'long', a: '4~ 2 6!', b: '8 4' }],
};
const PART = {
  4: { V: [['-4 2 2 4 4', '10 -6'], ['-2 2 2= 2 2 2 4', '6 2 4 -4'], ['6 2 4 4', '8 -8'], ['4 2= 2 4 4', '4 2 2 4 -4'], ['2 2= -2 2= 4 -4', '6 2 -8'], ['3 1= 2 2 4 4', '3 3 6 -4']], P: ['4 2 2 8', '6 2 4 4', '2 2= -4 2= 2 4', '4 2 2 4 4', '3 3 2 8'], run: ['4 2 2 4 4', '6 2 4 4', '4 4 4 4', '2 2 4 4 4'], open: ['8 -8', '6 2 4 -4', '10 -6', '4~ 4 4 -4'], end: '12 -4', cut: '4 4 -8' },
  3: { V: [['4 2 2 4', '8 -4'], ['6 2 4', '6 2 -4'], ['4 4 4', '8 -4']], P: ['4 2 2 4', '6 2 4'], run: ['4 4 4', '6 2 4', '2 2 4 4'], open: ['8 -4', '4~ 4 -4'], end: '10 -2', cut: '4 4 -4' },
};
const LIKE = { house: 'leap syn rep', chip: 'rep syn leap', future: 'leap stab syn', city: 'syn call', trance: 'leap long rep', ballad: 'long leap', liquid: 'long leap', electro: 'stab rep', euro: 'syn rep leap', rock: 'leap syn call', ice: 'leap long', hard: 'rep stab', iron: 'stab rep', lofi: 'call syn', bossa: 'call syn', deep: 'long call', wa: 'long leap', sand: 'long syn', waltz: '', epic: 'long leap', circus: 'syn rep' };
const cells = (s, st, x) => { const o = []; for (const t of s.split(' ')) { const m = /^(-?)(\d+)([!~=]?)$/.exec(t), L = +m[2]; if (!m[1]) o.push({ st, L, f: m[3], ...x }); st += L; } return o; };
// 8小節(または4小節)のリズムを組む。ref は「どの小節の形を思い出すか」
function lay(bars, N) { const ev = []; bars.forEach(([s, ref], i) => { const c = cells(s, i * N, { bar: i }); c.forEach((e, k) => { if (ref != null) { const src = ev.filter(x => x.bar === ref); if (src.length === c.length && k) e.ref = ev.indexOf(src[k]); } ev.push(e); }); }); ev.at(-1).last = 1; return ev; }

// 高さの線を引く(動的計画法)。plan=高さの地図 lo..hi=音域
const K0 = { major: { tonic: 0, scale: SCALE.major }, minor: { tonic: 9, scale: SCALE.minor } };
function line(r, ev, ch, N, { mode, lad, lo, hi, plan, first, land, wild = 1, fix }) {
  const K = K0[mode], bars = ch.split(' ').map(b => b.split('_')), at = st => { const b = bars[Math.min(bars.length - 1, Math.floor(st / N))]; return b[Math.min(b.length - 1, Math.floor((st % N) / (N / b.length)))]; }, len = bars.length * N, D = []; for (let d = lo; d <= hi; d++) if (rung(d, lad) != null) D.push(d);
  const pitch = (c, d) => degree(K.tonic, K.scale, d) + alter(c, K)[mod(d - 1, 7)], info = ev.map(e => { const c = at(e.st), p = pcs(c); return D.map(d => { const m = pitch(c, d); return { m, inC: p.includes(mod(m, 12)), bad: clash(mod(m, 12), c) }; }); });
  const cost = (e, i, k) => { const d = D[k], x = info[i][k], down = e.st % 8 === 0, long = e.L >= 4; let s = r() * 1.6; if (e.f === '~') s += x.inC ? 2 : 0; else if (!x.inC) s += (long ? 5 : down ? 1.6 : 0.5) + (x.bad ? long ? 40 : 2 : 0); if (e.L >= 8 && !x.inC) s += 30; s += 0.45 * Math.abs(d - plan(e.st / len)); if (!i && first != null) s += Math.abs(d - first) * 1.5; if (e.last && land) s += home(d) ? Math.abs(d - land) * 0.8 : 60; if (fix?.[i] != null) s += d === fix[i] ? 0 : 1e5; return s; };
  let S = new Map(D.map((d, k) => [k * 20 + 10, cost(ev[0], 0, k)])); const back = [];
  for (let i = 1; i < ev.length; i++) {
    const e = ev[i], p = ev[i - 1], nx = new Map(), bk = new Map(), C = D.map((d, k) => cost(e, i, k)), gap = e.st - p.st - p.L;
    for (const [key, v] of S) { const a = Math.floor(key / 20), pj = key - a * 20 - 10, A = info[i - 1][a]; D.forEach((d, k) => {
      const B = info[i][k], j = k - a, jm = Math.abs(B.m - A.m), aj = Math.abs(j); if (jm === 6 || jm > 9 && jm !== 12) return; let s = v + C[k];
      if (!j) s += e.f === '=' ? -1.5 : p.f === '~' ? 30 : e.ref != null ? 0.5 : 1.3; else if (aj === 1) s += e.f === '=' ? 6 : e.f === '!' ? 3 : 0; else { if (!B.inC) s += 14; if (p.f === '~') s += 30; s += (e.f === '=' ? 6 : e.f === '!' && j > 0 && aj >= 2 && aj <= 5 ? -2.5 : [0, 0, 0.7, 0.9, 1.5, 2.2, 3.4, 3.6][Math.min(7, aj)] * wild) + (gap ? 0 : p.L < 2 ? 3 : 0) + (Math.abs(pj) > 1 && Math.sign(pj) === Math.sign(j) ? 7 : 0); }
      if (p.f === '~') s += B.inC && jm <= 2 ? (j < 0 ? -1.5 : 0) : 12; if (Math.abs(pj) >= 3 && j && Math.sign(j) === Math.sign(pj)) s += 1.5; if (e.ref != null) s += 1.4 * Math.abs(j - ev[e.ref].j); // 思い出す形: 動き方をまねる(高さは変わってよい)
      const nk = k * 20 + 10 + Math.max(-9, Math.min(9, j)); if (!(nx.get(nk) <= s)) { nx.set(nk, s); bk.set(nk, key); }
    }); }
    if (!nx.size) return null; S = nx; back.push(bk);
    // 後の小節が動き方をまねられるように、ここまでの最善の動きを覚えておく
    if (ev[i + 1]?.bar !== e.bar) { let b = null, bs = Infinity; for (const [k, v] of S) if (v < bs) { bs = v; b = k; } let q = b; for (let k = i; k > 0; k--) { ev[k].j = q % 20 - 10; q = back[k - 1].get(q); } }
  }
  let b = null, bs = Infinity; for (const [k, v] of S) if (v < bs) { bs = v; b = k; } const out = []; for (let i = ev.length - 1; i >= 0; i--) { out.unshift(D[Math.floor(b / 20)]); if (i) b = back[i - 1].get(b); } return { d: out, s: bs / ev.length };
}
// 覚えやすさ: 主題に使う音は4〜6種類、跳躍は1〜2回、頂点は後ろ、同じ2音の往復だけにならない
function charm(ev, d, N, role) {
  const h = ev.filter(e => e.st < N * 2).length, H = d.slice(0, h), iv = H.slice(1).map((x, i) => x - H[i]), lp = iv.filter(x => Math.abs(x) > 1).length, uq = new Set(H).size; let s = Math.abs(lp - 1.6) * 0.5 + Math.max(0, 4 - uq) * 1.2 + Math.max(0, uq - 6) * 0.8; const top = Math.max(...d), pk = ev[d.indexOf(top)].st / (N * 8);
  d.forEach((x, i) => { if (i > 2 && x === d[i - 2] && d[i - 1] === d[i - 3] && x !== d[i - 1]) s += 0.25; }); if (role === 'C' || role === 'D') { if (d.filter(x => x === top).length > 4) s += 1; if (role === 'D' && (pk < 0.45)) s += 1.5; if (top - Math.min(...d) < 5) s += 1.5; } return s;
}
const text = (ev, d, len, N) => { let at = 0; const o = [], gap = z => { while (at < z) { const n = Math.min(z, (Math.floor(at / N) + 1) * N); o.push('-.' + (n - at)); at = n; } }; ev.forEach((e, i) => { gap(e.st); o.push(d[i] + '.' + e.L); at = e.st + e.L; }); gap(len); return o.join(' '); };
const bars = (m, N) => { let st = 0; return m.split(' ').map(t => { const r = (st && st % N === 0 ? '| ' : '') + t; st += +t.split('.')[1]; return r; }).join(' '); };

// サビ(前半・後半) → 語り → せり上がりの順に作る。hook が同じならサビも同じになる
export function invent({ seed = 1, style, mood, mode, key, bpm, target = 94, hook, retry = 0 } = {}) {
  let r = rng(seed * 7919 + 17); const M = MOODS.find(m => m.id === mood) || pickOf(r, MOODS); style ||= pickOf(r, M.styles); const st = STYLES[style]; mode ||= mood ? M.mode : st.mode; if (style === 'circus' || style === 'waltz' || style === 'sand') mode = mode === 'major' && style === 'circus' ? 'major' : 'minor';
  const bpb = st.bpb || 4, N = bpb * 4, G = PRG[mode], h = rng((hook ?? seed) * 104729 + 5 + (retry > 2 ? retry * 31 : 0)), lad = style === 'wa' ? (h() < 0.5 && mode === 'minor' ? 'miyako' : mode === 'major' ? 'yona' : 'ritsu') : 'full', T = PART[bpb], like = LIKE[style] || '', HK = HOOK[bpb].filter(x => !like || like.includes(x.k)), H = pickOf(h, HK.length ? HK : HOOK[bpb]), [cC, cD, trs] = pickOf(h, G.C), o0 = { mode, lad };
  const best = (R, role, rh, ch, opt, n = 14) => { let b = null; for (let i = 0; i < n; i++) { const ev = lay(rh, N), ph = R() * 6.28, sw = 0.5 + R() * 1.2, { base, top } = opt, plan = u => base + (role === 'P' ? (top - base) * u : role === 'V' ? Math.sin(u * 12.6 + ph) * sw + u * (top - base) : Math.sin(u * 25 + ph) * sw * 0.7 + (u < 0.5 ? 0.6 * u : 0.3 + (top - base) * Math.min(1, (u - 0.5) / 0.3))), x = line(R, ev, ch, N, { ...o0, ...opt, plan }); if (!x) continue; const s = x.s + charm(ev, x.d, N, role); if (!b || s < b.s) b = { s, ev, d: x.d, ch }; } return b; };
  // 5小節目は、半分の曲で主題のまま、半分の曲で形を変えて先へ進める
  const alt = h() < 0.5 ? H.a : pickOf(h, T.run), run = pickOf(h, T.run), face = pickOf(h, [[10, 13], [9, 13], [11, 14], [8, 12]]);
  const C = best(h, 'C', [[H.a], [H.b], [H.a, 0], [H.b, 1], [alt, alt === H.a ? 0 : null], [H.b, 1], [run], [pickOf(h, T.open)]], cC, { lo: 7, hi: 15, base: face[0], top: face[1] });
  const D = best(h, 'D', [[H.a], [H.b], [H.a, 0], [H.b, 1], [alt, alt === H.a ? 0 : null], [H.b, 1], [run], [T.end]], cD, { lo: 11, hi: 17, base: Math.max(13, face[0] + 2), top: 16, land: pickOf(h, [15, 15, 17]) });
  if (retry) r = rng(seed * 7919 + 17 + retry * 1013); const vr = r() < 0.45 ? [H.a.replace(/[!~]/g, ''), H.b.replace(/[!~]/g, '')] : pickOf(r, T.V), pr = pickOf(r, T.P), V = best(r, 'V', [[vr[0]], [vr[1]], [vr[0], 0], [vr[1], 1], [vr[0], 0], [vr[1], 1], [pickOf(r, T.run)], [pickOf(r, T.open)]], pickOf(r, G.V), { lo: 1, hi: 8, base: 3, top: 6 }), P = best(r, 'P', [[pr], [pr, 0], [pr, 0], [T.cut]], pickOf(r, G.P), { lo: 4, hi: 11, base: 5, top: 10 });
  const cv = (x, ch) => ({ ch, m: bars(text(x.ev, x.d, ch.split(' ').length * N, N), N) }), step = (d, n) => { for (let k = d + Math.sign(n), c = Math.abs(n); ; k += Math.sign(n)) if (rung(k, lad) != null && !--c) return k; }, into = (d, from, up) => { const s = from + up <= d ? -1 : 1, a = step(d, 2 * s); return Math.abs(a - from - up) > 4 ? '' : `${a}.2 ${step(d, s)}.2`; }, pc = cv(C, cC), pd = cv(D, cD);
  // 弱起: 直前の音から無理なく届く時だけ、隣の音をたどって入る(半音の転調は、だいたいの段数に直して比べる)
  const wantD = h() < 0.6, wantC = r() < 0.4, tr = pickOf(h, trs), trE = Math.min(4, tr + pickOf(h, [0, 0, 1, 2])); if (wantD) pd.up = into(D.d[0], C.d.at(-1), -Math.round(tr * 0.6)); if (wantC) pc.up = into(C.d[0], P.d.at(-1), 0); const hit = pickOf(h, [4, 6, 6]);
  const B = Math.round(bpm || Math.round(st.bpm * (0.94 + r() * 0.14)));
  return { v: 2, style, mode, bpb, feel: st.feel || 1, ladder: lad, bpm: B, key: key || pickOf(r, ['A', 'Bb', 'B', 'C', 'Db', 'D'].slice(0, Math.max(2, 7 - trE))), seed: 1 + Math.floor(r() * 97), hookSeed: hook ?? seed, target, peak: { tr, trE: Math.max(tr, trE), hit, br: h() < 0.6 ? [hit - 1] : [] }, parts: { V: cv(V, V.ch), P: cv(P, P.ch), C: pc, D: pd } };
}
// 曲名の案
const W1 = ['夜明けの', '透明な', '最後の', '星屑の', '雨上がりの', 'きみと', 'はじまりの', '真昼の', '名もなき', '眠らない', '銀色の', 'とびきりの', '遠い日の', '逆さまの', '秘密の'], W2 = ['スケッチ', 'エンドロール', 'プリズム', 'ジャーニー', '約束', 'ステップ', 'サイン', '方程式', 'メロディ', 'カレイド', 'パルス', '坂道', 'フライト', '残像', 'ポケット'];
export const nameOf = seed => { const r = rng(seed * 31 + 7); return pickOf(r, W1) + pickOf(r, W2); };
