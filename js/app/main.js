import { Engine, LOAD, FX } from '../game/engine.js'; import { AudioSys } from '../game/audio.js'; import { Session } from '../game/session.js'; import { SKINS } from '../game/skins.js'; import { TRAILS } from '../game/trails.js'; import { WORLD_DEFS } from '../game/worlds/index.js'; import { T } from '../game/patch.js';
import { WORLDS, showBpm } from '../core/format.js'; import { DIFFS, diffKey, chartFor, mirror, countGems } from '../core/difficulty.js'; import { store, save, rec, record, totalGems, projects } from './store.js'; import { lib, loadOfficial, loadCustom, fetchCourse, importKoro } from './library.js'; import { $, $$, el, esc, ic, toast, cur, loot } from './dom.js'; import * as M from './meta.js'; import * as home from './home.js'; import { wear, emblems, logo } from './skin.js'; import * as Q2 from './filter.js'; import { pop, popAt, curtain, replay } from './juice.js';
const canvas = $('#gl'), ui = $('#ui'), pad = $('#pad'), Q = { low: 0, mid: 1, high: 2 }, touchy = matchMedia('(pointer:coarse)').matches;
const VER = 'v6';
const app = window.__app = { mode: 'boot', cur: null, tab: 'official', loaded: null, ses: null };
// 「自動」は中くらいから始める。強いGPUだとわかる時だけ「高」から
const strong = () => { try { const g = document.createElement('canvas').getContext('webgl2'), x = g.getExtension('WEBGL_debug_renderer_info'), n = x ? g.getParameter(x.UNMASKED_RENDERER_WEBGL) : ''; g.getExtension('WEBGL_lose_context')?.loseContext(); return /RTX|Radeon RX|GTX 1[06]\d\d/i.test(n); } catch { return false; } };
if (Date.now() - (store.loadAt || 0) > 6048e5) { delete store.load; delete store.lite; delete store.top; }
const grade = k => k === 'auto' || !(k in Q) ? (store.lite ? [0, Math.max(4, store.load ?? 4)] : store.load != null ? [touchy ? +(store.load <= 1) : store.load ? 1 : 2, store.load] : strong() ? [2, 0] : touchy ? [0, 3] : [1, 1]) : [Q[k], { low: 4, mid: 1, high: 0 }[k]];
let engine; try { engine = new Engine(canvas, ...grade(store.settings.quality)); } catch (e) { ui.innerHTML = '<div class="scr on" style="display:grid;place-items:center;text-align:center"><p>3D表示(WebGL2)を開始できませんでした。<br>ブラウザを最新版にするか、ハードウェアアクセラレーションを有効にしてください。</p></div>'; throw e; }
const audio = new AudioSys(); audio.setVol(store.settings.music, store.settings.sfx); audio.latency = store.settings.latency / 1000; engine.motion = store.settings.motion && !matchMedia('(prefers-reduced-motion:reduce)').matches ? 1 : 0.25; engine.fxk = FX[store.settings.fx] || FX.calm; engine.ball.setSkin(store.skin); engine.ball.setTrail(store.trail); Object.assign(app, { engine, audio, mods: [] }); M.bind(() => lib.official);

// ---------- 画面の骨組み ----------
ui.innerHTML = `
<section class="scr" id="title"><div><h1>${logo()}</h1><p class="lead">曲が、道になる。</p><button class="tile pri start">${ic('play')}はじめる</button></div></section>
<section class="scr" id="select" aria-label="コース選択">
 <div class="top"><button class="plate" id="bme" aria-label="記録とプロフィール"></button><span class="sp"></span><span class="purse"><span title="コイン">${cur.coin}<b id="pc">0</b></span><span title="カプセル券">${cur.ticket}<b id="pt">0</b></span><span title="集めたジェム"><i class="gemi"></i><b id="gt">0</b></span></span><button class="tile" id="bnet" aria-label="みんなで走る">${ic('net')}<span>みんなで走る</span></button><button class="tile" id="bstudio" aria-label="コース制作">${ic('pen')}<span>コースを作る</span></button><button class="tile sq" id="bset" aria-label="設定">${ic('gear')}</button></div>
 <div class="side"><div class="bar1"><div class="seg" role="tablist"><button role="tab" data-tab="official">公式コース</button><button role="tab" data-tab="custom">マイコース</button></div><select id="sort" aria-label="並べ替え"><option value="order">おすすめ順</option><option value="level">レベル順</option><option value="bpm">BPM順</option><option value="todo">未クリア順</option><option value="world">世界別</option></select><button class="tile sq sm" id="brand" aria-label="おまかせで選ぶ">${ic('dice')}</button></div>${Q2.html()}<div class="songs" role="listbox" aria-label="曲の一覧"></div></div>
 <div class="main"><nav class="dock" aria-label="メニュー">${[['chall', 'sun', '今日の挑戦'], ['mission', 'list', 'ミッション'], ['capsule', 'cap', 'カプセル'], ['collection', 'ball', 'ボール'], ['records', 'medal', '記録']].map(([k, i, n]) => `<button data-h="${k}"><span class="tile">${ic(i)}<i class="bdg" hidden></i></span>${n}</button>`).join('')}</nav><div class="loading">0%</div><div class="info"></div></div></section>
<section class="scr pass" id="hud" aria-label="プレイ中"><div class="r1"><div class="n gem"><i class="gemi"></i><b>0</b></div><div class="hbar"><i></i></div><div class="n p"><b>0%</b></div><button class="tile dark sq" id="bpause" aria-label="一時停止">${ic('pause')}</button></div><div class="combo"></div><div class="autob" hidden>${ic('auto')}オート</div><div class="ready" hidden></div><div class="count"></div></section>
<section class="scr" id="capsule" role="dialog" aria-label="カプセル"><button class="tile dark cskip">とばす</button><div class="ccard"></div><div class="csum" hidden><div class="cgrid"></div><button class="tile pri cok">とじる</button></div></section>
<section class="scr ov" id="pause" role="dialog" aria-label="一時停止"><div><h2>一時停止</h2><div class="btns"><button class="tile pri" data-a="resume">${ic('play')}つづける</button><button class="tile" data-a="cont" hidden>${ic('flag')}チェックポイントから</button><button class="tile" data-a="retry">${ic('re')}最初から</button><button class="tile" data-a="quit">やめる</button></div></div></section>
<section class="scr ov" id="result" role="dialog" aria-label="結果"><div></div></section>
<section class="scr ov" id="ask" role="alertdialog" aria-label="確認"><div class="sheet ask"></div></section>
<section class="scr ov" id="sheet" role="dialog"><div class="sheet"></div></section>`;
const scr = Object.fromEntries($$('.scr').map(s => [s.id, s])); app.scr = scr;
const show = (...ids) => { for (const k in scr) scr[k].classList.toggle('on', ids.includes(k)); }; app.show = show;
export function theme(id) { const u = (WORLD_DEFS[id] || WORLD_DEFS.garden).ui; wear(id, u); $('meta[name=theme-color]').content = u.ink; const c = engine.post.u.fadeC.value; c.set(u.ink); c.convertLinearToSRGB(); } app.theme = theme;
const fade = (to, ms) => new Promise(ok => { const u = engine.post.u.fade, a = u.value, t0 = performance.now(), id = app.fadeId = (app.fadeId || 0) + 1; const f = () => { if (id !== app.fadeId) return ok(); const k = Math.min(1, (performance.now() - t0) / ms); u.value = a + (to - a) * k; k < 1 ? setTimeout(f, 12) : ok(); }; f(); }); app.fade = fade;

