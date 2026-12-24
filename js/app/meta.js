// やり込み要素の中身: レベル・コイン・カプセル・育成・ミッション・挑戦・実績。
// すべてこの端末の中だけで完結し、課金も通信もない。画面は home.js / capsule.js が担当する。
import { store, save, rec, totalGems } from './store.js'; import { SKINS, RAR, SKILLS, skillVal } from '../game/skins.js'; import { TRAILS } from '../game/trails.js'; import { DIFFS, diffKey } from '../core/difficulty.js'; import { mulberry, WORLDS } from '../core/format.js';
const def = { coins: 600, shards: 0, tickets: 3, xp: 0, name: '', title: 'new', balls: {}, trails: {}, pity: 0, pulls: 0, login: { day: -1, n: 0, got: -1 }, daily: { day: -1, p: {}, got: [] }, weekly: { wk: -1, p: {}, got: [] }, chall: { day: -1, best: 0, got: [] }, ach: {}, stat: {}, starGot: [], lvGot: 1, fresh: [] };
const M = store.m = { ...structuredClone(def), ...(store.m || {}) }; for (const k in def) if (def[k] && typeof def[k] === 'object' && !Array.isArray(def[k])) M[k] = { ...def[k], ...M[k] }; if (!M.balls.koro) M.balls.koro = { lv: 1 };
export const meta = M;
export const today = () => { const d = new Date(); return Math.floor((d - d.getTimezoneOffset() * 6e4) / 864e5); }; const week = d => Math.floor((d - 4) / 7);
export const stat = k => M.stat[k] || 0; const add = (k, v = 1) => M.stat[k] = stat(k) + v, top = (k, v) => M.stat[k] = Math.max(stat(k), v);

// ---------- レベル ----------
export const need = lv => 100 + (lv - 1) * 45; // そのレベルから次へ必要な経験値
export function level(xp = M.xp) { let lv = 1; while (lv < 99 && xp >= need(lv)) { xp -= need(lv); lv++; } return { lv, xp, need: need(lv) }; }
export const lvReward = lv => ({ coins: 100 + lv * 10, tickets: lv % 5 === 0 ? 3 : lv % 2 === 0 ? 1 : 0 });
export function give(r) { M.coins += r.coins || 0; M.tickets += r.tickets || 0; M.shards += r.shards || 0; if (r.coins) add('earned', r.coins); }

