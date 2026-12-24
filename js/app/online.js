// みんなで走る: 部屋を作る/入る → 投票でコースを決める → 同時に出発 → 最後の1人が着くまで順位を競う → 部屋に戻る
import { $, $$, el, esc, ic, toast } from './dom.js'; import { store, save } from './store.js'; import { lib, fetchCourse } from './library.js'; import { meta } from './meta.js'; import { thumb } from './thumb.js';
import { DIFFS, chartFor } from '../core/difficulty.js'; import { packGrid, inflate } from '../core/format.js'; import { Session } from '../game/session.js'; import { SKINS } from '../game/skins.js'; import { Ghosts, TINT } from '../game/ghosts.js';
import { Room, MAX, VER, order, ranks, GRACE, cleanName } from '../net/room.js'; import { host, join, newCode, fixCode } from '../net/link.js';
let A, ui, R = null; const HOST = 'host', now = () => performance.now(), NO = { ver: 'ゲームの版が違います。全員がページを読み込み直してください', full: `この部屋は満員です（${MAX}人まで）`, quiet: '通信がとぎれたため、部屋から出ました' };
const skinOf = id => SKINS.some(s => s.id === id) ? id : SKINS[0].id, courseOf = id => lib.official.find(m => m.id === id), dn = d => DIFFS.find(q => q.id === d) || DIFFS[1], lvOf = (m, d) => m.lv?.[DIFFS.findIndex(q => q.id === d)] ?? m.level, sec = t => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;
const send = m => { if (!R) return; if (R.room) { const r = R.room; queueMicrotask(() => r.recv(HOST, m)); } else R.link?.send(m); };

// ---------- 部屋を作る・入る ----------
export function open(app, u, code = '') { A = app; ui = u; if (R?.me) return lobby(); entry(fixCode(code)); }
function entry(code = '', msg = '') {
  ui.openSheet(`<header><h2>みんなで走る</h2><button class="tile sq close" aria-label="閉じる">${ic('x')}</button></header><p class="note">${MAX}人まで同じ部屋に集まり、同じコースを同時に走ります。落ちてもチェックポイントから走り直し、最後の1人がゴールするまで順位を競います。</p>
  <label class="ttl">なまえ<input class="txt" id="nname" maxlength="12" value="${esc(store.netName || meta.name || '')}" placeholder="12文字まで" autocomplete="off"></label>
  <div class="ent"><div><h3>部屋を作る</h3><p class="note">番号を友だちに伝えて集まります。</p><button class="tile pri" data-n="make">${ic('plus')}部屋を作る</button></div><div><h3>部屋に入る</h3><input class="txt codein" id="ncode" maxlength="8" value="${esc(code)}" placeholder="6文字の番号" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-label="部屋の番号"><button class="tile ${code ? 'pri' : ''}" data-n="join">${ic('next')}入る</button></div></div>
  <p class="note prg" role="status">${esc(msg)}</p><p class="note small">相手を探すために PeerJS の公開サーバーを使い、つながった後は端末どうしで直接通信します。そのため、同じ部屋の人とサーバーにはあなたのIPアドレスが伝わります。知っている人とだけ番号を共有してください。</p>`, 'net');
  A.onSheet = null; const say = t => { const p = $('.net .prg'); if (p) p.textContent = t; }, lock = v => $$('.net [data-n]').forEach(b => b.disabled = v), name = () => { const n = cleanName($('#nname').value); store.netName = $('#nname').value.trim() ? n : ''; save(); return n; };
  const go = async f => { lock(true); await A.audio.unlock(); A.audio.ui('go'); try { await f(); } catch (e) { console.warn(e); drop(); say(e.message || 'つながりませんでした'); lock(false); } };
  $('.net [data-n=make]').onclick = () => go(async () => { say('部屋を用意しています…'); await make(name()); }); const enter = () => go(async () => { const c = fixCode($('#ncode').value); if (c.length !== 6) throw new Error('部屋の番号は6文字です'); say('部屋を探しています…'); await into(c, name()); }); $('.net [data-n=join]').onclick = enter; $('#ncode').onkeydown = e => { if (e.key === 'Enter') enter(); };
}
const hello = name => ({ t: 'hello', v: VER, name, skin: store.skin });
async function make(name) {
  let code, link, room; const on = { msg: (id, m) => room?.recv(id, m), leave: id => room?.leave(id) }; for (let i = 0; ; i++) { code = newCode(); try { link = await host(code, on); break; } catch (e) { if (e.type !== 'unavailable-id' || i > 3) throw e; } }
  R = { code, link, off: 0 }; room = R.room = new Room({ send: (id, m) => id === HOST ? queueMicrotask(() => R?.room === room && got(m)) : link.send(id, m), ids: lib.official.map(m => m.id) }); room.drop = id => link.drop(id); room.join(HOST, hello(name), true); R.timer = setInterval(() => room.tick(), 80);
}
async function into(code, name) {
  const me = R = { code, off: 0, best: 1e9 }; me.link = await join(code, { msg: m => R === me && got(m), close: () => R === me && bye('部屋が閉じられました') }); send(hello(name));
  await new Promise((ok, ng) => { me.ok = ok; me.ng = ng; setTimeout(() => ng(new Error('部屋から返事がありませんでした')), 8000); }); const ping = () => send({ t: 'ping', a: now() }); ping(); let k = 0; const f = setInterval(() => { ping(); if (++k > 5) clearInterval(f); }, 250); me.fast = f; me.timer = setInterval(ping, 2500);
}
function drop() { if (!R) return; clearInterval(R.timer); clearInterval(R.fast); try { R.link?.close(); } catch { } R = null; }
function bye(msg) { const inRace = !!A.race; endRace(); drop(); A.onSheet = null; if (inRace) A.toSelect(); else if (A.sheet) A.closeSheet(true); if (msg) toast(msg, 4200); }
const leave = () => A.ask('部屋から出ますか？', R?.room ? 'あなたは部屋を作った人なので、出ると部屋が閉じ、全員が解散になります。' : 'レースの途中なら棄権になります。', [['b', 'もどる', '', 'pri', null], ['q', '部屋から出る', 'x', '', () => { A.audio.ui('back'); bye(); }]]);
addEventListener('pagehide', () => drop());

