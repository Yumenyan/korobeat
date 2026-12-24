// コース一覧: 公式(courses/) + 自作(IndexedDB)
import { readHead, unpack, inflate, metaOf } from '../core/format.js'; import { projects } from './store.js';
const raw = new Map(); // id -> {course, audio}
export const lib = { official: [], custom: [] };
export async function loadOfficial(onMore) {
  let list = []; try { const r = await fetch('courses/index.json', { cache: 'no-cache' }); if (r.ok) list = (await r.json()).courses || []; } catch { }
  lib.official = list.map(m => ({ ...m, official: true, url: 'courses/' + encodeURIComponent(m.file) })); scanGitHub().then(more => { if (more.length) { lib.official.push(...more); lib.official.sort((a, b) => (a.order ?? 1000) - (b.order ?? 1000)); onMore?.(more); } }).catch(() => { }); return lib.official;
}
// index.json の自動更新(GitHub Actions)を使っていない場合の保険。
// github.io 上では公開リポジトリの courses/ を直接見て、未登録の .koro を先頭だけ読んで追加する。
async function scanGitHub() {
  const m = /^([\w-]+)\.github\.io$/i.exec(location.hostname); if (!m) return []; const owner = m[1], seg = location.pathname.split('/').filter(Boolean)[0], repo = seg && !seg.includes('.') ? seg : `${owner}.github.io`, ck = 'korobeat.scan'; let files; try { const c = JSON.parse(sessionStorage.getItem(ck)); if (c && Date.now() - c.t < 6e5) files = c.f; } catch { }
  if (!files) { const r = await fetch(`https://api.github.com/repos/${owner}/${repo}/contents/courses`, { headers: { accept: 'application/vnd.github+json' } }); if (!r.ok) return []; files = (await r.json()).filter(f => /\.koro$/i.test(f.name)).map(f => ({ name: f.name, size: f.size })); try { sessionStorage.setItem(ck, JSON.stringify({ t: Date.now(), f: files })); } catch { } }
  const known = new Set(lib.official.map(c => c.file)), out = []; for (const f of files.filter(f => !known.has(f.name)).slice(0, 40)) { try { const url = 'courses/' + encodeURIComponent(f.name), r = await fetch(url, { headers: { range: 'bytes=0-8191' } }); if (!r.ok) continue; const h = readHead(await r.arrayBuffer()); if (h.meta) out.push({ ...h.meta, id: [...lib.official, ...out].some(c => c.id === h.meta.id) ? h.meta.id + '~' + f.name.replace(/\.koro$/i, '') : h.meta.id, file: f.name, bytes: f.size, url, official: true }); } catch { } } return out;
}
export async function loadCustom() { const a = await projects.all().catch(() => []); lib.custom = a.sort((x, y) => y.updated - x.updated).map(p => ({ ...metaOf(p.course), id: p.id, custom: true, updated: p.updated })); return lib.custom; }
export async function fetchCourse(m, onProg) {
  if (m.custom) { const p = await projects.get(m.id); if (!p) throw new Error('コースが見つかりません'); return { course: inflate(p.course), audio: p.audio }; } if (raw.has(m.id) && raw.get(m.id).url === m.url) { const c = raw.get(m.id); return { course: inflate(c.course), audio: c.audio }; }
  const r = await fetch(m.url); if (!r.ok) throw new Error('コースを読み込めませんでした (' + r.status + ')'); const len = +r.headers.get('content-length') || m.bytes || 0; let buf; if (r.body && len) { const rd = r.body.getReader(), ch = []; let n = 0; for (; ;) { const { done, value } = await rd.read(); if (done) break; ch.push(value); n += value.length; onProg?.(Math.min(1, n / len)); } buf = new Uint8Array(n); let o = 0; for (const c of ch) { buf.set(c, o); o += c.length; } } else buf = await r.arrayBuffer();
  if (m.k) buf = await (await import('./news.js')).decode(m.k, buf); const u = unpack(buf), c = { course: { ...u.course, id: m.id }, audio: u.audio, url: m.url }; raw.set(m.id, c); if (raw.size > 8) raw.delete(raw.keys().next().value); return { course: inflate(c.course), audio: c.audio };
}
// 公式コースを手元へ写して、制作画面で直せるようにする(運営用)
export async function copyOfficial(m) { await fetchCourse(m); const c = raw.get(m.id), id = 'my-' + Date.now().toString(36); await projects.put({ id, updated: Date.now(), course: { ...c.course, id, from: m.id }, audio: c.audio, mime: m.mime || 'audio/mpeg' }); return id; }
export async function importKoro(file) { const u = unpack(await file.arrayBuffer()), id = 'my-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); const p = { id, updated: Date.now(), course: { ...u.course, id }, audio: u.audio, mime: u.meta?.mime || 'audio/mpeg' }; await projects.put(p); return p; }
