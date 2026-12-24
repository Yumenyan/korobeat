// 設計図の旋律と和音から、編曲がそのまま使える時間割を作る。おまかせ作曲の旋律は invent.js が作る
import { alter, chord, clash, degree, low, mod, pcs, shift, voice, SCALE } from './theory.js'; export { clash };

// 使う音の段。ヨナ抜きなどの5音の音階では、抜けた音をまたいで「隣」になる
export const LADDER = { full: [1, 2, 3, 4, 5, 6, 7], yona: [1, 2, 3, 5, 6], ritsu: [1, 3, 4, 5, 7], miyako: [1, 2, 3, 5, 6] };
export const home = d => [0, 2, 4].includes(mod(d - 1, 7));
export const rung = (d, l) => { const a = LADDER[l], k = a.indexOf(mod(d - 1, 7) + 1); return k < 0 ? null : Math.floor((d - 1) / 7) * a.length + k; };
// 2音のつながり: 0=同じ音 1=隣 2=主和音どうしの跳躍 null=使わない動き
export function move(a, b, l = 'full', ma, mb) { if (a === b) return 0; const x = rung(a, l), y = rung(b, l); if (x == null || y == null) return null; if (Math.abs(x - y) === 1 && (ma == null || Math.abs(ma - mb) <= (l === 'full' ? 2 : 4))) return 1; return home(a) && home(b) && Math.abs(a - b) <= 7 ? 2 : null; }

// 区間どうしのつなぎ: a の音から b の歌い出しへ、隣の音(または主和音の跳躍1回)でちょうど n 音で渡る
export function link(a, b, n, l = 'full') {
  let Q = [[a]]; for (let i = 0; i < n; i++) Q = Q.flatMap(p => [-7, -5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5, 7].map(j => p.at(-1) + j).filter(d => { const mv = move(p.at(-1), d, l); return mv != null; }).map(d => [...p, d])).sort((x, y) => sc(x) - sc(y)).slice(0, 60);
  function sc(p) { let s = Math.abs(p.at(-1) - b) * 0.8; p.forEach((d, i) => { if (!i) return; const j = d - p[i - 1]; s += !j ? 0.7 : Math.abs(j) > 1 ? 1.2 + Math.abs(j) * 0.15 + (i === 1 ? 1.5 : 0) : 0; if (i > 1 && j && j === p[i - 2] - p[i - 1]) s += 1; }); return s; }
  const R = Q.filter(p => { const mv = move(p.at(-1), b, l); return mv != null && mv < 2; }).sort((x, y) => sc(x) + (x.at(-1) < b ? -0.4 : x.at(-1) === b ? 0.6 : 0) - sc(y) - (y.at(-1) < b ? -0.4 : y.at(-1) === b ? 0.6 : 0)); return R[0]?.slice(1) || null;
}

