// コース自動生成。小節を1枚の「島」、4小節を1つの「句」として組み立てる。
//  1) 列ごとのアクセント(低/中/高域アタック+拍節)を求める
//  2) 句ごとに主役の型を選び、A・A'(鏡写し)・B・A''(増量)と展開する。同じラベルの区間は前と同じ型を鏡写しで使う
//  3) 小節の変わり目は必ず床が切れるか、くびれる。句の終わりは跳んで次の句の1拍目へ、区間の終わりは大きく跳んで次の1拍目へ着地する
//  4) 盛り上がる区間は両脇の大柱・大槌・門の連なりで囲み、静かな区間は細い道と余白で聴かせる
//  5) solve() で完走可能か検証し、詰まる列だけ自動修復する
import { LANES, emptyGrid, Timing, mulberry, OBJ, FLOOR } from './format.js';
import { solve, airProfile, jumpY } from './rules.js'; import { strain, tighten, trim } from './strain.js';

export const PATTERNS = {
  rest: '息つぎ', weave: '蛇行路', steps: '段々の島', split: '分かれ道', holes: '穴あき広場', crumble: '崩れる小径', mover: '動く足場',
  bounce: '連続ホップ', islands: '飛び石', hurdle: 'ハードル', leap: '柱の森を跳ぶ', glide: '大滑空',
  slalom: '壁抜け', corridor: '柱の回廊', chase: '突き上げ回廊', pincer: '挟み撃ち', stomp: 'プレス通り', roller: '対向ローラー', pendulum: '振り子回廊',
  funnel: 'すぼまる口', diag: '斜めに走る列', checker: '市松の床', hug: '壁ぞいの道', drum: '音の並木', scatter: '散らばる群れ', fork: '二択の連続', rungs: 'はしご渡り', swing: '揺れる吊り橋', parade: '仕掛けの見本市', corner: '曲がり角の待ち伏せ', vault: '仕掛けを跳び越す',
};
// 世界ごとの得意技。好む型と、好む仕掛けの順番。同じ難しさでも、世界が違えば違う道になる
const TASTE = {
  garden: [['bounce', 'islands', 'funnel', 'rungs'], ['R', 'P', 'D']], paper: [['fork', 'checker', 'vault', 'corner'], ['D', 'R', 'P']], abyss: [['swing', 'scatter', 'mover', 'diag'], ['O', 'S', 'R']], clock: [['pendulum', 'parade', 'stomp', 'fork'], ['S', 'H', 'O']], neon: [['drum', 'diag', 'slalom', 'checker'], ['D', 'R', 'H']], aurora: [['hug', 'glide', 'crumble', 'diag'], ['R', 'S', 'P']],
  dune: [['crumble', 'scatter', 'corner', 'rungs'], ['R', 'O', 'D']], candy: [['bounce', 'vault', 'checker', 'parade'], ['O', 'R', 'S']], orbit: [['islands', 'scatter', 'swing', 'leap'], ['O', 'D', 'R']], forge: [['stomp', 'drum', 'pincer', 'chase'], ['H', 'D', 'R']], library: [['fork', 'corridor', 'hug', 'steps'], ['H', 'D', 'P']], circus: [['pendulum', 'vault', 'parade', 'roller'], ['S', 'O', 'R']],
};
export const DEFAULT_PARAMS = { level: 3, obstacles: 0.6, jumps: 0.55, narrow: 0.5, moving: 0.5, gems: 0.6, seed: 1, melody: 0.7 };

const clampL = l => Math.max(0, Math.min(LANES - 1, l));

export function accents(grid, rows, sub, bpb) {
  const a = new Float32Array(rows), bar = sub * bpb;
  for (let r = 0; r < rows; r++) {
    const met = r % bar === 0 ? 0.34 : r % sub === 0 ? 0.2 : (sub % 2 === 0 && r % (sub / 2) === 0) ? 0.07 : 0;
    a[r] = grid.low[r] * 0.42 + grid.mid[r] * 0.36 + grid.high[r] * 0.2 + met;
  }
  return a;
}

