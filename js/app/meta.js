// やり込み要素の中身: レベル・コイン・カプセル・育成・ミッション・挑戦・実績。
// すべてこの端末の中だけで完結し、課金も通信もない。画面は home.js / capsule.js が担当する。
import { store, save, rec, totalGems, revision, OWN } from './store.js'; import { SKINS, RAR, SKILLS, skillVal } from '../game/skins.js'; import { TRAILS } from '../game/trails.js'; import { DIFFS, diffById, diffKey } from '../core/difficulty.js'; import { mulberry, WORLDS } from '../core/format.js';
const def = { coins: 600, shards: 0, tickets: 3, xp: 0, name: '', title: 'new', balls: {}, trails: {}, pity: 0, pulls: 0, login: { day: -1, n: 0, got: -1 }, daily: { day: -1, p: {}, got: [] }, weekly: { wk: -1, p: {}, got: [] }, chall: { day: -1, best: 0, got: [] }, ach: {}, stat: {}, starGot: [], lvGot: 1, fresh: [] };
const M = store.m = { ...structuredClone(def), ...(store.m || {}) }; for (const k in def) if (def[k] && typeof def[k] === 'object' && !Array.isArray(def[k])) M[k] = { ...def[k], ...M[k] }; if (!M.balls.koro) M.balls.koro = { lv: 1 };
export const meta = M; if (M.ach.ded) { M.ach.ded0 = 1; delete M.ach.ded; if (M.title === 'ded') M.title = 'ded0'; }
export const today = () => { const d = new Date(); return Math.floor((d - d.getTimezoneOffset() * 6e4) / 864e5); }; const week = d => Math.floor((d - 4) / 7);
export const stat = k => M.stat[k] || 0; const add = (k, v = 1) => M.stat[k] = stat(k) + v, top = (k, v) => M.stat[k] = Math.max(stat(k), v);

// ---------- レベル ----------
export const need = lv => 100 + (lv - 1) * 45; // そのレベルから次へ必要な経験値
export function level(xp = M.xp) { let lv = 1; while (lv < 99 && xp >= need(lv)) { xp -= need(lv); lv++; } return { lv, xp, need: need(lv) }; }
export const lvReward = lv => ({ coins: 100 + lv * 10, tickets: lv % 5 === 0 ? 3 : lv % 2 === 0 ? 1 : 0 });
export function give(r) { M.coins += r.coins || 0; M.tickets += r.tickets || 0; M.shards += r.shards || 0; if (r.coins) add('earned', r.coins); }

