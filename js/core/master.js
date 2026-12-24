// MASTER譜面(31以上)の自動生成。7レーン以上の道に、曲の音から直接「動き」を振り付け(choreo.js の d:'m')、
// 反転・透明化・盲目の区間を曲の構成に合わせて置く。ねらったレベルに合うまで激しさを変えて作り直す。
// 不可能にしないための約束:
//  - 反転が切り替わる前後には必ず息つぎがあり、その間は動かなくてよい
//  - 仕掛けの重い区間ほど、動きそのものは控えめにする(レベルが上がるほど、この手加減が小さくなる)
//  - 盲目の区間は、入る直前に見えていた長さまで。見て覚えた形をそのままなぞれば抜けられる
//  - 1つの動きの猶予が SAFE ミリ秒(31で17、38で12)を割る譜面は選ばない
import { packGrid, mulberry, BLIND, FLOOR, OBJ, laneX } from './format.js'; import { choreograph } from './choreo.js'; import { gradeMaster } from './grade.js'; import { supported, solve } from './rules.js'; import { chartFor } from './difficulty.js';
export const M_MIN = 31, M_MAX = 40, SAFE = lv => Math.max(12, Math.min(17, 17 - (lv - 33)));
// 使う仕掛けと、自動で入り始めるレベル。制作画面で1つずつ入り切りできる
export const TRICKS = { flip: { name: '反転（天井）', from: 31 }, swap: { name: '反転（逆操作）', from: 31 }, fade: { name: '透明化', from: 33 }, blind: { name: '盲目タイル', from: 35 } };
export const tricksFor = lv => Object.keys(TRICKS).filter(k => lv >= TRICKS[k].from);
const lim = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), hash = (s, n) => { let h = 2166136261 ^ n; for (const ch of String(s)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return (h ^ h >>> 15) >>> 0; };
// 仕掛けの区間を決める → [{kind:[...], a, b}] (列)。同じ名前の区間には同じ仕掛けが帰ってくる
export function plan(c, { level, use, seed = 1 }) {
  const sub = c.timing.sub, bar = sub * c.timing.bpb, rps = c.timing.rowsPerSec(0), nb = Math.floor(c.rows / bar), sec = bar / rps, h = lim((level - M_MIN) / 7), out = [], base = use.filter(k => k !== 'fade'), mem = {}; if (!use.length) return out;
  const len = s => Math.max(1, Math.round(s / sec)), at = b => { let q = c.sections[0]; for (const s of c.sections) if (s.bar <= b) q = s; return q; }, top = Math.max(...c.sections.map(s => s.energy)); let b = Math.max(1, len(3)), turn = seed % 7;
  while (b < nb - 1) {
    const s = at(b), rng = mulberry(hash(s.label + (b - s.bar), seed * 131)), id = s.label + ':' + (b - s.bar), P = base.length ? base : use; let k = mem[id] ??= [P[turn++ % P.length]], n = Math.min(nb - 1 - b, len(k[0] === 'blind' ? 2.4 + h * 1.6 : 3.6 + h * 2 + rng() * 2)); if (n < 1) break;
    if (k.length === 1 && s.energy >= top - 0.12) { if (h > 0.4 && k[0] !== 'blind' && use.includes('flip') && use.includes('swap')) k = ['flip', 'swap']; else if (use.includes('fade') && k[0] !== 'blind' && rng() < 0.4 + h * 0.4) k = [...k, 'fade']; } else if (k.length === 1 && !base.length) k = ['fade'];
    out.push({ kind: k, a: b * bar, b: (b + n) * bar }); b += n + len(lim(5.2 - h * 3.4 + rng() * 2 - s.energy * 1.2, 1, 8));
  }
  // 短い曲でも、使うと決めた仕掛けは1回は出す
  for (const k of use) if (!out.some(s => s.kind.includes(k)) && out.length) { const s = out[k === 'fade' ? out.length - 1 : out.length - 1 - use.indexOf(k) % out.length]; if (k === 'fade') { if (!s.kind.includes('blind')) s.kind = [...s.kind, 'fade']; } else if (out.length > 1 || use.length === 1) { s.kind = [k]; if (k === 'blind') s.b = Math.min(s.b, s.a + len(2.4 + h * 1.6) * bar); } }
  return out;
}
// 列ごとの「仕掛けの重さ」。猶予が何分の1に感じられるか。採点と手加減の両方に使う
export function burden(c) {
  const f = new Float32Array(c.rows).fill(1), now = { flip: 0, swap: 0, fade: 0 }, ev = c.events || [], sub = c.timing.sub, len = (c.blind || BLIND) * sub; let i = 0, dark = -1; const n = c.floor[0].length;
  for (let r = 0; r < c.rows; r++) {
    while (i < ev.length && ev[i][0] <= r) { if (ev[i][1] in now) now[ev[i][1]] = ev[i][2] > 0.5 ? 1 : 0; i++; } if (c.floor[r].includes('b') && !(c.routeY?.[r] > 0) && c.floor[r][Math.round((c.route?.[r] ?? 0) - laneX(0, n))] === 'b') dark = r + len;
    f[r] = (now.flip ? 1.15 : 1) * (now.swap ? 1.55 : 1) * (now.fade ? 1.2 : 1) * (r < dark ? 1.75 : 1);
  } return f;
}
const jumpAt = (g, r) => g.floor[r].some(q => FLOOR[q].jump);
// 盲目タイルを敷く。区間の頭で道幅いっぱいに置くので必ず踏む。高いレベルでは、道の脇にも罠として置く
function darken(g, P, level, seed) {
  const sub = g.timing.sub, z = mulberry(seed * 71 + 9); for (const s of P) if (s.kind.includes('blind')) { let r = s.a; while (r < s.b && (g.routeY[r] > 0 || jumpAt(g, r))) r++; if (r < s.b) for (let l = 0; l < g.floor[r].length; l++) if (g.floor[r][l] !== '.' && g.floor[r][l] !== 'v') g.floor[r][l] = 'b'; }
  if (level >= 36) for (let r = sub * 8; r < g.rows - sub * 4; r++) { if (r % sub || g.routeY[r] > 0 || jumpAt(g, r) || z() > 0.10 + (level - 36) * 0.05) continue; const me = Math.round(g.route[r] - laneX(0, g.floor[r].length)); for (const l of [me - 1, me + 1]) if (g.floor[r][l] === '#' && g.obj[r][l] === '.' && Math.abs(g.route[r] - laneX(l, g.floor[r].length)) > 0.7) g.floor[r][l] = 'b'; }
}
// 猶予が下限を割った所だけ、道すじのすぐ脇の物をどけ、床を1マス足す
function loosen(g, safe) {
  const N = g.floor[0].length, x0 = laneX(0, N); for (let it = 0; it < 6; it++) {
    g.G = gradeMaster(g); if (g.G.min >= safe) break; const raw = g.G.raw; let hit = 0;
    for (let r = 2; r < g.rows - 2; r++) if (raw[r] < safe + 2) for (let q = r - 1; q <= r + 1; q++) { const a = Math.min(g.route[q - 1], g.route[q], g.route[q + 1]) - x0, b = Math.max(g.route[q - 1], g.route[q], g.route[q + 1]) - x0, w = it > 2 ? 0.75 : 0.4;
      for (let l = Math.max(0, Math.ceil(a - w)); l <= Math.min(N - 1, Math.floor(b + w)); l++) { if (OBJ[g.obj[q][l]].solid) { g.obj[q][l] = '.'; hit++; } if (!(g.routeY[q] > 0) && !jumpAt(g, q) && (g.floor[q][l] === '.' || g.floor[q][l] === 'v')) { g.floor[q][l] = '#'; hit++; } } }
    if (!hit) break; if (it > 2) { const s = solve(g, { speed: 14 }); g.route = s.route; g.routeY = s.routeY; g.issues = s.issues; }
  } if (drift(g)) { for (let i = 0; i < 4 && drift(g, true); i++); } g.G = gradeMaster(g);
}
export function make(c, { level, lanes = 7, use = tricksFor(level), power, seed = 1, blind = 0 }) {
  const rps = c.timing.rowsPerSec(0), bar = c.timing.sub * c.timing.bpb, P = plan(c, { level, use, seed: (c.params?.seed || 1) * 7 + seed }), h = lim((level - M_MIN) / 7), soft = 1 - h * 0.45, W = { flip: 0.12, swap: 0.62, fade: 0.18, blind: 0.75 }, pre = Math.round(rps * 0.2), post = Math.round(rps * (0.46 - h * 0.12));
  const edge = P.flatMap(s => s.kind.some(k => k === 'flip' || k === 'swap') ? [s.a, s.b] : []), ease = r => { let v = 0; for (const s of P) if (r >= s.a - bar / 4 && r < s.b) for (const k of s.kind) v += W[k]; return Math.min(1.3, v) * soft; }, calm = (a, b) => edge.some(e => a < e + post && b > e - pre);
  const src = { ...c, gen: 2, local: undefined, events: (c.events || []).filter(e => !(e[1] in TRICKS)) }, g = choreograph(src, { d: 'm', power, trick: 1, seed: seed * 977 + (c.params?.seed || 1), lanes, ease: P.length ? ease : null, calm: edge.length ? calm : null });
  g.events = [...src.events, ...P.flatMap(s => s.kind.filter(k => k !== 'blind').flatMap(k => [[s.a, k, 1], [Math.min(s.b, c.rows - 1), k, 0]]))].sort((a, b) => a[0] - b[0] || a[2] - b[2]); g.blind = blind || (level >= 37 ? BLIND + 2 : BLIND); darken(g, P, level, seed); g.safe = SAFE(level); for (let i = 0; i < 4; i++) { loosen(g, g.safe); again(g); if (!unfair(g)) break; } return g;
}
// 遅い曲で、列と列の間に床のない所を長く通っていないか。fill なら床を足して直す
function drift(g, fill) {
  const rps = g.timing.rowsPerSec(0), N = g.floor[0].length; let off = 0, n = 0; if (rps > 9) return 0; for (let k = 8; k < (g.rows - 2) * 8; k++) { const r = k >> 3, f = (k & 7) / 8, q = Math.round(k / 8), x = g.route[r] + (g.route[r + 1] - g.route[r]) * f; if (g.routeY[r] > 0 || g.routeY[r + 1] > 0 || supported(g.floor[q], x)) { off = 0; continue; }
    off += 1 / 8 / rps; if (off > 0.035) { n++; const l = Math.max(0, Math.min(N - 1, Math.round(x - laneX(0, N)))); if (fill && !jumpAt(g, q)) { g.floor[q][l] = '#'; if (OBJ[g.obj[q][l]].solid) g.obj[q][l] = '.'; } off = 0; } } return n;
}
// 反転が切り替わった直後に、動かされてしまわないか
function jerk(g) { const rps = g.timing.rowsPerSec(0); let n = 0; for (const e of g.events) if (e[1] === 'flip' || e[1] === 'swap') { let a = -99, b = 99; for (let q = Math.max(0, e[0] - 1); q <= e[0] + Math.round(rps * 0.25) && q < g.rows; q++) { a = Math.max(a, g.G.lo[q]); b = Math.min(b, g.G.hi[q]); } if (a > b + 0.05) n++; } return n; }
// 遊ぶ時と同じやり方で道すじを引き直して測る(手直しで床が変わると、道すじも変わるため)
function again(g) { const s = solve(g, { speed: 14 }); g.route = s.route; g.routeY = s.routeY; g.issues = s.issues; g.G = gradeMaster(g); }
// 道すじが穴を横切っていないか、猶予が人の限界を割っていないか
export function unfair(g) { let n = g.issues.length; for (let r = 1; r < g.rows; r++) { if (g.routeY[r] || g.routeY[r - 1]) continue; const m = (g.route[r] + g.route[r - 1]) / 2; if (!supported(g.floor[r], m) && !supported(g.floor[r - 1], m)) n++; } return n + drift(g) + jerk(g) + (g.G.min < g.safe ? 1 : 0); }
export const pick = g => ({ lanes: g.floor[0].length, floor: packGrid(g.floor), obj: packGrid(g.obj), events: g.events, blind: g.blind, level: Math.round(g.G.level) });
// ねらったレベルのMASTER譜面を作る。1手ごとに yield するので、画面を止めずに進められる。戻り値は c.master に入れる形
export function* aimMaster(c, { level = M_MIN, lanes = 7, use, blind, tries = 48, seed = 1 } = {}) {
  use ||= tricksFor(level); let p = 0.25 + (level - M_MIN) * 0.16, best = null; const X = chartFor(c, 'x'), xz = X === c ? -9 : gradeMaster(X).z; // 同じ曲のEXPERTより必ず難しくする
  for (let i = 0; i < tries; i++) {
    const q = lim(p + ((i * 0.618) % 1 - 0.5) * (i < 4 ? 0.1 : 0.45), -0.5, 2.4), g = make(c, { level, lanes, use, blind, power: q, seed: seed + (i >> 1) * 3 }), e = g.G.level - level, s = Math.abs(e) + unfair(g) * 9 + Math.max(0, xz + 0.12 - g.G.z) * 12; p = lim(p - e * 0.09, -0.4, 2.2);
    if (!best || s < best.s) best = { s, g, q }; if (s < 0.35) break; yield i / tries;
  }
  return { ...pick(best.g), aim: level, use, at: [Math.round(best.q * 1000) / 1000], bad: unfair(best.g) };
}