emblems(WORLD_DEFS);

// ---------- コース選択 ----------
const all = () => app.tab === 'official' ? lib.official : lib.custom, list = () => all().filter(m => Q2.pass(m, locked));
const lvOf = (m, i) => m.lv?.[i] ?? (i === 1 ? m.level : null), gemOf = (m, i) => m.gd?.[i] ?? m.gems;
// 選んだ難易度は曲を変えても引き継ぐ。まだ開いていないEXPERTだけはHARDにする
const diffOf = m => { const d = store.level || 'n'; return Q2.diffIn(m, d, locked) || (locked(m, d) ? 'h' : d); };
const locked = (m, d) => d === 'x' && !m.custom && rec(diffKey(m.id, 'h')).best < 0.6 && !rec(diffKey(m.id, 'x')).plays;
function renderTop() {
  const g = M.meta, L = M.level(), P = M.pending(); $('#gt').textContent = totalGems(); $('#pc').textContent = g.coins.toLocaleString(); $('#pt').textContent = g.tickets; $('#bme').innerHTML = `<b>${L.lv}</b><span>${esc(g.name || 'プレイヤー')}<small>${M.titleName()}</small><i><i style="width:${L.xp / L.need * 100}%"></i></i></span>`;
  for (const [k, v] of [['chall', P.chall], ['mission', P.mission], ['capsule', P.cap], ['collection', P.coll], ['records', P.ach + P.star]]) { const d = $(`.dock [data-h=${k}] .bdg`); d.hidden = !v; d.textContent = k === 'chall' ? '！' : v; }
}
const starRow = (n, c = 'sts') => `<span class="${c}" aria-label="星${n}個">${[0, 1, 2].map(i => `<i class="${i < n ? 'f' : ''}">${ic('star')}</i>`).join('')}</span>`;
const SORT = { level: (a, b) => lvd(a) - lvd(b), bpm: (a, b) => a.bpm - b.bpm, todo: (a, b) => rec(diffKey(a.id, diffOf(a))).stars - rec(diffKey(b.id, diffOf(b))).stars, world: (a, b) => WORLDS.findIndex(w => w.id === a.world) - WORLDS.findIndex(w => w.id === b.world) }, lvd = m => lvOf(m, DIFFS.findIndex(d => d.id === diffOf(m))) ?? 0;
// 画面に出ている並び。前後の移動もこの順で動く
const sorted = () => { const L = [...list()], f = SORT[store.sort]; return f ? L.map((m, i) => [m, i]).sort((a, b) => f(a[0], b[0]) || a[1] - b[1]).map(a => a[0]) : L; };
function renderList() {
  const box = $('.songs'), L = sorted(), feat = M.featured(); app.view = L;
  let h = L.map(m => { const D = diffOf(m), k = DIFFS.findIndex(d => d.id === D), w = WORLDS.find(x => x.id === m.world) || WORLDS[0], r = rec(diffKey(m.id, D)); return `<button class="song" role="option" data-id="${esc(m.id)}" ><i class="eq" aria-hidden="true"><i></i><i></i><i></i></i><i class="orb w-${w.id}" ${m.hue ? `style="filter:hue-rotate(${+m.hue}deg)"` : ''}></i><span class="nm"><b>${esc(m.title)}</b><small>${m.official && !m.ai ? esc(m.artist) : m.official ? w.name : esc(m.artist || w.name)}　<i>${showBpm(m.bpm)}</i> BPM${m.official && m.world === feat ? '<em title="コイン1.5倍">×1.5</em>' : ''}</small></span><span class="cl4" aria-hidden="true">${DIFFS.map(q => { const x = rec(diffKey(m.id, q.id)); return `<i class="d-${q.id} ${x.stars === 3 ? 'p' : x.clears ? 'f' : ''}"></i>`; }).join('')}</span><span class="lvb d-${D}"><small>${r.score ? M.rankOf(r.score) : 'Lv'}</small><b>${lvOf(m, k) ?? '–'}</b></span></button>`; }).join('');
  if (!L.length && all().length) h = `<div class="none"><b>当てはまる曲がありません</b><p>${Q2.whyEmpty(all(), locked)}</p><button class="tile" data-none>検索と縛りを解除</button></div>`;
  if (h !== app.listH) { app.listH = h; const t = box.scrollTop; box.innerHTML = h; box.scrollTop = t; const k = L.map(m => m.id).join(); if (k !== app.listK) { app.listK = k; box.scrollTop = 0; app.shown = null; replay(box, 'deal'); $$('.song', box).slice(0, 14).forEach((b, i) => b.style.setProperty('--i', i)); } } fil?.paint();
  let on; $$('.song', box).forEach(b => { const c = b.dataset.id === app.cur?.id; b.setAttribute('aria-selected', c); if (c) on = b; }); if (on && app.shown !== app.cur.id + store.sort + app.tab) { app.shown = app.cur.id + store.sort + app.tab; const a = on.offsetTop - box.offsetTop, b = a + on.offsetHeight; if (a < box.scrollTop + 60 || b > box.scrollTop + box.clientHeight - 60) box.scrollTo({ top: a - box.clientHeight / 2 + on.offsetHeight / 2, behavior: 'smooth' }); }
}
function renderSelect() {
  renderTop(); $$('.seg button').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === app.tab)); $('#sort').value = store.sort || 'order'; const m = app.cur, info = $('.info'); renderList(); scr.select.classList.toggle('empty0', !m); const isNew = m?.id !== app.inId; app.inId = m?.id; if (m) document.documentElement.style.setProperty('--bt', (60 / Math.max(50, m.bpm > 190 ? m.bpm / 2 : m.bpm)).toFixed(4) + 's');
  if (!m) { info.innerHTML = app.tab === 'custom' ? `<h2>自分の曲で、コースを作ろう</h2><p class="desc">手持ちの曲を読み込むと、音に合わせたコースが自動でできあがります。曲がなくても、制作画面の中で好みの一曲を作れます。</p><div class="go"><button class="tile pri" data-a="new">${ic('plus')}コースを作る</button><button class="tile" data-a="imp">${ic('up')}.koroを読み込む</button></div>` : `<h2>公式コースがありません</h2><p class="desc">courses フォルダに .koro ファイルを置き、一覧を更新してください。</p>`; return; }
  const D = diffOf(m), di = DIFFS.findIndex(d => d.id === D), r = rec(diffKey(m.id, D)), w = WORLDS.find(x => x.id === m.world) || WORLDS[0], mm = `${Math.floor(m.seconds / 60)}:${String(m.seconds % 60).padStart(2, '0')}`, nm = app.mods.length;
  info.innerHTML = `<h2>${esc(m.title)}</h2><p class="desc">${esc(m.desc || w.name)}</p><div class="facts"><span>${w.name}</span>${m.artist ? `<span>${esc(m.artist)}</span>` : ''}<span><b>${showBpm(m.bpm)}</b> BPM</span><span><b>${mm}</b></span></div>
  <div class="diffs" role="radiogroup" aria-label="難易度">${DIFFS.map((d, i) => { const lk = locked(m, d.id), q = rec(diffKey(m.id, d.id)); return `<button role="radio" class="d-${d.id} ${lk ? 'lk' : ''} ${Q2.allows(m, d.id) ? '' : 'out'}" data-d="${d.id}" aria-checked="${d.id === D}"><span>${d.name}</span><b>${lk ? ic('lock') : lvOf(m, i) ?? '–'}</b>${starRow(q.stars)}</button>`; }).join('')}</div>
  <div class="rec"><span class="bar" aria-hidden="true"><i style="width:${r.best * 100}%"></i></span><span class="pct" aria-label="最高到達率">${Math.floor(r.best * 100)}<small>%</small></span><span class="gct"><i class="gemi"></i>${r.gems}/${gemOf(m, di)}</span>${r.score ? `<span class="scr2"><b class="rk">${M.rankOf(r.score)}</b>${r.score.toLocaleString()}</span>` : ''}</div>
  <div class="go ${m.custom ? 'cus' : ''}"><button class="tile pri" data-a="play">${ic('play')}スタート</button><button class="tile" data-a="auto">${ic('auto')}オート</button><button class="tile ${nm ? 'on' : ''}" data-a="rule">${ic('rule')}ルール${nm ? `<i class="bdg">${nm}</i>` : ''}</button>${m.custom ? `<button class="tile" data-a="edit">${ic('pen')}編集</button><button class="tile sq" data-a="new" aria-label="新しく作る">${ic('plus')}</button><button class="tile sq" data-a="imp" aria-label=".koroを読み込む">${ic('up')}</button><button class="tile sq" data-a="del" aria-label="このコースを削除">${ic('trash')}</button>` : ''}</div>`; if (isNew) replay(info, 'in');
}
app.choose = m => choose(m); async function choose(m, { quick } = {}) {
  app.cur = m; renderSelect(); const tk = app.tk = (app.tk || 0) + 1; if (m) theme(m.world); audio.stop(0.3); await fade(1, quick ? 1 : 200); if (tk !== app.tk) return; app.ses = null; app.loaded = null;
  if (!m) { if (engine.course) { const d = app.last; if (d) { app.ses = new Session({ engine, audio, course: d.course, buffer: null, settings: store.settings, auto: true, menu: true }); app.ses.start(16); fade(0, 300); } } return; }
  const ld = $('.loading'); try { ld.classList.add('on'); const { course, audio: bytes } = await fetchCourse(m, p => { ld.textContent = Math.round(p * 100) + '%'; }); if (tk !== app.tk) return; const buffer = await audio.decode(bytes); if (tk !== app.tk) return; app.loaded = app.last = { meta: m, base: course, course: chartFor(course, diffOf(m)), buffer }; engine.setCourse(app.loaded.course); preview(); await fade(0, quick ? 700 : 340); if (!m.lv) levels(m, course, tk); }
  catch (e) { console.error(e); toast(e.message || '読み込みに失敗しました'); } finally { if (tk === app.tk) { ld.classList.remove('on'); ld.textContent = '0%'; } }
}
// 自作コースなど、一覧に難易度の数字がないものは読み込んだ後に少しずつ計算する
async function levels(m, c, tk) { const lv = [], gd = []; for (const d of DIFFS) { await new Promise(ok => setTimeout(ok, 60)); if (tk !== app.tk || app.mode !== 'select') return; const q = chartFor(c, d.id); lv.push(q.level); gd.push(countGems(q)); } m.lv = lv; m.gd = gd; m.level = lv[1]; if (app.cur === m) renderSelect(); }
async function setDiff(d) { const m = app.cur, L = app.loaded; if (!Q2.allows(m, d)) { audio.ui('back'); return toast('レベル縛り中です。範囲の外の難易度は選べません'); } if (locked(m, d)) { audio.ui('back'); return toast('HARDで60%まで進むと、EXPERTが開きます'); } store.level = d; save(); audio.ui('move'); renderSelect(); replay($('.diffs [aria-checked=true]'), 'hit'); if (!L || L.meta !== m) return; const tk = app.tk; await fade(1, 90); if (tk !== app.tk) return; L.course = chartFor(L.base, d); engine.setCourse(L.course); preview(); fade(0, 200); }
function preview() { const L = app.loaded; if (!L || app.mode === 'studio') return; const c = L.course, r = Math.max(0, Math.round(c.timing.timeToRow(c.music.preview ?? 20))); app.ses = new Session({ engine, audio, course: c, buffer: audio.c?.state === 'running' && !app.quiet ? L.buffer : null, settings: store.settings, auto: true, menu: true }); app.ses.start(Math.min(r, c.rows * 0.6 | 0)); app.pvT = 0; }
// 作曲画面を開いている間は、背景のコースを無音で転がす
app.hush = (on, skip) => { app.quiet = on; if (skip || app.mode === 'studio') return; audio.stop(0.2); if (app.loaded) preview(); };
async function toSelect() { app.mode = 'select'; app.quiet = false; document.title = 'KOROBEAT — 転がる音楽'; pad.classList.remove('on'); show('select'); renderSelect(); if (app.cur && app.loaded?.meta.id === app.cur.id) { await fade(1, 160); app.loaded.course = chartFor(app.loaded.base, diffOf(app.cur)); engine.setCourse(app.loaded.course); theme(app.cur.world); preview(); fade(0, 320); } else await choose(app.cur); } app.toSelect = toSelect;
// 矢印を押しっぱなしにしても、止まった所の曲だけを読み込む
function step(d) { const L = app.view || list(); if (L.length < 2) return; const i = L.findIndex(c => c.id === app.cur?.id); audio.ui('move'); app.cur = L[(i + d + L.length) % L.length]; app.tk++; renderSelect(); clearTimeout(app.stT); app.stT = setTimeout(() => app.mode === 'select' && choose(app.cur), 200); }
function stepDiff(d) { const m = app.cur; if (!m) return; const i = DIFFS.findIndex(q => q.id === diffOf(m)) + d; if (DIFFS[i]) setDiff(DIFFS[i].id); }
// おまかせ。一覧の上を印が駆けて、少しずつ遅くなって止まる
function spin() {
  const L = list().filter(c => c.id !== app.cur?.id); if (!L.length || app.spinT) return void (L.length || toast('ほかに当てはまる曲がありません')); const to = L[Math.floor(Math.random() * L.length)], rows = $$('.song'); audio.ui('move'); replay($('#brand'), 'roll'); if (rows.length < 4 || matchMedia('(prefers-reduced-motion:reduce)').matches) return void choose(to);
  let n = 0; const go = () => { rows.forEach(b => b.classList.remove('run')); if (app.mode !== 'select') { app.spinT = 0; return; } if (n > 8) { app.spinT = 0; choose(to); setTimeout(() => popAt($('.song[aria-selected=true] .orb'), 14, 80), 260); return; } const vis = $('.songs').getBoundingClientRect(), see = rows.filter(b => { const q = b.getBoundingClientRect(); return b.isConnected && q.bottom > vis.top && q.top < vis.bottom; }); see[Math.floor(Math.random() * see.length)]?.classList.add('run'); audio.ui('move'); app.spinT = setTimeout(go, 45 + n * n * 3.2); n++; }; go();
}
// 検索や縛りを変えた時。選んでいた曲が外れたら、残った中の先頭へ移る(検索の入力中は曲を変えない)
const refit = typing => { if (app.mode !== 'select') return; const L = list(), m = app.cur, d = m && diffOf(m); if (!typing && L.length && !L.some(c => c.id === m?.id)) return void choose(sorted()[0]); renderSelect(); if (m && app.loaded?.meta === m && (app.loaded.course.diff || 'n') !== d && L.length) { app.loaded.course = chartFor(app.loaded.base, d); engine.setCourse(app.loaded.course); preview(); } };
const fil = Q2.mount({ change: refit, size: () => list().length, sound: k => audio.ui(k || undefined) });
function setTab(t) { app.tab = t; const L = list(); choose(L.find(c => c.id === app.cur?.id) || L[0] || null); }