// ---------- 所持 ----------
let officialRef = () => []; export const bind = f => { officialRef = f; };
// 一覧から外した以前のデモ曲。そこで集めた星は、これからも数に入れる
const PAST = ["official-garden", "official-paper", "official-abyss", "official-clock", "official-neon", "official-aurora", "official-dune", "official-candy", "official-orbit", "official-forge", "official-library", "official-circus", "official-postman", "official-torii", "official-transmission", "official-belfry", "official-rendezvous", "official-trail", "official-chaser", "official-macaron", "official-elevator", "official-scarlet", "official-bookmark", "official-tightrope", "official-rainbow", "official-hanaikada", "official-letter", "official-gearparade", "official-overdrive", "official-thaw", "official-mirage", "official-wakeup", "official-blackhole", "official-critical", "official-forbidden", "official-curtaincall"];
let agK = '', agV; // 記録をまとめて数えたもの。記録が増えた時だけ数え直す
export function agg() {
  const L = officialRef(), k = revision() + ':' + L.length; if (k === agK) return agV; agK = k; const a = { stars: 0, songs: 0, miha: 0, short: 0, long: 0, quad: 0, quad3: 0, lv: 0, sss: 0, s: 0, hp: 0, xp: 0, wx: new Set(), read: 0, loc: 0, fast: 0 };
  for (const id of PAST) for (const d of DIFFS) a.stars += rec(diffKey(id, d.id)).stars;
  const here = new Set(L.map(c => c.id)); for (const k in store.courses) { const id = /^ss-\d+/.exec(k)?.[0]; if (id && L.length && !here.has(id)) a.stars += rec(k).stars; } // いまの一覧にない曲の星も残す
  for (const c of L) { let n = 0, n3 = 0; DIFFS.forEach((d, i) => { const r = rec(diffKey(c.id, d.id)); a.stars += r.stars; if (r.score >= 1e6) a.sss++; if (r.score >= 92e4) a.s++; if (!r.clears) return; n++; if (r.stars === 3) { n3++; if (i === 2) a.hp++; if (i === 3) a.xp++; } a.lv = Math.max(a.lv, c.lv?.[i] || 0); if (i === 3) { a.wx.add(c.world); if (c.hid?.[1] >= 15) a.read++; if (c.loc) a.loc++; } }); if (n) { a.songs++; if (c.artist === '御葉') a.miha++; if (c.seconds <= 20) a.short++; if (c.seconds >= 120) a.long++; if (c.bpm >= 300) a.fast++; } if (n === 4) a.quad++; if (n3 === 4) a.quad3++; }
  a.wx = a.wx.size; return agV = a;
}
export const stars = () => agg().stars;
export const maxStars = () => officialRef().length * DIFFS.length * 3;
export const item = id => id.startsWith('t:') ? TRAILS.find(t => t.id === id.slice(2)) : SKINS.find(s => s.id === id);
export function owned(id) {
  const t = id.startsWith('t:'), it = item(id); if (!it) return false; if (t ? M.trails[it.id] : M.balls[it.id]) return true;
  return it.how === 'free' || (it.how === 'gem' && totalGems() >= it.need) || (it.how === 'star' && stars() >= it.need) || (it.how === 'lv' && level().lv >= it.need);
}
export const howText = it => it.how === 'gem' ? `ジェムを合計${it.need}個集める` : it.how === 'star' ? `公式コースの星を${it.need}個集める` : it.how === 'lv' ? `ランク${it.need}で入手` : 'カプセルから出る';
export const ballLv = id => M.balls[id]?.lv || 1; export const skin = () => SKINS.find(s => s.id === store.skin) || SKINS[0];
export const MAXLV = 10; export const upCost = s => Math.round(70 * ballLv(s.id) * RAR[s.rar].up / 10) * 10;
export function upgrade(s) { const c = upCost(s), lv = ballLv(s.id); if (!owned(s.id) || lv >= MAXLV || M.coins < c) return false; M.coins -= c; (M.balls[s.id] ||= { lv: 1 }).lv = lv + 1; add('upg'); top('maxLv', lv + 1); bump('upg'); save(); return true; }
export function exchange(id) { const it = item(id), c = RAR[it.rar].ex; if (owned(id) || it.how !== 'cap' || M.shards < c) return false; M.shards -= c; grant(id); save(); return true; }
function grant(id) { if (id.startsWith('t:')) M.trails[id.slice(2)] = 1; else M.balls[id] ||= { lv: 1 }; if (!M.fresh.includes(id)) M.fresh.push(id); }
export const skill = () => { const s = skin(), v = skillVal(s, ballLv(s.id)); return { t: s.sk, v, coin: s.sk === 'coin' || s.sk === 'guard' ? v : 0, xp: s.sk === 'xp' ? v : 0, magnet: s.sk === 'magnet' ? 0.68 * v / 100 : 0, luck: s.sk === 'luck' ? v : 0, guard: s.sk === 'guard' ? 1 : 0 }; };

// ---------- カプセル ----------
export const PRICE = 120, PITY = 50; const pool = r => [...SKINS.filter(s => s.how === 'cap' && s.rar === r).map(s => s.id), ...TRAILS.filter(t => t.how === 'cap' && t.rar === r).map(t => 't:' + t.id)];
export const canPull = n => M.tickets >= n || M.coins >= PRICE * n;
function draw(min) { // SSRは最大PITY回以内に必ず出る。min は10回分の最後だけ SR 以上を約束する
  M.pity++; let r, u = Math.random(); if (M.pity >= PITY) r = 'SSR'; else if (min) r = u < RAR.SSR.w / (RAR.SSR.w + RAR.SR.w) ? 'SSR' : 'SR'; else { r = 'N'; for (const k of ['SSR', 'SR', 'R']) { if (u < RAR[k].w) { r = k; break; } u -= RAR[k].w; } }
  if (r === 'SSR') M.pity = 0; const p = pool(r), id = p[Math.floor(Math.random() * p.length)], dup = owned(id); if (dup) M.shards += RAR[r].dup; else grant(id); M.pulls++; return { id, r, dup, shards: dup ? RAR[r].dup : 0 };
}
export function pull(n) {
  if (!canPull(n)) return null; if (M.tickets >= n) M.tickets -= n; else M.coins -= PRICE * n; const out = []; for (let i = 0; i < n; i++) out.push(draw(n === 10 && i === 9 && !out.some(o => o.r === 'SR' || o.r === 'SSR'))); add('pull', n); bump('pull', n); save(); return out;
}
export const rates = () => Object.keys(RAR).reverse().map(r => { const p = pool(r); return { r, w: RAR[r].w, each: RAR[r].w / p.length, ids: p }; });