// ---------- 届いた知らせ ----------
function got(m) {
  if (!m || typeof m !== 'object' || !R) return;
  if (m.t === 'hi') { R.me = String(m.you); R.ok?.(); lobby(); } else if (m.t === 'no') { const w = NO[m.why] || '部屋に入れませんでした'; if (!R.me && R.ng) R.ng(new Error(w)); else bye(w); }
  else if (m.t === 'pong') { const t = now(), rtt = t - m.a; if (rtt >= 0 && rtt <= R.best * 1.3) { R.best = Math.min(R.best, rtt); R.off = +m.h - (m.a + t) / 2 || 0; } else R.best *= 1.05; }
  else if (m.t === 'room' && Array.isArray(m.P)) { R.st = { ...m, P: m.P.slice(0, MAX).map((p, i) => ({ id: String(p.id), name: cleanName(p.name), skin: skinOf(p.skin), vote: p.vote && courseOf(p.vote.id) ? { id: p.vote.id, d: dn(p.vote.d).id } : null, wins: +p.wins || 0, host: !!p.host, st: p.st, col: TINT[i % TINT.length] })) }; if (R.view === 'lobby' && A.sheet) paint(); waiting(); }
  else if (m.t === 'load') load(m); else if (m.t === 'go') depart(m); else if (m.t === 'pos' && Array.isArray(m.a)) positions(m); else if (m.t === 'end' && Array.isArray(m.res)) { const X = A.race, w = X?.fin > 0 ? 2300 - (now() - X.at - X.fin * 1000) : 0; if (w > 0) setTimeout(() => R && A.race === X && results(m), w); else results(m); } else if (m.t === 'cancel' && A.race) { endRace(); home('コースを読み込めなかったため、レースを取りやめました'); }
}
function home(msg) { R.view = 'lobby'; A.tab = 'official'; A.toSelect(); lobby(); if (msg) toast(msg, 3600); }