// ---------- 所持 ----------
let officialRef = () => []; export const bind = f => { officialRef = f; };
export const stars = () => officialRef().reduce((a, c) => a + DIFFS.reduce((q, d) => q + rec(diffKey(c.id, d.id)).stars, 0), 0);
export const maxStars = () => officialRef().length * DIFFS.length * 3;
export const item = id => id.startsWith('t:') ? TRAILS.find(t => t.id === id.slice(2)) : SKINS.find(s => s.id === id);
export function owned(id) {
  const t = id.startsWith('t:'), it = item(id); if (!it) return false; if (t ? M.trails[it.id] : M.balls[it.id]) return true;
  return it.how === 'free' || (it.how === 'gem' && totalGems() >= it.need) || (it.how === 'star' && stars() >= it.need) || (it.how === 'lv' && level().lv >= it.need);
}
export const howText = it => it.how === 'gem' ? `ジェムを合計${it.need}個集める` : it.how === 'star' ? `公式コースの星を${it.need}個集める` : it.how === 'lv' ? `プレイヤーレベル${it.need}で入手` : 'カプセルから出る';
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
  roll(); const dm = DIFFS.find(d => d.id === x.diff)?.mul || 1, mm = modMul(x.mods), sk = skill(), hard = x.diff === 'h' || x.diff === 'x', lines = []; let coins = 0, xp = 0, tickets = 0; const fresh = r.progress - (r.resumed ? r.fromP || 0 : 0);
  if (fresh > 0.04) { const base = 26 * fresh + (r.gems - (r.kept || 0)) * 0.9 + (r.clear ? 28 : 0), feat = x.official && x.world === featured() ? 1.5 : 1; coins = Math.round(base * dm * mm * feat); lines.push(['走った分', coins]); if (feat > 1) lines[0][0] = '走った分（今週の世界 1.5倍）'; if (sk.coin) { const b = Math.round(coins * sk.coin / 100); if (b) lines.push([`${skin().name}の能力`, b]); coins += b; } xp = Math.round((70 * fresh + (r.clear ? 40 : 0)) * dm * Math.max(0.5, mm) * (1 + sk.xp / 100)); }
  const ns = Math.max(0, (x.now?.stars || 0) - (x.old?.stars || 0)); if (ns && x.official) { lines.push([`新しい星 ${ns}個`, ns * 80]); coins += ns * 80; } if (r.clear && sk.luck && Math.random() * 100 < sk.luck) { tickets++; lines.push([`${skin().name}の福まねき`, 0, 1]); }
  const before = level(); M.coins += coins; M.tickets += tickets; M.xp += xp; add('earned', coins); const after = level(), ups = []; for (let l = M.lvGot + 1; l <= after.lv; l++) { const g = lvReward(l); give(g); ups.push({ lv: l, ...g }); } M.lvGot = Math.max(M.lvGot, after.lv);
  add('run'); add('gem', r.gems - (r.kept || 0)); add('check', r.checks - (r.keptC || 0)); add('sec', r.seconds); top('combo', r.combo); if (!r.clear) add('miss_' + (r.kind || 'fall')), add('dead');
  bump('run'); bump('gem', r.gems - (r.kept || 0)); bump('check', r.checks - (r.keptC || 0)); bump('sec', Math.round(r.seconds)); bump('combo', r.combo); if (!x.mods.includes('slow')) { bump('score', r.score); top('score', r.score); } if (hard && r.progress >= 0.5) bump('hard'); if (x.mods.length && r.progress >= 0.5) bump('mod'); if (ns && x.official) bump('star', ns);
  if (r.clear) { add('clear'); bump('clear'); if (hard) { add('hclear'); bump('hclear'); } if (x.diff === 'x') add('xclear'); for (const m of x.mods) add('mod_' + m); if (r.stars === 3) add('perfect'); if (x.official) { const w = M.weekly.ws ||= []; if (!w.includes(x.world)) { w.push(x.world); bump('worlds'); } M.stat['w_' + x.world] = 1; } if (x.bpm >= 200) add('vfast'); if (x.bpm <= 70) add('vslow'); if (!x.official) add('own'); }
  let ch = null; if (x.chall) { const c = challenge(); if (c && r.progress > M.chall.best) M.chall.best = r.progress; ch = (c?.goals || []).map((g, i) => { if (r.progress >= g.p && !M.chall.got.includes(i)) { M.chall.got.push(i); give(g.r); if (i === 1) { add('chall'); bump('chall'); } return g.r; } return null; }).filter(Boolean); }
  save(); return { coins, xp, tickets, lines, before, after, ups, chall: ch };
}