// ---------- ミッション ----------
const pickN = (seed, a, n) => { const r = mulberry(seed), q = [...a], o = []; r(); while (o.length < n && q.length) o.push(q.splice(Math.floor(r() * q.length), 1)[0]); return o; };
const DAILY = [
  ['run', 3, '3回プレイする', 80], ['run', 6, '6回プレイする', 140], ['gem', 60, 'ジェムを60個集める', 100], ['gem', 120, 'ジェムを120個集める', 160], ['clear', 1, 'コースを1回クリアする', 120], ['clear', 3, 'コースを3回クリアする', 200], ['check', 5, '共鳴石を5個ならす', 100],
  ['combo', 20, 'ジェムを20個続けて取る', 120], ['score', 800000, '80万点以上を出す', 140], ['hard', 1, '「HARD」以上で50%まで進む', 140], ['mod', 1, '特別ルールを付けて50%まで進む', 120], ['sec', 300, '合わせて5分間ころがす', 100], ['pull', 1, 'カプセルを1回まわす', 80], ['upg', 1, 'ボールを1回強化する', 100],
];
const WEEKLY = [['clear', 12, 'コースを12回クリアする', 400, 2], ['gem', 700, 'ジェムを700個集める', 400, 2], ['star', 5, '新しい星を5個とる', 500, 3], ['hclear', 2, '「HARD」以上を2回クリアする', 500, 3], ['chall', 3, '今日の挑戦を3回達成する', 500, 3], ['sec', 2700, '合わせて45分間ころがす', 400, 2], ['worlds', 5, 'ちがう世界を5つクリアする', 400, 3], ['combo', 40, 'ジェムを40個続けて取る', 400, 2]];
const mk = (a, i) => ({ k: a[0], n: a[1], text: a[2], r: { coins: a[3], tickets: a[4] || 0 }, i });
const uniq = (seed, src, n) => { const o = []; for (const a of pickN(seed, src, src.length)) if (o.length < n && !o.some(b => b[0] === a[0])) o.push(a); return o.map(mk); };
export const missions = () => { roll(); return { day: uniq(M.daily.day * 31 + 7, DAILY, 4), week: uniq(M.weekly.wk * 97 + 3, WEEKLY, 3) }; };
const MAXK = new Set(['combo', 'score']); // これまでの最高で判定するもの
function roll() { const d = today(), w = week(d); if (M.daily.day !== d) M.daily = { day: d, p: {}, got: [] }; if (M.weekly.wk !== w) M.weekly = { wk: w, p: {}, got: [], ws: [] }; if (M.chall.day !== d) M.chall = { day: d, best: 0, got: [] }; }
export function bump(k, v = 1) { roll(); for (const s of [M.daily, M.weekly]) s.p[k] = MAXK.has(k) ? Math.max(s.p[k] || 0, v) : (s.p[k] || 0) + v; }
export const DAYALL = { coins: 150, tickets: 1 };
export function claim(scope, i) {
  const ms = missions(), s = scope === 'day' ? M.daily : M.weekly, L = ms[scope]; if (i === 'all') { if (s.got.includes('all') || !L.every(m => s.got.includes(m.i))) return null; s.got.push('all'); give(DAYALL); save(); return DAYALL; }
  const m = L[i]; if (!m || s.got.includes(i) || (s.p[m.k] || 0) < m.n) return null; s.got.push(i); give(m.r); add('miss'); save(); return m.r;
}
// ---------- ログインスタンプ(途切れても最初に戻らない) ----------
export const STAMPS = [{ coins: 100 }, { coins: 120 }, { tickets: 1 }, { coins: 150 }, { coins: 200 }, { tickets: 1 }, { tickets: 3, coins: 200 }];
export function stamp() { const d = today(); if (M.login.day === d) return null; const i = M.login.n % 7, r = STAMPS[i]; M.login.day = d; M.login.n++; give(r); add('days'); save(); return { i, r, n: M.login.n }; }
// ---------- 今日の挑戦 ----------
export const MODS = [
  { id: 'fast', name: '加速', text: '曲も道も1.25倍の速さになる', mul: 1.3 }, { id: 'mirror', name: 'ミラー', text: '道の左右が入れ替わる', mul: 1.1 }, { id: 'dark', name: '夜道', text: 'ボールのまわりしか見えない', mul: 1.25 },
  { id: 'perfect', name: '完璧主義', text: 'ジェムを1つでも逃すと終わる', mul: 1.5 }, { id: 'slow', name: 'ゆっくり', text: '0.8倍の速さで練習する。記録は残らない', mul: 0.5 },
];
export const modMul = mods => mods.reduce((a, m) => a * (MODS.find(q => q.id === m)?.mul || 1), 1);
export function challenge() { const L = officialRef(); if (!L.length) return null; roll(); const r = mulberry(today() * 613 + 11); r(); const c = L[Math.floor(r() * L.length)], d = r() < 0.6 ? 'n' : 'h', m = ['fast', 'mirror', 'dark'][Math.floor(r() * 3)]; return { course: c, diff: d, mods: [m], goals: [{ p: 0.5, r: { coins: 120 } }, { p: 1, r: { coins: 200, tickets: 2 } }], best: M.chall.best, got: M.chall.got }; }
export const featured = () => { const L = [...new Set(officialRef().map(c => c.world))]; return L.length ? L[(week(today()) * 5 + 2) % L.length] : null; }; // 今週の世界はコイン1.5倍
export const countdown = () => { const n = new Date(), e = new Date(n); e.setHours(24, 0, 0, 0); const m = Math.floor((e - n) / 6e4); return `${Math.floor(m / 60)}時間${m % 60}分`; };