class Ctx {
  constructor(c, grid, p, rng) {
    Object.assign(this, { c, grid, p, rng, floor: c.floor, obj: c.obj, sub: c.timing.sub, bpb: c.timing.bpb, rows: c.rows });
    this.bar = this.sub * this.bpb; this.rps = c.timing.rowsPerSec(0);
    this.acc = accents(grid, c.rows, this.sub, this.bpb);
    this.e = 0.5; this.mir = 1; this.hard = (p.level - 1) / 4; const T = TASTE[c.world] || [[], ['R', 'D', 'P']]; this.like = new Set(T[0]); this.kit = p.moving < 0.15 ? ['P'] : p.moving < 0.4 ? [T[1][0], 'P', T[1][1], 'P'] : [...T[1], 'P'];
  }
  chance(v) { return this.rng() < v; }
  pick(a) { return a[Math.floor(this.rng() * a.length)]; }
  gap(easy, hard) { return Math.max(1, Math.round(0.8 * (easy + (hard - easy) * Math.min(1.12, this.hard * 0.8 + this.e * 0.25)) * this.rps)); }
  f(r, l, ch = '#') { if (r >= 0 && r < this.rows && l >= 0 && l < LANES) this.floor[r][l] = ch; }
  o(r, l, ch) { if (r >= 0 && r < this.rows && l >= 0 && l < LANES) this.obj[r][l] = ch; }
  pave(r0, r1, a, b = a, ch = '#') { if (a > b) [a, b] = [b, a]; for (let r = r0; r < r1; r++) for (let l = a; l <= b; l++) this.f(r, l, ch); }
  // 区間内の「叩く」列。最小間隔を守りつつ強い音から選ぶ。拍の弱い曲でも拍頭で埋まる
  hits(r0, r1, gap, density = 0.6) {
    const q = []; for (let r = r0; r < r1; r++) q.push(r); q.sort((x, y) => this.acc[y] - this.acc[x] || x - y);
    const out = [], max = Math.ceil((r1 - r0) / gap * density + 0.5);
    for (const r of q) { if (out.length >= max) break; if (out.every(h => Math.abs(h - r) >= gap)) out.push(r); }
    return out.sort((x, y) => x - y);
  }
  // メロディの上下に沿った次のレーン
  step(r, lane, max = 1) {
    const g = this.grid.pitch, w = 3; let a = 0, b = 0;
    for (let k = 0; k < w; k++) { a += g[Math.max(0, r - 1 - k)] / w; b += g[Math.min(this.rows - 1, r + k)] / w; }
    let d = Math.abs(b - a) > 0.06 && this.chance(this.p.melody) ? Math.sign(b - a) : (this.chance(0.5) ? 1 : -1);
    d *= this.mir; if (this.lastDir && this.lastDir === d && this.chance(0.35)) d = -d;
    let n = 1; if (max > 1 && this.chance(0.35 + this.hard * 0.3)) n = 2;
    if (clampL(lane + d * n) === lane || lane + d * n < 0 || lane + d * n >= LANES) { d = -d; } this.lastDir = d;
    return clampL(lane + d * n);
  }
  gem(r, l) { if (r >= 0 && r < this.rows && this.obj[r][l] === '.') this.obj[r][l] = '*'; }
  blocker() { return this.p.moving < 0.2 ? 'P' : this.pick(['P', 'P', 'R', 'D']); }
  glow(r) { for (let q = 0; q < LANES; q++) if (this.floor[r]?.[q] === '#') this.floor[r][q] = '+'; }
  wipe(r, l) { this.f(r, l, '.'); this.o(r, l, '.'); }
  // 道の外で、床がある所にだけ置く。ob(i): その世界の仕掛けを順番に
  put(p, r, q, ty) { const s = p.at.get(r); if (s && q >= 0 && q < LANES && (q < s.lo || q > s.hi) && this.floor[r]?.[q] !== '.') this.o(r, q, ty); }
  ob(i) { return this.kit[((i % this.kit.length) + this.kit.length) % this.kit.length]; }
  get half() { return Math.max(1, this.sub >> 1); }
  // 強い音で曲がる道筋。rows: 列ごとの { lo, hi } = その列で空けておくレーンの範囲, hs: 曲がり終わる列
  path(a, b, l, hs, max = 1, lo = 0, hi = LANES - 1, want = null) {
    const at = new Map(), t = []; let cur = Math.max(lo, Math.min(hi, l)); for (let r = a; r < b; r++) at.set(r, { lo: l, hi: l });
    let p = a; for (const h of hs) {
      const room = (h - p) / this.rps; let n = Math.max(lo, Math.min(hi, this.step(h, cur, room > 0.45 ? max : 1))); const bk = t.at(-1)?.[1], ot = cur + Math.sign(cur - n); if (n === bk && ot >= lo && ot <= hi && this.chance(0.6)) n = ot; /* 同じ2レーンの往復を避けて、大きく蛇行させる */ if (n === cur) n = cur > lo ? cur - 1 : Math.min(hi, cur + 1); if (want) { n = want(cur, room); if (n === cur) continue; }
      const w = Math.min(h - p, Math.max(1, Math.round(this.rps * Math.abs(n - cur) / (3.4 + this.hard * 1.6)))); for (let r = p; r < h - w; r++) at.set(r, { lo: cur, hi: cur }); for (let r = h - w; r < h; r++) at.set(r, { lo: Math.min(cur, n), hi: Math.max(cur, n) }); for (let r = h; r < b; r++) at.set(r, { lo: n, hi: n }); t.push([h, cur, n]); cur = n; p = h + 1;
    }
    return { at, turns: t, end: cur };
  }
  // 島: 1列目は来た道の幅だけ、2列目から広がる
  slab(a, b, l, lo, hi) { this.pave(a, a + 1, clampL(l - 1), clampL(l + 1)); this.pave(a + 1, b, Math.min(lo, l), Math.max(hi, l)); }
  // 道筋の両側を同じ仕掛けで埋める回廊。step列ごと、near=道のすぐ隣だけ / それ以外は端まで
  hall(a, b, l, { type, step, near = false, turn = 1, far = 0.6, gapE = 0.85, gapH = 0.42, lead = 2 }) {
    const hs = this.hits(a + lead + 1, b, Math.max(3, this.gap(gapE, gapH)), 0.95), p = this.path(a, b, l, hs, turn), easy = this.hard < 0.3, forced = new Map(p.turns.map(t => [t[0], t]));
    // near: 道に沿ってうねる並木道 / それ以外: 端から端までの大通り
    this.slab(a, a + 2, l, l - 1, l + 1); for (let r = a + 1; r < b; r++) { const { lo, hi } = p.at.get(r), wd = near ? 1 + (this.arc > 0.6 ? 1 : 0) : 4; this.pave(r, r + 1, clampL(lo - wd), clampL(hi + wd)); }
    for (let r = a + lead; r < b; r++) { const tn = forced.get(r); if ((r - this.o0) % step && !tn) continue; const { lo, hi } = p.at.get(r), pad = easy && lo === hi ? (tn ? Math.sign(lo - tn[1]) : lo < 2 ? 1 : -1) : 0;
      for (let q = 0; q < LANES; q++) { if (q >= Math.min(lo, lo + pad) && q <= Math.max(hi, hi + pad)) continue; if (this.floor[r][q] === '.') continue; const d = q < lo ? lo - q : q - hi; if (tn && Math.sign(q - lo) === Math.sign(tn[1] - lo)) { this.o(r, q, typeof type === 'function' ? type(r, q) : type); continue; } if (near ? d === 1 || this.chance(far * (0.3 + this.arc * 0.5)) : d <= 1 || this.chance(far + this.arc * 0.4)) this.o(r, q, typeof type === 'function' ? type(r, q) : type); } if (r % this.sub === 0) this.glow(r); }
    for (const [h, , n] of p.turns) this.gem(h, n); return p.end;
  }
}