// "5.3 6.2 -.4 8.6" = 度数.長さ(16分音符の数)。"-"は休み、#5 b7 は半音の変化。長さは小節をまたいでよい(食い)
export const parse = s => { let st = 0; const ev = []; for (const k of s.trim().split(/[\s|]+/)) { const m = /^(?:([#b]?)(-?\d+)|(-))\.(\d+)$/.exec(k); if (!m) throw new Error('note ' + k); const L = +m[4]; if (!m[3]) ev.push({ st, L, d: +m[2], a: m[1] === '#' ? 1 : m[1] === 'b' ? -1 : 0 }); st += L; } return { ev, len: st }; };

// 小節の和音 "F_G" (半分ずつ) を区切りの列にする
export const segments = (bars, N) => { const o = []; bars.forEach((b, i) => { const q = b.split('_'), L = N / q.length; q.forEach((c, k) => o.push({ st: i * N + (k ? Math.round(k * L / 2) * 2 : 0), L: 0, c })); }); o.forEach((s, i) => s.L = (o[i + 1]?.st ?? bars.length * N) - s.st); return o; };
const segAt = (sg, st) => { let r = sg[0]; for (const s of sg) if (s.st <= st) r = s; return r; };
// 食って入る音は次の和音の音として扱う
const chordFor = (sg, st, L) => { const a = segAt(sg, st), z = a.st + a.L, over = st + L - z; return over >= 2 && over >= (z - st) * 0.75 ? segAt(sg, Math.max(z, st)).st === a.st ? segAt(sg, z).c : segAt(sg, z).c : a.c; };
// 度数を実際の高さにする。和音に合わせて半音動く音(導音など)もここで決まる
export const fit = (ev, sg, K) => ev.map(e => ({ ...e, m: degree(K.tonic, K.scale, e.d) + (e.a || 0) + alter(chordFor(sg, Math.max(0, e.st), e.L), K)[mod(e.d - 1, 7)] }));
// 3度下を中心にしたハモリ。伸ばす音は和音の音に合わせ、旋律と同じリズムで動く
export function harmonize(ev, sg, { tonic, scale }) { let pv = null; return ev.map(e => { const p = pcs(chordFor(sg, Math.max(0, e.st), e.L)), ds = new Set(scale.map(x => mod(x + tonic, 12))), c = []; for (let k = 3; k <= 9; k++) { const m = e.m - k, q = mod(m, 12), inC = p.includes(q); if (!inC && !ds.has(q) || !inC && p.some(x => mod(q - x, 12) === 1)) continue; c.push([m, Math.abs(k - 3.5) + (inC ? 0 : e.L >= 4 ? 4 : 1.2) + (pv ? Math.abs(m - pv) * 0.25 : 0)]); } const m = c.sort((a, b) => a[1] - b[1])[0]?.[0] ?? e.m - 12; pv = m; return { st: e.st, L: e.L, m }; }); }

// 歌の休みに入れる短い返事。直前の音から次の歌い出しまでを、隣の音だけで橋渡しする
function reply(ev, len, hook, sg, K, lad) {
  const out = []; ev.forEach((e, i) => {
    const nx = ev[i + 1], a = e.st + Math.min(e.L, 6), z = nx ? nx.st : len, room = z - a; if (room < 6 || !nx) return; const n = Math.min(3, room - 2 >> 1), w = link(e.d, nx.d, n, lad); if (!w) return; const s0 = Math.ceil((z - n * 2) / 2) * 2;
    fit(w.map((d, k) => ({ st: s0 + k * 2, L: 2, d })), sg, K).forEach((q, k) => out.push({ ...q, L: k === n - 1 ? 1 : 2 }));
  }); return out;
}

const REST = 'I';
// 曲の設計図(spec)から、編曲がそのまま使える時間割を作る
// spec = { key:'D', mode, bpb, feel, parts:{V,P,C,D,E}, form:[[名前,部分,盛り上がり,{half,tr,from}]], riff }
//  C=サビの前半 D=サビの後半(主題が違う景色で戻る) E=最後のサビ。部分の up は、その部分へ入る弱起(入った先の調の度数)
export function arrange(spec) {
  const N = spec.bpb * 4, feel = spec.feel || 1, scale = SCALE[spec.mode] || SCALE.major;
  // 和音は ハ長調/イ短調 で書き、ここで目的の調へ移す
  const key0 = mod(chord(spec.key, 4)[0], 12) + 60, parts = {}, mv = c => c.split('_').map(x => shift(x, key0 - (spec.mode === 'major' ? 60 : 69))).join('_');
  for (const k in spec.parts) {
    const P = spec.parts[k], q = parse(P.m), x = e => ({ ...e, st: e.st * feel, L: e.L * feel }); const ch = P.ch.trim().split(/\s+/).map(mv).flatMap(c => feel > 1 && !c.includes('_') ? Array(feel).fill(c) : feel > 1 ? c.split('_') : [c]);
    if (q.len * feel !== ch.length * N) throw new Error(`${k}: 旋律${q.len * feel / N}小節と和音${ch.length}小節が合わない`); parts[k] = { ch, ev: q.ev.map(x), n: ch.length, up: P.up ? parse(P.up) : null };
  }
  // サビの平均が F5 あたりに来るオクターブを選ぶ。後半で調が上がる曲は、いちばん高い音が届く範囲に収める
  const C = parts.C, avg = C.ev.reduce((a, e) => a + degree(key0, scale, e.d) * e.L, 0) / C.ev.reduce((a, e) => a + e.L, 0); let tonic = key0; for (const o of [12, 24, -12]) if (Math.abs(avg + o - (spec.center || 78)) < Math.abs(avg + tonic - key0 - (spec.center || 78))) tonic = key0 + o; if (parts.D) { const top = Math.max(...spec.form.filter(f => f[1] in parts && f[2] > 0).flatMap(([, p, , o]) => parts[p].ev.map(e => degree(0, scale, e.d) + (o?.tr || 0)))); tonic = key0; while (tonic + top > 91) tonic -= 12; while (tonic + top + 12 <= 91) tonic += 12; } if (spec.tonic) tonic = spec.tonic; const K = { tonic, scale }, flow = !parts.D || spec.flow;
  const secs = [], bars = []; let at = 0;
  for (const [nm, part, e, o = {}] of spec.form) {
    const P = parts[part], from = o.from ? P.n / 2 : 0, n = o.half || o.from ? P.n / 2 : P.n, tr = o.tr || 0, mute = nm === REST || !!o.mute, a = from * N, K2 = { tonic: K.tonic + tr, scale }, ch = P.ch.slice(from, from + n).map(c => c.split('_').map(x => shift(x, tr)).join('_')), sg = segments(ch, N);
    let ev = fit(P.ev.filter(v => v.st >= a && v.st < a + n * N).map(v => ({ ...v, st: v.st - a, L: Math.min(v.L, a + n * N - v.st) })), sg, K2);
    if (o.half) { const cl = e => clash(mod(e.m, 12), segAt(sg, e.st).c), i = ev.findLastIndex(e => e.st >= (n - 1) * N && e.L >= 3 * feel && home(e.d) && !cl(e)); if (i > 0) { ev = ev.slice(0, i + 1); ev[i].L = Math.min(n * N - ev[i].st, 8 * feel); } }
    const q = { nm, part, at, n, e, tr, mute, ch, sg, K: K2, ev, idx: secs.filter(q => q.nm === nm).length, spb: N }; secs.push(q); at += n;
  }
  // 区間の縫い目: 前の着地から次の歌い出しまで、隣の音をたどる弱起で渡す
  const lad = spec.ladder || 'full'; secs.forEach((q, i) => {
    const pv = secs[i - 1]; if (!pv) return; if (!flow) return enter(q, pv, parts[q.part].up); const a = pv.ev.at(-1), b = q.ev.find(e => e.st >= 0), z = pv.n * N, u = 2 * feel, room = z - a.st, psg = pv.sg.map(s => ({ ...s, st: s.st - z })); let best = null;
    for (const n of [2, 3, 4, 5, 1]) if (room - n * u >= 2 * feel) for (let t = b.d - 9; t <= b.d + 9; t++) {
      if (Math.abs(degree(pv.K.tonic, scale, t) - b.m) > 2) continue; const w = link(a.d, t, n, lad); if (!w) continue; const f = fit(w.map((d, k) => ({ st: (k - n) * u, L: u, d })), psg, pv.K), j = Math.abs(f.at(-1).m - b.m); if (j > 2) continue; let ok = true; [a, ...f].forEach((e, k, x) => { if (k && move(x[k - 1].d, e.d, lad, x[k - 1].m, e.m) == null) ok = false; }); if (!ok) continue;
      const s = Math.abs(n - 2.4) + (j ? 0 : 0.8) + (f.at(-1).m < b.m ? 0 : 0.5) + f.filter(e => clash(mod(e.m, 12), segAt(psg, e.st).c)).length * 0.5 + w.filter((d, k) => d === (k ? w[k - 1] : a.d)).length * 0.5; if (!best || s < best.s) best = { s, f, n };
    }
    if (!best) return; const lim = z - best.n * u; a.L = Math.min(a.L, lim - a.st); q.ev = [...best.f, ...q.ev];
  });
  // 用意した弱起で入る。調が変わる時は、直前の半小節を行き先の属和音に差し替えて、転調を必然にする
  function enter(q, pv, up) {
    const z = pv.n * N, u = q.mute || q.e < 1 ? [] : up?.ev || [], st0 = z - (up?.len || 0) * feel, last = pv.sg.at(-1);
    if (q.tr !== pv.tr && q.part !== 'V' && q.e > 0) { const h = z - N / 2, v = shift(spec.mode === 'major' ? 'G7' : 'E7', key0 - (spec.mode === 'major' ? 60 : 69) + q.tr), over = pv.ev.filter(e => e.st + e.L > h && e.st < st0); if (!over.some(e => clash(mod(e.m, 12), v))) { if (last.st < h) { last.L = h - last.st; pv.sg.push({ st: h, L: N / 2, c: v }); } else { last.st = h; last.L = N / 2; last.c = v; const b = pv.sg.at(-2); if (b) b.L = h - b.st; } pv.ch[pv.n - 1] = pv.ch[pv.n - 1].split('_')[0] + '_' + v; } }
    if (!u.length) return; const psg = pv.sg.map(s => ({ ...s, st: s.st - z })); pv.ev = pv.ev.filter(e => e.st < st0); const a = pv.ev.at(-1); if (a) a.L = Math.min(a.L, st0 - a.st); q.ev = [...fit(u.map(e => ({ ...e, st: st0 - z + e.st * feel, L: e.L * feel })), psg, q.K), ...q.ev];
  }
  const hook = parts.C.ev.filter(e => e.st < 2 * N); let pv = null;
  secs.forEach((q, si) => {
    q.har = harmonize(q.ev, q.sg, q.K); const nx = secs[si + 1], all = nx ? [...q.ev, ...nx.ev.filter(e => e.st < 8).slice(0, 1).map(e => ({ ...e, st: e.st + q.n * N, d: e.d }))] : q.ev; q.rep = q.mute ? [] : reply(all, q.n * N, hook, q.sg, q.K, lad);
    q.sg.forEach(s => { s.v = pv = voice(s.c, pv); s.n = low(s.c); });
    for (let i = 0; i < q.n; i++) bars.push({ nm: q.nm, sec: q, i, n: q.n, e: q.e, idx: q.idx, last: i === q.n - 1, segs: q.sg.filter(s => s.st >= i * N && s.st < (i + 1) * N).map(s => ({ ...s, st: s.st - i * N })) });
  });
  if (parts.D && flow) for (const q of secs) if ('VQ'.includes(q.nm)) { q.ev = q.ev.filter(e => e.st >= 0); q.har = q.har.filter(e => e.st >= 0); }
  const flat = bars.flatMap(b => b.segs); flat.forEach((s, i) => s.nx = flat[i + 1] || flat[i]); bars.forEach((q, b) => { q.next = bars[b + 1] || null; q.c = q.segs[0].c; q.lift = q.last && !!q.next && q.next.e > q.e; });
  // 反復音形: 和音をなぞらず、同じ音を居座らせて下の和音だけが動く。濁る音だけ直す
  const rf = parse(spec.riff || '8.3 8.3 9.2 8.2 5.6'); if (rf.len % N) throw new Error('riff'); const riff = b => { const q = bars[b], u = rf.len / N, k = (q.i % u) * N; return fit(rf.ev.filter(e => e.st >= k && e.st < k + N).map(e => ({ ...e, st: e.st - k })), q.segs, q.sec.K); };
  return { secs, bars, end: at, N, K, riff, last: secs.at(-1) };
}

// 法則の点検。鳴る順に全部の音を見て、耳に引っかかる所を返す。基本は「隣へ進む・和音に沿って跳ぶ」。跳んだ先が和音の外でも、すぐ隣へほどけるなら認める
export function laws(spec, F) {
  const o = [], N = F.N, feel = spec.feel || 1, at = (q, e) => e.st < 0 ? null : chordFor(q.sg, e.st, e.L), all = F.secs.flatMap((q, i) => q.ev.map(e => ({ ...e, q, c: at(q, e) || F.secs[i - 1].sg.at(-1).c, w: `${q.nm}${q.part}${(e.st / N + 1).toFixed(2)}` })));
  all.forEach((e, i) => {
    const a = all[i - 1], n = all[i + 1], inC = x => pcs(x.c).includes(mod(x.m, 12)); if (e.L >= 4 * feel && clash(mod(e.m, 12), e.c) && !(n && Math.abs(n.m - e.m) <= 2 && n.m !== e.m && e.L <= 6 * feel && inC(n))) o.push(`${e.w} 長い${e.a > 0 ? '#' : e.a < 0 ? 'b' : ''}${e.d}が${e.c}と濁る`);
    if (!a) return; const j = Math.abs(e.m - a.m), far = a.q !== e.q && (a.q.e < 1 || e.q.e < 1 || e.q.nm === 'V') || (a.q === e.q ? 0 : a.q.n * N) + e.st - a.st - a.L >= 4 * feel; if (far) return; if (j > 12 || j === 11 || j === 10 || j === 6 && !(inC(a) && inC(e))) o.push(`${e.w} ${a.d}→${e.d} 歌いにくい跳躍${j}`); else if (j > 5 && !inC(e) && !(n && Math.abs(n.m - e.m) <= 2)) o.push(`${e.w} ${a.d}→${e.d} 和音の外へ跳ぶ`);
  });
  const ms = k => F.secs.filter(q => q.part === k && !q.mute && q.e > 0).flatMap(q => q.ev.map(e => e.m)), avg = k => { const x = F.secs.find(q => q.part === k && !q.mute && q.e > 0); return x ? x.ev.reduce((s, e) => s + e.m * e.L, 0) / x.ev.reduce((s, e) => s + e.L, 0) : null; }; if (spec.parts.D) { const d = ms('D').length ? 'D' : 'E'; if (!(Math.max(...ms(d)) > Math.max(...ms('C')))) o.push('後半で頂点が上がらない'); if (avg(d) < avg('C') + 1) o.push('後半が持ち上がらない'); }
  for (const k of ['C', 'D', 'E']) { const q = F.secs.find(s => s.part === k && !s.mute && s.e > 0); if (q && k !== 'C' && !home(q.ev.at(-1).d)) o.push(`${k} 着地が${q.ev.at(-1).d}`); }
  return o;
}
