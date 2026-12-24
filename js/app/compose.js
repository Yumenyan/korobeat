// 曲を作る画面: 雰囲気を選ぶ → サビを3つ聴き比べる → 1曲に仕上げる → 保存する/コースにする
import { $, $$, esc, ic, toast, download } from './dom.js'; import { store, save } from './store.js'; import { STYLES, MOODS, nameOf, wav } from '../compose/index.js'; import { toMp3 } from '../studio/media.js';
let A, ui, w, seq = 0, src = null, raf = 0; const wait = new Map(), KEYS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'], KN = { C: 'ド', Db: 'レ♭', D: 'レ', Eb: 'ミ♭', E: 'ミ', F: 'ファ', 'F#': 'ファ♯', G: 'ソ', Ab: 'ラ♭', A: 'ラ', Bb: 'シ♭', B: 'シ' }, LEN = [[62, '短め（約1分）'], [94, 'ふつう（約1分半）'], [130, '長め（約2分）']];
const tunes = () => (store.tunes || []).filter(t => t.opt.v === 2); // 前の作曲エンジンで作った設計は、同じ曲に戻せないので並べない
const S = { mood: 'bright', style: '', bpm: 0, key: '', target: 94, cand: [], pick: -1, song: null, busy: false, title: '' };
const ask = (type, opt, onp) => { if (!w) { w = new Worker(new URL('../compose/worker.js', import.meta.url), { type: 'module' }); w.onmessage = e => { const { id, p, r, err } = e.data, h = wait.get(id); if (!h) return; if (p !== undefined) return h.onp?.(p); wait.delete(id); err ? h.ng(new Error(err)) : h.ok(r); }; w.onerror = e => { for (const h of wait.values()) h.ng(new Error(e.message || '作曲に失敗しました')); wait.clear(); w = null; }; } const id = ++seq; return new Promise((ok, ng) => { wait.set(id, { ok, ng, onp }); w.postMessage({ id, type, opt }); }); };
const cancel = () => { if (wait.size) { w?.terminate(); w = null; for (const h of wait.values()) h.ng(Object.assign(new Error('中止しました'), { stop: true })); wait.clear(); } };
const toBuf = r => { const b = A.audio.ctx().createBuffer(2, r.L.length, 44100); b.copyToChannel(r.L, 0); b.copyToChannel(r.R, 1); return b; };