// 1小節ぶんの型。[a,b)を l レーンから走り出し、終わりのレーンを返す。小節の変わり目の処理は build() が受け持つ
const P = {
  rest(x, a, b, l) {
    const p = x.path(a, b, l, x.hits(a + 2, b, x.sub * 2, 0.7), 1, clampL(l - 1), clampL(l + 1)), w = x.hard > 0.6 ? 0 : 1; for (let r = a; r < b; r++) { const { lo, hi } = p.at.get(r); x.pave(r, r + 1, clampL(lo - w), clampL(hi + w)); }
    for (let r = a + Math.max(1, x.sub >> 1); r < b; r += x.sub >> 1 || 1) x.gem(r, p.at.get(r).lo); return p.end;
  },
  weave(x, a, b, l, ch = '#') {
    const p = x.path(a, b, l, x.hits(a + 2, b, x.gap(0.62, 0.26), 0.6 + x.e * 0.4), 2), side = x.chance(0.3 + x.p.narrow * 0.45 + x.hard * 0.3) ? 0 : x.chance(0.5) ? 1 : -1;
    for (let r = a; r < b; r++) { const { lo, hi } = p.at.get(r), s = lo === hi && side ? clampL(lo + side) : lo; x.pave(r, r + 1, Math.min(lo, s), Math.max(hi, s), ch); }
    p.turns.forEach(([h, c, n], i) => { x.f(h, n, '+'); if (i % 2 === 0) x.gem(h, n); const o = clampL(n + Math.sign(n - c)); if (x.arc > 0.5 && o !== n && x.chance(x.p.obstacles)) { x.f(h, o); x.o(h, o, 'P'); } }); return p.end; // 曲がり角の外側に目印の柱
  },
  steps(x, a, b, l) {
    // 半拍〜1拍ごとの小島が、1レーンずつずれながらせり上がる
    const s = x.hard > 0.55 ? Math.max(2, x.sub >> 1) : x.sub, w = x.hard > 0.7 ? 0 : 1; let cur = l, d = x.mir * (l < 2 ? 1 : l > 2 ? -1 : 1);
    for (let r = a; r < b; r += s) { const e = Math.min(b, r + s), k = r === a ? '#' : 'r', o = clampL(cur + (w ? (cur < 2 ? 1 : -1) : 0)); x.pave(r, e, cur, o, k); x.f(r, cur, '+'); if (r > a) x.gem(r, cur); if (e >= b) break; let n = cur + d; if (n < 0 || n > 4) { d = -d; n = cur + d; } x.pave(e - 1, e, cur, n, k); x.pave(e, e + 1, cur, n, k); cur = n; } return cur;
  },
  split(x, a, b, l) {
    // 中央が抜けた額縁。真ん中の浮き島では仕掛けが拍を打つ
    const A = l > 2 ? 1 : 0, B = l > 2 ? 4 : l < 2 ? 3 : 4, m0 = a + 2, m1 = b - 1, mid = [...Array(LANES).keys()].filter(q => q > A && q < B); x.slab(a, a + 3, l, A, B); x.pave(m0, m1, A, A); x.pave(m0, m1, B, B, x.hard > 0.3 ? 'c' : '#'); x.pave(m1, b, A, B);
    const rich = Math.abs(l - A) <= Math.abs(l - B) ? A : B, ty = x.e > 0.5 ? 'H' : 'P'; for (let r = m0 + 1; r < m1; r++) if (r % x.sub === 0) for (const q of mid) if (mid.length < 3 || q !== 2) { x.f(r, q); x.o(r, q, ty); } for (const h of x.hits(m0 + 1, m1, x.gap(0.45, 0.28), 1)) { x.gem(h, rich); x.f(h, rich, '+'); } return rich;
  },
  holes(x, a, b, l) {
    const hs = x.hits(a + 2, b - 1, x.gap(0.62, 0.32), 0.9), p = x.path(a, b, l, hs); x.slab(a, b, l, 0, 4);
    for (const [h, c, n] of p.turns) { for (let r = h - 1; r <= h + 1; r++) { if (r <= a) continue; const s = p.at.get(r); if (!s) continue; for (let q = 0; q < LANES; q++) if ((q < s.lo || q > s.hi) && (Math.abs(q - n) === 1 || q === c || x.chance(0.35 + x.arc * 0.4))) x.wipe(r, q); } x.f(h, n, '+'); x.gem(h, n); } return p.end;
  },
  crumble(x, a, b, l) { const n = x.p; x.p = { ...n, narrow: 1.2 }; const e = P.weave(x, a, b, l, x.chance(0.6) ? 'c' : 'r'); x.p = n; return e; },
  mover(x, a, b, l) {
    const p = x.path(a, b, l, x.hits(a + 2, b, x.gap(0.72, 0.42), 0.85)); for (let r = a; r < b; r++) { const { lo, hi } = p.at.get(r); x.pave(r, r + 1, lo, hi, r > a + 1 ? 'm' : '#'); if (x.hard < 0.6 && lo === hi) x.f(r, clampL(lo + (lo < 2 ? 1 : -1)), r > a + 1 ? 'm' : '#'); } for (const [h, , n] of p.turns) { x.f(h, n, '+'); x.gem(h, n); } return p.end;
  },
  bounce(x, a, b, l) {
    // 着地=次の踏切。拍ごとに小島から小島へ
    const s = x.sub; let cur = l, r = Math.ceil((a + 1) / s) * s; const last = Math.floor((b - 1) / s) * s; x.pave(a, r + 1, clampL(cur - 1), clampL(cur + 1));
    for (let i = 0; r < last; r += s, i++) { const w = x.hard < 0.45 ? 1 : 0; for (let q = 0; q < LANES; q++) if (x.floor[r][q] !== '.') x.f(r, q, 'j'); for (let q = cur - w; q <= cur + w; q++) x.f(r, q, 'j'); const n = x.step(r + s, cur, x.hard > 0.55 ? 2 : 1); x.gem(r + (s >> 1), Math.round((cur + n) / 2)); if (x.arc > 0.3 && s >= 4) for (const q of [cur - 2, cur + 2]) if (q >= 0 && q < LANES) { x.f(r + (s >> 1), q); x.o(r + (s >> 1), q, 'P'); } cur = n; }
    x.pave(last, b, clampL(cur - 1), clampL(cur + 1)); x.glow(last); return cur;
  },
  islands(x, a, b, l) {
    // 1拍走って1拍跳ぶ
    const s = x.sub; let cur = l, r = Math.ceil((a + 1) / s) * s; x.pave(a, Math.min(b, r + 1), clampL(cur - 1), clampL(cur + 1));
    while (r + s < b) { for (let q = 0; q < LANES; q++) if (x.floor[r][q] !== '.') x.f(r, q, 'j'); const n = x.step(r + s, cur, x.hard > 0.6 ? 2 : 1), t = r + s, e = Math.min(b, t + s + 1), w = x.hard < 0.6 ? 1 : 0; x.gem(r + (s >> 1), Math.round((cur + n) / 2)); x.pave(t, e, clampL(n - w), clampL(n + (w || (n < 2 ? 1 : 0)))); x.glow(t); if (x.chance(x.p.obstacles * (0.3 + x.arc * 0.6)) && t + 2 < e) for (const q of [n - 1, n + 1]) if (x.floor[t + 2]?.[clampL(q)] === '#') x.o(t + 2, clampL(q), 'R'); cur = n; r = t + s; }
    if (r < b) for (let q = 0; q < LANES; q++) { if (FLOOR[x.floor[r][q]].jump) x.f(r, q); } x.pave(Math.min(r, b - 1), b, clampL(cur - 1), clampL(cur + 1)); return cur;
  },
  hurdle(x, a, b, l) {
    const s = x.sub; let cur = l; x.slab(a, b, l, clampL(l - 1), clampL(l + 1)); for (let r = Math.ceil((a + 2) / s) * s, i = 0; r + s < b; r += (x.hard > 0.5 && i % 2 === 0 ? 1 : 2) * s, i++) { for (let q = 0; q < LANES; q++) if (x.floor[r][q] !== '.') { x.f(r, q, 'j'); x.o(r + (s >> 1), q, 'B'); } x.glow(r + s); const g = Math.max(clampL(l - 1), Math.min(clampL(l + 1), x.step(r + s, cur))); x.gem(r + s, g); cur = g; } return cur;
  },
  leap(x, a, b, l) {
    // 2拍の跳躍で、柱の林を飛び越える
    const s = x.sub, J = Math.ceil((a + 2) / s) * s, t = J + 2 * s; if (t >= b) return P.hurdle(x, a, b, l); x.pave(a, J, clampL(l - 1), clampL(l + 1)); const n = x.jump(J, t, l, 'J'); x.pave(t, b, clampL(n - 1), clampL(n + 1)); x.glow(t); return n;
  },
  slalom(x, a, b, l) {
    // 端から端までの壁に、1か所だけ穴。強い音のたびに抜ける。後半は壁が二重になる
    const hs = x.hits(a + 3, b, x.gap(0.78, 0.36), 0.6 + x.p.obstacles * 0.4), p = x.path(a, b, l, hs, 2), ty = x.blocker(); x.slab(a, b, l, 0, 4);
    p.turns.forEach(([h, c, n]) => { const g = x.hard < 0.45 ? clampL(n + (n < 2 ? 1 : -1)) : n, deep = x.arc > 0.5 && x.hard > 0.2 ? 1 : 0; for (let r = h; r <= Math.min(b - 1, h + deep); r++) { const s = p.at.get(r); for (let q = 0; q < LANES; q++) if (q !== n && q !== g && !(r > h && q >= s.lo && q <= s.hi)) x.o(r, q, ty); } x.glow(h); x.gem(h, n); void c; }); return p.end;
  },
  corridor: (x, a, b, l) => x.hall(a, b, l, { type: 'P', step: Math.max(2, x.sub >> 1), near: true, far: 0.25 }),
  chase: (x, a, b, l) => x.hall(a, b, l, { type: 'R', step: Math.max(1, x.sub >> 1), near: true, far: 0.6 }),
  stomp(x, a, b, l) { const e = x.hall(a, b, l, { type: 'H', step: x.sub, far: 0.75, gapE: 1, gapH: 0.45 }); return e; },
  pincer: (x, a, b, l) => x.hall(a, b, l, { type: 'D', step: x.hard > 0.4 ? Math.max(2, x.sub >> 1) : x.sub, far: 0.8, gapE: 0.95, gapH: 0.42 }),
  roller: (x, a, b, l) => x.hall(a, b, l, { type: 'O', step: x.sub, far: 0.7, turn: 1, gapE: 0.95, gapH: 0.42, lead: 3 }),
  pendulum(x, a, b, l) {
    const A = l >= 3 ? 1 : 0, B = l >= 3 ? 4 : l <= 1 ? 3 : 4, hs = []; for (let r = Math.ceil((a + 3) / x.sub) * x.sub; r < b; r += x.sub * (x.gap(1, 0.5) > x.sub ? 2 : 1)) hs.push(r); const p = x.path(a, b, l, hs, 1, A, B); x.slab(a, b, l, A, B);
    for (const [h, c, n] of p.turns) { x.o(h, c, 'S'); const o = c - (n - c); if (o >= A && o <= B) x.o(h, o, 'S'); const f = n + (n - c) * 2; if (x.arc > 0.3 && f >= A && f <= B) x.o(h, f, 'P'); x.glow(h); x.gem(h, n); } return p.end;
  },
};
Object.assign(P, {
  // 両端から1段ずつ迫ってきて、また開く口
  funnel(x, a, b, l) {
    const p = x.path(a, b, l, x.hits(a + 3, b, x.gap(0.95, 0.5), 0.8)), T = x.sub * 2, h = x.half; x.slab(a, b, l, 0, 4);
    for (let r = a + 2; r < b; r++) { if ((r - x.o0) % h) continue; const k = Math.floor(((r - x.o0) % T) / T * 3 + 0.01), i = Math.floor((r - x.o0) / T); for (let d = 0; d <= k; d++) for (const q of [d, 4 - d]) x.put(p, r, q, d === k ? x.ob(i) : 'P'); } for (const [t, , n] of p.turns) { x.glow(t); x.gem(t, n); } return p.end;
  },
  // 1列ずつ横へずれていく仕掛けの帯。帯が通り過ぎたところを抜ける
  diag(x, a, b, l) {
    const p = x.path(a, b, l, x.hits(a + 2, b, x.gap(0.8, 0.4), 0.9), 2), h = x.half, w = x.hard > 0.5 ? 2 : 1; x.slab(a, b, l, 0, 4);
    for (let r = a + 2, i = 0; r < b; r += h, i++) for (let j = 0; j < w; j++) { const k = (i + j * 3) % 5, q = x.mir > 0 ? k : 4 - k; x.put(p, r, q, x.ob(j + Math.floor(i / 5))); } for (const [t, c, n] of p.turns) { x.put(p, t, c, x.ob(1)); x.f(t, n, '+'); x.gem(t, n); } return p.end;
  },
  // 市松に抜けた床。残った升のいくつかに仕掛けが立つ
  checker(x, a, b, l) {
    const p = x.path(a, b, l, x.hits(a + 2, b, x.gap(0.7, 0.36), 0.9)), h = x.half; x.slab(a, b, l, 0, 4);
    for (let r = a + 2; r < b; r++) { const s = p.at.get(r), k = Math.floor((r - x.o0) / h); for (let q = 0; q < LANES; q++) { if (q >= s.lo && q <= s.hi) continue; if ((k + q) & 1) x.wipe(r, q); else if ((r - x.o0) % h === 0 && x.chance(x.p.obstacles * (0.25 + x.arc * 0.5))) x.o(r, q, x.ob(k >> 1)); } } for (const [t, , n] of p.turns) { x.f(t, n, '+'); x.gem(t, n); } return p.end;
  },
  // 片側はびっしりの壁、もう片側は奈落。曲がるたびに左右が入れ替わる
  hug(x, a, b, l) {
    const p = x.path(a, b, l, x.hits(a + 2, b, x.gap(0.85, 0.42), 0.85)); let i = 0, sd = l < 2 ? -1 : 1; for (let r = a; r < b; r++) { while (p.turns[i] && p.turns[i][0] <= r) { sd = Math.sign(p.turns[i][1] - p.turns[i][2]) || sd; i++; } const { lo, hi } = p.at.get(r), q = sd < 0 ? lo - 1 : hi + 1; x.pave(r, r + 1, clampL(lo - (sd < 0 ? 2 : 0)), clampL(hi + (sd > 0 ? 2 : 0))); if (x.hard < 0.4) x.f(r, clampL(sd < 0 ? hi + 1 : lo - 1)); if (r > a + 1 && lo === hi) { x.put(p, r, q, i % 2 ? 'P' : (r - x.o0) % x.sub === 0 ? x.ob(i >> 1) : 'P'); } }
    for (const [t, , n] of p.turns) { x.f(t, n, '+'); x.gem(t, n); } return p.end;
  },
  // 低い音はプレス、中くらいの音は横すべり、高い音は飛び出し。鳴っている楽器がそのまま並ぶ
  drum(x, a, b, l) {
    const p = x.path(a, b, l, x.hits(a + 3, b, x.gap(0.9, 0.44), 0.85)), g = x.grid; x.slab(a, b, l, 0, 4); let n = 0;
    for (let r = a + 2; r < b; r++) { const v = [[g.low[r], 'H'], [g.mid[r], 'D'], [g.high[r], 'R']].sort((m, k) => k[0] - m[0])[0], s = p.at.get(r); if (v[0] < 0.42 || (r - x.o0) % x.half) continue; n++; if (v[1] === 'H') { for (const q of [s.lo - 1, s.hi + 1]) x.put(p, r, q, 'H'); } else if (v[1] === 'D') { const e = n % 2 ? 0 : 4; for (let q = e; q >= 0 && q < LANES && (q < s.lo || q > s.hi); q += e ? -1 : 1) if (Math.abs(q - (e ? s.hi : s.lo)) <= 2) x.put(p, r, q, 'D'); } else x.put(p, r, n % 2 ? s.lo - 1 : s.hi + 1, 'R'); }
    for (const [t, c, m] of p.turns) { x.put(p, t, c, x.ob(n)); x.glow(t); x.gem(t, m); } return p.end;
  },
  // そろっていない群れ。間を縫って進む
  scatter(x, a, b, l) {
    const p = x.path(a, b, l, x.hits(a + 2, b, x.gap(0.66, 0.34), 0.9), 2), k = 0.35 + x.p.obstacles * 0.35 + x.arc * 0.2; x.slab(a, b, l, 0, 4); for (let r = a + 2, i = 0; r < b; r += x.half, i++) { const s = p.at.get(r), out = [0, 1, 2, 3, 4].filter(q => q < s.lo || q > s.hi); for (let j = 0; j < 2 && out.length; j++) if (x.chance(k)) x.o(r, out.splice(Math.floor(x.rng() * out.length), 1)[0], x.ob(Math.floor(x.rng() * 9))); }
    for (const [t, c, n] of p.turns) { x.put(p, t, c, x.ob(2)); x.gem(t, n); } return p.end;
  },
  // 真ん中の壁をはさんだ2本道。片方が次々にふさがるので、切れ目で渡り直す
  fork(x, a, b, l) {
    const T = x.sub * (x.gap(1, 0.6) > x.sub ? 2 : 1), hs = []; for (let r = Math.ceil((a + 3) / T) * T; r < b - 1; r += T) if (r - a >= Math.ceil(x.rps * 0.42)) hs.push(r); let i = 0; const p = x.path(a, b, l, hs, 2, 0, 4, (cur, room) => { i++; const to = cur < 2 ? 3 : cur > 2 ? 1 : x.mir > 0 ? 3 : 1; return room > 0.36 && (i === 1 || x.chance(0.55 + x.hard * 0.3)) ? to : cur; }); x.slab(a, b, l, 0, 4);
    for (let r = a + 2; r < b; r++) { const s = p.at.get(r); if ((r - x.o0) % x.half === 0) x.put(p, r, 2, 'P'); if (s.lo === s.hi && s.lo !== 2) { const t = 4 - s.lo, u = p.turns.find(v => v[0] === r); if (u) for (const q of [t - 1, t, t + 1]) if (q !== 2) x.put(p, r, q, x.ob(r / x.sub | 0)); if ((r - x.o0) % x.sub === 0) x.put(p, r, s.lo < 2 ? 0 : 4, x.arc > 0.5 ? x.ob(1) : 'P'); } } for (const [t, , n] of p.turns) { x.glow(t); x.gem(t, n); } return p.end;
  },
  // 横木が並ぶはしご。横木の上だけ横に動ける
  rungs(x, a, b, l) {
    const h = x.half, hs = x.hits(a + 2, b, x.gap(0.7, 0.4), 0.9).map(r => Math.round((r - x.o0) / x.sub) * x.sub + x.o0).filter((r, i, q) => r > a + 1 && r < b && q.indexOf(r) === i), p = x.path(a, b, l, hs, 1); for (let r = a; r < b; r++) { const { lo, hi } = p.at.get(r), k = (r - x.o0) % x.sub; if (k < Math.max(1, h >> 1)) { x.pave(r, r + 1, 0, 4, r > a + 1 && x.arc > 0.3 ? 'r' : '#'); if (k === 0 && r > a + 1) for (const q of [0, 4]) if (x.chance(x.p.obstacles)) x.put(p, r, q, x.ob(r / x.sub | 0)); } else x.pave(r, r + 1, lo, x.hard < 0.35 ? clampL(hi + 1) : hi); } for (const [t, , n] of p.turns) x.gem(t, n); return p.end;
  },
  // 左右に揺れる床の橋を、振り子がはさむ
  swing(x, a, b, l) {
    const p = x.path(a, b, l, x.hits(a + 3, b, x.gap(0.95, 0.5), 0.8)); for (let r = a; r < b; r++) { const { lo, hi } = p.at.get(r); x.pave(r, r + 1, clampL(lo - 1), clampL(hi + 1), r > a + 1 ? 'm' : '#'); if (r > a + 2 && r % x.sub === 0) { const sd = (r / x.sub) & 1 ? lo - 1 : hi + 1; x.put(p, r, sd, 'S'); if (x.hard > 0.5) x.put(p, r, sd < lo ? hi + 1 : lo - 1, x.ob(0)); } } for (const [t, , n] of p.turns) { x.f(t, n, '+'); x.gem(t, n); } return p.end;
  },
  // 拍ごとに違う仕掛けが出てくる通り
  parade: (x, a, b, l) => x.hall(a, b, l, { type: r => ['R', 'D', 'O', 'S', 'H', 'P'][(Math.floor((r - x.o0) / x.sub) + (x.mir > 0 ? 0 : 3)) % 6], step: x.sub, near: x.arc < 0.4, far: 0.55, gapE: 0.95, gapH: 0.44 }),
  // 細い道。曲がる瞬間だけ、内と外から仕掛けが出る
  corner(x, a, b, l) {
    const p = x.path(a, b, l, x.hits(a + 2, b, x.gap(0.72, 0.34), 0.95), 2); for (let r = a; r < b; r++) { const { lo, hi } = p.at.get(r); x.pave(r, r + 1, clampL(lo - (x.hard < 0.5 ? 1 : 0)), hi); } p.turns.forEach(([t, c, n], i) => { const o = n + Math.sign(n - c); for (let r = t; r <= Math.min(b - 1, t + 1); r++) for (const q of [c, o]) if (q >= 0 && q < LANES) x.f(r, q); x.put(p, t, c, x.ob(i)); if (i % 2) x.put(p, t, o, x.ob(i + 1)); x.f(t, n, '+'); x.gem(t, n); }); return p.end;
  },
  // 動く仕掛けの列を、2拍の跳躍で次々に跳び越す
  vault(x, a, b, l) {
    const s = x.sub, J = Math.ceil((a + 2) / s) * s; if (J + 2 * s >= b) return P.hurdle(x, a, b, l); let cur = l, r = J; x.pave(a, J, clampL(l - 1), clampL(l + 1)); while (r + 2 * s < b) { const t = r + 2 * s; cur = x.jump(r, t, cur, 'J', true); const e = r + 5 * s < b ? t + s : b; x.pave(t, e, clampL(cur - 1), clampL(cur + 1)); x.glow(t); r = t + s; if (e === b) break; } return cur;
  },
});
P.glide = P.weave;