// ---------- 星の報酬・実績 ----------
export const STARWAY = [[3, { coins: 200 }], [6, { tickets: 2 }], [10, { ball: 'star1' }], [16, { coins: 400 }], [24, { tickets: 3 }], [35, { ball: 'comet' }], [48, { tickets: 5 }], [60, { coins: 1000 }], [70, { ball: 'crest' }], [85, { tickets: 5 }], [100, { coins: 2000 }], [115, { ball: 'crown' }], [130, { tickets: 10 }], [144, { coins: 5000, tickets: 10 }], [180, { tickets: 8 }], [220, { coins: 4000 }], [265, { tickets: 12 }], [310, { coins: 6000 }], [360, { tickets: 20 }], [432, { coins: 20000, tickets: 30 }]];
export function claimStar(i) { const s = STARWAY[i]; if (!s || M.starGot.includes(i) || stars() < s[0]) return null; M.starGot.push(i); if (s[1].ball) { grant(s[1].ball); } else give(s[1]); save(); return s[1]; }
const tier = (id, k, ns, text, titles, get) => ns.map((n, i) => ({ id: id + i, n, get: get || (() => stat(k)), text: text.replace('#', n.toLocaleString()), title: titles[i], r: { coins: [100, 200, 400, 800, 1500][i], tickets: i } }));
const has = (id, text, title, get, r = { coins: 300, tickets: 1 }) => [{ id, n: 1, get, text, title, r }]; const nOwn = () => SKINS.filter(s => owned(s.id)).length;
export const ACH = [
  ...tier('run', 'run', [5, 50, 200, 1000], '#回プレイする', ['ころがり始め', 'ころがり上手', '転石', '永久機関']), ...tier('clr', 'clear', [1, 10, 50, 200], 'コースを#回クリアする', ['はじめの完走', '走り屋', '道の主', '百戦の玉']), ...tier('gem', 'gem', [100, 1000, 5000, 20000], 'ジェムを#個集める', ['ひろい屋', '宝石商', '鉱山王', '光をためる者']),
  ...tier('cmb', 'combo', [15, 30, 50], 'ジェムを#個続けて取る', ['つながる音', '途切れぬ音', '一筆書き']), ...tier('prf', 'perfect', [1, 6, 20], '全ジェムで完全走破を#回', ['満点の玉', '完璧な軌道', '一音も逃さない']), ...tier('str', '', [10, 40, 144, 400], '公式コースの星を#個集める', ['星ひろい', '星座', '銀河の案内人', '全天制覇'], () => stars()),
  ...tier('hrd', 'hclear', [1, 10, 30], '「HARD」以上を#回クリアする', ['挑戦者', '難所通い', '断崖の玉']), ...tier('ext', 'xclear', [1, 5, 12], '「EXPERT」を#回クリアする', ['きわめし者', '極意', '人のわざではない']), ...tier('cap', 'pull', [10, 50, 200], 'カプセルを#回まわす', ['カプセル好き', '回し手', '運命を回す者']), ...tier('own', '', [8, 18, SKINS.length], 'ボールを#種類そろえる', ['玉好き', '玉の蔵', '万玉の主'], nOwn),
  ...tier('upg', 'maxLv', [5, 10], 'ボールをLv#まで育てる', ['磨き手', '玉鋼']), ...tier('day', 'days', [3, 7, 30, 100], '#日あそぶ', ['また来たね', '七日の客', '常連', '百日の道']), ...tier('sec', 'sec', [1800, 10800, 36000], '#秒ころがす', ['半刻の旅', '長い旅', '果てなき旅']).map((a, i) => ({ ...a, text: `合わせて${['30分', '3時間', '10時間'][i]}ころがす` })), ...tier('mis', 'miss', [10, 50, 200], 'ミッションを#個達成する', ['働き者', '頼れる玉', '達人']), ...tier('chl', 'chall', [1, 10, 30], '今日の挑戦を#回達成する', ['今日の主役', '日々精進', '挑み続ける者']),
  ...has('wld', 'すべての世界で公式コースをクリアする', '世界をめぐる玉', () => WORLDS.every(w => stat('w_' + w.id)) ? 1 : 0, { coins: 1000, tickets: 5 }), ...has('fst', '「加速」を付けてクリアする', '韋駄天', () => stat('mod_fast')), ...has('drk', '「夜道」を付けてクリアする', '夜目がきく', () => stat('mod_dark')), ...has('mir', '「ミラー」を付けてクリアする', '鏡の国の玉', () => stat('mod_mirror')), ...has('pfm', '「完璧主義」を付けてクリアする', '几帳面', () => stat('mod_perfect'), { coins: 600, tickets: 3 }),
  ...has('mk', '自分で作ったコースをクリアする', '道をつくる者', () => stat('own')), ...has('aut', 'オートで1曲さいごまで見る', '音に身をまかす', () => stat('auto')), ...has('ded', '100回失敗する', '七転び八起き', () => stat('dead') >= 100 ? 1 : 0), ...has('vf', 'BPM200以上の曲をクリアする', '疾風迅雷', () => stat('vfast')), ...has('vs', 'BPM70以下の曲をクリアする', '悠々自適', () => stat('vslow')),
];
export const achDone = a => a.get() >= a.n; export function claimAch(id) { const a = ACH.find(a => a.id === id); if (!a || M.ach[id] || !achDone(a)) return null; M.ach[id] = 1; give(a.r); save(); return a.r; }
export const titles = () => [{ id: 'new', title: 'ころころ見習い' }, ...ACH.filter(a => M.ach[a.id])]; export const titleName = () => titles().find(t => t.id === M.title)?.title || 'ころころ見習い';
// 受け取り忘れの数(赤い印)
export function pending() {
  const ms = missions(), f = (s, L) => L.filter(m => !s.got.includes(m.i) && (s.p[m.k] || 0) >= m.n).length, dayAll = !M.daily.got.includes('all') && ms.day.every(m => M.daily.got.includes(m.i)) ? 1 : 0, c = challenge();
  return { mission: f(M.daily, ms.day) + f(M.weekly, ms.week) + dayAll, ach: ACH.filter(a => !M.ach[a.id] && achDone(a)).length, star: STARWAY.filter((s, i) => !M.starGot.includes(i) && stars() >= s[0]).length, cap: M.tickets > 0 ? Math.min(99, M.tickets) : 0, coll: M.fresh.length, chall: c && c.got.length < 2 ? 1 : 0 };
}
export { SKILLS, skillVal, RAR, SKINS, TRAILS };