// ---------- 点数 ----------
export const RANKS = [['SSS', 1e6], ['SS', 97e4], ['S', 92e4], ['A', 8e5], ['B', 6e5], ['C', 35e4], ['D', 0]]; export const rankOf = s => RANKS.find(r => s >= r[1])[0];
export function score(r) { const nc = r.ncheck || 0, s = 6e5 * r.progress + 3e5 * (r.total ? r.gems / r.total : r.progress) + 1e5 * (nc ? r.checks / nc : r.progress); return Math.max(0, Math.round(s - (r.guarded ? 5e4 : 0) - (r.resumed ? 15e4 : 0))); }
export const starsOf = r => !r.clear ? 0 : r.resumed || r.guarded ? 1 : r.gems >= r.total ? 3 : r.gems >= r.total * 0.85 ? 2 : 1;

// 1回のプレイの清算。r=結果, x={id,world,diff,mods,official,old,now,bpm,chall}
export function settle(r, x) {
  roll(); const dm = diffById(x.diff).mul, mm = modMul(x.mods), sk = skill(), hard = x.diff === 'h' || x.diff === 'x', lines = []; let coins = 0, xp = 0, tickets = 0; const fresh = r.progress - (r.resumed ? r.fromP || 0 : 0);
  if (fresh > 0.04) { const base = 26 * fresh + (r.gems - (r.kept || 0)) * 0.9 + (r.clear ? 28 : 0), feat = !x.official ? OWN : x.world === featured() ? 1.5 : 1; coins = Math.round(base * dm * mm * feat); lines.push(['走った分', coins]); if (feat > 1) lines[0][0] = '走った分（今週の世界 1.5倍）'; else if (feat < 1) lines[0][0] = '走った分（マイコースは3割）'; if (sk.coin) { const b = Math.round(coins * sk.coin / 100); if (b) lines.push([`${skin().name}の能力`, b]); coins += b; } xp = Math.round((70 * fresh + (r.clear ? 40 : 0)) * dm * Math.max(0.5, mm) * (1 + sk.xp / 100) * (x.official ? 1 : OWN)); }
  const ns = Math.max(0, (x.now?.stars || 0) - (x.old?.stars || 0)); if (ns && x.official) { lines.push([`新しい星 ${ns}個`, ns * 80]); coins += ns * 80; } if (r.clear && sk.luck && Math.random() * 100 < sk.luck * (x.official ? 1 : OWN)) { tickets++; lines.push([`${skin().name}の福まねき`, 0, 1]); }
  const before = level(); M.coins += coins; M.tickets += tickets; M.xp += xp; add('earned', coins); const after = level(), ups = []; for (let l = M.lvGot + 1; l <= after.lv; l++) { const g = lvReward(l); give(g); ups.push({ lv: l, ...g }); } M.lvGot = Math.max(M.lvGot, after.lv);
  const got = Math.round((r.gems - (r.kept || 0)) * (x.official ? 1 : OWN)); add('run'); add('gem', got); add('check', r.checks - (r.keptC || 0)); add('sec', r.seconds); top('combo', r.combo); if (!r.clear) add('miss_' + (r.kind || 'fall')), add('dead');
  bump('run'); bump('gem', got); bump('check', r.checks - (r.keptC || 0)); bump('sec', Math.round(r.seconds)); bump('combo', r.combo); if (!x.mods.includes('slow')) { bump('score', r.score); top('score', r.score); } if (hard && r.progress >= 0.5) bump('hard'); if (x.mods.length && r.progress >= 0.5) bump('mod'); if (ns && x.official) bump('star', ns);
  { const hr = new Date().getHours(); if (r.clear) { if (hr < 4) add('night'); else if (hr >= 5 && hr < 7) add('morning'); if (r.total && !r.gems) add('zero'); if (r.resumed) add('cpclear'); if (x.mods.length >= 3) add('mod3'); } else { if (r.progress >= 0.95) add('near'); if (r.progress < 0.04 && !r.resumed) add('early'); } if ((x.now?.plays || 0) >= 30) add('same30'); }
  if (r.clear) { add('clear'); bump('clear'); if (hard) { add('hclear'); bump('hclear'); } if (x.diff === 'x') add('xclear'); for (const m of x.mods) add('mod_' + m); if (r.stars === 3) add('perfect'); if (x.official) { const w = M.weekly.ws ||= []; if (!w.includes(x.world)) { w.push(x.world); bump('worlds'); } M.stat['w_' + x.world] = 1; } if (x.bpm >= 200) add('vfast'); if (x.bpm <= 100) add('vslow'); if (!x.official) add('own'); }
  let ch = null; if (x.chall) { const c = challenge(); if (c && r.progress > M.chall.best) M.chall.best = r.progress; ch = (c?.goals || []).map((g, i) => { if (r.progress >= g.p && !M.chall.got.includes(i)) { M.chall.got.push(i); give(g.r); if (i === 1) { add('chall'); bump('chall'); } return g.r; } return null; }).filter(Boolean); }
  save(); return { coins, xp, tickets, lines, before, after, ups, chall: ch };
}