// ---------- 部屋 ----------
function lobby() {
  R.view = 'lobby'; R.d ||= store.level || 'n'; ui.openSheet(`<header><h2>部屋 <b class="code">${esc(R.code)}</b></h2><button class="tile" data-l="copy">${ic('copy')}招待リンク</button><button class="tile sq close" aria-label="部屋から出る">${ic('x')}</button></header>
  <div class="lob"><div><h3>あつまった人<small class="cnt"></small></h3><div class="mem"></div></div><div><h3>走りたいコース<small>票の多いコースに決まります。同じ数ならくじ引き</small></h3><div class="ld" role="radiogroup" aria-label="難易度">${DIFFS.map(d => `<button role="radio" class="d-${d.id}" data-ld="${d.id}"><i></i>${d.name}</button>`).join('')}</div><div class="lsongs"></div></div></div><div class="btns lgo"></div>`, 'wide lobby'); A.onSheet = leave; $('#sheet .close').onclick = leave; const s = $('#sheet .sheet'); R.sig = {};
  s.onclick = e => {
    if (R?.view !== 'lobby') return; const b = e.target.closest('button'); if (!b) return; if (b.dataset.l === 'copy') { const u = new URL(location.href); u.hash = ''; u.searchParams.set('room', R.code); navigator.clipboard?.writeText(u.href).then(() => toast('招待リンクをコピーしました'), () => toast(`番号「${R.code}」を伝えてください`)); return; }
    if (b.dataset.ld) { R.d = b.dataset.ld; A.audio.ui('move'); if (R.pick) send({ t: 'vote', id: R.pick, d: R.d }); paint(); } if (b.dataset.lc) { R.pick = R.pick === b.dataset.lc ? null : b.dataset.lc; A.audio.ui('move'); send({ t: 'vote', id: R.pick, d: R.d }); paint(); const m = courseOf(R.pick); if (m && m !== A.cur) A.choose(m); } if (b.dataset.l === 'go') start(b); if (b.dataset.l === 'stop') R.room?.stop();
  }; paint();
}
function put(q, h) { if (R.sig[q] !== h) { R.sig[q] = h; const e = $('.lobby ' + q); if (e) { const t = e.scrollTop; e.innerHTML = h; e.scrollTop = t; } } }
function paint() {
  const st = R?.st; if (!st || !$('.lobby')) return; const racing = st.phase !== 'lobby', E = A.engine; $('.lobby .cnt').textContent = `${st.P.length}/${MAX}人`;
  put('.mem', st.P.map(p => { const v = p.vote && courseOf(p.vote.id); return `<div class="${p.id === R.me ? 'me1' : ''}"><img src="${thumb(E, p.skin)}" alt=""><span><b>${esc(p.name)}</b><small>${p.host ? '部屋主　' : ''}${p.st === 'run' || p.st === 'load' ? 'レース中' : v ? `${esc(v.title)}・${dn(p.vote.d).name}` : '考え中…'}</small></span>${p.wins ? `<em>${ic('medal')}${p.wins}</em>` : ''}</div>`; }).join(''));
  $$('.lobby [data-ld]').forEach(b => b.setAttribute('aria-checked', b.dataset.ld === R.d)); put('.lsongs', lib.official.map(m => { const n = st.P.filter(p => p.vote?.id === m.id); return `<button data-lc="${esc(m.id)}" aria-pressed="${R.pick === m.id}"><i class="orb w-${esc(m.world)}"></i><b>${esc(m.title)}</b><span class="who">${n.map(p => `<i style="background:${p.col}" title="${esc(p.name)}"></i>`).join('')}</span><small>Lv${lvOf(m, R.d)}</small></button>`; }).join(''));
  const V = st.P.filter(p => p.vote).length, can = V > 0 && st.P.length > 1; put('.lgo', racing ? `<p class="note">レースが終わるまで、少しお待ちください。</p>${R.room ? '<button class="tile" data-l="stop">レースを締め切る</button>' : ''}` : R.room ? `<button class="tile pri" data-l="go" ${can ? '' : 'disabled'}>${ic('flag')}レースを始める</button><p class="note">${st.P.length < 2 ? '番号か招待リンクを伝えて、2人以上そろうと始められます' : V ? `${st.P.length}人中${V}人が選びました` : 'まず、走りたいコースを選んでください'}</p>` : `<p class="note">${R.pick ? '部屋主がレースを始めるのを待っています…' : '走りたいコースを選んでください'}</p>`);
}
async function start(b) {
  const c = R.room.pick(); if (!c) return; b.disabled = true; A.audio.ui('go'); const me = R; try { const m = courseOf(c.id), { course } = await fetchCourse(m), g = chartFor(course, c.d); if (R !== me) return; R.room.start(c, { floor: packGrid(g.floor), obj: packGrid(g.obj), events: g.events, tileLen: g.tileLen, level: g.level }); } catch (e) { console.error(e); toast('コースを読み込めませんでした'); b.disabled = false; }
}