const JUMP = { j: 1, J: 2, K: 4 };
// 跳躍: 踏切 J 列 → 着地 t 列。下には越えていく物を並べる(空中で高さが足りる列だけ)
Ctx.prototype.jump = function (J, t, l, ch, force) {
  const n = this.step(t, l, ch === 'j' ? 1 : 2), len = t - J, rich = force || this.chance(this.p.obstacles * (0.45 + this.e * 0.6)), un = this.ob(Math.floor(this.rng() * 8)), ty = OBJ[un].hi < 2 ? un : 'P'; for (let r = J; r < t; r++) for (let q = 0; q < LANES; q++) this.wipe(r, q); for (let q = l - 1; q <= l + 1; q++) this.f(J, q, ch);
  for (let k = 1; k < len; k++) {
    const y = jumpY(ch, k / len), on = (J + k) % this.sub === 0 || ch !== 'K'; const L = clampL(Math.round(l + (n - l) * k / len));
    if (rich && on && ch !== 'j' && y > OBJ[ty].hi + 0.16) for (let q = 0; q < LANES; q++) { if (ch === 'K' && !((q + k / this.sub) & 1)) continue; this.f(J + k, q); if (q !== L || y > OBJ[ty].hi + 0.5) this.o(J + k, q, ty); }
    if (rich && ch === 'j' && k === len >> 1 && y > 0.7) for (let q = clampL(l - 1); q <= clampL(l + 1); q++) { this.f(J + k, q); if (q !== L) this.o(J + k, q, 'B'); }
    if (ch !== 'j' ? k % Math.max(1, this.sub >> 1) === 0 : k === len >> 1) this.gem(J + k, L);
  }
  return n;
};