// ---------- 再生 ----------
function halt() { cancelAnimationFrame(raf); if (src) { const { s, g } = src, c = A.audio.c; src = null; g.gain.setTargetAtTime(0, c.currentTime, 0.02); s.stop(c.currentTime + 0.12); } $$('.cmp [data-p]').forEach(b => { b.innerHTML = ic('play'); b.setAttribute('aria-label', '聴く'); }); }
function hear(k, buf, at = 0) {
  const same = src?.k === k && !at; halt(); if (same) return; const c = A.audio.ctx(), s = c.createBufferSource(), g = c.createGain(); s.buffer = buf; s.connect(g); g.connect(A.audio.mg); s.start(0, at); const me = src = { s, g, k, t0: c.currentTime - at, d: buf.duration }; s.onended = () => { if (src === me) { halt(); draw(k, 0); } }; const b = $(`.cmp [data-p="${k}"]`); if (b) { b.innerHTML = ic('stop'); b.setAttribute('aria-label', '止める'); }
  const f = () => { if (src !== me) return; draw(k, Math.min(1, (c.currentTime - me.t0) / me.d)); raf = requestAnimationFrame(f); }; f();
}
// サビの音の並び(候補)と、曲の構成(完成した曲)を絵にする
function draw(k, u) {
  const cv = $(`.cmp canvas[data-c="${k}"]`); if (!cv) return; const dpr = Math.min(2, devicePixelRatio || 1), W = cv.clientWidth, H = cv.clientHeight; if (!W) return; if (cv.width !== Math.round(W * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); } const x = cv.getContext('2d'), st = getComputedStyle(cv), a = st.getPropertyValue('--a').trim(), ink = st.getPropertyValue('--ink').trim(); x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, W, H);
  if (k === 'song') { const r = S.song, T = r.buf.duration, bar = r.spec.bpb * 60 / r.spec.bpm, P = r.pk; for (let i = 0; i < W; i += 4) { const v = P[Math.floor(i / W * P.length)] || 0, h = Math.max(3, v * (H - 22)); x.fillStyle = i / W < u ? a : ink + '55'; x.beginPath(); x.roundRect(i, (H - 20 - h) / 2, 2.6, h, 1.3); x.fill(); } x.font = '900 11px "Koro","Koro Rare",sans-serif'; x.textBaseline = 'bottom'; r.sections.forEach(q => { const l = q.bar * bar / T * W, wd = q.len * bar / T * W; x.fillStyle = 'CD'.includes(q.label) ? a : ink + '40'; x.beginPath(); x.roundRect(l + 1, H - 17, wd - 2, 4, 2); x.fill(); const n = { I: '前奏', V: '歌', P: '', C: 'サビ', D: '', Q: '', O: '' }[q.label]; if (n && wd > 26) { x.fillStyle = ink; x.fillText(n, l + 2, H); } }); return; }
  const r = S.cand[k]; if (!r?.notes) return; const hi = Math.max(...r.notes.map(n => n[2])), lo = Math.min(...r.notes.map(n => n[2])), h = Math.max(4, (H - 8) / (hi - lo + 1)), end = r.steps * 60 / r.spec.bpm / 4 / r.buf.duration; for (let i = 1; i < 4; i++) { x.fillStyle = ink + '1c'; x.fillRect(W * i / 4, 0, 2, H); } for (const [s, L, m] of r.notes) { const on = u > s / r.steps * end; x.fillStyle = on && u ? a : ink + 'aa'; x.beginPath(); x.roundRect(s / r.steps * W + 1, 4 + (hi - m) * (H - 8 - h) / Math.max(1, hi - lo), Math.max(3, L / r.steps * W - 2), Math.min(7, h + 1.5), 3); x.fill(); }
}

