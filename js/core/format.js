// コースデータの定義と、1ファイル形式(.koro)の読み書き。ブラウザ・Node両対応。
export const LANES = 5;
export const FORMAT = 1;

// 床タイル
export const FLOOR = {
  '.': { name: '空（穴）' },
  '#': { name: '床' },
  '+': { name: '光る床', hint: '曲の音に合わせて発光する' },
  'j': { name: 'ホップ板', hint: '1拍ぶん跳ぶ', jump: 1, h: 0.95 },
  'J': { name: 'ジャンプ板', hint: '2拍ぶん跳ぶ', jump: 2, h: 2.0 },
  'K': { name: '大跳躍板', hint: '4拍ぶん滑空する', jump: 4, h: 3.3 },
  'c': { name: '崩れる床', hint: '通過した直後に崩れ落ちる' },
  'r': { name: '現れる床', hint: '到達の少し前にせり上がる' },
  'n': { name: '遅れ床', hint: '乗る直前まで沈んでいる。見てからでは間に合わないので、場所を覚えて渡る', late: 1 },
  'v': { name: '幻の床', hint: '乗れそうに見えるが、直前に消えて落ちる。かすかに揺れている', ghost: 1 },
  'm': { name: '動く床', hint: '拍ごとに左右へ動き、到達前に定位置へ収まる' },
  'b': { name: '盲目タイル', hint: '踏むと、しばらくコース全体が真っ暗になる。見えるのは自分のボールだけ。長さは下の「暗闇の長さ」で決める', master: 1 },
};
// 置きもの。hw=当たり半幅, lo/hi=当たりの高さ
export const OBJ = {
  '.': { name: '消す' },
  '*': { name: 'ジェム', hint: 'ジャンプ中の列では自動で空中に浮く' },
  'C': { name: '共鳴石', hint: '中間地点。1コース3個まで' },
  'P': { name: '柱', hint: '動かない障害物', hw: 0.36, lo: 0, hi: 1.7, solid: 1 },
  'R': { name: '飛び出し', hint: '2拍前に床から突き出す', hw: 0.36, lo: 0, hi: 1.3, solid: 1 },
  'D': { name: '横すべり', hint: '横から滑り込んで道をふさぐ', hw: 0.38, lo: 0, hi: 1.2, solid: 1 },
  'H': { name: 'プレス', hint: '拍ごとに叩きつける。到達時は必ず下', hw: 0.4, lo: 0, hi: 9, solid: 1 },
  'h': { name: '背後プレス', hint: '通過した直後に落ちる演出。当たらない' },
  'S': { name: '振り子', hint: '2拍周期で揺れ、到達時にこのレーンへ来る', hw: 0.38, lo: 0, hi: 9, solid: 1 },
  'O': { name: 'ローラー', hint: '前から転がってくる', hw: 0.4, lo: 0, hi: 1.0, solid: 1 },
  'A': { name: '浮き壁', hint: '跳んでいる高さに浮かぶ。空中でも左右に避けないと当たる', hw: 0.42, lo: 0, hi: 9, solid: 1 },
  'L': { name: 'レーザー', hint: 'レーンに沿って走る光線。細い予告の線が、到達の前に太くなって光る。縦に続けて置くと1本につながる', hw: 0.34, lo: 0, hi: 9, solid: 1 },
  'l': { name: '横レーザー', hint: '道を横切る低い光線。切れ目を通るか、ジャンプで越える。横に並べると1本につながる', hw: 0.46, lo: 0.2, hi: 0.72, solid: 1 },
  'E': { name: 'すれ違い弾', hint: '反対側から斜めに飛んできて、到達時にこのレーンを通る', hw: 0.36, lo: 0, hi: 1.1, solid: 1 },
  'F': { name: '落下石', hint: '影が出たあと、1拍前に空から落ちてきて道をふさぐ', hw: 0.38, lo: 0, hi: 1.5, solid: 1 },
  'Z': { name: '隠れ壁', hint: '直前まで見えない壁。床にかすかな印だけがある。場所を覚えて避ける', hw: 0.4, lo: 0, hi: 1.7, solid: 1, hide: 1 },
  'z': { name: '見せかけの壁', hint: '壁に見えるが、直前に消えて通れる。かすかに揺れている', fake: 1 },
  'B': { name: '低い柵', hint: 'ジャンプで飛び越える', hw: 0.5, lo: 0, hi: 0.5, solid: 1 },
  'Y': { name: '命の輪', hint: '必ずくぐる輪。同じ列にいくつか置けば、どれか1つでよい。外すとそこで割れる', master: 1 },
  'G': { name: 'ゲート', hint: 'くぐると光る門。中央レーンに置く。当たらない' },
  'T': { name: '大柱', hint: '両脇から巨大な柱が拍に合わせて突き上がる。列ならどこに置いても同じ。当たらない' },
  'W': { name: '大槌', hint: '両脇で巨大なプレスが叩きつける。列ならどこに置いても同じ。当たらない' },
};
export const EVENTS = {
  curve: { name: 'カーブ', min: -1, max: 1, def: 0.5 },
  hill: { name: '起伏', min: -1, max: 1, def: 0.5 },
  tilt: { name: '傾き', min: -1, max: 1, def: 0.4 },
  zoom: { name: 'カメラ距離', min: -1, max: 1, def: 0.4 },
  mood: { name: '世界の高揚', min: 0, max: 1, def: 1 },
  flash: { name: 'フラッシュ', min: 0, max: 1, def: 1 },
  // ここから下はMASTER譜面だけの演出。制作画面には出さない
  flip: { name: '反転（天井）', min: 0, max: 1, def: 1, master: 1 },   // 1の間、上下がひっくり返り、ボールは天井を走る
  swap: { name: '反転（逆操作）', min: 0, max: 1, def: 1, master: 1 }, // 1の間、動かした向きと逆へボールが進む
  fade: { name: '透明化', min: 0, max: 1, def: 1, master: 1 }, // 1の間、ボールが見えなくなる
  twin: { name: '双子ボール', min: 0, max: 1, def: 1, master: 1 }, // 左右対称に動くもう1個が現れる。始まって1拍後からは、どちらが当たっても落ちても終わり
  slip: { name: '氷すべり', min: 0, max: 1, def: 1, master: 1 },   // 動きだしが遅れ、行き過ぎる
  wind: { name: '横風', min: 0, max: 1, def: 1, master: 1 },       // 2拍ごとに向きの変わる風に流される
  lag: { name: '時間差操作', min: 0, max: 1, def: 1, master: 1 },   // 動かした分が、少し遅れて効く
  slide: { name: 'ずれる道', min: 0, max: 1, def: 1, master: 1 },   // 先の道が左右にずれて見え、手前で正しい位置へ滑りこむ
  over: { name: '裏返る道', min: 0, max: 1, def: 1, master: 1 },   // 先の道が裏返しで来て、手前で表に返る
  memo: { name: '消える道', min: 0, max: 1, def: 1, master: 1 },   // 遠くでは見えている道が、手前で消える
  near: { name: '短い視界', min: 0, max: 1, def: 1, master: 1 },   // 道が、すぐ手前まで現れない
  bolt: { name: '稲光', min: 0, max: 1, def: 1, master: 1 },       // 真っ暗な中、拍に合わせて一瞬だけ照らされる
  spin: { name: '傾く世界', min: 0, max: 1, def: 1, master: 1 },   // 2拍ごとに画面が大きく左右へ傾く
  mute: { name: '無音', min: 0, max: 1, def: 1, master: 1 },       // 曲が聞こえなくなる
};
// 時間差操作の遅れ(秒)、横風の強さ(マス毎秒)、裏返る道などが正しい姿に戻る時刻(到達の何秒前か)
export const LAG = 0.17, WIND = 1.3, TURN_AT = 0.5, NEAR = 0.85, MEMO = 0.5;
// その演出がかかっている列に1を立てた表。1つもなければ null
export function zone(c, k, late = 0) { let a = null, on = -1; const put = b => { if (on >= 0) { a ||= new Uint8Array(c.rows + 1); a.fill(1, Math.min(c.rows, on), Math.min(c.rows + 1, b)); } }; for (const e of c.events || []) if (e[1] === k) { if (e[2] > 0.5) { if (on < 0) on = Math.max(0, e[0] + late); } else { put(e[0]); on = -1; } } put(c.rows + 1); return a; }
export const windAt = (row, sub) => Math.floor(row / (sub * 2)) & 1 ? 1 : -1;
export const BLIND = 4; // 盲目タイルの暗闇が続く拍数。譜面ごとに master.blind で変えられる
export const WORLDS = [
  { id: 'garden', name: 'そらの庭', en: 'SKY GARDEN' },
  { id: 'paper', name: '紙灯りの谷', en: 'PAPER VALLEY' },
  { id: 'abyss', name: '硝子の深海', en: 'GLASS ABYSS' },
  { id: 'clock', name: '真鍮の時計塔', en: 'BRASS TOWER' },
  { id: 'neon', name: 'ネオン驟雨', en: 'NEON RAIN' },
  { id: 'aurora', name: '極光の氷晶', en: 'AURORA ICE' },
  { id: 'dune', name: '砂時計の砂漠', en: 'HOURGLASS DUNES' },
  { id: 'candy', name: 'おかしな工房', en: 'SUGAR WORKS' },
  { id: 'orbit', name: '星環ステーション', en: 'RING STATION' },
  { id: 'forge', name: '灼熱の鋳造炉', en: 'MOLTEN FOUNDRY' },
  { id: 'library', name: '真夜中の書庫', en: 'MIDNIGHT LIBRARY' },
  { id: 'circus', name: '月夜のサーカス', en: 'MOON CIRCUS' },
];

