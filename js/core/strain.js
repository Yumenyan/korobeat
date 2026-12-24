// 体感の難しさを測る。最短ルートの動きの量ではなく、「はじめて見た人が、見えてから何秒で、どれだけ正確に動かされるか」を1列ずつ数える。
//  動き:   落ちず当たらずに進むために、最低限どれだけ左右へ動かされるか。切り返しと、休みなく続く所ほど重い。ここが難しさの芯で、
//          仕掛けがいくら並んでも、動かずに通れるなら下の「不意打ち」「仕掛けの多さ」「見づらさ」は割り引く
//  急かし: 今いられる幅と少し先の幅が重ならない=必ず動かされる距離を、残り時間で割る
//  狭さ:   落ちず当たらずにいられる幅。1マスを切ると急に難しい
//  不意打ち: 道のすぐ脇で、飛び出す・滑り込む・揺れる・転がる物と、動く床・現れる床。見えてから届くまでが短いほど重い
//  仕掛けの多さ: 道の脇でなくても、見えている仕掛けの数と種類が多いほど、どれが当たるのかを見分ける手間が増える
//  見づらさ: 起伏や曲がりで先が隠れる、跳んだ先が見えないまま着地がずれる、行き止まりの脇道にだまされる
import { FLOOR, LANES, laneX, OBJ } from './format.js'; import { hitAt, solve, supported, fold, ringMiss, BALL_R } from './rules.js';
const SUDDEN = { L: 0.5, l: 0.75, E: 1.15, F: 1, Z: 1.5, z: 0.7, R: 1, D: 1.15, S: 1.35, O: 0.95, H: 0.75, m: 0.9, r: 0.85, c: 0.3, n: 1.25, v: 1.1 }, CROWD = { L: 0.35, l: 0.4, E: 1.05, F: 0.9, Z: 0.3, z: 0.5, A: 0.35, n: 0.4, v: 0.4, R: 1, D: 1.1, S: 1.25, O: 1, H: 0.85, P: 0.4, B: 0.3, c: 0.15, m: 0.25, r: 0.3 }, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const AGILE = { move: 0.8, half: 1, idle: 0.22 }; // move=動き1マス毎秒の重さ idle=まったく動かなくてよい時に残す、仕掛けの重さの割合
export function strain(c) {
  if (!c.route || c.route.length !== c.rows) { const s = solve(c); c.route = s.route; c.routeY = s.routeY; }
  c = fold(c); const N = c.floor[0].length, R = c.rows, rps = c.timing.rowsPerSec(0), sub = c.timing.sub, rt = c.route, ry = c.routeY, lo = new Float32Array(R), hi = new Float32Array(R), out = { push: new Float32Array(R), slim: new Float32Array(R), jolt: new Float32Array(R), blind: new Float32Array(R), load: new Float32Array(R), move: new Float32Array(R), sum: new Float32Array(R) }, G = 0.1;
  const ok = (r, x) => Math.abs(x) <= N / 2 + 0.1 && (ry[r] > 0 || supported(c.floor[r], x, 0.08)) && hitAt(c.obj[r], x, ry[r], BALL_R * 0.5) < 0 && !ringMiss(c.obj[r], x);
  for (let r = 0; r < R; r++) { let a = rt[r], b = rt[r]; while (ok(r, a - G)) a -= G; while (ok(r, b + G)) b += G; lo[r] = a; hi[r] = b; }
  // 前後の列に物があれば、その列だけ広くても実際には動けない
  { const n = Math.max(1, Math.round(rps * 0.09)), a = lo.slice(), b = hi.slice(); for (let r = 0; r < R; r++) for (let q = Math.max(0, r - n); q <= Math.min(R - 1, r + n); q++) if ((ry[q] > 0) === (ry[r] > 0)) { lo[r] = Math.min(rt[r], Math.max(lo[r], a[q])); hi[r] = Math.max(rt[r], Math.min(hi[r], b[q])); } }
  let hill = 0, curve = 0, tilt = 0, k = 0; const ev = c.events || [], see = Math.max(3, Math.round(0.42 * rps)), beat = sub / rps;
  for (let r = 0; r < R; r++) {
    while (k < ev.length && ev[k][0] <= r) { const [, t, v] = ev[k++]; if (t === 'hill') hill = v; else if (t === 'curve') curve = v; else if (t === 'tilt') tilt = v; }
    let need = 0; for (let j = 1; j <= see && r + j < R; j++) { const d = Math.max(lo[r + j] - hi[r], lo[r] - hi[r + j], 0); if (d > 0) need = Math.max(need, d / Math.max(0.09, j / rps)); }
    const w = hi[r] - lo[r], air = ry[r] > 0; out.push[r] = Math.min(8, need); out.slim[r] = air ? 0 : clamp(1.5 - w, 0, 1.5) / 1.5 * (0.6 + rps / 14);
    let j = 0; for (let l = 0; l < N; l++) { const d = Math.abs(rt[r] - laneX(l, N)), near = clamp(1.9 - d, 0, 1.2) / 1.2, s = SUDDEN[c.obj[r][l]]; if (s && near && ry[r] < (OBJ[c.obj[r][l]].hi ?? 1)) j += s * near; const f = SUDDEN[c.floor[r][l]]; if (f && d < 0.7 && !air) j += f * 0.55; } out.jolt[r] = Math.min(3, j) * clamp(0.75 / beat, 0.6, 1.9);
    // 前の列では行けたのに、すぐ先で途切れる脇道
    let trap = 0; if (!air) for (let l = 0; l < N; l++) { const x = laneX(l, N); if (Math.abs(x - rt[r]) > 1.6 || !ok(r, x) || Math.abs(x - rt[r]) < 0.5) continue; for (let q = 1; q <= see && r + q < R; q++) if (!ok(r + q, x)) { trap += 1; break; } }
    const land = air && r + 1 < R && ry[r + 1] === 0 ? Math.abs(rt[r + 1] - (rt[Math.max(0, r - sub)] ?? 0)) + clamp(1.4 - (hi[r + 1] - lo[r + 1]), 0, 1.4) : 0;
    out.blind[r] = trap * 0.45 + land * 1.6 + (Math.abs(hill) * 0.5 + Math.abs(curve) * 0.35 + Math.abs(tilt) * 0.35) * (0.3 + out.slim[r] + Math.min(1, need));
  }
  // 先の約1秒に見えている仕掛けを数える。動く物ほど重く、同じ種類が並ぶだけなら軽く、種類が混ざるほど重い
  { const n = Math.max(3, Math.round(rps * 1.1)), wt = new Float32Array(R), kd = new Int32Array(R), ids = Object.keys(CROWD); for (let r = 0; r < R; r++) for (let l = 0; l < N; l++) { const o = CROWD[c.obj[r][l]], f = CROWD[c.floor[r][l]], near = Math.abs(rt[r] - laneX(l, N)) < 1.6 ? 1 : 0.5; if (o) { wt[r] += o * near; kd[r] |= 1 << ids.indexOf(c.obj[r][l]); } if (f) wt[r] += f * near; }
    let s = 0; for (let r = 0; r < Math.min(n, R); r++) s += wt[r]; for (let r = 0; r < R; r++) { let k = 0, m = 0; for (let q = r; q < Math.min(R, r + n); q++) m |= kd[q]; for (; m; m &= m - 1) k++; out.load[r] = 1.5 * (1 - Math.exp(-s / 13)) + 0.2 * Math.max(0, k - 1); s += (wt[r + n] || 0) - wt[r]; } }
  // ぎりぎりまで動かない人の通り道をたどり、動かされた量(マス)と切り返しを、前後あわせて約2秒の幅でならす
  { const d = new Float32Array(R); let x = rt[0], dir = 0, run = 0; for (let r = 1; r < R; r++) { const y = clamp(x, lo[r], hi[r]), m = y - x; if (Math.abs(m) > 1e-3) { const s = Math.sign(m); if (s !== dir) { run = 0; } const b = run; run += Math.abs(m); d[r] = Math.abs(m) + (dir && b < 0.4 && run >= 0.4 ? 0.7 : 0); dir = s; x = y; } }
    const n = Math.max(3, Math.round(rps)); let s = 0; const a = new Float64Array(R + 1); for (let r = 0; r < R; r++) a[r + 1] = s += d[r]; for (let r = 0; r < R; r++) { const u = Math.max(0, r - n), v = Math.min(R, r + n); out.move[r] = Math.min(N > 5 ? 12 : 6, (a[v] - a[u]) / ((v - u) / rps)); } }
  for (let r = 0; r < R; r++) { const q = 1 - Math.exp(-out.move[r] / AGILE.half), g = AGILE.idle + (1 - AGILE.idle) * q; out.sum[r] = out.move[r] * AGILE.move + out.push[r] * 0.5 + out.slim[r] * (0.7 + 0.7 * q) + (out.jolt[r] * 1.2 + out.blind[r] * 0.55 + out.load[r] * 0.75) * g; }
  // 1秒ごとにならし、苦しい所ほど重く見る(いちばん苦しい4分の1と、全体の平均)
  const W = Math.max(4, Math.round(rps)), win = []; for (let r = 0; r < R; r += W >> 1) { let s = 0, n = 0; for (let q = r; q < Math.min(R, r + W); q++) { s += out.sum[q]; n++; } win.push(s / n); } win.sort((a, b) => b - a); const top = win.slice(0, Math.max(1, win.length >> 2)), avg = a => a.reduce((x, y) => x + y, 0) / a.length;
  const mean = a => a.reduce((x, y) => x + y, 0) / R; return { value: (avg(top) * 0.62 + avg(win) * 0.38) * (0.8 + clamp(c.tileLen * rps, 5, 16) / 40), rows: out, lo, hi, parts: { move: mean(out.move), push: mean(out.push), slim: mean(out.slim), jolt: mean(out.jolt), blind: mean(out.blind), load: mean(out.load), width: (() => { let a = 0, n = 0; for (let r = 0; r < R; r++) if (!(ry[r] > 0)) { a += hi[r] - lo[r]; n++; } return a / n; })(), air: ry.reduce((a, y) => a + (y > 0), 0) / R, speed: c.tileLen * rps } };
}