// ---------- レース ----------
// 届いた譜面は、形を確かめてから手元のコースに重ねる(曲と世界は手元のものを使う)
function dress(base, q, d) { const f = inflate({ music: base.music, floor: String(q.floor).slice(0, 2e5), obj: String(q.obj).slice(0, 2e5), env: {}, events: (Array.isArray(q.events) ? q.events : []).slice(0, 5000).filter(e => Array.isArray(e) && Number.isFinite(e[0]) && Number.isFinite(e[2])).map(e => [e[0], String(e[1]), Math.max(-1, Math.min(1, e[2]))]) }); if (f.rows !== base.rows) throw new Error('コースの版が違います。ページを読み込み直してください'); const { route, routeY, issues, ...r } = base; return { ...r, floor: f.floor, obj: f.obj, events: f.events, tileLen: Math.max(0.3, Math.min(8, +q.tileLen || base.tileLen)), level: q.level | 0, diff: d }; }
const box = h => { const b = $('#hud .ready'); b.hidden = !h; if (h) b.innerHTML = h; };
async function load(m) {
  endRace(); const M = courseOf(m.course?.id), d = dn(m.course?.d).id, X = A.race = { n: m.n, falls: 0, best: 0, seg: 0, segAt: -1, menu, frame }; R.view = 'race'; A.onSheet = null; A.closeSheet(true); A.mode = 'load'; A.ses?.quit(); A.ses = null; A.show('hud'); $('#hud .race')?.remove(); box(`<strong>${esc(M?.title || '')}</strong><span class="wt">読み込んでいます…</span>`); const live = () => A.race === X;
  try {
    if (!M) throw new Error('このコースが手元にありません'); await A.fade(1, 160); const { course, audio } = await fetchCourse(M, p => { const w = $('#hud .wt'); if (live() && w) w.textContent = `読み込んでいます… ${Math.round(p * 100)}%`; }); if (!live()) return; const c = dress(course, m.chart || {}, d); X.buf = await A.audio.decode(audio); if (!live()) return; A.theme(M.world); X.c = c; X.meta = M; A.cur = M; A.loaded = null; A.engine.setCourse(c);
    const s = X.s = A.ses = new Session({ engine: A.engine, audio: A.audio, course: c, buffer: X.buf, settings: store.settings, opt: {}, on: { gem: A.hudGem, check: A.hudCheck, trick: A.hudTrick, dead: r => live() && again(r), clear: () => live() && goal(), guard: () => { } } }); s.prepare(); A.hudFor(c, s, false); X.g = new Ghosts(A.engine); for (const p of R.st?.P || []) if (p.id !== R.me) X.g.add(p.id, p.name, p.skin, p.col); $('#hud').append(el('<ol class="race" aria-label="順位"></ol>')); X.ready = true; A.mode = 'ready'; $('#pad').classList.add('on'); $('#pad').classList.toggle('mouse', store.settings.mouse === 'follow'); A.fade(0, 240); send({ t: 'loaded', n: m.n }); waiting();
  } catch (e) { console.error(e); if (!live()) return; send({ t: 'fail', n: m.n }); endRace(); home(e.message || '読み込みに失敗しました'); }
}
function waiting() { const X = A.race; if (!X?.ready || X.at) return; const L = (R.st?.P || []).filter(p => p.st === 'load').length; box(`<p class="rt"><b>${esc(X.meta.title)}</b><span class="df d-${X.c.diff}">${dn(X.c.diff).name}</span></p><strong>みんなを待っています</strong><span>${L}人が参加します。いまのうちにボールの位置を合わせましょう</span>`); }
function depart(m) {
  const X = A.race; if (!X || X.n !== m.n) return; if (!X.ready) { endRace(); return home('読み込みが間に合いませんでした。次のレースから参加できます'); } X.at = m.at - R.off; box(''); const cn = $('.count'); let last = 0;
  X.ct = setInterval(() => { const k = Math.ceil((X.at - now()) / 1000); if (k > 0 && k <= 3 && k !== last) { last = k; cn.innerHTML = `<span>${k}</span>`; A.audio.ui('move'); } if (k <= 0) { clearInterval(X.ct); cn.innerHTML = ''; } }, 40); X.gt = setTimeout(() => { if (A.race !== X) return; A.mode = 'play'; A.audio.ui('go'); X.s.go(); }, Math.max(0, X.at - now()));
  X.tm = setInterval(() => { const s = X.s; X.best = Math.max(X.best, s.maxCombo || 0); if (!X.fin) send({ t: 'pos', n: X.n, p: s.row, x: s.x, y: s.y, s: s.state === 'play' ? 1 : s.state === 'dead' ? 2 : 0, c: score(X), f: X.falls }); }, 80);
}
const score = X => X.s.got.size * 100 + X.best * 20;
// 落ちたら、すぐにチェックポイントから。同じ区間で3回目からは身代わりが付き、いつかは必ず抜けられる
function again(r) { const X = A.race, s = X.s, at = r.checkRow ?? -1; X.falls++; X.seg = at === X.segAt ? X.seg + 1 : 1; X.segAt = at; s.prepare(r.checkRow, r.keep); s.guard = Math.min(4, Math.max(0, X.seg - 2)); A.engine.post.u.fade.value = 0.9; A.fade(0, 220); s.go(); if (s.guard === 1) toast('身代わりが付きました', 1200); }
function goal() { const X = A.race; X.fin = (now() - X.at) / 1000; X.best = Math.max(X.best, X.s.maxCombo); send({ t: 'fin', n: X.n, time: X.fin, c: score(X), f: X.falls, g: X.s.got.size }); setTimeout(() => A.race === X && watch(X), 2400); }
function menu() { if (A.asking) return; const o = [['b', 'つづける', 'play', 'pri', null]], X = A.race; if (X?.at && !X.fin) o.push(['r', 'このレースを棄権する', 'flag', '', () => { send({ t: 'retire', n: X.n }); X.fin = -1; A.audio.stop(0.3); X.s.state = 'idle'; watch(X); }]); if (R.room) o.push(['s', 'レースを締め切る', 'stop', '', () => R.room.stop()]); o.push(['q', '部屋から出る', 'x', '', () => leave()]); A.ask('レース中', 'この間もレースは進んでいます。', o); }

