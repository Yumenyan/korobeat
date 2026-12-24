// MASTER譜面(31以上)の自動生成。7レーン以上の道に、曲の音から直接「動き」を振り付け(choreo.js の d:'m')、
// 反転・透明化・盲目の区間を曲の構成に合わせて置く。ねらったレベルに合うまで激しさを変えて作り直す。
// 不可能にしないための約束:
//  - 操作の変わる仕掛け(反転・氷・横風・双子など)が切り替わる前後には必ず息つぎがあり、その間は動かなくてよい
//  - 仕掛けの重い区間ほど、動きそのものは控えめにする(レベルが上がるほど、この手加減が小さくなる)
//  - 盲目の区間は、入る直前に見えていた長さまで。見て覚えた形をそのままなぞれば抜けられる
//  - 1つの動きの猶予が SAFE ミリ秒(31で17、38で12)を割る譜面は選ばない
import { packGrid, mulberry, BLIND, FLOOR, OBJ, laneX, zone } from './format.js'; import { choreograph } from './choreo.js'; import { gradeMaster } from './grade.js'; import { supported, solve, fold, hitAt, ringMiss, BALL_R } from './rules.js'; import { chartFor } from './difficulty.js';
export const M_MIN = 31, M_MAX = 40, SAFE = lv => Math.max(12, Math.min(17, 17 - (lv - 33)));
// 使う仕掛けと、自動で入り始めるレベル。制作画面で1つずつ入り切りできる
// from=入り始めるレベル load=重さ(猶予が何分の1に感じられるか) ease=その区間で動きをどれだけ控えるか g=種類。同じ種類どうしは重ねない
export const TRICKS = {
  flip: { name: '反転（天井）', from: 31, load: 1.15, ease: 0.12, g: 'cam' }, swap: { name: '反転（逆操作）', from: 31, load: 1.55, ease: 0.5, g: 'hand' },
  twin: { name: '双子ボール', from: 31, load: 1.35, ease: 0.3, g: 'body' }, over: { name: '裏返る道', from: 31, load: 1.35, ease: 0.2, g: 'eye' }, slide: { name: 'ずれる道', from: 31, load: 1.28, ease: 0.15, g: 'eye' },
  slip: { name: '氷すべり', from: 31, load: 1.35, ease: 0.25, g: 'hand' }, ring: { name: '命の輪', from: 31, load: 1.05, ease: 0.1, g: 'ring' }, wind: { name: '横風', from: 32, load: 1.25, ease: 0.18, g: 'hand' }, spin: { name: '傾く世界', from: 32, load: 1.15, ease: 0.08, g: 'cam' },
  memo: { name: '消える道', from: 33, load: 1.5, ease: 0.35, g: 'eye' }, fade: { name: '透明化', from: 33, load: 1.2, ease: 0.18, g: 'mask' }, mute: { name: '無音', from: 33, load: 1.08, ease: 0, g: 'ear' },
  near: { name: '短い視界', from: 34, load: 1.4, ease: 0.28, g: 'eye' }, bolt: { name: '稲光', from: 34, load: 1.5, ease: 0.35, g: 'eye' }, blind: { name: '盲目タイル', from: 35, load: 1.75, ease: 0.7, g: 'eye' }, lag: { name: '時間差操作', from: 36, load: 1.65, ease: 0.5, g: 'hand' },
};
export const tricksFor = lv => Object.keys(TRICKS).filter(k => lv >= TRICKS[k].from);
const HARSH = ['swap', 'slip', 'wind', 'lag', 'twin'], fits = (a, k) => !a.some(q => q === k || TRICKS[q].g === TRICKS[k].g || (k === 'fade' && q === 'blind') || (q === 'fade' && k === 'blind') || (k === 'twin' && q === 'ring') || (k === 'ring' && q === 'twin')); // HARSH=切り替わる瞬間に息つぎが要るもの
const lim = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), hash = (s, n) => { let h = 2166136261 ^ n; for (const ch of String(s)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return (h ^ h >>> 15) >>> 0; };
// 仕掛けの区間を決める → [{kind:[...], a, b}] (列)。同じ名前の区間には同じ仕掛けが帰ってくる。
// 1曲で使う種類はしぼり、曲ごとに顔ぶれを変える。31でも曲の半分以上は何かの仕掛けの中を走る
export function plan(c, { level, use, seed = 1 }) {
  const sub = c.timing.sub, bar = sub * c.timing.bpb, rps = c.timing.rowsPerSec(0), nb = Math.floor(c.rows / bar), sec = bar / rps, h = lim((level - M_MIN) / 7), out = [], mem = {}; if (!use.length) return out;
  const len = s => Math.max(1, Math.round(s / sec)), at = b => { let q = c.sections[0]; for (const s of c.sections) if (s.bar <= b) q = s; return q; }, top = Math.max(...c.sections.map(s => s.energy)), z = mulberry(hash('order', seed));
  const side = use.filter(k => k === 'fade' || k === 'mute'), all = use.filter(k => !side.includes(k)).map(k => [z() - (TRICKS[k].from >= level - 1 && level > 32 ? 0.5 : 0) - (k === 'twin' ? 0.35 : 0), k]).sort((a, b) => a[0] - b[0]).map(q => q[1]), P = all.length ? all.slice(0, use.free ? 6 + Math.round(h * 3) : 99) : side; let b = Math.max(1, len(2)), turn = 0;
  while (b < nb - 1) {
    const s = at(b), rng = mulberry(hash(s.label + (b - s.bar), seed * 131)), id = s.label + ':' + (b - s.bar); let k = mem[id]; const hot = s.energy >= top - 0.12;
    if (!k) { k = [P[turn++ % P.length]]; const more = hot ? 0.55 + h * 0.45 : 0.15 + h * 0.6, pool = [...P, ...side]; for (let i = 0, p = more; i < (h > 0.8 ? 2 : 1); i++, p *= 0.4) if (rng() < p) { const j = Math.floor(rng() * pool.length); for (let q = 0; q < pool.length; q++) { const w = pool[(j + q) % pool.length]; if (fits(k, w)) { k = [...k, w]; break; } } } mem[id] = k; }
    const dark = k.includes('blind'), n = Math.min(nb - 1 - b, len(dark ? 2.4 + h * 1.6 : 5 + h * 2 + rng() * 2.4)); if (n < 1) break;
    out.push({ kind: k, a: b * bar, b: (b + n) * bar }); b += n + len(lim(4.6 - h * 2.4 + rng() * 1.6 - s.energy * 0.9, 0.8, 6)); /* 間は、配置だけで攻める所 */
  }
  // 自分で選んだ仕掛けは、短い曲でも1回は出す
  if (!use.free) for (const k of use) if (out.length && !out.some(s => s.kind.includes(k))) { const s = out.find(s => fits(s.kind, k) && s.kind.length < 3) || out[out.length - 1 - use.indexOf(k) % out.length]; if (fits(s.kind, k)) s.kind = [...s.kind, k]; else if (out.length > 1) s.kind = [k]; if (k === 'blind') s.b = Math.min(s.b, s.a + len(2.4 + h * 1.6) * bar); }
  return out;
}
// 列ごとの「仕掛けの重さ」。猶予が何分の1に感じられるか。採点と手加減の両方に使う
export function burden(c) {
  const f = new Float32Array(c.rows).fill(1), sub = c.timing.sub, len = (c.blind || BLIND) * sub, n = c.floor[0].length; let dark = -1;
  for (const k in TRICKS) { if (k === 'blind' || k === 'ring') continue; const t = zone(c, k); if (t) for (let r = 0; r < c.rows; r++) if (t[r]) f[r] *= TRICKS[k].load; }
  for (let r = 0; r < c.rows; r++) { if (c.floor[r].includes('b') && !(c.routeY?.[r] > 0) && c.floor[r][Math.round((c.route?.[r] ?? 0) - laneX(0, n))] === 'b') dark = r + len; if (r < dark) f[r] *= TRICKS.blind.load; } return f;
}
const jumpAt = (g, r) => g.floor[r].some(q => FLOOR[q].jump);
// 盲目タイルを敷く。区間の頭で道幅いっぱいに置くので必ず踏む。高いレベルでは、道の脇にも罠として置く
function darken(g, P, level, seed) {
  const sub = g.timing.sub, z = mulberry(seed * 71 + 9); for (const s of P) if (s.kind.includes('blind')) { let r = s.a; while (r < s.b && (g.routeY[r] > 0 || jumpAt(g, r))) r++; if (r < s.b) for (let l = 0; l < g.floor[r].length; l++) if (g.floor[r][l] !== '.' && g.floor[r][l] !== 'v') g.floor[r][l] = 'b'; }
  if (level >= 36) for (let r = sub * 8; r < g.rows - sub * 4; r++) { if (r % sub || g.routeY[r] > 0 || jumpAt(g, r) || z() > 0.10 + (level - 36) * 0.05) continue; const me = Math.round(g.route[r] - laneX(0, g.floor[r].length)); for (const l of [me - 1, me + 1]) if (g.floor[r][l] === '#' && g.obj[r][l] === '.' && Math.abs(g.route[r] - laneX(l, g.floor[r].length)) > 0.7) g.floor[r][l] = 'b'; }
}
// 通り道の両脇の床を、半小節ごとに削って細くする。広い道でも、EXPERTより狭い所を通らせるため
function hone(g, power, level, seed) {
  const N = g.floor[0].length, x0 = laneX(0, N), half = Math.max(g.timing.sub, g.timing.sub * g.timing.bpb >> 1), z = mulberry(seed * 53 + 17), k = lim(0.4 + power * 0.22 + (level - M_MIN) * 0.03, 0.35, 0.92);
  for (let u = half * 2; u < g.rows - half; u += half) { if (z() > k) continue; for (let r = u; r < u + half; r++) { if (g.routeY[r] > 0 || jumpAt(g, r) || g.routeY[r - 1] > 0) continue; const a = Math.min(g.route[r - 1], g.route[r], g.route[r + 1]) - x0, b = Math.max(g.route[r - 1], g.route[r], g.route[r + 1]) - x0; for (let l = 0; l < N; l++) if ((l < a - 0.55 || l > b + 0.55) && l > a - 2.2 && l < b + 2.2 && g.obj[r][l] === '.' && g.floor[r][l] !== '.') g.floor[r][l] = '.'; } }
}
// 双子の区間。もう1個が通る側にも同じ道を通す(ほかの物は左右ばらばらのまま残るので、両側を見ないと通れない)
function pair(g) {
  const t = zone(g, 'twin'); if (!t) return; const N = g.floor[0].length, x0 = laneX(0, N);
  for (let r = 1; r < g.rows - 1; r++) if (t[r]) { const j = jumpAt(g, r), a = Math.min(g.route[r - 1], g.route[r], g.route[r + 1]) - x0 - 0.4, b = Math.max(g.route[r - 1], g.route[r], g.route[r + 1]) - x0 + 0.4; if (j) for (let l = 0; l < N; l++) if (FLOOR[g.floor[r][l]].jump) g.floor[r][N - 1 - l] = g.floor[r][l]; for (let l = Math.max(0, Math.ceil(a)); l <= Math.min(N - 1, Math.floor(b)); l++) { const m = N - 1 - l; if (OBJ[g.obj[r][m]].solid) g.obj[r][m] = '.'; if (OBJ[g.obj[r][l]].solid) g.obj[r][l] = '.'; if (!(g.routeY[r] > 0) && !j) for (const w of [l, m]) if (g.floor[r][w] === '.' || g.floor[r][w] === 'v') g.floor[r][w] = '#'; } }
}
// 命の輪を、道すじの上の拍の頭に置く。通り道から半マスそれたら割れる
function rings(g, P, level) {
  const N = g.floor[0].length, sub = g.timing.sub, x0 = laneX(0, N), every = level >= 34 ? sub : sub * 2; for (const s of P) if (s.kind.includes('ring')) for (let r = s.a; r < s.b; r++) { if ((r - s.a) % every || g.routeY[r] > 0 || jumpAt(g, r)) continue; const l = Math.round(g.route[r] - x0), d = Math.abs(g.route[r] - x0 - l); if (d < 0.25 && Math.abs(g.route[r + 1] - g.route[r]) < 0.45 && Math.abs(g.route[r - 1] - g.route[r]) < 0.45 && (g.obj[r][l] === '.' || g.obj[r][l] === '*')) { if (g.obj[r][l] === '*') { const e = [r + 1, r - 1, r + 2].find(q => q > 0 && q < g.rows && !(g.routeY[q] > 0) && g.obj[q][Math.round(g.route[q] - x0)] === '.'); if (e == null) continue; g.obj[e][Math.round(g.route[e] - x0)] = '*'; } g.obj[r][l] = 'Y'; } }
}
// 仕上げ。動く瞬間の両脇に、当たる物を1つずつ置いて詰める。置くたびに猶予を測り、下限を割る物は置かない。
// 地上は壁と見えない壁(初見殺し)、床のない所と空中は光線と浮き壁。want=目標の正確さ(EXPERTより上)
function press(g, want, safe, edge, seed) {
  const N = g.floor[0].length, x0 = laneX(0, N), rps = g.timing.rowsPerSec(0), ms = 1000 / rps, sub = g.timing.sub, tw = zone(g, 'twin'), rt = g.route, ry = g.routeY, z = mulberry(seed * 389 + 23), st = Math.max(0.1, 0.008 * rps), top = 0.1 * rps, R = g.rows;
  const at = q => { q = Math.max(0, Math.min(R - 1, q)); const i = Math.floor(q), f = q - i; return rt[i] + ((rt[i + 1] ?? rt[i]) - rt[i]) * f; }, ok1 = (r, x) => (ry[r] > 0 || supported(g.floor[r], x)) && hitAt(g.obj[r], x, ry[r], BALL_R * 0.5) < 0, ok = (r, x) => ok1(r, x) && !(tw?.[r] && !ok1(r, -x)) && !ringMiss(g.obj[r], x);
  const slack = r => { let a = 0, b = 0; while (a < top && ok(r, at(r + a + st))) a += st; while (b < top && ok(r, at(r - b - st))) b += st; return Math.min(a, b) * ms; };
  const C = []; for (let r = sub * 8; r < R - sub * 4; r++) { const wd = Math.max(1, Math.round(rps * 0.12)); if (Math.max(Math.abs(rt[r] - rt[r - wd]), Math.abs(rt[r + wd] - rt[r])) < 0.5 || jumpAt(g, r) || edge.some(e => Math.abs(r - e) < rps * 0.5)) continue; C.push([z(), r]); } C.sort((a, b) => a[0] - b[0]);
  let i = 0; for (let round = 0; round < 6 && i < C.length; round++) { if (gradeMaster(g, true).exact >= want) break; const end = Math.min(C.length, i + Math.max(4, Math.ceil(C.length * 0.18)));
    for (; i < end; i++) { const r = C[i][1], tight = z(), air = ry[r] > 0; for (const l of z() < 0.5 ? [...Array(N).keys()] : [...Array(N).keys()].reverse()) { const d = Math.abs(laneX(l, N) - rt[r]); if (d < 0.7 || d > 1.5 || g.obj[r][l] !== '.') continue; const s0 = slack(r); if (s0 < safe + 8) break;
        const gap = g.floor[r][l] === '.' || g.floor[r][l] === 'v', ch = air ? (z() < 0.5 ? 'A' : 'L') : gap ? 'L' : z() < 0.35 ? 'Z' : z() < 0.5 ? 'L' : 'P'; g.obj[r][l] = ch; const s1 = slack(r); if (s1 < safe + (tight < 0.4 ? 1.5 : 6) || s1 >= s0) g.obj[r][l] = '.'; } } }
}
// 猶予が下限を割った所だけ、道すじのすぐ脇の物をどけ、床を1マス足す
function loosen(g, safe) {
  const N = g.floor[0].length, x0 = laneX(0, N), tw = zone(g, 'twin'); for (let it = 0; it < 6; it++) {
    g.G = gradeMaster(g); if (g.G.min >= safe) break; const raw = g.G.raw; let hit = 0;
    for (let r = 2; r < g.rows - 2; r++) if (raw[r] < safe + 2) for (let q = r - 1; q <= r + 1; q++) { const a = Math.min(g.route[q - 1], g.route[q], g.route[q + 1]) - x0, b = Math.max(g.route[q - 1], g.route[q], g.route[q + 1]) - x0, w = it > 2 ? 0.75 : 0.4;
      for (let l = Math.max(0, Math.ceil(a - w)); l <= Math.min(N - 1, Math.floor(b + w)); l++) for (const m of tw?.[q] ? [l, N - 1 - l] : [l]) { if (OBJ[g.obj[q][m]].solid || g.obj[q][m] === 'Y') { g.obj[q][m] = '.'; hit++; } if (!(g.routeY[q] > 0) && !jumpAt(g, q) && (g.floor[q][m] === '.' || g.floor[q][m] === 'v')) { g.floor[q][m] = '#'; hit++; } } }
    if (!hit) break; if (it > 2) { const s = solve(g, { speed: 14 }); g.route = s.route; g.routeY = s.routeY; g.issues = s.issues; }
  } if (drift(g)) { for (let i = 0; i < 4 && drift(g, true); i++); } g.G = gradeMaster(g);
}
export function make(c, { level, lanes = 7, use = tricksFor(level), power, seed = 1, blind = 0, want = 0 }) {
  const rps = c.timing.rowsPerSec(0), bar = c.timing.sub * c.timing.bpb, P = plan(c, { level, use, seed: (c.params?.seed || 1) * 7 + seed }), h = lim((level - M_MIN) / 7), soft = 0.2 - h * 0.15, pre = Math.max(1, Math.round(rps * 0.1)), post = Math.round(rps * (0.32 - h * 0.05));
  const edge = P.flatMap(s => s.kind.some(k => HARSH.includes(k)) ? [s.a, s.b, ...(s.kind.includes('twin') ? [s.a + c.timing.sub] : [])] : []), ease = r => { let v = 0; for (const s of P) if (r >= s.a - bar / 4 && r < s.b) for (const k of s.kind) v += TRICKS[k].ease; return Math.min(1, v) * soft; }, calm = (a, b) => edge.some(e => a < e + post && b > e - pre);
  const src = { ...c, gen: 2, local: undefined, events: (c.events || []).filter(e => !(e[1] in TRICKS)) }, g = choreograph(src, { d: 'm', power, trick: 1, seed: seed * 977 + (c.params?.seed || 1), lanes, ease: P.length ? ease : null, calm: edge.length ? calm : null });
  g.events = [...src.events, ...P.flatMap(s => s.kind.filter(k => k !== 'blind' && k !== 'ring').flatMap(k => [[s.a, k, 1], [Math.min(s.b, c.rows - 1), k, 0]]))].sort((a, b) => a[0] - b[0] || a[2] - b[2]); g.blind = blind || (level >= 37 ? BLIND + 2 : BLIND); hone(g, power, level, seed); darken(g, P, level, seed); pair(g); if (g.events.some(e => e[1] === 'twin')) again(g); rings(g, P, level); g.safe = SAFE(level); if (want) { again(g); loosen(g, g.safe); again(g); for (let i = 0; i < 2; i++) { press(g, want, g.safe, edge, seed + i * 50); again(g); if (g.G.min < g.safe) { loosen(g, g.safe); again(g); } } } for (let i = 0; i < 4; i++) { loosen(g, g.safe); again(g); if (!unfair(g)) break; } return g;
}
// 遅い曲で、列と列の間に床のない所を長く通っていないか。fill なら床を足して直す
function drift(g, fill) {
  const rps = g.timing.rowsPerSec(0), N = g.floor[0].length, F = fold(g).floor; let off = 0, n = 0; if (rps > 9) return 0; for (let k = 8; k < (g.rows - 2) * 8; k++) { const r = k >> 3, f = (k & 7) / 8, q = Math.round(k / 8), x = g.route[r] + (g.route[r + 1] - g.route[r]) * f; if (g.routeY[r] > 0 || g.routeY[r + 1] > 0 || supported(F[q], x)) { off = 0; continue; }
    off += 1 / 8 / rps; if (off > 0.035) { n++; const l = Math.max(0, Math.min(N - 1, Math.round(x - laneX(0, N)))); if (fill && !jumpAt(g, q)) for (const m of F === g.floor ? [l] : [l, N - 1 - l]) { g.floor[q][m] = '#'; if (OBJ[g.obj[q][m]].solid) g.obj[q][m] = '.'; } off = 0; } } return n;
}
// 反転が切り替わった直後に、動かされてしまわないか
function jerk(g) { const rps = g.timing.rowsPerSec(0); let n = 0; for (const e of g.events) if (HARSH.includes(e[1])) { let a = -99, b = 99; for (let q = Math.max(0, e[0] - 1); q <= e[0] + Math.round(rps * 0.25) && q < g.rows; q++) { a = Math.max(a, g.G.lo[q]); b = Math.min(b, g.G.hi[q]); } if (a > b + 0.05) n++; } return n; }
// 遊ぶ時と同じやり方で道すじを引き直して測る(手直しで床が変わると、道すじも変わるため)
function again(g) { const s = solve(g, { speed: 14 }); g.route = s.route; g.routeY = s.routeY; g.issues = s.issues; g.G = gradeMaster(g); }
// 道すじが穴を横切っていないか、猶予が人の限界を割っていないか
export function unfair(g) { let n = g.issues.length; const F = fold(g).floor; for (let r = 1; r < g.rows; r++) { if (g.routeY[r] || g.routeY[r - 1]) continue; const m = (g.route[r] + g.route[r - 1]) / 2; if (!supported(F[r], m) && !supported(F[r - 1], m)) n++; } return n + drift(g) + jerk(g) + (g.G.min < g.safe ? 1 : 0); }
export const pick = g => ({ lanes: g.floor[0].length, floor: packGrid(g.floor), obj: packGrid(g.obj), events: g.events, blind: g.blind, level: Math.round(g.G.level) });
// ねらったレベルのMASTER譜面を作る。1手ごとに yield するので、画面を止めずに進められる。戻り値は c.master に入れる形
// 配置の濃さ。1秒あたりの、空中での避け(浮き壁や光線のある跳躍と、空中での横移動)と、初見で読めない所の数
export function punch(g, G = g.G) {
  let air = 0, ax = 0, wall = 0; for (let r = 1; r < g.rows; r++) { if (!(g.routeY[r] > 0)) { wall = 0; continue; } if (!(g.routeY[r - 1] > 0)) ax = g.route[r]; if (!wall && g.obj[r].some(o => o === 'A' || o === 'L')) { wall = 1; air++; } if (Math.abs(g.route[r] - ax) > 0.8) { air++; ax = g.route[r]; } } return { air: air / G.sec, trap: G.hid / G.sec };
}
export function* aimMaster(c, { level = M_MIN, lanes = 7, use, blind, tries = 40, seed = 1 } = {}) {
  if (!use) { use = tricksFor(level); use.free = 1; } /* おまかせのときは、曲ごとに顔ぶれをしぼる */ let p = 0.25 + (level - M_MIN) * 0.16, best = null; const X = chartFor(c, 'x'), XG = X === c ? null : gradeMaster(X, true), xz = XG ? XG.z : -9, wx = Math.max(3.75, XG ? XG.exact + 0.1 : 0) + lim((level - M_MIN) / 7) * 0.3, bare = g => { const m = gradeMaster(g, true); return Math.max(0, Math.max(1.3, xz + 0.15) - m.z) * 5 + Math.max(0, (XG ? XG.exact + 0.06 : 3.6) - m.exact) * 6; }, xp = XG ? punch(X, XG) : { air: 0, trap: 0 }, want = { air: Math.max(0.7, xp.air * 1.15), trap: Math.max(0.6, xp.trap * 1.1) }, thin = g => { const q = punch(g); return Math.max(0, 1 - q.air / want.air) * 4 + Math.max(0, 1 - q.trap / want.trap) * 4; }; // 仕掛けに慣れきっても、同じ曲のEXPERTより難しい配置にする
  for (let i = 0; i < tries; i++) {
    const q = lim(p + ((i * 0.618) % 1 - 0.5) * (i < 4 ? 0.1 : 0.45), -0.5, 2.4), g = make(c, { level, lanes, use, blind, want: wx, power: q, seed: seed + (i >> 1) * 3 }), e = g.G.level - level, s = Math.abs(e) + Math.max(0, M_MIN - 0.4 - g.G.level) * 1.5 + unfair(g) * 999 + bare(g) + (use.length > 1 ? thin(g) + Math.max(0, 0.35 - burden(g).reduce((a, v) => a + (v > 1), 0) / g.rows) * 12 : 0); /* 空中避けや初見殺しがEXPERTより薄い譜面、仕掛けのほとんどない譜面は選ばない */ p = lim(p - e * 0.09, -0.4, 2.2);
    if (!best || s < best.s) best = { s, g, q }; if (s < 0.6) break; yield i / tries;
  }
  return { ...pick(best.g), aim: level, use: [...new Set([...best.g.events.filter(e => e[1] in TRICKS).map(e => e[1]), ...(best.g.floor.some(r => r.includes('b')) ? ['blind'] : []), ...(best.g.obj.some(r => r.includes('Y')) ? ['ring'] : [])])], at: [Math.round(best.q * 1000) / 1000], bad: unfair(best.g) };
}