// ---------- 画面 ----------
const bpmOf = () => S.style ? STYLES[S.style].bpm : 0;
function html() {
  const T = S.song, opt = (v, n, cur) => `<option value="${v}" ${String(v) === String(cur) ? 'selected' : ''}>${n}</option>`, old = tunes().slice(0, 6);
  return `<header><h2>曲を作る</h2><button class="tile sq close" aria-label="閉じる">${ic('x')}</button></header>${T ? `
  <div class="cmp done"><label class="ttl">曲名<input class="txt" id="cname" maxlength="40" value="${esc(S.title)}"></label><p class="note">${STYLES[T.spec.style].name}　<b>${T.spec.bpm}</b> BPM　${KN[T.spec.key] || T.spec.key}の${T.spec.mode === 'major' ? '長調' : '短調'}　<b>${Math.floor(T.buf.duration / 60)}:${String(Math.round(T.buf.duration % 60)).padStart(2, '0')}</b></p>
   <div class="wavb"><button class="tile pri sq" data-p="song" aria-label="聴く">${ic('play')}</button><canvas data-c="song" title="押した所から再生"></canvas></div>
   <div class="btns two"><button class="tile pri" data-x="course">${ic('pen')}この曲でコースを作る</button><button class="tile" data-x="mp3">${ic('save')}MP3で保存</button><button class="tile" data-x="wav">${ic('save')}WAVで保存</button></div>
   <div class="g2"><button class="tile" data-x="vary">${ic('dice')}サビはそのまま、ほかを変える</button><button class="tile" data-x="back">${ic('back')}サビ選びに戻る</button></div><p class="note prg" role="status"></p></div>` : `
  <div class="cmp"><h3>雰囲気</h3><div class="moods" role="radiogroup" aria-label="雰囲気">${MOODS.map(m => `<button role="radio" data-m="${m.id}" aria-checked="${m.id === S.mood}">${m.name}</button>`).join('')}</div>
   <div class="opts"><label>曲調<select data-o="style">${opt('', 'おまかせ', S.style)}${Object.entries(STYLES).map(([k, s]) => opt(k, s.name, S.style)).join('')}</select></label><label>長さ<select data-o="target">${LEN.map(([v, n]) => opt(v, n, S.target)).join('')}</select></label><label>調<select data-o="key">${opt('', 'おまかせ', S.key)}${KEYS.map(k => opt(k, KN[k], S.key)).join('')}</select></label><label>テンポ<select data-o="bpm">${opt(0, bpmOf() ? `おまかせ（${bpmOf()}前後）` : 'おまかせ', S.bpm)}${[70, 80, 90, 100, 110, 120, 128, 136, 144, 152, 160, 170, 180, 190, 200].map(v => opt(v, v + ' BPM', S.bpm)).join('')}</select></label></div>
   <button class="tile pri gen" data-x="cand" ${S.busy ? 'disabled' : ''}>${ic('dice')}${S.cand.length ? '別のサビを3つ作る' : 'サビを3つ作って聴く'}</button><p class="note prg" role="status"></p>
   ${S.cand.length ? `<h3>気に入ったサビを選ぶ<small>選んだサビを中心に、前奏・歌・盛り上がり・結びまで作ります</small></h3><div class="cands">${S.cand.map((c, i) => c ? `<div class="cand"><button class="tile sq" data-p="${i}" aria-label="聴く">${ic('play')}</button><div><canvas data-c="${i}"></canvas><small>${STYLES[c.spec.style].name}　${c.spec.bpm} BPM</small></div><button class="tile ${S.busy ? '' : 'pri'}" data-k="${i}" ${S.busy ? 'disabled' : ''}>これにする</button></div>` : '<div class="cand wait"><span></span></div>').join('')}</div>` : ''}
   ${old.length ? `<h3>前に作った曲</h3><div class="olds">${old.map((t, i) => `<button data-old="${i}" ${S.busy ? 'disabled' : ''}><b>${esc(t.title)}</b><small>${STYLES[t.opt.style]?.name || ''}　${t.opt.bpm} BPM</small></button>`).join('')}</div>` : ''}</div>`}`;
}
const say = t => { const p = $('.cmp .prg'); if (p) p.textContent = t; };
function paint(keep) { const sh = $('#sheet .sheet'), t = sh.scrollTop; ui.openSheet(html(), 'wide'); $('#sheet .close').onclick = leave; if (keep) sh.scrollTop = t; bind(); requestAnimationFrame(() => { S.cand.forEach((c, i) => c && draw(i, 0)); if (S.song) draw('song', 0); }); }
function leave() { halt(); cancel(); S.busy = false; S.cand = S.cand.filter(Boolean); A.hush(false); A.onSheet = null; A.closeSheet(); }
function bind() {
  const r = $('.cmp'); $$('[data-o]', r).forEach(s => s.onchange = () => { const k = s.dataset.o; S[k] = k === 'target' || k === 'bpm' ? +s.value : s.value; if (k === 'style') paint(true); });
  $$('canvas', r).forEach(c => c.onclick = e => { if (c.dataset.c === 'song') { const b = c.getBoundingClientRect(); hear('song', S.song.buf, Math.max(0.01, (e.clientX - b.left) / b.width * S.song.buf.duration)); } });
  const nm = $('#cname', r); if (nm) nm.oninput = () => { S.title = nm.value; const t = store.tunes?.[0]; if (t) { t.title = nm.value; save(); } };
  r.onclick = async e => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset; if (d.m) { S.mood = d.m; S.style = ''; A.audio.ui('move'); return paint(true); } if (d.p) { await A.audio.unlock(); return hear(d.p, d.p === 'song' ? S.song.buf : S.cand[d.p].buf); }
    if (S.busy) return; if (d.k) { const c = S.cand[d.k].spec; S.pick = +d.k; return finish({ ...c, hook: c.hook ?? c.seed, target: S.target }); } if (d.old) { const t = tunes()[d.old]; return finish(t.opt, t.title); } if (d.x) run(d.x);
  };
}
async function job(f) { S.busy = true; try { await f(); } catch (e) { if (!e.stop) { console.error(e); toast(e.message || '作曲に失敗しました'); } } finally { S.busy = false; } }
// サビを3つ。曲調がおまかせなら、同じ雰囲気の中で違う曲調を聴かせる
const candidates = () => job(async () => {
  await A.audio.unlock(); halt(); const M = MOODS.find(m => m.id === S.mood), base = Math.floor(Math.random() * 1e6); S.cand = [null, null, null]; paint(true); for (let i = 0; i < 3; i++) { say(`作曲しています…（${i + 1}/3）`); const style = S.style || M.styles[(base + i) % M.styles.length], opt = { seed: base + i * 37, style, mood: S.style ? undefined : S.mood, mode: M.mode, key: S.key || undefined, bpm: S.bpm || undefined }, r = await ask('hook', opt); S.cand[i] = { ...r, buf: toBuf(r) }; const live = src?.k; if (live == null) paint(true); else { const p = src; paint(true); if (src === p) { const q = $(`.cmp [data-p="${live}"]`); if (q) q.innerHTML = ic('stop'); } } if (!i && !src) hear('0', S.cand[0].buf); }
  S.busy = false; const now = src; paint(true); if (now) { const q = $(`.cmp [data-p="${now.k}"]`); if (q) q.innerHTML = ic('stop'); } say('');
});
const finish = (opt, title) => job(async () => {
  await A.audio.unlock(); halt(); $$('.cmp .tile').forEach(b => b.disabled = true); const t0 = performance.now(), tick = setInterval(() => say(`1曲に仕上げています…（${Math.round((performance.now() - t0) / 1000)}秒）`), 250); say('1曲に仕上げています…'); $('.cmp .prg')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); let r; try { r = await ask('full', opt); } finally { clearInterval(tick); }
  const buf = toBuf(r), n = 400, st = Math.floor(r.L.length / n), pk = Array.from({ length: n }, (_, i) => { let e = 0; for (let k = i * st; k < (i + 1) * st; k += 5) e += r.L[k] ** 2; return Math.sqrt(e / st * 5); }), mx = Math.max(...pk); S.song = { ...r, buf, pk: pk.map(v => v / mx), opt }; S.title = title || nameOf(opt.seed + (opt.hook || 0));
  store.tunes = [{ title: S.title, opt }, ...tunes().filter(t => JSON.stringify(t.opt) !== JSON.stringify(opt))].slice(0, 12); save(); A.audio.fanfare?.(1); S.busy = false; paint(); hear('song', buf);
});
const fname = () => (S.title || 'KOROBEAT').replace(/[\\/:*?"<>|]/g, '_');
const enc = async () => { const b = S.song.buf, r = await toMp3(b, 192, p => say(`MP3に変換しています… ${Math.round(p * 100)}%`), x => A.audio.decode(x)); say(''); return r; };
function run(x) {
  if (x === 'cand') return candidates(); if (x === 'back') { halt(); S.song = null; return paint(); } if (x === 'wav') { download(wav([S.song.buf.getChannelData(0), S.song.buf.getChannelData(1)]), fname() + '.wav', 'audio/wav'); return toast('WAVで保存しました'); }
  if (x === 'vary') { const o = S.song.opt; return finish({ ...o, hook: o.hook ?? o.seed, seed: Math.floor(Math.random() * 1e6) }); }
  if (x === 'mp3') return job(async () => { const r = S.song.mp3 ||= await enc(); download(r.bytes, fname() + '.mp3', 'audio/mpeg'); toast('MP3で保存しました'); });
  if (x === 'course') return job(async () => { halt(); const r = S.song.mp3 ||= await enc(), { spec, sections, bars, buf, tune } = S.song, given = { audio: r.bytes, buffer: r.buffer, ref: buf, shift: r.shift, title: S.title || '無題', artist: store.author || '', spec, bars, sections, tune, world: STYLES[spec.style].w }; A.hush(false, true); A.onSheet = null; A.closeSheet(true); await ui.studio(null, given); });
}
export function open(app, o) { A = app; ui = o; S.busy = false; A.hush(true); A.onSheet = leave; paint(); }
