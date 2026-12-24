// 当たり判定・ジャンプ・自動走行ルート探索。ゲーム本体とエディタと生成器が同じ規則を共有する。
import { FLOOR, OBJ, LANES, laneX, zone } from './format.js';
export const BALL_R = 0.32;
export const EDGE = 0.08;            // タイル端からはみ出してよい幅。球の中心が床から出たら落ちる
export const xMax = (n = LANES) => n / 2 + 0.25, X_MAX = xMax(); // 横に動ける限界(床の端の少し外)
// 遅れ床が現れ、幻の床が消える瞬間。到達まであと何拍か(短くても0.3秒前には始まる)
export const REVEAL = 0.8, revealRows = t => Math.max(REVEAL * t.sub, 0.3 * t.rowsPerSec(0));
export const jumpRows = (ch, sub) => FLOOR[ch].jump * sub;
export const jumpY = (ch, u) => FLOOR[ch].h * 4 * u * (1 - u);

export function supported(floorRow, x, edge = EDGE) {
  if (!floorRow) return true;        // 助走路・ゴール後は常に床がある
  const N = floorRow.length;
  for (let l = 0; l < N; l++) if (floorRow[l] !== '.' && floorRow[l] !== 'v' && Math.abs(x - laneX(l, N)) <= 0.5 + edge) return true;
  return false;
}
export function padAt(floorRow, x) {
  if (!floorRow) return null; const N = floorRow.length;
  let best = null, bd = 0.5 + EDGE;
  for (let l = 0; l < N; l++) { const d = Math.abs(x - laneX(l, N)); if (FLOOR[floorRow[l]].jump && d <= bd) { bd = d; best = floorRow[l]; } }
  // 普通の床により深く乗っているなら跳ばない
  if (best) for (let l = 0; l < N; l++) if (floorRow[l] !== '.' && floorRow[l] !== 'v' && !FLOOR[floorRow[l]].jump && Math.abs(x - laneX(l, N)) < bd) return null;
  return best;
}
export function hitAt(objRow, x, y, pad = BALL_R * 0.5) {
  if (!objRow) return -1; const N = objRow.length;
  for (let l = 0; l < N; l++) { const o = OBJ[objRow[l]]; if (o.solid && Math.abs(x - laneX(l, N)) < o.hw + pad && y < o.hi && y + BALL_R > o.lo) return l; }
  return -1;
}
// 命の輪を外したか
export function ringMiss(objRow, x) { if (!objRow) return false; let has = false; const N = objRow.length; for (let l = 0; l < N; l++) if (objRow[l] === 'Y') { if (Math.abs(x - laneX(l, N)) <= 0.5) return false; has = true; } return has; }
// 双子ボールの区間では、左右を重ねた盤面で考える。重ねた盤面を通れる=2個とも通れる。区間がなければ元の盤面をそのまま返す
export function fold(c) {
  const t = zone(c, 'twin', c.timing.sub); if (!t) return c; const N = c.floor[0].length, floor = c.floor.slice(), obj = c.obj.slice();
  for (let r = 0; r < c.rows; r++) if (t[r]) { const f = c.floor[r], o = c.obj[r], gap = q => q === '.' || q === 'v'; floor[r] = f.map((q, l) => { const w = f[N - 1 - l]; return gap(q) ? q : gap(w) ? '.' : FLOOR[q].jump ? q : FLOOR[w].jump ? w : q; }); obj[r] = o.map((q, l) => !OBJ[q].solid && OBJ[o[N - 1 - l]].solid ? o[N - 1 - l] : q); }
  return { ...c, floor, obj };
}
// 列ごとの「跳んでいる高さ」。空中ジェムの表示位置に使う
export function airProfile(c) {
  const a = new Float32Array(c.rows + 1), sub = c.timing.sub;
  for (let r = 0; r < c.rows; r++) for (const ch of c.floor[r]) if (FLOOR[ch].jump) {
    const n = jumpRows(ch, sub);
    for (let k = 1; k < n && r + k <= c.rows; k++) a[r + k] = jumpY(ch, k / n);
  }
  return a;
}