// 区間 [r0,r1) を小節ごとの島に分けて組み立てる。cad: 終わり方 none/neck/j/J/K
function build(x, r0, r1, lane, keys, seeds, cad) {
  const bar = x.bar, jr = JUMP[cad] ? r1 - JUMP[cad] * x.sub : r1, cut = [r0]; for (let r = (Math.floor(r0 / bar) + 1) * bar; r < jr; r += bar) if (r - cut.at(-1) >= 4 && jr - r >= 4) cut.push(r); cut.push(jr); const N = cut.length - 1;
  for (let i = 0; i < N; i++) {
    const a = cut[i], b1 = cut[i + 1], last = i === N - 1, sd = seeds[i % seeds.length]; x.rng = mulberry(sd.s); x.mir = sd.m; x.lastDir = 0; x.arc = N > 1 ? i / (N - 1) : 0.6; x.o0 = a;
    const hop = !last && b1 - a >= x.sub * 3 && b1 % x.sub === 0 && x.chance(x.p.jumps * (0.25 + x.e * 0.5) * (i % 2 ? 1.25 : 0.6)), nk = x.hard < 0.35 ? 1 : 2, e = last ? (JUMP[cad] ? jr - 1 : cad === 'none' ? jr : jr - nk) : hop ? b1 - x.sub - 1 : b1 - nk;
    const k = b1 - a < 6 ? 'rest' : keys[i % keys.length]; lane = clampL((P[k] || P.weave)(x, a, Math.max(a + 2, e), lane)); for (let q = 0; q < LANES; q++) if (OBJ[x.obj[a][q]].solid) x.o(a, q, '.'); x.glow(a);
    for (let r = Math.max(a + 2, e); r < Math.min(b1, x.rows); r++) for (let q = 0; q < LANES; q++) x.wipe(r, q);
    if (last && JUMP[cad]) { x.pave(jr - 1, jr, clampL(lane - 1), clampL(lane + 1)); lane = x.jump(jr, r1, lane, cad); } else if (hop) { x.pave(b1 - x.sub - 1, b1 - x.sub, clampL(lane - 1), clampL(lane + 1)); lane = x.jump(b1 - x.sub, b1, lane, 'j'); }
    else if (e < b1) x.pave(e, b1, lane, x.hard < 0.35 ? clampL(lane + (lane < 2 ? 1 : -1)) : lane); // くびれ
  }
  return lane;
}