// n=レーンの数。省くと標準の5レーン(MASTER譜面だけが7レーン以上を使う)
export const laneX = (l, n = LANES) => l - (n - 1) / 2;

// 曲のBPM(5〜500)と、譜面が刻むBPM(music.bpm)の換算。
// 遅い曲は1拍を2等分・4等分…、速い曲は2拍・4拍…をひとまとめにして、転がる速さに合う刻みへ直す。
export const BPM_MIN = 5, BPM_MAX = 500;
export const clampBpm = v => Math.round(Math.max(BPM_MIN, Math.min(BPM_MAX, v)) * 1000) / 1000;
export function fitMul(bpm) { let m = 1; while (bpm * m < 70) m *= 2; while (bpm * m > 200) m /= 2; return m; }
export const songBpm = m => Math.round(m.bpm / (m.mul || 1) * 1000) / 1000;
export const showBpm = v => String(Math.round(v * 100) / 100);

// 拍 <-> 秒。テンポ固定(bpm/offset)または tempoMap([[拍,秒],...])
export class Timing {
  constructor(m) {
    this.bpm = m.bpm; this.offset = m.offset || 0; this.sub = m.sub || 4; this.bpb = m.beatsPerBar || 4;
    this.map = m.tempoMap && m.tempoMap.length > 1 ? m.tempoMap : null;
    this.startBeat = m.startBeat || 0;
  }
  beatToTime(b) {
    if (!this.map) return this.offset + b * 60 / this.bpm;
    const i = this._seg(b, 0), a = this.map[i], c = this.map[i + 1];
    return a[1] + (b - a[0]) * (c[1] - a[1]) / (c[0] - a[0]);
  }
  timeToBeat(t) {
    if (!this.map) return (t - this.offset) * this.bpm / 60;
    const i = this._seg(t, 1), a = this.map[i], c = this.map[i + 1];
    return a[0] + (t - a[1]) * (c[0] - a[0]) / (c[1] - a[1]);
  }
  _seg(v, k) {
    const m = this.map; let lo = 0, hi = m.length - 2;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (m[mid][k] <= v) lo = mid; else hi = mid - 1; }
    return lo;
  }
  rowToTime(r) { return this.beatToTime(this.startBeat + r / this.sub); }
  timeToRow(t) { return (this.timeToBeat(t) - this.startBeat) * this.sub; }
  rowsPerSec(r = 0) { return 1 / (this.rowToTime(r + 1) - this.rowToTime(r)); }
}