// ---------- プレイ ----------
app.hudGem = (n, k) => { const g = $('#hud .gem'), cb = $('#hud .combo'); $('b', g).textContent = n; g.classList.remove('pop'); void g.offsetWidth; g.classList.add('pop'); if (k >= 5) { if (k % 25 === 0) popAt(cb, 16, 90); cb.innerHTML = `<b>${k}</b>つながり`; cb.classList.remove('pop'); void cb.offsetWidth; cb.classList.add('pop'); } };
app.hudCheck = n => $$('#hud .hbar em').forEach((e, i) => e.classList.toggle('f', i < n));
app.hudFor = (c, s, auto) => { $('#hud .combo').textContent = ''; $('#hud .gem b').textContent = s.got.size; const hb = $('#hud .hbar'); $$('em', hb).forEach(e => e.remove()); c.obj.forEach((r, i) => { if (r.includes('C')) hb.append(el(`<em style="left:${i / c.rows * 100}%"></em>`)); }); app.hudCheck(s.checks.length); $('#hud .autob').hidden = !auto; $('#hud .hbar>i').style.transform = 'scaleX(0)'; $('#hud .p b').textContent = Math.floor(s.progress() * 100) + '%'; };
// L={meta,base,course,buffer}。from/keep=途中再開, ret=制作画面へ戻る, auto=見るだけ, mods=特別ルール, chall=今日の挑戦
async function play(L, { from = null, keep = null, ret = null, auto = false, mods = [], chall = false } = {}) {
  if (!L) return; await audio.unlock(); const diff = ret ? 'n' : L.course.diff || 'n', sk = M.skill(), has = k => mods.includes(k); app.play = { L, ret, auto, mods, chall, diff, from, keep }; app.mode = 'load'; show('hud'); $('#hud .ready').hidden = true; pad.classList.add('on'); pad.classList.toggle('mouse', !auto && store.settings.mouse === 'follow'); if (!app.race) curtain(true); theme(L.course.world); await fade(1, 300); if (app.mode !== 'load') { curtain(false); return; }
  const c = has('mirror') ? mirror(L.course) : L.course; engine.setCourse(c);
  const s = app.ses = new Session({ engine, audio, course: c, buffer: L.buffer, settings: store.settings, auto, opt: { rate: has('fast') ? 1.25 : has('slow') ? 0.8 : 1, dark: has('dark'), perfect: has('perfect') && from == null, magnet: ret ? 0 : sk.magnet, guard: ret || auto || has('perfect') ? 0 : sk.guard }, on: {
    gem: app.hudGem,
    check: app.hudCheck, guard: () => toast(`${M.skin().name}が身代わりになった！`, 1400), dead: r => finish(r), clear: r => setTimeout(() => app.ses === s && app.mode === 'play' && finish(r), 2300) } });
  s.prepare(from, keep); app.hudFor(c, s, auto);
  if (auto) { app.mode = 'play'; s.go(); } else ready(); curtain(false); fade(0, 220);
} app.playCourse = play;
// 開始待ち。ボールを好きな位置へ動かしてから、クリックで曲と一緒に転がり出す
function ready() {
  const P = app.play, d = DIFFS.find(d => d.id === P.diff), b = $('#hud .ready'), drag0 = touchy || store.settings.mouse === 'drag'; app.mode = 'ready'; drag = null; b.hidden = false;
  b.innerHTML = `${P.ret ? '' : `<p class="rt"><b>${esc(P.L.meta.title || '')}</b><span class="df d-${d.id}">${d.name}</span>${P.mods.map(m => `<span class="tag">${M.MODS.find(q => q.id === m).name}</span>`).join('')}</p>`}<svg viewBox="-75 -22 150 44" aria-hidden="true"><path d="M-52 0H52M-44-8l-9 8 9 8M44-8l9 8-9 8"/><circle r="11"/></svg><strong>${touchy ? 'タップでスタート' : 'クリックでスタート'}</strong><span>${touchy ? '指をすべらせて、ボールの位置を合わせられます' : drag0 ? '押しながら動かすか ← → で、ボールの位置を合わせられます' : 'マウスか ← → で、ボールの位置を合わせられます'}</span>`;
}
function launch() { if (app.mode !== 'ready' || !app.ses || app.race) return; app.mode = 'play'; $('#hud .ready').hidden = true; audio.ui('go'); app.ses.go(); }
function startChallenge(c) { const run = async () => { if (app.tab !== 'official') app.tab = 'official'; if (app.cur?.id !== c.course.id || !app.loaded) await choose(c.course); if (!app.loaded || app.loaded.meta.id !== c.course.id) return; play({ ...app.loaded, course: chartFor(app.loaded.base, c.diff) }, { mods: c.mods, chall: true }); }; audio.ui('go'); run(); } app.startChallenge = startChallenge;
const btn = (a, t, i = '', c = '') => `<button class="tile ${c}" data-a="${a}">${i && ic(i)}${t}</button>`;
function finish(r) {
  const { L, ret, auto, mods, chall, diff, keep, from } = app.play, m = L.meta; app.mode = 'result'; pad.classList.remove('on'); engine.dark = 0; app.res = r; const box = $('#result>div'), pc = Math.floor(r.progress * 100); r.ncheck = L.course.obj.reduce((a, q) => a + q.filter(o => o === 'C').length, 0); r.kept = keep?.got?.length || 0; r.keptC = keep?.checks?.length || 0; r.fromP = (from || 0) / L.course.rows; r.score = M.score(r); r.stars = M.starsOf(r);
  if (auto) { if (r.clear && !ret) { M.meta.stat.auto = (M.meta.stat.auto || 0) + 1; save(); } box.className = 'res'; box.innerHTML = `<h2>${esc(m.title || 'オート')}</h2><p class="rnote">オートの走行は記録に残りません</p><div class="btns">${ret ? '' : btn('self', '自分でプレイ', 'play', 'pri')}${btn('retry', 'もう一度見る', 're')}${!ret && list().length > 1 ? btn('nextauto', '次の曲へ', 'next') : ''}${btn('quit', ret ? '制作に戻る' : 'コース選択へ')}</div>`; return show('result'); }
  const slow = mods.includes('slow'), key = diffKey(m.id, diff), before = newly(); let rr = null, S = null; if (!ret) { rr = slow ? { old: rec(key), now: rec(key) } : record(key, r); S = M.settle(r, { id: m.id, world: m.world, diff, mods, official: !!m.official, old: rr.old, now: rr.now, bpm: m.bpm, chall }); }
  const nb = rr?.newBest && pc > 0 && !r.clear, ttl = r.clear ? (r.stars === 3 ? '完全走破！' : 'コースクリア！') : r.kind === 'miss' ? 'ジェムを逃した' : '', lv = S?.after;
  box.className = 'res' + (r.clear ? ' cl' : ''); box.innerHTML = `${ttl ? `<h2>${ttl}</h2>` : ''}${nb ? '<div class="nb">自己ベスト更新</div>' : ''}<div class="big"><span>${pc}</span><small>%</small></div>${ret ? '' : `<div class="rst">${starRow(r.stars, 'sts lg')}</div><div class="rsc"><b class="rk r-${M.rankOf(r.score)}">${M.rankOf(r.score)}</b><span class="num" data-to="${r.score}">0</span>${rr.newScore && r.score ? '<em>ハイスコア</em>' : ''}</div>`}
  <div class="rs"><span class="gct"><i class="gemi"></i>${r.gems}/${r.total}</span><span class="ck">${Array.from({ length: r.ncheck }, (_, i) => `<i class="${i < r.checks ? 'f' : ''}"></i>`).join('')}</span>${r.combo ? `<span class="cmb">最大${r.combo}つながり</span>` : ''}</div>
  ${S ? `<div class="rw">${S.lines.map(([t, c, k]) => `<div><span>${t}</span>${k ? `${cur.ticket}<b>${k}</b>` : `${cur.coin}<b>+${c.toLocaleString()}</b>`}</div>`).join('')}${S.chall?.length ? S.chall.map(g => `<div class="hi"><span>今日の挑戦 達成</span>${loot(g)}</div>`).join('') : ''}${S.ups.map(u => `<div class="hi"><span>レベル${u.lv}になりました</span>${loot(u)}</div>`).join('')}<div class="xp"><b>Lv${lv.lv}</b><span class="pb"><i style="width:${(S.ups.length ? 0 : S.before.xp / lv.need) * 100}%" data-w="${lv.xp / lv.need * 100}"></i></span><small>+${S.xp}</small></div>${slow ? '<p class="rnote">「ゆっくり」の走行は記録に残りません</p>' : ''}</div>` : ''}
  <div class="btns ${canCont() ? 'two' : ''}">${canCont() ? btn('cont', `チェックポイントから再開<small>${Math.floor(r.checkRow / L.course.rows * 100)}%の地点</small>`, 'flag', 'pri') + btn('retry', '最初から', 're') : btn('retry', 'もう一度', 're', 'pri')}${btn('quit', ret ? '制作に戻る' : 'コース選択へ')}</div>`;
  show('result'); if (r.clear) { const W = innerWidth, H = innerHeight; for (let i = 0; i < 3 + r.stars; i++) setTimeout(() => app.mode === 'result' && pop(W * (0.2 + Math.random() * 0.6), H * (0.15 + Math.random() * 0.4), 16, 130), 180 + i * 190); } requestAnimationFrame(() => requestAnimationFrame(() => { const x = $('.xp i i, .xp .pb i', box); if (x) x.style.width = x.dataset.w + '%'; })); const n = $('.num', box); if (n) { const t0 = performance.now(), to = r.score, f = () => { const k = Math.min(1, (performance.now() - t0) / 700); n.textContent = Math.round(to * (1 - Math.pow(1 - k, 3))).toLocaleString(); if (k < 1 && n.isConnected) setTimeout(f, 16); }; f(); }
  if (S?.ups.length) audio.fanfare(2); const nw = newly().filter(i => !before.includes(i)); if (nw.length) { nw.forEach(i => M.meta.fresh.includes(i) || M.meta.fresh.push(i)); save(); toast(`「${nw.map(i => M.item(i).name).join('」「')}」を手に入れました`, 3600); }
}
// 条件を満たして手に入ったボールと軌跡
const newly = () => [...SKINS.filter(s => s.how !== 'cap' && s.need).map(s => s.id), ...TRAILS.filter(t => t.how === 'lv').map(t => 't:' + t.id)].filter(M.owned);
// 落ちたあと・一時停止中に、通過したチェックポイントから続けられるか
const contRes = () => app.mode === 'result' ? app.res : app.ses?.result?.(), canCont = () => { const r = contRes(), P = app.play; return !!r && r.checkRow != null && !r.clear && !P.auto && !P.mods.includes('perfect'); };
// 確認の小窓。最初の選択肢がおすすめ
function ask(title, text, opts) { const b = $('#ask .ask'); b.innerHTML = `<h2>${title}</h2><p class="note">${text}</p><div class="btns">${opts.map(([k, t, i, c]) => btn(k, t, i, c)).join('')}</div>`; scr.ask.classList.add('on'); app.asking = Object.fromEntries(opts.map(o => [o[0], o[4]])); app.asking.first = opts[0][0]; audio.ui(); $('.tile', b).focus({ preventScroll: true }); }
app.ask = ask; app.answer = k => answer(k); function answer(k) { const A = app.asking; if (!A) return; app.asking = null; scr.ask.classList.remove('on'); A[k] ? A[k]() : audio.ui('back'); }
function act(a) {
  if (a === 'retry' && canCont()) { const r = contRes(), pc = Math.floor(r.checkRow / app.play.L.course.rows * 100); return ask('最初からやり直しますか？', `いまなら、チェックポイント（${pc}%の地点）から続けられます。最初からにすると、その続きには戻れません。`, [['c', 'チェックポイントから再開', 'flag', 'pri', () => act('cont')], ['r', '最初からやり直す', 're', '', () => act('retry!')], ['b', 'もどる', '', '', null]]); }
  const P = app.play, again = o => play(P.L, { ret: P.ret, auto: P.auto, mods: P.mods, chall: P.chall, from: P.ret?.from ?? null, ...o });
  if (a === 'resume') {
    show('hud'); pad.classList.add('on'); if (app.held) { app.held = 0; return ready(); } app.mode = 'count'; const c = $('.count'), id = app.cid = (app.cid || 0) + 1; let n = 3; const tick = () => { if (app.mode !== 'count' || id !== app.cid) { if (app.mode !== 'count') c.innerHTML = ''; return; } if (n === 0) { c.innerHTML = ''; app.mode = 'play'; app.ses.resume(); return; } c.innerHTML = `<span>${n}</span>`; audio.ui('move'); n--; setTimeout(tick, 620); }; tick();
  } else if (a === 'retry' || a === 'retry!') { audio.ui('go'); again(); } else if (a === 'cont') { const r = contRes(); audio.ui('go'); again({ from: r.checkRow, keep: r.keep }); } else if (a === 'self') { audio.ui('go'); again({ auto: false }); }
  else if (a === 'nextauto') { audio.ui('go'); nextAuto(); } else if (a === 'quit') { audio.ui('back'); app.held = 0; app.ses?.quit(); if (P.ret) P.ret.back(); else toSelect(); }
}
async function nextAuto() { const L = sorted(), i = L.findIndex(c => c.id === app.cur?.id), m = L[(i + 1) % L.length]; app.mode = 'load'; show('hud'); await choose(m); if (app.loaded?.meta === m) play(app.loaded, { auto: true, mods: app.mods }); }
function pause() { if (app.race) return app.race.menu(); if (app.mode === 'ready') { app.held = 1; app.mode = 'paused'; pad.classList.remove('on'); $('#pause [data-a=cont]').hidden = true; show('pause'); return; } if (app.mode === 'count') { app.mode = 'paused'; $('.count').innerHTML = ''; show('pause'); pad.classList.remove('on'); return; } if (app.mode !== 'play' || app.ses.state !== 'play') return; app.ses.pause(); app.mode = 'paused'; pad.classList.remove('on'); show('pause'); $('#pause [data-a=cont]').hidden = !canCont(); $('#pause .pri').focus({ preventScroll: true }); }

