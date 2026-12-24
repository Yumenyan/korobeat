// MASTER譜面の下書き。EXPERT譜面を幅広の道へ広げ、道ごと左右へ揺らし、反転と透明化を山場に入れる
import { packGrid, mulberry } from './format.js'; import { airProfile, solve } from './rules.js'; import { peaks } from './choreo.js';
export function draftMaster(x, n = 7) {
  const room = n - 5, bar = x.timing.sub * x.timing.bpb, air = airProfile(x), offs = Array(x.rows).fill(room >> 1), rng = mulberry(x.rows * 7 + n), put = (r, o) => Array.from({ length: n }, (_, l) => r[l - o] ?? '.'), ok = (f, o) => !solve({ ...x, floor: f, obj: o, events: [], route: null, issues: null }, { speed: 14 }).issues.length;
  let floor = x.floor.map((r, i) => put(r, offs[i])), obj = x.obj.map((r, i) => put(r, offs[i]));
  for (let r = bar * 2; r < x.rows - bar; r += Math.max(2, bar >> 1)) { // 着地している行でだけ道をずらし、通れることを確かめながら進む
    if ([r - 1, r, r + 1].some(q => air[q]?.length)) continue; const now = offs[r], to = Math.max(0, Math.min(room, now + (rng() < 0.5 ? -1 : 1))); if (to === now) continue; const f = floor.slice(), o = obj.slice(); for (let q = r; q < x.rows; q++) { f[q] = put(x.floor[q], to); o[q] = put(x.obj[q], to); }
    for (const q of [r - 1, r]) { const l = Math.round((x.route?.[q] ?? 0) + 2); f[q] = [...f[q]]; for (const k of [l + now, l + to]) if (k >= 0 && k < n && f[q][k] === '.') f[q][k] = '#'; } if (ok(f, o)) { floor = f; obj = o; offs.fill(to, r); }
  }
  const events = x.events.filter(e => e[1] !== 'flip' && e[1] !== 'fade'); let on = false, k = 0; peaks(x, { sec: 5 }).forEach((h, b) => { if (h !== on) { if (h) k++; events.push([Math.min(x.rows - 1, b * bar), k % 2 ? 'flip' : 'fade', h ? 1 : 0]); on = h; } }); events.sort((a, b) => a[0] - b[0]);
  return { lanes: n, floor: packGrid(floor), obj: packGrid(obj), events };
}