export const emptyGrid = (rows, n = LANES) => Array.from({ length: rows }, () => Array(n).fill('.'));
export const packGrid = g => g.map(r => r.join('')).join('|');
export const unpackGrid = (s, valid, n = LANES) => s.split('|').map(r => {
  const a = r.split('').slice(0, n).map(c => valid[c] ? c : '.');
  while (a.length < n) a.push('.');
  return a;
});
const B36 = '0123456789abcdefghijklmnopqrstuvwxyz';
export const packEnv = a => Array.from(a, v => B36[Math.max(0, Math.min(35, Math.round(v * 35)))]).join('');
export const unpackEnv = s => Float32Array.from(s || '', c => Math.max(0, B36.indexOf(c)) / 35);

// 保存形式 → 実行時形式
export function inflate(c) {
  const floor = unpackGrid(c.floor, FLOOR), obj = unpackGrid(c.obj, OBJ);
  const rows = c.rows = floor.length;
  while (obj.length < rows) obj.push(Array(LANES).fill('.'));
  obj.length = rows;
  return {
    ...c, floor, obj, rows, timing: new Timing(c.music),
    env: { low: unpackEnv(c.env?.low), mid: unpackEnv(c.env?.mid), high: unpackEnv(c.env?.high), pitch: unpackEnv(c.env?.pitch) },
    events: (c.events || []).filter(e => EVENTS[e[1]]).sort((a, b) => a[0] - b[0]),
    sections: c.sections || [],
  };
}
export function deflate(c) {
  const { timing, floor, obj, env, route, issues, dl, ...rest } = c;
  return { // scale: レベルの目盛りが何段階か(以前の12段階で保存されたものと区別する)
    ...rest, v: FORMAT, ...(c.level ? { scale: 31 } : {}), floor: packGrid(floor), obj: packGrid(obj),
    env: { low: packEnv(env.low), mid: packEnv(env.mid), high: packEnv(env.high), pitch: packEnv(env.pitch || []) },
  };
}

