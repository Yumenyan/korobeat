// お知らせと予約公開。news/news.json を読み、時刻が来た新譜面を一覧へ加える。
// 予約した .koro は暗号化して置いてあり、この画面は時刻が来るまで中身を開かない(鍵は同じファイルにあるので、ファイルを直接調べる人には見つけられる)
import { store, save } from './store.js'; import { lib } from './library.js'; import { $, $$, esc, ic } from './dom.js'; import { lvHtml } from '../core/difficulty.js';
let A, H, data = { notices: [], drops: [] }, skew = 0, timer, poll; const N = store.news ||= { seen: [], open: [] }, TAG = { info: 'お知らせ', update: 'アップデート', event: 'イベント', song: '新譜面', fix: '不具合' };
export const now = () => Date.now() + skew; const at = q => Date.parse(q.at) || 0, b64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
export async function decode(k, bytes) { const u = new Uint8Array(bytes), key = await crypto.subtle.importKey('raw', b64(k), 'AES-GCM', false, ['decrypt']); return crypto.subtle.decrypt({ name: 'AES-GCM', iv: u.subarray(0, 12) }, key, u.subarray(12)); }
const isOpen = d => at(d) <= now() || N.open.includes(d.id);
export function init(app, hooks) { A = app; H = hooks; document.addEventListener('visibilitychange', () => { if (!document.hidden) load(); }); poll = setInterval(() => !document.hidden && load(), 6e5); return load(true); }
export async function load(first) {
  try { const r = await fetch('news/news.json', { cache: 'no-cache' }); if (!r.ok) return; const d = Date.parse(r.headers.get('date') || ''); if (d) { const s = d - Date.now(); skew = Math.abs(s) < 9e5 ? 0 : s; } /* 端末の時計を進めても、先には見られない */ data = { notices: [], drops: [], ...await r.json() }; } catch { return; }
  if (!N.init) { N.init = 1; for (const q of list()) if (at(q) < now() - 14 * 864e5) N.seen.push(q.id); save(); } await release(first);
}
async function release(first) {
  let add = []; for (const d of data.drops) { if (!isOpen(d) || d.meta) continue; try { const x = JSON.parse(new TextDecoder().decode(await decode(d.k, b64(d.m)))); d.meta = x.meta; d.note = x.note; } catch (e) { console.error('予約した譜面を開けません', d.id, e); continue; } if (!N.open.includes(d.id)) { N.open.push(d.id); save(); }
    const m = { ...d.meta, official: true, url: 'news/' + d.file, k: d.k, isNew: at(d) > now() - 14 * 864e5 }, i = lib.official.findIndex(q => q.id === m.id); if (i >= 0) { m.order = lib.official[i].order; lib.official[i] = m; } else lib.official.push(m); add.push(m); }
  if (add.length) { lib.official.sort((a, b) => (a.order ?? 1000) - (b.order ?? 1000)); H.added(add, first); }
  clearTimeout(timer); const nx = Math.min(...data.drops.filter(d => !isOpen(d)).map(at), ...data.notices.filter(n => at(n) > now()).map(at)); if (isFinite(nx)) timer = setTimeout(() => release(), Math.min(864e5, Math.max(500, nx - now() + 300))); H.changed(); if (!first && unread() && A.mode === 'select') { const q = list()[0]; if (!N.seen.includes(q.id)) H.arrive(q); }
}
const day = t => new Date(t).toLocaleString('ja-JP', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
export const list = () => [...data.notices.filter(n => at(n) <= now() && (!n.until || Date.parse(n.until) > now())), ...data.drops.filter(d => d.meta).map(d => ({ id: 'd-' + d.id, at: d.at, tag: 'song', title: d.master ? `「${d.meta.title}」にMASTER譜面が登場` : `新譜面「${d.meta.title}」を公開`, body: d.note || '', song: d.meta }))].sort((a, b) => at(b) - at(a));
const soon = () => data.drops.filter(d => !isOpen(d) && d.tease).sort((a, b) => at(a) - at(b));
export const unread = () => list().filter(n => !N.seen.includes(n.id)).length;
const lvs = m => m.lv.map((v, i) => `<span class="lv d-${'enhxm'[i]}">${lvHtml(v, 'enhxm'[i])}</span>`).join('');
export function show() {
  const L = list(), S = soon(), fresh = new Set(L.filter(n => !N.seen.includes(n.id)).map(n => n.id)); H.openSheet(`<header><h2>お知らせ</h2><button class="tile sq close" aria-label="閉じる">${ic('x')}</button></header>${S.map(d => `<div class="nsoon"><i>${ic('lock')}</i><div><b>${esc(d.tease)}</b><small>${day(at(d))} 公開</small></div><em data-cd="${at(d)}"></em></div>`).join('')}<div class="nws">${L.map(n => `<article class="${fresh.has(n.id) ? 'new' : ''}"><header><span class="tg t-${esc(n.tag || 'info')}">${TAG[n.tag] || TAG.info}</span><time>${day(at(n))}</time></header><h3>${esc(n.title)}</h3>${n.body ? `<p>${esc(n.body).replace(/\n/g, '<br>')}</p>` : ''}${n.song ? `<div class="nsg">${lvs(n.song)}<button class="tile pri" data-go="${esc(n.song.id)}">${ic('play')}この曲を選ぶ</button></div>` : ''}</article>`).join('') || '<p class="note c">いまはお知らせがありません。</p>'}</div>`, 'wide');
  N.seen = [...new Set([...N.seen, ...L.map(n => n.id)])].slice(-300); save(); H.changed(); $$('.nws [data-go]').forEach(b => b.onclick = () => { A.audio.ui('go'); A.closeSheet(true); H.goto(lib.official.find(m => m.id === b.dataset.go)); });
  const tick = () => { const E = $$('.nsoon [data-cd]'); if (!E.length) return; E.forEach(e => { let s = Math.max(0, Math.round((+e.dataset.cd - now()) / 1000)); const d = Math.floor(s / 86400); s %= 86400; e.textContent = d ? `あと${d}日` : `あと${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; }); setTimeout(tick, 1000); }; tick();
} void poll;