// ---------- 設定・ボール ----------
function openSheet(html, cls = '') { const s = $('#sheet .sheet'); s.className = 'sheet ' + cls; s.innerHTML = html; scr.sheet.classList.add('on'); s.scrollTop = 0; app.sheet = true; const x = $('#sheet .close'); if (x) x.onclick = closeSheet; }
function closeSheet(quiet) { scr.sheet.classList.remove('on'); app.sheet = false; if (quiet !== true) audio.ui('back'); save(); renderSelect(); clearInterval(app.metro); }
const range = (k, min, max, st) => `<input type="range" id="s_${k}" data-k="${k}" min="${min}" max="${max}" step="${st}" value="${store.settings[k]}">`;
function openSettings() {
  const S = store.settings; openSheet(`<header><h2>設定</h2><button class="tile sq close" aria-label="閉じる">${ic('x')}</button></header>
  <div class="row"><label for="s_music">音楽の大きさ</label>${range('music', 0, 1, 0.01)}</div><div class="row"><label for="s_sfx">効果音の大きさ</label>${range('sfx', 0, 1, 0.01)}</div><div class="row"><label for="s_sens">操作の感度<small>スワイプしたときに動く量</small></label>${range('sens', 0.5, 2, 0.05)}</div>
  <div class="row"><label for="s_mouse">マウス操作</label><select id="s_mouse" data-k="mouse"><option value="follow">カーソルの位置に付いてくる</option><option value="drag">押しながら動かす</option></select></div>
  <div class="row"><label for="s_latency">音ズレの補正 <b id="lv">${S.latency}</b> ms<small>音より映像が早く見えるなら＋、遅く見えるなら−</small></label>${range('latency', -200, 300, 5)}</div><div class="row"><span>音ズレの確認<small>クリック音と玉の点灯がそろうように補正を動かしてください</small></span><button class="tile" id="metro"><i style="width:22px;height:22px;border-radius:50%;background:#0002" id="mdot"></i>鳴らす</button></div>
  <div class="row"><label for="s_quality">画質<small>「自動」は動作の重さに合わせて調整します</small></label><select id="s_quality" data-k="quality"><option value="auto">自動</option><option value="high">高</option><option value="mid">中</option><option value="low">低（軽い）</option></select></div>
  <div class="row"><label for="s_fx">演出の強さ<small>光のにじみ、拍ごとの点滅、画面の揺れ、舞う粒の量。「ひかえめ」が一番目にやさしく、動作も軽くなります</small></label><select id="s_fx" data-k="fx"><option value="calm">ひかえめ</option><option value="std">ふつう</option><option value="rich">派手</option></select></div>
  <div class="row"><label for="s_fps">動作の速さを表示<small>重い時に、画面の左下の数字を見れば原因を絞れます</small></label><input class="sw" type="checkbox" id="s_fps" data-k="fps" ${S.fps ? 'checked' : ''}></div>
  <div class="row"><label for="s_motion">画面の揺れ・傾き・道の曲がり</label><input class="sw" type="checkbox" id="s_motion" data-k="motion" ${S.motion ? 'checked' : ''}></div>${navigator.vibrate ? `<div class="row"><label for="s_vibrate">振動</label><input class="sw" type="checkbox" id="s_vibrate" data-k="vibrate" ${S.vibrate ? 'checked' : ''}></div>` : ''}`);
  $('#s_mouse').value = S.mouse; $('#s_quality').value = S.quality; $('#s_fx').value = S.fx; $$('.sheet [data-k]').forEach(i => i.oninput = () => { const k = i.dataset.k; S[k] = i.type === 'checkbox' ? i.checked : i.type === 'range' ? +i.value : i.value; if (k === 'latency') { $('#lv').textContent = S.latency; audio.latency = S.latency / 1000; } audio.setVol(S.music, S.sfx); engine.motion = S.motion ? 1 : 0.25; engine.fxk = FX[S.fx] || FX.calm; if (k === 'quality') { delete store.load; delete store.lite; const [q, l] = grade(S.quality); delete store.top; Object.assign(tn, { a: 0, n: 0, skip: 40, good: 0, up: false }); engine.setLoad(l); engine.setQuality(q); if (app.loaded) engine.setCourse(app.loaded.course); } save(); });
  let on = false; $('#metro').onclick = async () => { await audio.unlock(); on = !on; clearInterval(app.metro); if (!on) { app.loaded && preview(); return; } audio.stop(); const c = audio.c; let next = c.currentTime + 0.3; const q = []; app.metro = setInterval(() => { while (next < c.currentTime + 0.15) { const o = c.createOscillator(), g = c.createGain(); o.frequency.value = 1600; g.gain.setValueAtTime(0.4, next); g.gain.exponentialRampToValueAtTime(0.001, next + 0.05); o.connect(g); g.connect(audio.sg); o.start(next); o.stop(next + 0.06); q.push(next); next += 0.6; } const v = c.currentTime - (c.outputLatency || c.baseLatency || 0) - S.latency / 1000; while (q.length > 1 && q[1] < v) q.shift(); const d = $('#mdot'); if (d) d.style.background = v >= q[0] && v < q[0] + 0.1 ? 'var(--a)' : '#0002'; }, 8); };
}
app.closeSheet = closeSheet; home.init(app, { openSheet, refresh: renderTop });
// カプセルを回す画面へ行って戻ってくる
app.capsule = async r => { const { run } = await import('./capsule.js'); await fade(1, 160); app.ses?.quit(); await run(app, r); app.mode = 'select'; app.capFrame = null; show('select'); renderSelect(); if (app.loaded) { engine.snap = true; engine.setWorld(app.loaded.course.world); const d = engine.def.post, u = engine.post.u; Object.assign(u.sat, { value: d.sat }); u.con.value = d.con; u.vig.value = d.vig; preview(); } };

