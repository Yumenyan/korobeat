// 振り付け式のコース作り(HARDとEXPERT)。型を並べるのではなく、先に曲の音へ「動き」を割り当て、その動きをしないと通れない道をあとから敷く。
//  HARD   : 8分音符まで拾う。端から端への大きな振り、広い蛇行、跳んだ先での着地ずらし。仕掛けは少なく、道そのもので動かす
//  EXPERT : 16分音符まで拾う。細かい刻みと大振りの切り返し、空中の浮き壁を縫う跳躍、滑空中の連続避け
//  trick  : 0〜1。上のレベルほど増える、初見殺しの度合い。行き止まりの脇道、行き過ぎると当たる柱、直前に現れる床、着地直後の切り返し
// 同じ名前の区間は同じ振り付け(左右は反転)で帰ってくるので、覚えれば必ず解ける
import { LANES, emptyGrid, mulberry, OBJ, FLOOR } from './format.js';
import { solve } from './rules.js';
import { accents, checkpoints, finishGems, accentTiles, stage } from './generator.js';
const cl = l => Math.max(0, Math.min(LANES - 1, l)), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const hash = (s, n) => { let h = 2166136261 ^ n; for (const ch of String(s)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return (h ^ h >>> 15) >>> 0; };
const GIM = { garden: 'RPD', paper: 'DRP', abyss: 'OSR', clock: 'SHD', neon: 'DHR', aurora: 'RPS', dune: 'ROD', candy: 'ORS', orbit: 'ODR', forge: 'HDR', library: 'HDP', circus: 'SOR' };
// 動きの種類。[HARDでの出やすさ, EXPERTでの出やすさ, 盛り上がりとの相性]
export const MOVES = {
  sweep: [1.3, 0.8, 0], flick: [1.5, 1.2, 0.5], zig: [1.3, 0.9, 0.5], stairs: [0.8, 0.5, -0.4], sway: [0.9, 0.2, -0.6], leap: [1.1, 0.9, 0.3], hops: [0.6, 0.6, 0.2],
  stream: [0, 1.3, 0.6], trill: [0, 0.9, 0.7], burst: [0, 1.2, 0.8], thread: [0.25, 1.3, 0.5], hopdodge: [0, 1.0, 0.6], glide: [0.2, 0.7, 0.3],
};
export function choreograph(c, { d = 'h', power = 0.5, trick = 0, seed = 1 }) {
  const X = d === 'x', music = c.music, timing = c.timing, sub = timing.sub, bpb = timing.bpb, bar = sub * bpb, rows = c.rows, rps = timing.rowsPerSec(0), grid = c.env, sections = c.sections, half = Math.max(1, sub >> 1);
  const g = { floor: emptyGrid(rows), obj: emptyGrid(rows), events: c.events?.length ? c.events : [], sections, music, timing, rows };
  const V = X ? 8.2 + power * 4.2 : 6 + power * 2.6, gapS = X ? Math.max(0.1, 0.17 - power * 0.05) : Math.max(0.18, 0.27 - power * 0.07), revS = X ? 0.2 - power * 0.06 : 0.33 - power * 0.09, dens = X ? 2.7 + power * 3 : 1.9 + power * 1.3, unit = X ? 1 : half, gapR = Math.max(unit, Math.round(gapS * rps));
  const f = (r, l, ch = '#') => { if (r >= 0 && r < rows && l >= 0 && l < LANES) g.floor[r][l] = ch; }, o = (r, l, ch) => { if (r >= 0 && r < rows && l >= 0 && l < LANES) g.obj[r][l] = ch; }, pave = (r, a, b, ch) => { for (let l = Math.min(a, b); l <= Math.max(a, b); l++) f(r, l, ch); }, free = (r, a, b) => { for (let l = Math.min(a, b); l <= Math.max(a, b); l++) if (r >= 0 && r < rows && OBJ[g.obj[r][l]].solid) g.obj[r][l] = '.'; };
  const acc = accents(grid, rows, sub, bpb), P = grid.pitch;
  // --- 1. 音を拾う。区間ごとに、旋律・低音・刻みのうち一番はっきり鳴っているものを主役にする
  const voice = (r0, r1) => { let a = 0, b = 0, h = 0; for (let r = r0; r < r1; r++) { a += grid.mid[r]; b += grid.low[r]; h += grid.high[r]; } return a >= b && a >= h * 0.8 ? [0.25, 0.65, 0.2] : b >= h ? [0.6, 0.35, 0.15] : [0.3, 0.25, 0.55]; };
  const listen = (r0, r1, e) => {
    const w = voice(r0, r1), s = r => w[0] * grid.low[r] + w[1] * grid.mid[r] + w[2] * grid.high[r] + Math.abs(P[r] - (P[r - 1] ?? P[r])) * 0.35 + (r % bar === 0 ? 0.3 : r % sub === 0 ? 0.16 : r % half === 0 ? 0.05 : 0), q = []; for (let r = r0; r < r1; r++) if ((r % unit === 0) && s(r) > (X ? 0.2 : 0.24)) q.push([r, s(r)]);
    q.sort((a, b) => b[1] - a[1] || a[0] - b[0]); const out = [], max = Math.ceil((r1 - r0) / rps * dens * (0.55 + e * 0.65)); for (const n of q) { if (out.length >= max) break; if (out.every(m => Math.abs(m[0] - n[0]) >= gapR)) out.push(n); } return out.sort((a, b) => a[0] - b[0]);
  };
  // --- 2. 振り付け。path[r] = {lo,hi} 通れる幅, air = 空中, notes = 動く瞬間
  const path = Array.from({ length: rows }, () => null), notes = [], jumps = []; let cur = 2, last = 0, dirL = 0, revT = -99;
  const reach = (from, to) => Math.max(1, Math.ceil(Math.abs(to - from) / V * rps)), hold = (a, b, l, air) => { for (let r = a; r < b && r < rows; r++) path[r] = { lo: l, hi: l, air }; };
  // t列目までに n レーンへ。間に合わない距離は詰める
  let wild = mulberry(seed); const go = (t, n, info = {}) => {
    n = cl(n); const room = t - last, can = Math.floor((room - 0.2) / rps * V + 1e-6); if (!info.big && !info.air && !info.land && Math.abs(n - cur) < 3 && can >= 3 && wild() < (X ? 0.42 : 0.38)) { n = far(wild, cur); info = { ...info, big: 1 }; } let span = Math.abs(n - cur); const dir = Math.sign(n - cur); if (!span) return false; if (!info.free && dir && dirL && dir !== dirL && (t - revT) / rps < revS) return false;
    if (can < 1 || (info.big && can < Math.min(3, span))) return false; /* 大振りは、振り切れるだけの間が空くまで待つ */ if (span > can) { n = cur + dir * can; span = can; } const w = Math.min(room, reach(cur, n)); for (let r = t - w; r < t; r++) path[r] = { lo: Math.min(cur, n), hi: Math.max(cur, n), air: path[r]?.air }; notes.push({ t, from: cur, to: n, w, air: !!info.air, ...info }); if (dir !== dirL) revT = t; dirL = dir; cur = n; last = t; return true;
  };
  const far = (rng, l) => l <= 1 ? (rng() < 0.6 ? 4 : 3) : l >= 3 ? (rng() < 0.6 ? 0 : 1) : rng() < 0.5 ? 0 : 4, melody = (r, m) => { let a = 0, b = 0; for (let k = 1; k <= 3; k++) { a += P[Math.max(0, r - k)]; b += P[Math.min(rows - 1, r + k - 1)]; } return Math.abs(b - a) > 0.12 ? Math.sign(b - a) * m : 0; };
  const runs = { // 地上の動き。ns=[列,強さ]の並び
    sweep(ns, rng, m) { let dr = cur < 2 ? 1 : cur > 2 ? -1 : m; for (const [t] of ns) { if (cur + dr < 0 || cur + dr > 4) dr = -dr; go(t, cur + dr * (X && rng() < 0.4 ? 2 : (t - last) / rps > 0.3 ? 2 : 1)); } },
    flick(ns, rng, m) { const s = [...ns].sort((a, b) => b[1] - a[1]).slice(0, Math.max(1, Math.ceil(ns.length * 0.6))).map(n => n[0]); for (const [t] of ns) s.includes(t) ? go(t, far(rng, cur), { big: 1 }) : (X || rng() < 0.4) && go(t, cur + (cur < 2 ? -1 : cur > 2 ? 1 : melody(t, m) || m)); },
    zig(ns, rng, m) { const n = X || rng() < 0.4 + power * 0.5 ? 3 : 2; let A = cl(cur), B = cur + n <= 4 && (m > 0 || cur - n < 0) ? cur + n : cur - n; if (B < 0 || B > 4) B = far(rng, cur); let k = 0; for (const [t] of ns) if (go(t, k % 2 ? A : B, { big: n > 2 })) k++; },
    stairs(ns, rng, m) { let dr = m, k = 0; for (const [t] of ns) { if (k && k % 3 === 0) dr = -dr; if (cur + dr < 0 || cur + dr > 4) dr = -dr; if (go(t, cur + dr)) k++; } },
    sway(ns, rng, m) { for (const [t] of ns) { const dr = melody(t, m) || (rng() < 0.5 ? 1 : -1); go(t, cur + (cur + dr < 0 || cur + dr > 4 ? -dr : dr)); } },
    // 16分で一気に端まで駆け、拍の頭で反対へ振る
    stream(ns, rng, m) { let dr = cur < 2 ? 1 : cur > 2 ? -1 : m; for (const [t, s] of ns) { if (cur + dr < 0 || cur + dr > 4) { dr = -dr; go(t, cur + dr * 3, { big: 1 }) || go(t, cur + dr); continue; } go(t, cur + dr); } },
    trill(ns, rng, m) { const B = cl(cur + (cur + m < 0 || cur + m > 4 ? -m : m)), A = cur; let k = 0; ns.forEach(([t], i) => { if (i === ns.length - 1) go(t, far(rng, cur), { big: 1 }); else if (go(t, k % 2 ? A : B)) k++; }); },
    // 短い刻み→3〜4マスの大振り、を繰り返す
    burst(ns, rng, m) { let k = 0; for (const [t, s] of ns) { const room = (t - last) / rps; if (room * V >= 3.2 && (s > 0.42 || k >= 2)) { if (go(t, far(rng, cur), { big: 1 })) k = 0; } else if (go(t, cur + (melody(t, m) || (k % 2 ? -m : m)))) k++; } },
  };
  const leap = (J, ch, ns, rng, m, dodge) => { // 踏切J。滑空中の音に浮き壁を置き、着地も別のレーンへ
    const len = FLOOR[ch].jump * sub, t = J + len; if (t >= rows - 4) return false; hold(last, J + 1, cur); jumps.push({ J, t, ch, l: cur }); last = J; dirL = 0; for (let r = J + 1; r <= t; r++) path[r] = { lo: cur, hi: cur, air: r < t };
    const min = Math.max(1, Math.round(rps * (X ? 0.15 : 0.26))); let q = ns.filter(n => n[0] >= J + Math.max(2, min) && n[0] <= t - Math.max(2, min)); if (dodge && !q.length) q = [[J + (len >> 1), 1]]; if (!dodge) q = [];
    for (const [r] of q) { const a = cur, big = Math.floor((r - last) / rps * V), k = Math.max(1, Math.min(big, X ? 3 : 2)), dr = cur < 2 ? 1 : cur > 2 ? -1 : m; if (!go(r, cur + dr * k, { air: true, free: 1 })) go(r, cur - dr, { air: true, free: 1 }); if (cur === a) continue; for (let u = r; u <= t; u++) path[u] = { lo: cur, hi: cur, air: u < t }; }
    const room = (t - last) / rps * V, to = room >= 3 ? far(rng, cur) : cur + (cur < 2 ? 1 : cur > 2 ? -1 : -m) * Math.max(1, Math.min(2, Math.floor(room))); go(t, to, { land: true, free: 1 }); hold(t, t + 1, cur); last = t; dirL = 0; return t;
  };
  const wt = (e, ban) => { const w = {}; for (const k in MOVES) { const m = MOVES[k]; w[k] = Math.max(0, m[X ? 1 : 0] * (1 + m[2] * (e - 0.5) * 2)) * (0.35 + (k === 'thread' || k === 'hopdodge' || k === 'burst' ? trick * 0.6 : 0) + 0.65) * (ban[k] ? Math.pow(0.45, ban[k]) : 1); } return w; }, draw = (w, rng) => { let t = 0; for (const k in w) t += w[k]; let u = rng() * t; for (const k in w) if ((u -= w[k]) <= 0) return k; return 'flick'; };
  const mem = {}, used = {}, styleAt = []; hold(0, bar >> 1, 2); last = Math.max(1, bar >> 1);
  sections.forEach((s, si) => {
    const r0 = s.bar * bar, r1 = Math.min(rows, si === sections.length - 1 ? rows : (s.bar + s.len) * bar), old = mem[s.label], list = [], lead = sections[si + 1]?.energy ?? 0; let prev = '';
    for (let b = 0, r = r0; r < r1; b++, r += bar) {
      const e = Math.min(r1, r + bar), fr = old?.[b], sd = fr ? fr.s : hash(s.label + d, seed * 977 + b * 31 + si), rng = mulberry(sd), m = (fr ? -1 : 1) * (sd & 1 ? 1 : -1); let kind = fr?.k; if (!kind) { const w = wt(s.energy, used); if (b % 4 === 1 && prev) w[prev] = (w[prev] || 0) * 4; else delete w[prev]; kind = draw(w, rng); } else rng(); wild = mulberry(sd ^ 0x5bd1); used[kind] = (used[kind] || 0) + 1; if (b % 4 === 3) for (const k in used) used[k] *= 0.7; prev = kind; list.push({ s: sd, k: kind });
      if (b % 2 === 0) { const z = mulberry(hash(s.label, seed + b * 7)); styleAt.push([r, z(), z(), z()]); }
      if (last >= e) continue; const a = Math.max(r, last + 1), ns = listen(a, e, s.energy), J0 = Math.ceil(Math.max(a, last + 2) / sub) * sub;
      const ends = b === s.len - 1 && lead > s.energy + 0.15 && bar >= 4 * sub; // 盛り上がる手前は滑空で渡す
      if (ends || kind === 'glide') { const J = ends ? e - 4 * sub : J0; if (J >= J0 && J + 4 * sub <= rows - bar) { for (const n of ns) if (n[0] < J - gapR) go(n[0], cur + (melody(n[0], m) || (cur < 2 ? 1 : -1))); if (leap(J, 'K', listen(J, J + 4 * sub, Math.max(0.6, s.energy)), rng, m, X || power > 0.3)) continue; } }
      if (kind === 'leap' || kind === 'thread') { let J = J0; while (J + 2 * sub <= Math.min(rows - bar, e + (kind === 'thread' ? sub : 0))) { const t = leap(J, 'J', listen(J, J + 2 * sub, 0.9), rng, m, kind === 'thread' || (X && rng() < 0.5)); if (!t) break; J = t + (X && power > 0.4 && kind === 'thread' ? sub : 2 * sub); const mid = ns.filter(n => n[0] > t + gapR - 1 && n[0] < J - 1); for (const n of mid) go(n[0], cur < 2 ? cur + 2 : cur > 2 ? cur - 2 : cur + m); } continue; }
      if (kind === 'hops' || kind === 'hopdodge') { let J = J0; while (J + sub < Math.min(e, rows - bar)) { const len = sub / rps, dodge = kind === 'hopdodge' && len > 0.34; const t = leap(J, 'j', dodge ? [[J + half, 1]] : [], rng, J / sub & 1 ? m : -m, dodge); if (!t) break; J = t; if (rng() < 0.25) J += sub; } continue; }
      (runs[kind] || runs.flick)(ns, rng, m);
    }
    if (!old) mem[s.label] = list; });
  { let p = { lo: 2, hi: 2 }, i = 0; const at = notes.slice().sort((a, b) => a.t - b.t); let l = 2; for (let r = 0; r < rows; r++) { while (at[i] && at[i].t <= r) l = at[i++].to; if (!path[r]) path[r] = { lo: l, hi: l }; void p; } }
  // --- 3. 道を敷く。2小節ごとに景色を変える: void=何もない所に細い道 / gate=広い床に関所 / side=片側だけ壁 / crumble・rise・drift=床そのものが仕掛け
  const kit = [...(GIM[c.world] || 'RDP')], sec = r => { let i = 0; while (sections[i + 1] && sections[i + 1].bar * bar <= r) i++; return sections[i]; };
  const look = r => { let q = styleAt[0]; for (const s of styleAt) if (s[0] <= r) q = s; const [, a, b, z] = q, e = sec(r).energy, w = X ? { void: 1.5, gate: 1, side: 0.7, crumble: 0.4, rise: 0.15 + trick * 0.8, drift: 0.1 + trick * 0.5 } : { void: 1.1, gate: 1.3, side: 0.7, crumble: 0.45, rise: 0.15, drift: 0.2 }; let t = 0; for (const k in w) t += w[k]; let u = a * t, st = 'void'; for (const k in w) if ((u -= w[k]) <= 0) { st = k; break; } return { st, ty: kit[Math.floor(b * kit.length)], wide: z > (X ? 0.35 + power * 0.65 : 0.25 + power * 0.5) - (e < 0.35 ? 0.3 : 0) ? 1 : 0 }; };
  const looks = new Map(), lk = r => { const k = Math.floor(r / (bar * 2)); if (!looks.has(k)) looks.set(k, look(r)); return looks.get(k); };
  for (let r = 0; r < rows; r++) {
    const p = path[r]; if (p.air) continue; const L = lk(r), sd = p.lo < 2 ? 1 : p.hi > 2 ? -1 : (Math.floor(r / bar) & 1 ? 1 : -1), a = L.wide && sd < 0 ? cl(p.lo - 1) : p.lo, b = L.wide && sd > 0 ? cl(p.hi + 1) : p.hi, ch = L.st === 'crumble' ? 'c' : L.st === 'rise' ? 'r' : L.st === 'drift' ? 'm' : '#';
    if (r < bar >> 1) { pave(r, 1, 3); continue; } if (L.st === 'gate') pave(r, 0, 4); else { pave(r, a, b, ch); if (L.st === 'side') { const q = sd > 0 ? p.lo - 1 : p.hi + 1; if (q >= 0 && q < LANES) { f(r, q); if (r % half === 0) o(r, q, 'P'); } } }
  }
  const ghosts = [], late = [];
  // 関所と、行き過ぎ・戻り遅れを止める物
  const T = mulberry(seed * 7919 + (X ? 5 : 3)); notes.sort((a, b) => a.t - b.t);
  notes.forEach((n, i) => {
    const { t, from, to, air } = n, dir = Math.sign(to - from), L = lk(t), nx = notes[i + 1], soon = nx ? (nx.t - nx.w) - t : 99; if (t >= rows - 2) return;
    if (air) { const soft = !X && power < 0.6 ? to + (to < 2 ? 1 : -1) : -1; for (let l = 0; l < LANES; l++) if (l !== to && l !== soft) o(t, l, 'A'); return; }
    if (n.land) return;
    if (L.st === 'gate') { const ease = !X && power < 0.55 ? to + dir : -1; for (let l = 0; l < LANES; l++) if (l !== to && l !== ease) o(t, l, L.ty); }
    else {
      const over = to + dir; if (over >= 0 && over < LANES && (n.big ? T() < 0.35 + trick * 0.5 : T() < trick * 0.35)) { f(t, over); o(t, over, X && T() < 0.4 + trick * 0.4 ? L.ty : 'P'); if (t > 0) f(t - 1, over); } // 振りすぎると当たる
      if (T() < (X ? 0.1 + trick * 0.75 : 0.12) && soon > 1) { const len = Math.min(soon, 1 + Math.round(rps * (0.12 + T() * 0.2))); for (let k = 0; k < len; k++) f(t + k, from); if (T() < trick * 0.6) o(t + len - 1, from, 'R'); } // まっすぐ続くように見えて、すぐ途切れる
      const fake = from - dir * Math.min(2, Math.abs(to - from)); if (X && n.big && fake >= 0 && fake < LANES && T() < trick * 0.7) { const s = Math.max(0, t - n.w); for (let r = s; r < t; r++) if (!path[r].air) pave(r, from, fake); for (let k = 0; k < Math.min(3, Math.max(1, soon)); k++) f(t + k, fake); } // 反対側にも同じ形の偽の道
    }
  });
  // 譜面を知らないと抜けられない分かれ道。本物の道は直前まで沈んでいて、まっすぐ(または反対側)に続く偽の道だけが見えている。同じ名前の区間では同じ所に出る
  const know = clamp((trick - 0.4) / 0.42, 0, 1); /* レベル23あたりから少しずつ、27以上で全面的に */
  if (know > 0) {
    let lastQ = -99; const F = mulberry(seed * 131 + 7), gapB = Math.round(rps * (4.6 - know * 3)); notes.forEach((n, i) => {
      const { t, from, to, w } = n, span = Math.abs(to - from), dir = Math.sign(to - from), nx = notes[i + 1], end = Math.min(rows - 3, nx ? nx.t - nx.w : rows, t + Math.round(rps * 0.45)), s = t - w; if (n.air || span < 2 || s < bar * 2 || t - lastQ < gapB || end - t < 1 || F() > know * 0.92) return;
      for (let r = s; r < end; r++) if (path[r].air || g.floor[r].some(q => FLOOR[q].jump)) return; lastQ = t; const flip = know > 0.5 && F() < know * 0.55, back = cl(from - dir * span);
      for (let r = s; r < end; r++) for (let l = 0; l < LANES; l++) {
        const p = path[r], real = l >= p.lo && l <= p.hi, stand = r < t && l === from, fake = l === from || (flip && back !== from && (r < t ? l >= Math.min(from, back) && l <= Math.max(from, back) : l === back)); if (stand) { f(r, l); continue; }
        if (real) g.floor[r][l] = 'n'; else { g.floor[r][l] = fake ? 'v' : '.'; if (OBJ[g.obj[r][l]].solid || g.obj[r][l] === '*') g.obj[r][l] = '.'; }
      }
    });
    // 着地: 真下に見える床は幻で、本物は離れた所に遅れて現れる
    for (const { J, t } of jumps) { const q = path[t], l0 = path[J].lo; if (t < bar * 2 || Math.abs(q.lo - l0) < 1 || jumps.some(j => j.J === t) || F() > know * 0.62) continue; for (let r = t; r < Math.min(rows - 3, t + Math.round(rps * 0.3)); r++) { if (path[r].air || (l0 >= path[r].lo && l0 <= path[r].hi)) break; ghosts.push([r, l0]); if (r === t) late.push([r, q.lo]); } }
  }
  // 跳躍: 踏切と着地
  for (const { J, t, ch } of jumps) { const p = path[J]; for (let r = J + 1; r < t; r++) for (let l = 0; l < LANES; l++) { g.floor[r][l] = '.'; if (g.obj[r][l] !== 'A') g.obj[r][l] = '.'; } for (let l = 0; l < LANES; l++) { g.floor[J][l] = l >= p.lo && l <= p.hi ? ch : '.'; g.obj[J][l] = '.'; } if (!X && power < 0.7) f(J, cl(p.lo + (p.lo < 2 ? 1 : -1)), ch); const q = path[t]; for (let l = 0; l < LANES; l++) if (l < q.lo || l > q.hi) { g.floor[t][l] = '.'; g.obj[t][l] = '.'; } if (!X || power < 0.35) f(t, cl(q.lo + (q.lo < 2 ? 1 : -1))); }
  for (const { t } of jumps) { const again = jumps.find(j => j.J === t); if (again) for (let l = 0; l < LANES; l++) if (g.floor[t][l] !== '.' && !FLOOR[g.floor[t][l]].jump) g.floor[t][l] = again.ch; }
  for (const [r, l] of ghosts) if (g.floor[r][l] === '.' || g.floor[r][l] === '#') { g.floor[r][l] = 'v'; g.obj[r][l] = '.'; } for (const [r, l] of late) if (!FLOOR[g.floor[r][l]].jump) g.floor[r][l] = 'n';
  for (let r = 0; r < rows; r++) if (!path[r].air) free(r, path[r].lo, path[r].hi);
  for (const n of notes) if (g.obj[n.t]?.[n.to] === '.') g.obj[n.t][n.to] = '*';
  // --- 4. 通れるかを確かめ、詰まった所だけ緩める
  const out = { ...c, ...g, diff: d, speed: Math.min(9.2, V * 1.35) }; delete out.plan; delete out.level; delete out.floatLv; mend(out, path); out.gridX = undefined;
  finishGems(out, { rps, grid, sub }); checkpoints(out, sections, bar); accentTiles(out, grid); stage(out, sections, bar); out.moves = notes.map(n => [n.t, n.from, n.to, n.air ? 1 : 0]); out.used = Object.keys(used); return out;
}
export function mend(c, path) {
  for (let it = 0; it < 16; it++) {
    const s = solve(c, { speed: c.speed }); c.route = s.route; c.routeY = s.routeY; c.issues = s.issues; if (!s.issues.length) return true;
    for (const i of s.issues) for (let r = Math.max(0, i - 1 - (it >> 1)); r <= Math.min(c.rows - 1, i + 1 + (it >> 1)); r++) { const p = path[r], a = cl(p.lo - (it > 3 ? 1 : 0) - (it > 8 ? 2 : 0)), b = cl(p.hi + (it > 3 ? 1 : 0) + (it > 8 ? 2 : 0)); for (let l = a; l <= b; l++) { if (OBJ[c.obj[r][l]].solid) c.obj[r][l] = '.'; if ((c.floor[r][l] === '.' || c.floor[r][l] === 'v') && !p.air) c.floor[r][l] = '#'; } }
  } return false;
}