export function metaOf(c, extra = {}) {
  const m = c.music, t = new Timing(m);
  const rows = c.rows || c.floor.split('|').length;
  const obj = typeof c.obj === 'string' ? c.obj : packGrid(c.obj);
  return {
    v: FORMAT, id: c.id, title: c.title, artist: c.artist || '', author: c.author || '', world: c.world,
    level: c.scale ? c.level || 1 : Math.min(30, Math.round((c.level || 1) * 2.4)), bpm: Math.round(songBpm(m) * 100) / 100, seconds: Math.round(t.rowToTime(rows) - t.rowToTime(0)),
    gems: (obj.match(/\*/g) || []).length, checks: (obj.match(/C/g) || []).length,
    hue: c.hue || 0, order: c.order ?? 1000, desc: c.desc || '', ...(c.tune || c.ai ? { ai: 1 } : {}), ...(c.master ? { ms: 1 } : {}), ...extra,
  };
}

// .koro : "KORO1\n" + u32 metaLen + u32 courseLen + u32 audioLen + meta + course + audio
// 先頭だけ読めば一覧情報が得られる並びにしてある。
const MAGIC = 'KORO1\n', HEAD = 18;
export function pack(course, audio, mime) {
  const enc = new TextEncoder();
  const cj = enc.encode(JSON.stringify(course));
  const mj = enc.encode(JSON.stringify(metaOf(course, { mime })));
  const out = new Uint8Array(HEAD + mj.length + cj.length + audio.byteLength);
  out.set(enc.encode(MAGIC)); const dv = new DataView(out.buffer);
  dv.setUint32(6, mj.length, true); dv.setUint32(10, cj.length, true); dv.setUint32(14, audio.byteLength, true);
  out.set(mj, HEAD); out.set(cj, HEAD + mj.length); out.set(new Uint8Array(audio), HEAD + mj.length + cj.length);
  return out;
}
export function readHead(buf) {
  const u = new Uint8Array(buf);
  if (u.length < HEAD || new TextDecoder().decode(u.subarray(0, 6)) !== MAGIC) throw new Error('コースファイル(.koro)ではありません');
  const dv = new DataView(u.buffer, u.byteOffset);
  const ml = dv.getUint32(6, true), cl = dv.getUint32(10, true), al = dv.getUint32(14, true);
  if (u.length < HEAD + ml) return { ml, cl, al, meta: null };
  return { ml, cl, al, meta: JSON.parse(new TextDecoder().decode(u.subarray(HEAD, HEAD + ml))) };
}
export function unpack(buf) {
  const u = new Uint8Array(buf), h = readHead(u);
  const a = HEAD + h.ml, b = a + h.cl;
  if (u.length < b + h.al) throw new Error('コースファイルが途中で切れています');
  const course = JSON.parse(new TextDecoder().decode(u.subarray(a, b)));
  return { meta: h.meta, course, audio: u.slice(b, b + h.al).buffer };
}
export function mulberry(seed) {
  let a = seed >>> 0;
  return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