function weights(x, e) {
  const h = x.hard, p = x.p, w = {}, hi = Math.max(0, e - 0.4) * 2.2, lo = Math.max(0, 0.7 - e) * 1.6, ob = p.obstacles, mv = p.moving;
  w.rest = e < 0.3 ? 1.6 : e < 0.45 ? 0.4 : 0; w.weave = 0.5 + lo + p.narrow * 0.5; w.steps = 0.4 + lo; w.split = 0.6 + e * 0.3; w.holes = 0.7; w.crumble = p.narrow * (0.4 + h); w.mover = mv * (0.4 + h * 0.6 + lo * 0.4);
  w.bounce = p.jumps * (e > 0.35 ? 1.1 : 0.3); w.islands = p.jumps * 1.1; w.hurdle = p.jumps * ob * 1.3; w.leap = p.jumps * (0.5 + hi);
  w.slalom = ob * (0.35 + hi * 1.3); w.corridor = ob * (0.6 + hi); w.chase = ob * mv * (0.4 + hi * 1.5); w.pincer = ob * mv * (0.3 + hi * 1.6); w.stomp = ob * mv * (0.25 + hi * 2); w.roller = ob * mv * (0.2 + hi * 1.5); w.pendulum = ob * mv * (0.7 + hi * 0.7);
  w.funnel = ob * (0.6 + hi * 0.6); w.diag = ob * (0.6 + hi); w.checker = 0.5 + p.narrow * 0.4; w.hug = ob * 0.7 + p.narrow * 0.3; w.drum = ob * (0.3 + mv) * (0.4 + hi * 1.4); w.scatter = ob * (0.6 + hi * 0.7); w.fork = ob * (0.5 + hi * 0.7); w.rungs = 0.5 + lo * 0.6; w.swing = mv * (0.6 + lo * 0.5); w.parade = ob * mv * (0.6 + hi * 1.3); w.corner = 0.3 + ob * 0.4 + lo * 0.4; w.vault = p.jumps * ob * (0.6 + hi);
  for (const k in w) if (x.like.has(k)) w[k] *= 2.4;
  if (p.kind === 'stroll') { const ok = { rest: 1 + lo, weave: 1.4, steps: 1.2, holes: 0.9, split: 0.7, bounce: p.jumps, islands: p.jumps * 0.8, rungs: 0.8, corridor: ob * 0.8, funnel: ob * 0.5 }; for (const k in w) w[k] = ok[k] || 0; }
  return w;
}
function draw(w, rng) { let t = 0; for (const q in w) t += w[q]; let u = rng() * t; for (const q in w) { u -= w[q]; if (u <= 0) return q; } return 'weave'; }

export function chooseLength(bpm, sub, level) { // 1列の長さ。体感速度をテンポに依らず適正に保つ
  return Math.round(Math.max(0.7, Math.min(1.7, (7.4 + level * 0.42) / (bpm / 60 * sub))) * 1000) / 1000;
}

