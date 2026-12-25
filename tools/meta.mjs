// 一覧に載せる情報(全難易度のレベル、ジェム数、難しさの内訳)を、コース1つ分まとめて作る
import { DIFFS, chartFor, countGems, hasMaster, lvOfChart } from '../js/core/difficulty.js';
export function fullMeta(meta, course) {
  const ch = DIFFS.map(d => chartFor(course, d.id)); if (hasMaster(course)) { ch.push(chartFor(course, 'm')); meta.ms = 1; } else delete meta.ms; meta.lv = ch.map((c, i) => lvOfChart(c, 'enhxm'[i]) ?? (i === 1 ? meta.level : 1)); meta.gd = ch.map(countGems);
  const G = ch.slice(2).map(c => c.grade || null); if (G.every(Boolean)) { const n = (v, a, b) => Math.max(0, Math.min(99, Math.round((v - a) / (b - a) * 99))); /* 難しさの内訳(0〜99): 正確さ・動き・細かさ・研究・視認・長さ と、初見で読めない所の数 */ meta.gr = G.map(g => [n(g.exact, 2, 4.8), n(g.move, 0.5, 6), n(g.fine, 1, 8), n(g.study, 0, 6.5), n(g.sight, 0.4, 3.4), n(g.long, -1.3, 3)]); meta.hid = G.map(g => g.hid); }
  if (course.ex) meta.ex = 1; if (course.local) meta.loc = 1; if (course.no) meta.no = course.no; if (course.tune) meta.ai = 1; /* アプリの作曲機能で作った曲 */ return meta;
}