// 道を絞る。難しさ(0〜1)に応じて、広いだけの場所を「音に合わせて動かないと落ちる・当たる」道に作り替える。
// 区間の名前と小節の位置から決まる乱数を使うので、同じ旋律の所には同じ形が帰ってくる
const hash = (s, n) => { let h = 2166136261 ^ n; for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; };
const KIT = { garden: ['R', 'D'], paper: ['D', 'R'], abyss: ['O', 'S'], clock: ['S', 'H'], neon: ['D', 'H'], aurora: ['R', 'S'], dune: ['R', 'O'], candy: ['O', 'S'], orbit: ['O', 'D'], forge: ['H', 'D'], library: ['H', 'D'], circus: ['S', 'O'] };
export function tighten(c, grid, acc, power, rngOf) {
  const p = c.params, R = c.rows, rps = c.timing.rowsPerSec(0), sub = c.timing.sub, bar = sub * c.timing.bpb, lane = r => clamp(Math.round(c.route[r] + 2), 0, 4), pad = r => c.floor[r].some(q => FLOOR[q].jump), solid = q => OBJ[q].solid; if (power < 0.12) return;
  const secAt = r => { let i = 0; while (c.sections[i + 1] && c.sections[i + 1].bar * bar <= r) i++; return c.sections[i]; }, ground = r => c.routeY[r] === 0 && !pad(r) && Math.abs(c.route[r] - (lane(r) - 2)) < 0.61;
  for (let a = bar; a < R - bar; a++) {
    if (!ground(a)) continue; let b = a; while (b < R - 2 && ground(b)) b++; const s0 = a + 1, s1 = b - 1; a = b; if (s1 - s0 < Math.max(5, rps * 0.6)) continue;
    for (let u = s0; u < s1;) { // 1〜2小節ずつ、絞るか、息をつかせるかを決める
      const sec = secAt(u), at = u - sec.bar * bar, v = Math.min(s1, u + (bar - at % bar) + (rps * 1.2 > bar ? bar : 0)), r = rngOf(hash(sec.label, Math.floor(at / bar) * 7 + (p.seed | 0))), hard = clamp(power * (0.72 + sec.energy * 0.45), 0, 1.15); if (v - u < 5) { u = v; continue; }
      if (r() > 0.25 + hard * 0.8) { u = v; continue; }
      const gapT = Math.max(2, Math.round(rps * (1.0 - hard * 0.62))), mvT = 0.27 - hard * 0.13, dyn = clamp(p.moving * 0.5 + hard * 0.5, 0, 1), style = r() < 0.25 + p.obstacles * 0.45 ? (r() < 0.5 ? 'wall' : 'lane') : r() < 0.25 + p.narrow * 0.3 ? 'ridge' : r() < 0.5 ? 'holes' : dyn > 0.4 ? 'shift' : 'ridge', kinds = dyn > 0.65 ? ['R', 'D', 'S', 'R', 'O'] : dyn > 0.35 ? ['P', 'R', 'D', 'R'] : ['P', 'P', 'R'], ty0 = kinds[Math.floor(r() * kinds.length)], K2 = [ty0, ...(KIT[c.world] || ['R', 'D', 'P']).filter(q => dyn > 0.35 || q === 'P'), 'P'], beatOf = [1, 1, 2][Math.floor(r() * 3)], tyAt = q => K2[Math.floor((q - u) / sub / beatOf) % K2.length], side = hard < 0.45 ? 1 : hard < 0.8 ? (r() < 0.5 ? 1 : 0) : r() < 0.18 ? 1 : 0;
      // 曲がる列: 強い音を選ぶ。終わりは元の道へ戻す
      let cur = lane(u); const end = lane(v - 1), lo = [], hi = [], turn = []; let h = u; for (let q = u; q < v; q++) lo[q] = hi[q] = cur;
      for (;;) {
        let t = -1, best = -1; for (let q = h + gapT; q <= Math.min(v - 2, h + gapT * 1.7); q++) { const w = acc[q] + (q % sub === 0 ? 0.15 : 0); if (w > best) { best = w; t = q; } } if (t < 0) break; const left = v - 2 - t < gapT; let n = left ? end : cur + (r() < 0.5 ? -1 : 1) * (r() < hard * 0.45 && (t - h) / rps > 0.42 ? 2 : 1); if (n < 0 || n > 4) n = cur + (cur < 2 ? 1 : -1); if (n === cur) { if (left) break; h = t; continue; }
        const w = Math.max(1, Math.ceil(Math.abs(n - cur) * mvT * rps)); if (t - w <= h) break; for (let q = t - w; q < t; q++) { lo[q] = Math.min(cur, n); hi[q] = Math.max(cur, n); } for (let q = t; q < v; q++) lo[q] = hi[q] = n; turn.push([t, cur, n]); cur = n; h = t;
      }
      if (cur !== end) { const w = Math.max(1, Math.ceil(Math.abs(end - cur) * mvT * rps)); for (let q = Math.max(u, v - w); q < v; q++) { lo[q] = Math.min(cur, end, lo[q]); hi[q] = Math.max(cur, end, hi[q]); } }
      const sd = cur < 2 ? 1 : -1, step = Math.max(1, hard > 0.7 ? sub >> 1 : sub), at2 = new Map(turn.map(t => [t[0], t]));
      for (let q = u; q < v; q++) {
        const A = Math.max(0, side && sd < 0 ? lo[q] - 1 : lo[q]), B = Math.min(4, side && sd > 0 ? hi[q] + 1 : hi[q]), tn = at2.get(q), after = turn.find(t => q > t[0] && q <= t[0] + 2);
        for (let l = 0; l < LANES; l++) {
          const on = l >= lo[q] && l <= hi[q], keep = l >= A && l <= B; if (on) { if (c.floor[q][l] === '.' || style === 'shift') c.floor[q][l] = style === 'shift' && q > u + 1 ? (dyn > 0.7 && (q >> 1) % 3 === 0 ? 'r' : 'm') : c.floor[q][l] === '.' ? '#' : c.floor[q][l]; if (solid(c.obj[q][l])) c.obj[q][l] = '.'; continue; }
          const was = solid(c.obj[q][l]) ? c.obj[q][l] : ''; if (was || c.obj[q][l] === '*') c.obj[q][l] = '.'; // もとの型が置いた仕掛けは、床が残る所では生かす
          // まっすぐ進むと途切れる、行き止まりの脇道
          const bait = after && l === after[1] && hard > 0.35 && style !== 'wall';
          if (style === 'ridge' || style === 'shift') c.floor[q][l] = keep || bait ? (c.floor[q][l] === '.' ? '#' : c.floor[q][l]) : was && (l === lo[q] - 1 || l === hi[q] + 1) ? c.floor[q][l] : '.';
          else if (style === 'holes') { const d = l < lo[q] ? lo[q] - l : l - hi[q]; c.floor[q][l] = keep && !tn ? '#' : d === 1 || tn || (q + l) % 3 === 0 ? (bait ? '#' : '.') : '#'; }
          else { const d = l < lo[q] ? lo[q] - l : l - hi[q]; if (c.floor[q][l] === '.') { if (d <= 2) c.floor[q][l] = '#'; } if (c.floor[q][l] !== '.' && (tn || (d === 1 && !keep && ((q - u) % step === 0 ? q % sub === 0 || acc[q] > 0.25 : acc[q] > 0.6) && q > u) || (style === 'lane' && d === 1 && q % sub === 0 && !keep))) c.obj[q][l] = tn && l === tn[1] && hard > 0.5 && dyn > 0.5 ? 'R' : tyAt(q); }
          if (was && c.floor[q][l] !== '.' && c.obj[q][l] === '.' && !bait && !(l >= A && l <= B)) c.obj[q][l] = was;
        }
        if (tn) { c.floor[q][tn[2]] = c.floor[q][tn[2]] === '#' ? '+' : c.floor[q][tn[2]]; if (c.obj[q][tn[2]] === '.') c.obj[q][tn[2]] = '*'; }
      }
      u = v;
    }
  }
}
// 走る所に関係のない床を削り、周りを空にする。半小節ごとに削り方を変えて、広場と一本道の差を残す
export function trim(c, power, rngOf) {
  if (power < 0.3) return; const sub = c.timing.sub, half = Math.max(sub, sub * c.timing.bpb >> 1), R = c.rows, pad = r => c.floor[r].some(q => FLOOR[q].jump);
  for (let u = half * 2; u < R - half; u += half) {
    const r = rngOf(hash('t', u + (c.params.seed | 0))), k = r(); if (k > 0.2 + power * 0.8) continue; const w = power > 0.75 ? (r() < 0.7 ? 0.62 : 1.1) : r() < power ? 1.1 : 1.6;
    for (let q = u; q < u + half; q++) {
      if (c.routeY[q] > 0 || pad(q) || (q && c.routeY[q - 1] > 0)) continue; const lo = Math.min(c.route[q], c.route[q - 1], c.route[q + 1] ?? 0) - w, hi = Math.max(c.route[q], c.route[q - 1], c.route[q + 1] ?? 0) + w;
      for (let l = 0; l < LANES; l++) { const x = laneX(l); if (c.floor[q][l] === '.' || (x >= lo && x <= hi)) continue; if (OBJ[c.obj[q][l]].solid) { if (x > lo - 1 && x < hi + 1) continue; c.obj[q][l] = '.'; } else if (c.obj[q][l] === '*') c.obj[q][l] = '.'; c.floor[q][l] = '.'; }
    }
  }
}
