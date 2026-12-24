// MASTER譜面の下書きを作る: node tools/songs/master.mjs courses/xxx.koro [レーン数=7]  → .draft/xxx.koro
// 手元のサーバーの画面で __master('/.draft/xxx.koro') と打つと見られる。スタジオ(?lab=1)の「書き出し」からも同じ下書きを作れる
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'; import { basename } from 'node:path'; import { inflate, unpack, pack } from '../../js/core/format.js'; import { chartFor } from '../../js/core/difficulty.js'; import { draftMaster } from '../../js/core/master.js';
const src = process.argv[2], n = Math.max(7, +process.argv[3] || 7), u = unpack(readFileSync(src)); u.course.master = draftMaster(chartFor(inflate(u.course), 'x'), n); const g = chartFor(inflate(u.course), 'm'); u.course.master.level = g.level;
mkdirSync('.draft', { recursive: true }); const out = '.draft/' + basename(src); writeFileSync(out, pack(u.course, new Uint8Array(u.audio), u.meta.mime)); console.log(out, n + 'レーン', '詰まり', g.issues.length, 'レベル', g.level);