// 動的計画法で最も滑らかに走れるルートを求める。到達不能な列は issues に入る。
// 状態 = (横位置, 滞空段階)。段階0=接地、各ジャンプ板ごとに 踏切(0歩目)〜len-1歩目 を持つ。
// 空中の仕掛け(浮き壁・空中の光線)がある跳躍では、道の両外に壁が立つ。跳んで外側から抜けることはできない。
// 列ごとに 0=壁なし 1=この跳躍には壁がある(外へ出られない) 2=壁のブロックが立つ列
export const WALL_X = (n = LANES) => n / 2 - 0.15;
export function airWalls(c, air = airProfile(c)) {
  const w = new Uint8Array(c.rows + 1); for (let r = 0; r < c.rows; r++) { if (!(air[r] > 0)) continue; let e = r, k = 0; while (e < c.rows && air[e] > 0) { if (c.obj[e].some(o => o === 'A' || o === 'L')) { w[e] = 2; k = 1; } e++; } if (k) for (let q = r; q < e; q++) w[q] ||= 1; r = e; } return w;
}
export function solve(c, { speed, gemPull = 0.9 } = {}) {
  c = fold(c);
  const N = c.floor[0].length, STEP = 0.2, X0 = -Math.round((N / 2 + 0.1) / 0.2) * 0.2, NX = Math.round(-X0 / STEP) * 2 + 1, sub = c.timing.sub, R = c.rows;
  const walls = airWalls(c), WX = WALL_X(N), EX = (N - 1) / 2, kinds = ['j', 'J', 'K'], len = kinds.map(k => jumpRows(k, sub)), off = [];
  const ays = [0], adv = [0];
  for (let k = 0; k < 3; k++) {
    off.push(ays.length);
    for (let q = 0; q < len[k]; q++) { ays.push(jumpY(kinds[k], q / len[k])); adv.push(q + 1 < len[k] ? ays.length : 0); }
  }
  const NA = ays.length, S = NX * NA, xs = Array.from({ length: NX }, (_, i) => X0 + i * STEP);
  let cost = new Float32Array(S).fill(Infinity), next = new Float32Array(S);
  const back = Array(R), issues = [];
  const mv = Math.max(1, Math.min(14, Math.round((speed ?? c.speed ?? 6.5) / c.timing.rowsPerSec(0) / STEP)));
  for (let i = 0; i < NX; i++) cost[i] = Math.abs(xs[i]) * 0.3;
  const sup = Array(NX), pad = Array(NX), cen = Array(NX), gem = Array(NX);
  for (let r = 0; r < R; r++) {
    next.fill(Infinity); const bk = back[r] = new Int16Array(S).fill(-1);
    const fr = c.floor[r], or = c.obj[r];
    for (let i = 0; i < NX; i++) {
      sup[i] = supported(fr, xs[i], 0.02);
      const p = sup[i] ? padAt(fr, xs[i]) : null; pad[i] = p ? off[kinds.indexOf(p)] : 0;
      const f = xs[i] - Math.round(xs[i] - laneX(0, N)) - laneX(0, N); cen[i] = f * f * 0.5 + (fr[Math.round(xs[i] - laneX(0, N))] === 'b' ? 3 : 0); /* 盲目タイルは、避けられるなら避ける */
      gem[i] = 0; for (let l = 0; l < N; l++) if ((or[l] === '*' || or[l] === 'C') && Math.abs(xs[i] - laneX(l, N)) < 0.45) gem[i] = gemPull;
    }
    const ring = or.includes('Y'), solid = or.some(o => OBJ[o].solid), out = solid && (or[0] !== '.' || or[N - 1] !== '.');
    let alive = false;
    for (let a = 0; a < NA; a++) {
      const na = adv[a], y = ays[na];
      for (let i = 0; i < NX; i++) {
        const c0 = cost[a * NX + i]; if (c0 === Infinity) continue;
        const j1 = Math.min(NX - 1, i + mv);
        for (let j = Math.max(0, i - mv); j <= j1; j++) {
          if (na === 0 && !sup[j]) continue;
          if (solid && hitAt(or, xs[j], y, BALL_R * 0.5 + 0.08) >= 0) continue; if (ring && ringMiss(or, xs[j])) continue;
          if (y > 0 && walls[r] && Math.abs(xs[j]) > WX) continue; if (out && Math.abs(xs[j]) > EX && hitAt(or, Math.sign(xs[j]) * EX, y, 0) >= 0) continue; // 端の外側は抜けられない
          const d = j - i, tight = solid && hitAt(or, xs[j], y, BALL_R * 0.5 + 0.27) >= 0 ? 0.7 : 0, nc = c0 + d * d * 0.05 + cen[j] - gem[j] + tight;
          const k = (na === 0 ? pad[j] : na) * NX + j;
          if (nc < next[k]) { next[k] = nc; bk[k] = a * NX + i; alive = true; }
        }
      }
    }
    if (!alive) {
      issues.push(r);
      const any = sup.some(Boolean);
      for (let i = 0; i < NX; i++) if (!any || (sup[i] && hitAt(or, xs[i], 0) < 0)) next[pad[i] * NX + i] = 50;
      if (!next.some(v => v < Infinity)) for (let i = 0; i < NX; i++) next[i] = 60;
    }
    let mn = Infinity; for (let k = 0; k < S; k++) if (next[k] < mn) mn = next[k];
    for (let k = 0; k < S; k++) next[k] -= mn;
    [cost, next] = [next, cost];
  }
  const route = new Float32Array(R), routeY = new Float32Array(R);
  let s = 0, b = Infinity; for (let k = 0; k < S; k++) if (cost[k] < b) { b = cost[k]; s = k; }
  for (let r = R - 1; r >= 0; r--) {
    route[r] = xs[s % NX]; routeY[r] = ays[(s / NX) | 0];
    const p = back[r][s];
    if (p >= 0) { s = p; continue; }
    if (r === 0) break;
    let bi = 0, bd = Infinity; const bk = back[r - 1]; // 途切れた所は直前列の最寄り状態から続ける
    for (let k = 0; k < S; k++) if (bk[k] >= 0) { const d = Math.abs(xs[k % NX] - route[r]) + (k >= NX ? 0.5 : 0); if (d < bd) { bd = d; bi = k; } }
    s = bi;
  }
  return { route, routeY, issues };
}