// ---------- 星の報酬・実績 ----------
export const STARWAY = [[3, { coins: 200 }], [6, { tickets: 2 }], [10, { ball: 'star1' }], [16, { coins: 400 }], [24, { tickets: 3 }], [35, { ball: 'comet' }], [48, { tickets: 5 }], [60, { coins: 1000 }], [70, { ball: 'crest' }], [85, { tickets: 5 }], [100, { coins: 2000 }], [115, { ball: 'crown' }], [130, { tickets: 10 }], [144, { coins: 5000, tickets: 10 }], [180, { tickets: 8 }], [220, { coins: 4000 }], [265, { tickets: 12 }], [310, { coins: 6000 }], [360, { tickets: 20 }], [432, { coins: 20000, tickets: 30 }], [600, { tickets: 15 }], [800, { coins: 8000 }], [1000, { tickets: 20 }], [1300, { coins: 10000 }], [1600, { tickets: 25 }], [2000, { coins: 15000, tickets: 10 }], [2500, { tickets: 30 }], [3000, { coins: 20000, tickets: 20 }], [3600, { coins: 30000, tickets: 30 }], [4100, { coins: 50000, tickets: 50 }]];
export function claimStar(i) { const s = STARWAY[i]; if (!s || M.starGot.includes(i) || stars() < s[0]) return null; M.starGot.push(i); if (s[1].ball) { grant(s[1].ball); } else give(s[1]); save(); return s[1]; }
// n=目標 lv=格(0銅 1銀 2金 3白金 4虹) c=分類。hide=達成するまで条件を伏せる
const RW = [{ coins: 100 }, { coins: 200, tickets: 1 }, { coins: 400, tickets: 2 }, { coins: 800, tickets: 4 }, { coins: 1500, tickets: 8 }];
export const CATS = [['run', '走る'], ['clear', 'クリア'], ['tech', '腕前'], ['song', '曲めぐり'], ['med', 'メドレー'], ['grow', '育てる'], ['fun', '寄り道'], ['secret', 'ひみつ']], METAL = ['銅', '銀', '金', '白金', '虹'], PT = [10, 20, 40, 80, 150];
const tier = (c, id, get, ns, text, titles, l0 = 0) => ns.map((n, i) => ({ c, id: id + i, n, get, text: text.replace('#', n.toLocaleString()), title: titles[i], lv: Math.min(4, i + l0), r: RW[Math.min(4, i + l0)] }));
const one = (c, id, lv, text, title, get, x = {}) => [{ c, id, n: 1, get: () => +get() ? 1 : 0, text, title, lv, r: RW[lv], ...x }], st = k => () => stat(k), ag = k => () => agg()[k]; const nOwn = () => SKINS.filter(s => owned(s.id)).length;
export const ACH = [
  ...tier('run', 'run', st('run'), [5, 50, 200, 1000, 3000], '#回プレイする', ['ころがり始め', 'ころがり上手', '転石', '永久機関', '地平線の玉']), ...tier('run', 'gem', st('gem'), [100, 1000, 5000, 20000, 60000], 'ジェムを#個集める', ['ひろい屋', '宝石商', '鉱山王', '光をためる者', '星の採掘師']), ...tier('run', 'sec', st('sec'), [1800, 10800, 36000, 108000], '#秒ころがす', ['半刻の旅', '長い旅', '果てなき旅', '月まで転がる']).map((a, i) => ({ ...a, text: `合わせて${['30分', '3時間', '10時間', '30時間'][i]}ころがす`, unit: 60 })),
  ...tier('run', 'chk', st('check'), [20, 200, 1000], '共鳴石を#個ならす', ['石をたたく者', '調律師', '共鳴の主']), ...tier('run', 'day', st('days'), [3, 7, 30, 100, 365], '#日あそぶ', ['また来たね', '七日の客', '常連', '百日の道', '一年の旅']),
  ...tier('clear', 'clr', st('clear'), [1, 10, 50, 200, 700], 'コースを#回クリアする', ['はじめの完走', '走り屋', '道の主', '百戦の玉', '千里を行く玉']), ...tier('clear', 'hrd', st('hclear'), [1, 10, 30, 120], '「HARD」以上を#回クリアする', ['挑戦者', '難所通い', '断崖の玉', '難所の主']), ...tier('clear', 'ext', st('xclear'), [1, 5, 12, 50, 150], '「EXPERT」を#回クリアする', ['きわめし者', '極意', '人のわざではない', '玉仙人', '譜面の理'], 1),
  ...tier('clear', 'str', () => stars(), [10, 40, 144, 400, 1000], '公式コースの星を#個集める', ['星ひろい', '星座', '銀河の案内人', '全天制覇', '星の海']), ...tier('clear', 'lvc', ag('lv'), [10, 15, 20, 25, 28], 'レベル#以上をクリアする', ['坂の入口', '急な坂', '崖のぼり', '雲の上', '頂の手前']), ...one('clear', 'lv30', 4, 'レベル30をクリアする', '頂に立つ玉', () => agg().lv >= 30),
  ...tier('clear', 'quad', ag('quad'), [1, 10, 50, 150], '同じ曲の4つの難易度をすべてクリアした曲を#曲', ['四つ葉', '四季めぐり', '四方の主', '四天の玉'], 1), ...tier('clear', 'loc', ag('loc'), [1, 10, 40], '山場だけが急に難しい曲のEXPERTを#曲クリアする', ['山を越えた', '急所を知る者', '山場の主'], 1),
  ...tier('tech', 'cmb', st('combo'), [15, 30, 50], 'ジェムを#個続けて取る', ['つながる音', '途切れぬ音', '一筆書き']), ...tier('tech', 'prf', st('perfect'), [1, 6, 20, 80, 250], '全ジェムで完全走破を#回', ['満点の玉', '完璧な軌道', '一音も逃さない', '磨かれた線', '完全なる円']), ...tier('tech', 'hpf', ag('hp'), [1, 10, 50], '「HARD」を星3つでクリアした曲を#曲', ['隙のない玉', '難所の名人', '難所の達人'], 1), ...tier('tech', 'xpf', ag('xp'), [1, 5, 25, 100], '「EXPERT」を星3つでクリアした曲を#曲', ['神がかり', '神わざ', '理の外', '音そのもの'], 2), ...tier('tech', 'qd3', ag('quad3'), [1, 10, 40], '4つの難易度すべてで星3つの曲を#曲', ['四冠', '四冠の常連', '全冠の玉'], 2),
  ...tier('tech', 'rs', ag('s'), [5, 40, 150], '評価S以上の記録を#個', ['腕利き', '名手', '名人']), ...tier('tech', 'sss', ag('sss'), [1, 10, 60], '評価SSSの記録を#個', ['満点花火', '満点の空', '百万の輝き'], 1), ...tier('tech', 'read', ag('read'), [1, 10, 40], '初見で読めない所が15か所以上あるEXPERTを#曲クリアする', ['譜面を読む者', '研究者', '見えない道の主'], 2),
  ...one('tech', 'pfm', 2, '「完璧主義」を付けてクリアする', '几帳面', st('mod_perfect')), ...one('tech', 'fst', 1, '「加速」を付けてクリアする', '韋駄天', st('mod_fast')), ...one('tech', 'drk', 1, '「夜道」を付けてクリアする', '夜目がきく', st('mod_dark')), ...one('tech', 'mir', 1, '「ミラー」を付けてクリアする', '鏡の国の玉', st('mod_mirror')), ...one('tech', 'mod3', 3, '特別ルールを3つ以上付けてクリアする', '縛りの美学', st('mod3')),
  ...tier('song', 'sng', ag('songs'), [10, 50, 120, 220], '公式コースを#曲クリアする', ['聴きはじめ', '選曲家', '音の旅人', '歩く図鑑']), ...one('song', 'sngA', 4, '公式コースをすべてクリアする', '全曲踏破', () => { const n = officialRef().length; return n && agg().songs >= n; }), ...tier('song', 'miha', ag('miha'), [5, 25, 60, 110], '御葉の曲を#曲クリアする', ['御葉の聴き手', '御葉の常連', '御葉の案内人', '御葉のすべて']), ...tier('song', 'sht', ag('short'), [10, 50, 120], '20秒以下の曲を#曲クリアする', ['ひと口の音', '短編集', '短編の主']), ...tier('song', 'lng', ag('long'), [1, 5], '2分以上の曲を#曲クリアする', ['長編', '大長編'], 1),
  ...one('song', 'wld', 2, 'すべての世界で公式コースをクリアする', '世界をめぐる玉', () => WORLDS.every(w => stat('w_' + w.id))), ...tier('song', 'wx', ag('wx'), [3, 12], '#つの世界で「EXPERT」をクリアする', ['世界の裏側', '十二界の主'], 2), ...one('song', 'vf', 1, 'BPM200以上の曲をクリアする', '疾風迅雷', st('vfast')), ...one('song', 'vvf', 2, 'BPM300以上の曲をクリアする', '音速の向こう', ag('fast')), ...one('song', 'vs', 0, 'BPM100以下の曲をクリアする', '悠々自適', st('vslow')), ...one('song', 'db', 0, '曲データベースを開く', '調べもの好き', st('dbseen')),
  ...tier('med', 'mdc', st('medclr'), [1, 10, 40, 120], 'メドレーを#回完走する', ['つなぎ手', '組曲家', '音の駅伝', '終わらない組曲']), ...tier('med', 'mdl', st('medlen'), [3, 5, 10, 20, 30], '#曲以上のメドレーを、止まらずに完走する', ['三部作', '五重奏', '十連の玉', '二十の扉', '三十里の道']), ...tier('med', 'mdn', st('medsong'), [10, 100, 500], 'メドレーで合わせて#曲つなぐ', ['曲つなぎ', '長い列車', '音の大陸']), ...tier('med', 'mdm', st('medcombo'), [50, 150, 400], 'メドレーで曲をまたいで#つながり', ['またがる音', '途切れぬ旅', '一本の糸'], 1), ...one('med', 'mdh', 2, 'HARD以上だけの5曲メドレーを完走する', '険しい組曲', st('medhard')), ...one('med', 'mdx', 4, 'EXPERTだけの5曲メドレーを完走する', '極みの組曲', st('medx')),
  ...tier('grow', 'cap', st('pull'), [10, 50, 200, 600], 'カプセルを#回まわす', ['カプセル好き', '回し手', '運命を回す者', '回転の化身']), ...tier('grow', 'own', nOwn, [8, 18, SKINS.length], 'ボールを#種類そろえる', ['玉好き', '玉の蔵', '万玉の主'], 1), ...tier('grow', 'upg', st('maxLv'), [5, 10], 'ボールをLv#まで育てる', ['磨き手', '玉鋼'], 1), ...tier('grow', 'plv', () => level().lv, [5, 15, 30, 50, 80], 'ランク#になる', ['新芽', '若木', '大樹', '神木', '世界樹']), ...tier('grow', 'mis', st('miss'), [10, 50, 200], 'ミッションを#個達成する', ['働き者', '頼れる玉', '達人']), ...tier('grow', 'chl', st('chall'), [1, 10, 30, 100], '今日の挑戦を#回達成する', ['今日の主役', '日々精進', '挑み続ける者', '百の朝']),
  ...one('fun', 'mk', 1, '自分で作ったコースをクリアする', '道をつくる者', st('own')), ...one('fun', 'aut', 0, 'オートで1曲さいごまで見る', '音に身をまかす', st('auto')), ...tier('fun', 'ded', st('dead'), [100, 500, 2000], '#回失敗する', ['七転び八起き', '転んでも玉', '不倒の心']), ...one('fun', 'cpc', 0, 'チェックポイントから再開してクリアする', 'あきらめない玉', st('cpclear')),
  ...one('secret', 'near', 1, '95%を過ぎてから失敗する', 'あと一歩', st('near'), { hide: 1 }), ...one('secret', 'zero', 1, 'ジェムを1つも取らずにクリアする', '無欲の玉', st('zero'), { hide: 1 }), ...one('secret', 'nite', 0, '真夜中の0時から4時にクリアする', '夜ふかしの玉', st('night'), { hide: 1 }), ...one('secret', 'morn', 0, '朝の5時から7時にクリアする', '早起きの玉', st('morning'), { hide: 1 }), ...one('secret', 'fast0', 0, 'スタートしてすぐに失敗する', '出オチ', st('early'), { hide: 1 }), ...one('secret', 'same', 1, '同じ譜面を30回プレイする', '一途な玉', st('same30'), { hide: 1 }), ...one('secret', 'med0', 1, 'メドレーの最後の曲で失敗する', '画竜点睛', st('medlast'), { hide: 1 }),
];
// いまの称号の格。集めた点の割合で上がる
export const ARANK = [[0, '見習い'], [0.06, '銅の玉'], [0.18, '銀の玉'], [0.35, '金の玉'], [0.58, '白金の玉'], [0.85, '虹の玉'], [1, 'すべての玉']];
export const achSum = () => { const mx = ACH.reduce((a, q) => a + PT[q.lv], 0), pt = ACH.filter(achDone).reduce((a, q) => a + PT[q.lv], 0), k = pt / mx; let i = 0; while (ARANK[i + 1] && k >= ARANK[i + 1][0]) i++; return { pt, mx, k, i, name: ARANK[i][1], next: ARANK[i + 1] && { name: ARANK[i + 1][1], left: Math.ceil(ARANK[i + 1][0] * mx) - pt }, done: ACH.filter(achDone).length }; };
// 新しく達成したもの。1つにつき1回だけ返す。はじめて呼ばれた時は、すでに達成ずみの分を静かに覚えるだけ
export function achNew() { const now = ACH.filter(achDone).map(a => a.id); if (!M.achSeen) { M.achSeen = now; return []; } const n = now.filter(i => !M.achSeen.includes(i)); if (n.length) { M.achSeen.push(...n); save(); } return ACH.filter(a => n.includes(a.id)); }
export function medley(x) { add('medsong', x.n); top('medcombo', x.max); if (x.all) { add('medclr'); if (x.clean) top('medlen', x.len); if (x.len >= 5 && x.hard) add('medhard'); if (x.len >= 5 && x.x) add('medx'); } else if (x.n === x.len - 1) add('medlast'); }
export const achDone = a => a.get() >= a.n; export function claimAch(id) { const a = ACH.find(a => a.id === id); if (!a || M.ach[id] || !achDone(a)) return null; M.ach[id] = 1; give(a.r); save(); return a.r; }
export const titles = () => [{ id: 'new', title: 'ころころ見習い' }, ...ACH.filter(a => M.ach[a.id])]; export const titleName = () => titles().find(t => t.id === M.title)?.title || 'ころころ見習い';
// 受け取り忘れの数(赤い印)
export function pending() {
  const ms = missions(), f = (s, L) => L.filter(m => !s.got.includes(m.i) && (s.p[m.k] || 0) >= m.n).length, dayAll = !M.daily.got.includes('all') && ms.day.every(m => M.daily.got.includes(m.i)) ? 1 : 0, c = challenge();
  return { mission: f(M.daily, ms.day) + f(M.weekly, ms.week) + dayAll, ach: ACH.filter(a => !M.ach[a.id] && achDone(a)).length, star: STARWAY.filter((s, i) => !M.starGot.includes(i) && stars() >= s[0]).length, cap: M.tickets > 0 ? Math.min(99, M.tickets) : 0, coll: M.fresh.length, chall: c && c.got.length < 2 ? 1 : 0 };
}
export { SKILLS, skillVal, RAR, SKINS, TRAILS };