// ---------- 操作 ----------
let drag = null; const laneUnit = () => Math.min(innerWidth, 560) / 6.2;
const live = () => (app.mode === 'play' || app.mode === 'ready' || app.mode === 'count') && app.ses && !app.ses.auto, mfollow = e => e.pointerType === 'mouse' && store.settings.mouse === 'follow';
pad.addEventListener('pointerdown', e => { if (!live()) return; if (e.button > 0) return; drag = { id: e.pointerId, x: e.clientX, x0: e.clientX, y0: e.clientY, d: 0 }; try { pad.setPointerCapture(e.pointerId); } catch { } if (mfollow(e)) { follow(e); if (app.mode === 'ready') launch(); } });
const follow = e => { const v = new T.Vector3(1, 0, -app.ses.row * app.ses.c.tileLen), c = engine.cam, d = Math.hypot(4.35, 6.9), ppu = innerHeight / 2 / Math.tan(c.fov * Math.PI / 360) / d; void v; app.ses.setTarget((e.clientX - innerWidth / 2) / (ppu * 0.6) * Math.max(0.6, store.settings.sens)); };
pad.addEventListener('pointermove', e => { if (!live()) return; if (mfollow(e)) return follow(e); if (!drag || drag.id !== e.pointerId) return; app.ses.nudge((e.clientX - drag.x) / laneUnit() * store.settings.sens); drag.x = e.clientX; drag.d = Math.max(drag.d, Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0)); });
for (const k of ['pointerup', 'pointercancel']) pad.addEventListener(k, e => { if (drag?.id !== e.pointerId) return; const tap = drag.d < 12 && k === 'pointerup'; drag = null; if (tap && app.mode === 'ready' && !mfollow(e)) launch(); });
const KL = { ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r' };
addEventListener('keydown', e => {
  if ((app.mode === 'studio' && !app.sheet) || e.target.matches?.('input,select,textarea')) return; const k = e.code; if (app.asking) { if (k === 'Escape') answer('b'); else if (['Space', 'Enter'].includes(k) && !document.activeElement?.closest?.('#ask') && !e.repeat) { e.preventDefault(); answer(app.asking.first); } return; } if (app.sheet) { if (k === 'Escape') (app.onSheet || closeSheet)(); return; }
  if (['play', 'ready', 'count'].includes(app.mode)) { if (app.mode === 'ready' && ['Space', 'Enter', 'ArrowUp', 'KeyW'].includes(k)) { e.preventDefault(); if (!e.repeat) launch(); } else if (KL[k]) { app.ses.keys[KL[k]] = 1; e.preventDefault(); } else if (k === 'Escape' || k === 'KeyP') pause(); else if (k === 'KeyR' && !e.repeat && app.mode !== 'ready' && !app.race) act(canCont() ? 'cont' : 'retry'); }
  else if (app.mode === 'capsule') { if (['Space', 'Enter'].includes(k) && !e.repeat) { e.preventDefault(); ($('.csum').hidden ? scr.capsule : $('.cok')).click(); } else if (k === 'Escape') $('.cskip').click(); }
  else if (app.mode === 'result') { if (['Space', 'Enter', 'KeyR'].includes(k) && !e.repeat) { if (document.activeElement?.closest?.('#result') && k !== 'KeyR') return; e.preventDefault(); act(canCont() ? 'cont' : 'retry'); } else if (k === 'Escape') act('quit'); }
  else if (app.mode === 'paused') { if (k === 'Escape' || k === 'KeyP') act('resume'); else if (k === 'KeyR') act(canCont() ? 'cont' : 'retry'); }
  else if (app.mode === 'title') { if (['Space', 'Enter'].includes(k)) { e.preventDefault(); begin(); } }
  else if (app.mode === 'select') { if (k === 'ArrowUp') { e.preventDefault(); step(-1); } else if (k === 'ArrowDown') { e.preventDefault(); step(1); } else if (k === 'ArrowLeft') stepDiff(-1); else if (k === 'ArrowRight') stepDiff(1); else if (k === 'Enter' && !document.activeElement?.closest?.('button:not(.song),select')) $('[data-a=play]')?.click(); }
});
addEventListener('keyup', e => { if (KL[e.code] && app.ses) app.ses.keys[KL[e.code]] = 0; });
addEventListener('blur', () => { if (app.ses) app.ses.keys = { l: 0, r: 0 }; }); document.addEventListener('visibilitychange', () => { if (document.hidden) { if (!app.race) pause(); if (app.mode === 'select' || app.mode === 'title') audio.stop(0.1); app.onHide?.(); } else if (app.mode === 'select' && app.loaded && !app.sheet) preview(); });
$('#bpause').onclick = pause; scr.pause.onclick = scr.result.onclick = e => { const b = e.target.closest('[data-a]'); if (b) act(b.dataset.a); }; scr.ask.onclick = e => { const b = e.target.closest('[data-a]'); if (b) answer(b.dataset.a); else if (e.target === scr.ask) answer('b'); };
async function begin() { if (app.mode !== 'title') return; app.mode = 'select'; await audio.unlock(); audio.ui('go'); show('select'); renderSelect(); if (app.loaded) preview(); const rm = new URLSearchParams(location.search).get('room'); if (rm) online(rm); else setTimeout(() => app.mode === 'select' && !app.sheet && home.login(), 700); }
scr.title.onclick = begin; $('#sort').onchange = e => { store.sort = e.target.value; save(); audio.ui(); renderSelect(); e.target.blur(); }; $('#brand').onclick = () => { spin(); }; $('#bnet').onclick = () => online(); $('#bset').onclick = () => { audio.ui(); openSettings(); }; $('#bme').onclick = () => { audio.ui(); home.records(); }; $('.dock').onclick = e => { const b = e.target.closest('[data-h]'); if (!b) return; audio.ui(); ({ chall: home.challenge, mission: home.mission, capsule: () => home.capsule(), collection: () => home.collection(), records: () => home.records(M.pending().ach ? 'ach' : M.pending().star ? 'star' : 'me') })[b.dataset.h](); };
$('.seg').onclick = e => { const b = e.target.closest('[data-tab]'); if (b && b.dataset.tab !== app.tab) { audio.ui(); setTab(b.dataset.tab); } }; $('.songs').onclick = e => { if (e.target.closest('[data-none]')) return fil.clear(); const b = e.target.closest('.song'); if (b && b.dataset.id !== app.cur?.id) { audio.ui('move'); clearTimeout(app.stT); choose(list().find(c => c.id === b.dataset.id)); } };
scr.sheet.onclick = e => { if (e.target === scr.sheet && !app.onSheet) closeSheet(); };
const online = async code => { audio.ui(); try { (await import('./online.js')).open(app, { openSheet }, code); } catch (e) { console.error(e); toast('オンラインの画面を開けませんでした'); } };
app.composer = async () => { audio.ui(); try { (await import('./compose.js')).open(app, { openSheet, studio, reload: async id => { await loadCustom(); app.tab = 'custom'; choose(lib.custom.find(c => c.id === id) || null); } }); } catch (e) { console.error(e); toast('作曲画面を開けませんでした'); } };
const studio = async (id, given) => { audio.ui('go'); app.tk = (app.tk || 0) + 1; app.quiet = true; $('.loading').classList.remove('on'); app.ses?.quit(); app.ses = null; audio.stop(0.25); /* 読み込み途中の試聴も止める。画面を移ってから鳴り出さないように */ try { const m = await import('../studio/studio.js'); await fade(1, 160); app.ses = null; app.mode = 'studio'; await m.open(app, id, given); } catch (e) { console.error(e); toast('制作画面を開けませんでした'); toSelect(); } }; $('#bstudio').onclick = () => studio(null);
const pickKoro = () => { const i = el('<input type="file" accept=".koro">'); i.onchange = async () => { if (!i.files[0]) return; try { const p = await importKoro(i.files[0]); await loadCustom(); app.tab = 'custom'; choose(lib.custom.find(c => c.id === p.id)); toast('コースを読み込みました'); } catch (e) { toast(e.message); } }; i.click(); };
$('.info').onclick = async e => { const d = e.target.closest('[data-d]'); if (d) { if (d.getAttribute('aria-checked') !== 'true') setDiff(d.dataset.d); return; } const b = e.target.closest('[data-a]'); if (!b) return; const a = b.dataset.a; if (a === 'play' || a === 'auto') { if (!app.loaded) return toast('読み込み中です'); audio.ui('go'); play(app.loaded, { auto: a === 'auto', mods: [...app.mods] }); } else if (a === 'rule') { audio.ui(); home.rules(app.mods, renderSelect); } else if (a === 'new') studio(null); else if (a === 'edit') studio(app.cur.id); else if (a === 'imp') pickKoro(); else if (a === 'del') { if (b.dataset.sure) { await projects.del(app.cur.id); await loadCustom(); toast('コースを削除しました'); choose(lib.custom[0] || null); } else { b.dataset.sure = 1; b.classList.add('warn'); b.classList.remove('sq'); b.innerHTML = '本当に削除する'; setTimeout(() => b.isConnected && renderSelect(), 3500); } } };

// ---------- 毎フレーム ----------
const fit = () => { if (app.mode === 'studio' && app.fit) app.fit(); else { canvas.style.cssText = ''; engine.resize(innerWidth, innerHeight); } }; app.refit = fit; addEventListener('resize', fit); fit();
// 自動画質: 毎秒55コマを下回ったら描く細かさを下げる。プレイ中でも効き、たどり着いた段は次に開いた時も使う(1週間で忘れる)。
// 一番軽い段でもまだ重ければ、曲を選ぶ画面に戻った時に影なしの作りへ替える。元の重い段へ戻すことはしない。
// 余裕がある時は、曲を選ぶ画面でだけ1段ずつ上げてみて、重くなったら戻してそこで止める
const tn = { a: 0, n: 0, skip: 20, good: 0, up: false }, keepLoad = () => { store.load = engine.load; store.loadAt = Date.now(); save(); };
// 省電力の設定などで、端末そのものが毎秒30コマに抑えている時は、下げても速くならないので30コマを目標にする
const pace = { v: [], goal: 1 / 60 };
function tune(raw) {
  if (raw > 0.25 || document.hidden) { tn.a = tn.n = 0; tn.skip = 20; return; } if (tn.skip > 0) { tn.skip--; return; } tn.a += raw; if (++tn.n < 40) return; const avg = tn.a / tn.n; tn.a = tn.n = 0; const calm = app.mode === 'select' && !app.race;
  if (avg < pace.goal * 1.09) {
    if (tn.up) { tn.up = false; keepLoad(); }
    if (calm && !store.top && engine.load > 1 && ++tn.good >= 6) { tn.good = 0; tn.up = true; tn.skip = 12; engine.setLoad(engine.load - 1); } return;
  }
  tn.good = 0; if (tn.up) { tn.up = false; store.top = 1; engine.setLoad(engine.load + 1); tn.skip = 12; keepLoad(); return; }
  if (engine.load < LOAD.length - 1) { store.top = 1; engine.setLoad(engine.load + (avg > pace.goal * 1.7 ? 2 : 1)); tn.skip = 12; keepLoad(); return; }
  if (!store.lite) { store.lite = 1; keepLoad(); } if (calm && engine.quality > 0) { engine.setQuality(0); tn.skip = 40; }
}
// 動作の表示(設定で出す)。実機で何が重いかを見分けるためのもの
const mt = { t: 0, n: 0, js: 0, worst: 0, el: null };
function meter(raw, js) {
  if (!store.settings.fps) { if (mt.el) { mt.el.remove(); mt.el = null; } return; } if (!mt.el) { mt.el = document.createElement('div'); mt.el.id = 'fps'; document.body.append(mt.el); }
  mt.t += raw; mt.n++; mt.js += js; mt.worst = Math.max(mt.worst, raw); if (mt.t < 0.5) return;
  mt.el.textContent = `毎秒${Math.round(mt.n / mt.t)}コマ  最長${Math.round(mt.worst * 1000)}ms  準備${(mt.js / mt.n).toFixed(1)}ms  画質${engine.quality}-${engine.load}  ${canvas.width}×${canvas.height}  上限${Math.round(1 / pace.goal)}  ${VER}`; mt.t = mt.n = mt.js = mt.worst = 0;
}
let lt = performance.now();
function loop(now) {
  requestAnimationFrame(loop); const b0 = performance.now(), b1 = lt; tick(now); if (lt !== b1) meter((lt - b1) / 1000, performance.now() - b0);
}
function tick(now) {
  if (engine.load > 0 && now - lt < 9.5) return; /* 120Hzの画面では1コマおきに描く。「高」なら毎コマ */ const raw = (now - lt) / 1000, dt = Math.min(0.05, raw); lt = now; const s = app.ses;
  if (app.capFrame) { app.capFrame(dt); return; }
  if (s && app.mode !== 'studio') { if (app.mode === 'paused' || app.mode === 'count') { if (app.mode === 'count' && !s.auto) s.move(dt); engine.frame(0, s.view()); return; } s.update(dt); app.race?.frame(dt); if (s.menu) { app.pvT += dt; if ((s.state !== 'play' || app.pvT > 32) && !app.loopF) { app.loopF = 1; audio.stop(0.6); fade(1, 450).then(() => { app.loopF = 0; if (app.ses === s && app.loaded) preview(); fade(0, 450); }); } } engine.frame(dt, s.view());
    if (app.mode === 'play') { const p = s.progress(); $('#hud .hbar>i').style.transform = `scaleX(${p})`; const t = Math.floor(p * 100) + '%', n = $('#hud .p b'); if (n.textContent !== t) n.textContent = t; }
    if (store.settings.quality === 'auto') tune(raw); }
  else if (app.mode === 'studio') app.studioFrame?.(dt);
}
// 描き始める前に、端末が元々どの間隔で画面を更新するかを測っておく
{ let p = 0, on = false; const go = () => { if (on) return; on = true; lt = performance.now(); requestAnimationFrame(loop); }; const f = t => { if (on) return; if (p) pace.v.push(t - p); p = t; if (pace.v.length < 20) return requestAnimationFrame(f); const v = pace.v.sort((a, b) => a - b); if (v[4] > 30 && v[15] < 36) pace.goal = 1 / 30; go(); }; requestAnimationFrame(f); setTimeout(go, 1000); /* 測り切れなくても1秒で描き始める */ }

// ---------- 起動 ----------
(async () => {
  engine.post.u.fade.value = 1; await Promise.all([loadOfficial(() => app.mode === 'select' && renderSelect()), loadCustom()]); app.cur = lib.official.find(m => Q2.pass(m, locked)) || lib.official[0] || lib.custom[0] || null; if (app.cur?.custom) app.tab = 'custom'; app.mode = 'title'; show('title'); if (app.cur) await choose(app.cur, { quick: true });
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => { });
})();