/** music: Timing用の設定, grid: toGrid()の結果, sections: [{bar,len,label,energy,pattern?}] */
export function generate({ music, grid, sections, rows, params, base }) {
  const p = { ...DEFAULT_PARAMS, ...params }, timing = new Timing(music);
  const c = { ...base, music, timing, rows, floor: emptyGrid(rows), obj: emptyGrid(rows), events: [], sections, tileLen: chooseLength(music.bpm, timing.sub, p.level), params: p };
  const rng = mulberry(p.seed * 7919 + 13), x = new Ctx(c, grid, p, rng), bar = x.bar;
  const memory = {}, plan = [], used = {}, base0 = x.hard; let prev = '', lane = 2; x.arc = 0; x.o0 = 0;
  sections.forEach((s, si) => {
    const r0 = s.bar * bar, r1 = Math.min(rows, si === sections.length - 1 ? rows : (s.bar + s.len) * bar); if (r1 - r0 < 4) return;
    const nextE = sections[si + 1]?.energy ?? 0, mem = memory[s.label], list = [], bs = bar / x.rps, phr = bar * (bs > 2.9 ? 2 : bs < 0.9 ? 8 : 4), end0 = si === sections.length - 1; x.e = s.energy;
    let r = r0, i = 0;
    while (r < r1) {
      let end = r + phr; if (r1 - end < bar * 1.5) end = r1; const close = end >= r1, fix = s.pattern && s.pattern !== 'auto' ? s.pattern : null; let keys, seeds;
      x.hard = Math.max(0, base0 + (r / rows - 0.35) * 0.3 + (s.energy - 0.5) * 0.12); // 終盤ほど、また盛り上がるほど少し厳しく
      if (!fix && mem?.[i]) { keys = mem[i].keys; seeds = mem[i].seeds.map(q => ({ s: q.s, m: -q.m })); } // 同じ旋律には同じ型を鏡写しで
      else {
        const w = weights(x, s.energy); for (const q in w) { w[q] *= Math.pow(0.45, used[q] || 0); if (q === prev) w[q] = 0; } const A = fix || draw(w, rng); w[A] = 0; const B = fix || draw(w, rng), s1 = Math.floor(rng() * 1e9), s2 = Math.floor(rng() * 1e9), m = rng() < 0.5 ? 1 : -1; w[B] = 0; const C = fix || draw(w, rng), s3 = Math.floor(rng() * 1e9), form = s.energy < 0.35 ? 0 : Math.floor(rng() * 4); // 句の組み立ても4通り: AABA ABAC ABBC ABCA
        keys = [[A, A, B, A], [A, B, A, C], [A, B, B, C], [A, B, C, A]][form]; const sq = { [A]: s1, [B]: s2, [C]: s3 }; seeds = keys.map((k, n) => ({ s: sq[k] + (n === 3 && keys.indexOf(k) < 3 ? 1 : 0), m: keys.indexOf(k) < n && n < 3 ? -m : m })); if (phr > bar * 4) { keys = keys.flatMap(k => [k, k]); seeds = seeds.flatMap(q => [q, { s: q.s, m: -q.m }]); }
      }
      if (si === 0 && i === 0 && !fix) keys = ['rest', 'rest', 'weave', 'weave'];
      // 句の終わり方: 区間の変わり目は大きく、句の変わり目は1拍、静かな所はくびれだけ
      const jp = p.jumps > 0.08, rise = nextE - s.energy; let cad = 'neck'; if (end >= rows) cad = 'none'; else if (jp && close) cad = rise > 0.2 && end - r > 5 * x.sub ? 'K' : rise > -0.25 && s.energy > 0.3 ? 'J' : 'j'; else if (jp && (s.energy > 0.35 || rng() < p.jumps)) cad = rng() < p.jumps * s.energy * 0.7 ? 'J' : 'j'; if (end0 && close) cad = 'none'; if (fix === 'glide' && end < rows) cad = 'K';
      for (const k of new Set(keys)) used[k] = (used[k] || 0) + 1; list.push({ keys, seeds }); plan.push([r, end, keys[0], si]); lane = build(x, r, end, lane, keys, seeds, cad); x.pave(Math.min(rows - 1, end), Math.min(rows, end + 1), clampL(lane - 1), clampL(lane + 1)); prev = keys[0]; r = end; i++;
    }
    if (!mem) memory[s.label] = list; x.rng = rng; x.hard = base0;
  });
  c.plan = plan; repair(c); tighten(c, grid, x.acc, (p.level - 1.4) / 4.6, mulberry); repair(c); trim(c, (p.level - 1.4) / 4.6 * (0.7 + p.narrow * 0.4), mulberry); repair(c); finishGems(c, x); checkpoints(c, sections, bar); accentTiles(c, grid); directEvents(c, sections, bar, rng, plan); repair(c);
  for (let r = 0; r < rows; r++) for (let l = 0; l < LANES; l++) if (c.obj[r][l] === '*' && Math.abs(c.route[r] - (l - 2)) > 0.5) c.obj[r][l] = '.';
  stage(c, sections, bar); c.level = rate(c); return c;
}

// 選択範囲だけを別の型・別の種で作り直す(エディタ用)
export function regenerateRange(c, grid, r0, r1, pattern, seed, energy) {
  const p = { ...DEFAULT_PARAMS, ...c.params, seed }, rng = mulberry(seed * 104729 + 7), x = new Ctx(c, grid, p, rng); x.e = energy ?? 0.6;
  const before = solve(c).route; let lane = clampL(Math.round((before[Math.max(0, r0 - 1)] ?? 0) + 2));
  for (let r = r0; r < r1; r++) { c.floor[r].fill('.'); for (let l = 0; l < LANES; l++) c.obj[r][l] = '.'; }
  x.arc = 0; x.o0 = r0; const phr = x.bar * 4; let prev = ''; const land = r1 < c.rows && r1 % x.bar === 0 && c.floor[r1].some(q => q !== '.');
  for (let r = r0; r < r1;) { let end = Math.min(r1, r + phr); if (r1 - end < x.bar * 1.5) end = r1; const fix = pattern && pattern !== 'auto' ? pattern : null, w = weights(x, x.e); w[prev] = 0; const A = fix || draw(w, rng), s1 = Math.floor(rng() * 1e9), m = rng() < 0.5 ? 1 : -1; w[A] = 0; const cad = end >= c.rows ? 'none' : (end < r1 || land) && end - r >= x.bar && rng() < p.jumps + 0.2 ? (fix === 'glide' && end - r > 5 * x.sub ? 'K' : x.e > 0.6 ? 'J' : 'j') : 'neck'; lane = build(x, r, end, lane, [A, A, fix || draw(w, rng), A], [{ s: s1, m }, { s: s1, m: -m }, { s: s1 + 5, m }, { s: s1 + 1, m }], cad); if (end < r1) x.pave(end, end + 1, clampL(lane - 1), clampL(lane + 1)); prev = A; r = end; }
  const nx = r1 < c.rows ? [...c.floor[r1].keys()].filter(l => c.floor[r1][l] !== '.') : [];
  if (nx.length && !nx.includes(lane)) { const t = nx.reduce((a, b) => Math.abs(b - lane) < Math.abs(a - lane) ? b : a); for (let r = Math.max(r0, r1 - 2); r < r1; r++) for (let q = Math.min(lane, t); q <= Math.max(lane, t); q++) { if (c.floor[r][q] === '.') c.floor[r][q] = '#'; if (OBJ[c.obj[r][q]].solid) c.obj[r][q] = '.'; } }
  repair(c, r0, r1 + 2); accentTiles(c, grid, r0, r1); return c;
}

export function repair(c, a = 0, b = c.rows) {
  for (let it = 0; it < 24; it++) {
    const s = solve(c); c.route = s.route; c.routeY = s.routeY; c.issues = s.issues; const bad = s.issues.filter(r => r >= a && r < b); if (!bad.length) return true;
    const air = airProfile(c);
    for (const f of bad) {
      const l0 = clampL(Math.round((s.route[Math.max(0, f - 1)] ?? 0) + 2)), nl = clampL(Math.round((s.route[Math.min(c.rows - 1, f + 1)] ?? 0) + 2)), w = Math.min(2, it >> 2);
      for (let r = Math.max(a, f - 2 - (it >> 1)); r <= Math.min(b - 1, f + 1 + (it >> 2)); r++) for (let q = Math.max(0, Math.min(l0, nl) - w); q <= Math.min(4, Math.max(l0, nl) + w); q++) {
        if (OBJ[c.obj[r][q]].solid) c.obj[r][q] = '.'; if (c.floor[r][q] === '.' && (r >= f - 1 || air[r] === 0)) c.floor[r][q] = '#'; }
    }
  }
  return false;
}

