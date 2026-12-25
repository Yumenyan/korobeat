// レベル改定の下見。difficulty.js の REVISE を書き換えたあと、公開する前に、どの曲がいくつ動くかを数える。譜面は変わらない
//   node tools/revise.mjs            … 難易度ごとの分布の前と後
//   node tools/revise.mjs x          … EXPERTで動く曲を全部並べる
import { readFileSync } from 'node:fs'; import { shown } from '../js/core/difficulty.js'; import { inflate, unpack } from '../js/core/format.js'; import { chartFor, hasMaster } from '../js/core/difficulty.js';
const L = JSON.parse(readFileSync('courses/index.json', 'utf8')).courses, on = process.argv[2], D = 'enhxm', a = {}, b = {}, mv = [];
for (const m of L) { const c = inflate(unpack(readFileSync('courses/' + m.file)).course); for (const d of D) { if (d === 'm' && !hasMaster(c)) continue; const g = chartFor(c, d), v = g.dl ?? g.level, w = shown(v, d); (a[d] ||= {})[v] = (a[d][v] || 0) + 1; (b[d] ||= {})[w] = (b[d][w] || 0) + 1; if (d === on && v !== w) mv.push(`${v} → ${w}  ${m.title}`); } }
for (const d of D) if (a[d]) { console.log({ e: 'EASY', n: 'NORMAL', h: 'HARD', x: 'EXPERT', m: 'MASTER' }[d]); console.log('  前', JSON.stringify(a[d])); console.log('  後', JSON.stringify(b[d])); } if (on) console.log(mv.sort().reverse().join('\n') || '動く曲はありません');