// 走り終えた人は、まだ走っている中で先頭の人を追いかけて見る
function watch(X) {
  if (A.race !== X || !X.g) return; $('#pad').classList.remove('on'); const c = X.c, V = { auto: true, menu: false, state: 'play', row: X.s.row, x: 0, y: 0, keys: {}, id: null, on: true, quit() { A.audio.stop(0.2); }, move() { }, progress: () => Math.max(0, Math.min(1, V.row / c.rows)), view: () => ({ pos: V.row, x: V.x, y: V.y, on: V.y <= 0.01, vis: V.st !== 2, shield: 0, guard: 0 }), update() {
    const run = [...X.g.m].filter(([id, o]) => o.at && o.s < 3 && !X.out?.has(id)).sort((a, b) => b[1].row - a[1].row), cur = run.find(q => q[0] === V.id) || run[0]; if (!cur) { if (V.id) { V.id = null; A.audio.stop(0.5); box('<strong>結果を集計しています</strong>'); } return; } const [id, o] = cur, P = R.st?.P.find(p => p.id === id);
    if (V.id !== id) { V.id = id; A.engine.ball.setSkin(P?.skin || 'koro'); A.engine.snap = true; A.engine.camMode = 'play'; box(`<p class="rt"><b>${X.fin > 0 ? 'ゴール！' : '棄権しました'}</b></p><span>${esc(P?.name || '')} さんを応援しています。全員がゴールすると結果が出ます</span>`); $('#hud .ready').classList.add('low'); }
    V.row = o.r ?? o.row; V.x = o.vx; V.y = o.vy; V.st = o.s; const t = c.timing.rowToTime(V.row); if (o.s === 1) { if (!A.audio.playing || Math.abs(A.audio.time() - t) > 0.35) A.audio.play(X.buf, t, { gain: c.music.gain ?? 1, shift: c.music.audioShift || 0, fadeIn: 0.2 }); } else if (A.audio.playing) A.audio.stop(0.3);
  } }; X.view = V; A.ses = V; A.engine.dark = 0;
}
function frame(dt) { const X = A.race; if (!X?.g || !A.ses) return; X.g.update(dt, X.c.timing.rowsPerSec(), X.c.tileLen, A.ses.row, A.ses === X.view ? 1 : 0); if (X.view?.id) { const o = X.g.m.get(X.view.id); if (o) o.b.group.visible = false; } }
function positions(m) {
  const X = A.race; if (!X?.g || X.n !== m.n) return; const P = new Map((R.st?.P || []).map(p => [p.id, p])), rows = X.c.rows, here = new Set(); X.fins ||= new Map(); const L = [];
  for (const q of m.a.slice(0, MAX)) { const [id, p, x, y, s, sc, f] = q, w = P.get(id); if (!w || ![p, x, y].every(Number.isFinite)) continue; here.add(id); if (id !== R.me) X.g.set(id, p, x, y, s); if (s === 3 && !X.fins.has(id)) X.fins.set(id, id === R.me ? X.fin : (now() - X.at) / 1000); L.push({ id, name: w.name, col: w.col, fin: s === 3, time: X.fins.get(id), p, score: sc, falls: f }); }
  X.out = new Set([...X.g.m.keys()].filter(id => !here.has(id))); for (const id of X.out) { const o = X.g.m.get(id); if (o) o.at = 0; }
  const O = order(L), K = ranks(O), h = O.map((p, i) => `<li class="${p.id === R.me ? 'me1' : ''}"><b>${K[i]}</b><i style="background:${p.col}"></i><span>${esc(p.name)}</span><small>${p.fin ? 'ゴール' : Math.max(0, Math.min(99, Math.floor(p.p / rows * 100))) + '%'}</small></li>`).join(''), e = $('#hud .race'); if (e && X.h !== h) { X.h = h; e.innerHTML = h; }
  const hb = $('#hud .hbar'); for (const p of L) { if (p.id === R.me) continue; let k = $(`u[data-i="${CSS.escape(p.id)}"]`, hb); if (!k) { k = document.createElement('u'); k.dataset.i = p.id; k.style.background = p.col; hb.append(k); } k.style.left = Math.max(0, Math.min(100, p.p / rows * 100)) + '%'; } $$('u', hb).forEach(k => { if (!here.has(k.dataset.i)) k.remove(); });
}
function endRace() { const X = A.race; if (!X) return; clearInterval(X.tm); clearInterval(X.ct); clearTimeout(X.gt); X.g?.dispose(); if (A.asking) A.answer('b'); A.race = null; A.ses?.quit?.(); A.ses = null; $('#hud .race')?.remove(); $$('#hud .hbar u').forEach(e => e.remove()); $('.count').innerHTML = ''; box(''); $('#hud .ready').classList.remove('low'); $('#pad').classList.remove('on'); A.engine.ball.setSkin(store.skin); A.mode = 'select'; }
function results(m) {
  const X = A.race; if (!X || X.n !== m.n) return; const T = X.meta, d = X.c.diff, rows = X.c.rows, cols = Object.fromEntries((R.st?.P || []).map(p => [p.id, p.col])); endRace(); R.view = 'result'; A.tab = 'official'; A.toSelect(); const res = m.res.slice(0, MAX * 2), me = res.findIndex(p => p.id === R.me), rk = ranks(res), win = rk[me] === 1 && res[me].fin;
  ui.openSheet(`<header><h2>${me < 0 ? 'レースの結果' : res[me].fin ? `${rk[me]}着でゴール！` : '棄権'}</h2></header><p class="note"><b>${esc(T.title)}</b>　${dn(d).name}</p><ol class="rank">${res.map((p, i) => `<li class="${p.id === R.me ? 'me1' : ''} ${p.fin ? 'k' + rk[i] : 'nf'}" style="--i:${i}"><b>${p.fin ? rk[i] : '–'}</b><img src="${thumb(A.engine, skinOf(p.skin))}" alt=""><span><strong style="border-color:${cols[p.id] || '#999'}">${esc(cleanName(p.name))}</strong><small>落ちた回数 ${+p.falls || 0}　ジェム ${+p.gems || 0}　得点 ${(+p.score || 0).toLocaleString()}</small></span><em>${p.fin ? sec(+p.time || 0) : p.left ? '退出' : `${Math.max(0, Math.min(99, Math.floor(p.p / rows * 100)))}%`}</em></li>`).join('')}</ol><p class="note small">ほぼ同時（${GRACE}秒以内）のゴールは、得点の高い人が上になります。得点も同じなら同着です。</p><div class="btns"><button class="tile pri" data-r>${ic('next')}部屋に戻る</button></div>`, 'wide resn'); A.onSheet = lobby; $('.resn [data-r]').onclick = () => { A.audio.ui('go'); lobby(); }; if (win) A.audio.fanfare(3); else A.audio.fanfare(1);
}
