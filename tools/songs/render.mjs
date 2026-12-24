// 収録曲をWAVに書き出す: node tools/songs/render.mjs <出力フォルダ> [曲名...]  (複数の曲は並列で作る)
import { writeFileSync, mkdirSync } from 'node:fs'; import { spawn } from 'node:child_process'; import { availableParallelism } from 'node:os'; import { fileURLToPath } from 'node:url';
import { SONGS } from './songs.mjs'; import { render, wav, sectionsOf } from '../../js/compose/index.js';
const [out, ...only] = process.argv.slice(2), ids = only.length ? only : Object.keys(SONGS); mkdirSync(out, { recursive: true });
if (ids.length > 1) { const q = [...ids]; let bad = 0; const run = () => new Promise(ok => { const id = q.shift(); if (!id) return ok(); spawn(process.execPath, [fileURLToPath(import.meta.url), out, id], { stdio: 'inherit' }).on('close', c => { if (c) { bad++; console.error('✗', id); } ok(run()); }); }); await Promise.all(Array.from({ length: Math.max(1, Math.min(8, availableParallelism() - 2)) }, run)); process.exitCode = bad ? 1 : 0; }
else for (const k of ids) {
  const t = Date.now(), { F, pcm: b } = render(SONGS[k]); let pk = 0, sq = 0; for (const v of b[0]) { pk = Math.max(pk, Math.abs(v)); sq += v * v; } if (!isFinite(sq)) throw new Error(k + ' が発散しました'); writeFileSync(`${out}/${k}.wav`, wav(b));
  // 作曲時の構成(区間の名前と盛り上がり)も渡す。コースの構成は推定ではなくこれを使う
  writeFileSync(`${out}/${k}.json`, JSON.stringify({ end: F.end, secs: sectionsOf(F) })); console.log(k.padEnd(13), (b[0].length / 44100).toFixed(1) + 's peak', pk.toFixed(2), 'rms', Math.sqrt(sq / b[0].length).toFixed(3), Date.now() - t + 'ms');
}