const half = c => (c.floor[0].length - 1) / 2, clampN = (c, l) => Math.max(0, Math.min(c.floor[0].length - 1, l)); // MASTERは7レーン以上
export function finishGems(c, x) {
  const W = c.floor[0].length, H = half(c);
  const want = Math.round((c.rows / x.rps) * (0.25 + c.params.gems * 0.55)), on = [];
  // ルート上で取れないジェムは外す
  for (let r = 0; r < c.rows; r++) for (let l = 0; l < W; l++) if (c.obj[r][l] === '*') { if (Math.abs(c.route[r] - (l - H)) < 0.5) on.push([r, l]); else c.obj[r][l] = '.'; }
  const s = r => x.grid.mid[r] + x.grid.high[r] * 0.5 + (r % x.sub === 0 ? 0.3 : 0);
  if (on.length > want) { on.sort((p, q) => s(p[0]) - s(q[0])); for (const [r, l] of on.slice(0, on.length - want)) c.obj[r][l] = '.'; }
  else { const have = new Set(on.map(o => o[0])), q = []; for (let r = 4; r < c.rows - 2; r++) q.push(r); q.sort((p, w) => s(w) - s(p)); let n = on.length; for (const r of q) { if (n >= want) break; let ok = true; for (let k = -3; k <= 3; k++) if (have.has(r + k)) ok = false; const l = clampN(c, Math.round(c.route[r] + H)); if (ok && c.obj[r][l] === '.' && Math.abs(c.route[r] - (l - H)) < 0.3) { c.obj[r][l] = '*'; have.add(r); n++; } } }
}
export function checkpoints(c, sections, bar) {
  const H = half(c);
  const targets = [0.25, 0.5, 0.75].map(t => t * c.rows), used = [];
  for (const t of targets) {
    const starts = sections.map(s => s.bar * bar).concat(Array.from({ length: Math.floor(c.rows / bar) }, (_, i) => i * bar)); const near = starts.filter(r => r > bar && r < c.rows - bar).sort((a, b) => Math.abs(a - t) - Math.abs(b - t) - (sections.some(s => s.bar * bar === a) ? bar * 1.5 : 0) + (sections.some(s => s.bar * bar === b) ? bar * 1.5 : 0));
    find: for (const s of near) for (let k = 0; k < bar; k++) { const r = s + k; if (r >= c.rows - 4 || used.some(u => Math.abs(u - r) < bar * 2)) continue; if (c.routeY[r] > 0) continue; const l = clampN(c, Math.round(c.route[r] + H)); if (Math.abs(c.route[r] - (l - H)) > 0.3 || c.floor[r][l] === '.' || FLOOR[c.floor[r][l]].jump || OBJ[c.obj[r][l]].solid) continue; c.obj[r][l] = 'C'; used.push(r); break find; }
  }
}
// 両脇の見せ場。区間の頭は門の連なり、盛り上がる所は大柱と大槌が拍ごとに立つ。静かな所は置かない(差をつける)
export function stage(c, sections, bar) {
  const W = c.floor[0].length, H = half(c), sub = c.timing.sub, put = (r, ch) => { if (r < 0 || r >= c.rows) return; let best = -1, d = -1; for (let l = 0; l < W; l++) if (c.obj[r][l] === '.') { const k = Math.abs(c.route[r] - (l - H)); if (k > d) { d = k; best = l; } } if (best >= 0) c.obj[r][best] = ch; };
  sections.forEach((s, i) => {
    const r0 = s.bar * bar, e = s.energy, rise = e - (sections[i - 1]?.energy ?? 0), bpb = bar / sub;
    for (let b = 0; b < s.len; b++) for (let k = 0; k < bpb; k++) {
      const r = r0 + b * bar + k * sub; if (r >= c.rows) return;
      if (b === 0 && k < 3 && (rise > 0.12 || (e > 0.6 && k < 2)) || (e <= 0.6 && b % 4 === 0 && k === 0)) { put(r, 'G'); continue; }
      if (e > 0.72) { if (b % 4 === 3) put(r, 'T'); else if (k % 2 === 0) put(r, 'T'); else if (b % 2) put(r, 'W'); } else if (e > 0.5) { if (k === 0 || (b % 4 === 3 && k % 2 === 0)) put(r, b % 4 === 3 ? 'W' : 'T'); } else if (e > 0.32 && b % 2 === 1 && k === 0) put(r, 'T');
    }
  });
}
export function accentTiles(c, grid, a = 0, b = c.rows) {
  const W = c.floor[0].length, H = half(c);
  for (let r = a; r < b; r++) { if (grid.low[r] > 0.6 && r % c.timing.sub === 0) { for (let l = 0; l < W; l++) if (c.floor[r][l] === '#') c.floor[r][l] = '+'; } else if (grid.high[r] > 0.62 || grid.mid[r] > 0.7) { const l = clampN(c, Math.round((c.route?.[r] ?? 0) + H)); if (c.floor[r][l] === '#') c.floor[r][l] = '+'; } }
}
function directEvents(c, sections, bar, rng, plan = []) {
  const ev = c.events, sub = c.timing.sub, rd = v => Math.round(Math.max(-1, Math.min(1, v)) * 100) / 100; let dir = 1;
  sections.forEach((s, i) => {
    const r = s.bar * bar, pe = sections[i - 1]?.energy ?? 0, z = rd((s.energy - 0.45) * 0.9); if (r >= c.rows) return; ev.push([r, 'mood', rd(s.energy)]); ev.push([r, 'zoom', z]);
    if (i && s.energy - pe > 0.15) ev.push([r, 'flash', rd(0.4 + s.energy - pe)]);
    for (let b = 0; b < s.len; b += 4) { const q = r + b * bar; if (q >= c.rows) break; dir = -dir; const g = 0.6 + s.energy * 0.6; ev.push([q, 'curve', rd(dir * (0.25 + rng() * 0.6) * g)]); ev.push([q, 'hill', rd((rng() - 0.45) * 1.5 * g)]); ev.push([q, 'tilt', rd(-dir * s.energy * (0.15 + rng() * 0.45))]); }
  });
  // 大きく跳ぶ間はカメラを引く
  for (let r = 0; r < c.rows; r++) { const k = c.floor[r].includes('K') ? 4 : c.floor[r].includes('J') ? 2 : 0; if (!k) continue; const s = sections.filter(q => q.bar * bar <= r + k * sub).pop(), z = s ? (s.energy - 0.45) * 0.9 : 0; ev.push([r, 'zoom', rd(z + (k > 2 ? 0.6 : 0.3))]); ev.push([r + k * sub, 'zoom', rd(z)]); }
  ev.sort((a, b) => a[0] - b[0]); void plan;
}

// 体感の難しさ(strain の値)を 1〜30 のレベルにする
// 13までは従来どおり。その上は、振り付け式の譜面の重さに合わせて目盛りを広く取る(30は、動きと初見殺しが詰まった譜面だけ)
export const levelOf = v => v < 2.2 ? 1 + 29 * Math.pow(Math.max(0, v - 0.7) / 4.3, 0.85) : 12.83 + (v - 2.2) * 3.4;
export const toLevel = v => Math.max(1, Math.min(30, Math.round(levelOf(v))));
export const rate = (c, raw) => { const v = strain(c).value; return raw ? v : toLevel(v); };
