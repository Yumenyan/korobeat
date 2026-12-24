// courses/*.koro を走査して courses/index.json を作る(GitHub Actionsでも自動実行)
import { readdirSync, readFileSync, writeFileSync, statSync } from 'node:fs'; import { fileURLToPath } from 'node:url'; import { join } from 'node:path';
import { readHead, unpack, inflate } from '../js/core/format.js'; import { DIFFS, chartFor, countGems } from '../js/core/difficulty.js';
const dir = join(fileURLToPath(new URL('..', import.meta.url)), 'courses'), list = [], ids = new Map(); let bad = 0;
for (const f of readdirSync(dir).filter(f => f.toLowerCase().endsWith('.koro')).sort()) {
  try { const buf = readFileSync(join(dir, f)), { meta } = readHead(buf), course = inflate(unpack(buf).course), ch = DIFFS.map(d => chartFor(course, d.id)); meta.lv = ch.map((c, i) => c.level ?? (i === 1 ? meta.level : 1)); meta.gd = ch.map(countGems); if (course.tune) meta.ai = 1; /* アプリの作曲機能で作った曲 */ if (ids.has(meta.id)) { console.warn(`注意: ${f} は ${ids.get(meta.id)} と同じコースから書き出されています。別のコースとして登録します`); meta.id += '~' + f.replace(/\.koro$/i, ''); } ids.set(meta.id, f); list.push({ ...meta, file: f, bytes: statSync(join(dir, f)).size }); console.log('✓', f, '—', meta.title); } catch (e) { bad++; console.error('✗', f, e.message); }
}
list.sort((a, b) => (a.order ?? 1000) - (b.order ?? 1000) || a.file.localeCompare(b.file)); writeFileSync(join(dir, 'index.json'), JSON.stringify({ v: 1, courses: list }, null, 1) + '\n'); console.log(`${list.length}コースを index.json に登録しました` + (bad ? `(読めないファイル ${bad}件は除外)` : ''));
