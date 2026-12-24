// 御葉の楽曲を公式コースにする: node tools/songs/original.mjs <曲のフォルダ> [id...]  (ffmpegが必要。曲そのものは original/ にあり、リポジトリには含めない)
// bpm=曲のテンポ(書き出しの長さが拍数と一致することを確かめて決めた値) up=小節の頭が来るまでの拍数 aim=[EASY,NORMAL,HARD,EXPERT]の目標レベル
import { readFileSync, writeFileSync, readdirSync, rmSync } from 'node:fs'; import { execFileSync, spawnSync } from 'node:child_process'; import { join } from 'node:path'; import { tmpdir } from 'node:os';
import * as A from '../../js/core/analysis.js'; import { Timing, deflate, pack, fitMul } from '../../js/core/format.js'; import { generate, rate, toLevel } from '../../js/core/generator.js'; import { chartFor, SCALE, tune } from '../../js/core/difficulty.js';
import { lightUp } from '../../js/core/puzzle.js'; import { solve } from '../../js/core/rules.js'; import { mulberry } from '../../js/core/format.js';
const S = [
  { id: 'gloomy-ancient', f: 'Gloomy Ancient', bpm: 160, gen: 2, w: 'library', aim: [4, 9, 16, 24], desc: '埃をかぶった頁が、ひとりでにめくれていく。' },
  { id: 'eternal-thanks', f: 'この感謝は永遠に。', bpm: 128, up: 1, w: 'paper', aim: [2, 6, 12, 20], desc: 'ひとつずつ灯りをともして、ありがとうを届けに。' },
  { id: 'beach-ball', f: 'Beach Ball', bpm: 129, w: 'garden', aim: [2, 6, 12, 21], desc: '青空へ高く。はずむ一日のはじまり。' },
  { id: 'aqua-station', f: '水色の駅', bpm: 129, up: 1, w: 'abyss', aim: [3, 7, 13, 21], desc: '水の底に沈んだ駅で、次の便を待つ。' },
  { id: 'wishing-star', f: '煌めきの願い星', bpm: 113, up: 2, w: 'paper', hue: 200, aim: [3, 7, 13, 21], desc: '願いをのせた灯りが、星の列に並ぶ。' },
  { id: 'moon-charm', f: 'おまじないで月に彩りを', bpm: 129.5, w: 'circus', aim: [3, 7, 13, 22], desc: '月の色を変えるおまじない、三回となえて。' },
  { id: 'flash-of-celebrate', f: 'Flash of Celebrate', bpm: 128, w: 'circus', hue: 15, aim: [3, 8, 14, 22], desc: '幕が上がる。今日の主役は、きみ。' },
  { id: 'moon-christmas', f: 'お月様のクリスマス', bpm: 150, w: 'aurora', aim: [3, 8, 14, 23], desc: '氷の鈴が鳴る、月あかりの聖夜。' },
  { id: 'blue-horizon', f: '青い水平線の幻想', bpm: 148, up: 1, w: 'dune', hue: 195, aim: [3, 8, 14, 23], desc: '砂の果てに見えたのは、海だったのか。' },
  { id: 'traveling-girls', f: 'Traveling Girls', bpm: 140, up: 2, w: 'garden', hue: 8, aim: [3, 8, 14, 23], desc: '行き先は、風まかせ。長い旅に出よう。' },
  { id: 'future-pulse', f: '未来宇宙の鼓動', bpm: 150, w: 'orbit', aim: [4, 9, 16, 24], desc: '遠い未来から、脈打つ音が届いている。' },
  { id: 'fly-together', f: '翔び立とう〜皆が夢見た未来へ〜', bpm: 145, w: 'garden', hue: 15, aim: [4, 9, 16, 24], desc: '助走はもう十分。みんなで空へ。' },
  { id: 'jewel-box', f: '宝石箱に届け', bpm: 163, up: 1, w: 'candy', hue: 15, aim: [4, 10, 16, 25], desc: 'きらきらを、こぼさないように運ぶ。' },
  { id: 'blue-princess', f: '不思議の青いプリンセス', bpm: 170, w: 'abyss', hue: 345, aim: [4, 10, 17, 25], desc: '青いドレスのすそを追って、もっと深くへ。' },
  { id: 'light-years', f: '何光年離れても', bpm: 180, w: 'orbit', hue: 30, aim: [4, 10, 17, 25], desc: '光が追いつくより先に、会いに行く。' },
  { id: 'express-idol', f: '超特急みたいなアイドル', bpm: 150.5, w: 'neon', aim: [4, 10, 17, 25], desc: 'まばたきする間に、もう次の駅。' },
  { id: 'express-idol-full', f: '超特急みたいなアイドル(FULL ver)', bpm: 150.5, w: 'neon', hue: 20, aim: [5, 11, 18, 26], desc: '全線直通。終点までノンストップ。' },
  { id: 'fever-time', f: 'フィーバータイム', bpm: 170, w: 'candy', hue: 8, aim: [5, 11, 18, 26], desc: '工房のかまどが、最高潮。' },
  { id: 'high-tension-highland', f: 'ハイテンション・オブ・ハイランド', bpm: 153, w: 'garden', hue: 20, aim: [5, 11, 18, 26], desc: '風の高原を、息つくひまなく駆ける。' },
  { id: 'crystallus', f: 'crystallus', bpm: 169.5, w: 'aurora', hue: 20, aim: [5, 11, 18, 27], desc: '結晶が育つ音に、耳をすませて。' },
  { id: 'particle-time', f: 'パーティクルタイム', bpm: 201, w: 'orbit', hue: 350, aim: [5, 11, 18, 27], desc: '粒子ひとつぶんの時間を、すり抜ける。' },
  { id: 'frozen-holiday', f: '凍り果てた僕らの休日', bpm: 206, w: 'aurora', hue: 345, aim: [5, 11, 18, 27], desc: '予定はぜんぶ凍った。だから滑ろう。' },
  { id: 'opposite-they', f: 'OPPOSITE THEY〜異界の我らに届けし歌〜', bpm: 213, bpb: 3, w: 'abyss', hue: 20, aim: [5, 12, 18, 27], desc: '水面の向こうの、もう一人の自分へ。' },
  { id: 'apocalyptic-rampage', f: 'Apocalyptic Rampage', bpm: 143, w: 'forge', aim: [5, 12, 19, 28], desc: '炉が破れた。止められる者はいない。' },
  { id: 'funny-warning', f: 'Funny Warning', bpm: 167, w: 'circus', hue: 20, aim: [5, 12, 19, 28], desc: 'ご注意ください。笑っていると落ちます。' },
  { id: 'additional-battle', f: 'アディショナルバトル', bpm: 165, up: 2, w: 'forge', hue: 15, aim: [5, 12, 19, 28], desc: '試合終了の笛は、まだ鳴っていない。' },
  { id: 'under-dark-city', f: 'アンダーダークシティ', bpm: 170, w: 'neon', hue: 35, aim: [6, 13, 19, 28], desc: '地図にない街の、さらに下の階。' },
  { id: 'wind-princess', f: '風神姫ノ伝説', bpm: 147, w: 'paper', hue: 8, aim: [5, 12, 19, 28], desc: '袖をひとふり、谷に嵐が立つ。' },
  { id: 'null-architect', f: 'NULL_ARCHITECT', bpm: 118, off: -0.036, w: 'clock', hue: 0, aim: [6, 13, 20, 29], desc: '設計図は空白。それでも歯車は回る。' },
  { id: 'sottospazio', f: 'Sottospazio', bpm: 169, w: 'orbit', hue: 15, aim: [6, 13, 20, 29], desc: '空間の裏側では、右も左も当てにならない。' },
  { id: 'darkness-breaker', f: 'DARKNESS BREAKER', bpm: 160, w: 'forge', hue: 172, aim: [6, 14, 21, 30], desc: '闇を砕く。立ち止まれば、砕かれる。' },
];
const dir = process.argv[2], only = process.argv.slice(3), T = join(tmpdir(), 'korobeat-orig'), ff = a => execFileSync('ffmpeg', ['-v', 'error', '-y', ...a], { maxBuffer: 1 << 28 });
S.forEach((s, i) => {
  if (only.length && !only.includes(s.id)) return; const src = join(dir, s.f + '.mp3'), raw = ff(['-i', src, '-ac', '1', '-ar', '22050', '-f', 'f32le', '-']), x = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length)), res = A.analyze(x);
  let pk = 0; for (const v of x) pk = Math.max(pk, Math.abs(v)); const lufs = +/I:\s+(-?[\d.]+) LUFS\s+Threshold/.exec(spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', src, '-af', 'ebur128', '-f', 'null', '-'], { encoding: 'utf8' }).stderr)[1]; // 既存の曲と同じ大きさ(-11.5LUFS)に寄せる。ただし音が割れる手前まで
  const mul = fitMul(s.bpm), bpb = s.bpb || 4, beat = 60 / s.bpm, base = s.off ?? 0.014, offset = Math.round((s.up ? base + (s.up - bpb) * beat : base) * 1e4) / 1e4, gain = Math.round(Math.min(1.12 / pk, 10 ** ((-11.5 - lufs) / 20)) * 100) / 100;
  const music = { bpm: s.bpm * mul, ...(mul === 1 ? {} : { mul }), offset, beatsPerBar: bpb, sub: 4, startBeat: 0, key: res.key, minor: res.minor, gain, preview: 0, audioShift: 0 }, t = new Timing(music), bars = Math.ceil((res.duration - offset - 0.3) * music.bpm / 60 / bpb), rows = bars * bpb * 4, grid = A.toGrid(res, t, rows), sections = A.detectSections(res, t, bars), top = [...sections].sort((a, b) => b.energy - a.energy)[0]; music.preview = Math.round(Math.max(0, t.beatToTime(top.bar * bpb)) * 100) / 100;
  // NORMAL を目標のレベルに合わせる
  let best = null, lv = 1 + (s.aim[1] - 4) * 0.42; for (let k = 0; k < 14; k++) { const g = generate({ music, grid, sections, rows, params: { level: Math.round(lv * 100) / 100, seed: 401 + i * 17 + k * 5, obstacles: 0.5 + s.aim[1] * 0.025, jumps: 0.6, narrow: 0.3 + s.aim[1] * 0.03, moving: 0.25 + s.aim[1] * 0.04 }, base: { id: 'original-' + s.id, title: s.f, artist: '御葉', author: '御葉', world: s.w, desc: s.desc, order: i - S.length, hue: s.hue || 0, aim: s.aim, ...(s.gen ? { gen: s.gen } : {}) } }), L = toLevel(rate(g, true)), e = Math.abs(L - s.aim[1]) + g.issues.length * 9; if (!best || e < best.e) best = { e, g }; if (!e) break; lv = Math.max(0.5, Math.min(6.4, lv + (s.aim[1] - L) * 0.22)); }
  const c = best.g; c.env = { low: grid.low, mid: grid.mid, high: grid.high, pitch: grid.pitch }; delete c.plan; c.level = toLevel(rate(c, true)); c.scale = SCALE; if (s.gen >= 2) { lightUp(c, { near: 0.95, seed: i + 5, rngOf: mulberry, every: 1 }); const q = solve(c); c.route = q.route; c.routeY = q.routeY; c.issues = q.issues; tune(c); delete c.floatLv; }
  const mp3 = T + '.mp3'; ff(['-i', src, '-c:a', 'libmp3lame', '-b:a', '192k', '-map', '0:a', '-map_metadata', '-1', mp3]); const out = pack(deflate(c), readFileSync(mp3), 'audio/mpeg'), name = `orig-${s.id}.koro`; writeFileSync(join('courses', name), out); rmSync(mp3);
  console.log(s.f, 'BPM', s.bpm, bars + '小節', 'gain', gain, 'NORMAL Lv', c.level, '詰まり', c.issues.length, (out.length / 1e6).toFixed(1) + 'MB'); void chartFor; void readdirSync;
});
