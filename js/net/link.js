// 端末どうしをつなぐ。相手を探すときだけ PeerJS の公開サーバーを使い、つながった後は端末どうしで直接やりとりする。
// 自分で立てたサーバーを使うときは SERVER に { host, port, path, secure, key } を書く
const SERVER = {}, PRE = 'korobeat-r1-', AB = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), v => AB[v % AB.length]).join('');
export const fixCode = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
let lib; const load = () => lib ||= new Promise((ok, ng) => { const s = document.createElement('script'); s.src = new URL('../../vendor/peerjs.min.js', import.meta.url); s.onload = () => ok(window.Peer); s.onerror = () => { lib = null; ng(new Error('通信の部品を読み込めませんでした')); }; document.head.append(s); });
const WHY = { 'peer-unavailable': 'その番号の部屋が見つかりません', network: '接続サーバーにつながりませんでした。通信の状態を確かめてください', 'server-error': '接続サーバーが応答しません。少し待ってからお試しください', 'socket-error': '接続サーバーとの通信が切れました', 'socket-closed': '接続サーバーとの通信が切れました', 'browser-incompatible': 'このブラウザは端末どうしの通信に対応していません', webrtc: '相手の端末と直接つながりませんでした' };
const err = e => Object.assign(new Error(WHY[e?.type] || 'つながりませんでした'), { type: e?.type });
const local = () => new URLSearchParams(location.search).get('net') === 'local'; // 同じブラウザのタブどうしで試すとき用
const limit = (p, ms, m) => { let t; return Promise.race([p, new Promise((_, ng) => { t = setTimeout(() => ng(new Error(m)), ms); })]).finally(() => clearTimeout(t)); };

export async function host(code, on) {
  if (local()) { const c = new BroadcastChannel('korobeat-' + code), S = new Set(); c.onmessage = ({ data: { to, from, m, k } }) => { if (to !== 'host') return; if (k === 'hi') { S.add(from); c.postMessage({ to: from, k: 'ok' }); } else if (k === 'bye') { S.delete(from); on.leave(from); } else if (S.has(from)) on.msg(from, m); }; return { send: (id, m) => c.postMessage({ to: id, m }), drop: id => S.delete(id), close: () => { for (const id of S) c.postMessage({ to: id, k: 'bye' }); c.close(); } }; }
  const Peer = await load(), peer = new Peer(PRE + code, SERVER), C = new Map();
  await limit(new Promise((ok, ng) => { peer.once('open', ok); peer.once('error', e => ng(err(e))); }), 15000, WHY.network).catch(e => { peer.destroy(); throw e; });
  peer.on('connection', c => { c.on('open', () => { if (C.size >= 16) return c.close(); C.set(c.peer, c); }); c.on('data', m => C.get(c.peer) === c && on.msg(c.peer, m)); const end = () => { if (C.get(c.peer) === c) { C.delete(c.peer); on.leave(c.peer); } }; c.on('close', end); c.on('error', end); });
  // 探してもらうためのつながりが切れても、部屋の中の通信は続く。新しい人が入れるようにつなぎ直す
  let dead = false; peer.on('disconnected', () => { if (!dead) setTimeout(() => { if (!dead && !peer.destroyed && peer.disconnected) peer.reconnect(); }, 3000); }); peer.on('error', e => console.warn('peer', e.type));
  return { send: (id, m) => { const c = C.get(id); if (c?.open) c.send(m); }, drop: id => { const c = C.get(id); C.delete(id); setTimeout(() => c?.close(), 300); }, close: () => { dead = true; peer.destroy(); } };
}
export async function join(code, on) {
  if (local()) { const c = new BroadcastChannel('korobeat-' + code), me = 'p' + Math.random().toString(36).slice(2, 9); let up; const ready = new Promise(ok => { up = ok; }); c.onmessage = ({ data: { to, m, k } }) => { if (to !== me) return; if (k === 'ok') up(); else if (k === 'bye') on.close(); else on.msg(m); }; c.postMessage({ to: 'host', from: me, k: 'hi' }); await limit(ready, 1500, WHY['peer-unavailable']).catch(e => { c.close(); throw e; }); return { send: m => c.postMessage({ to: 'host', from: me, m }), close: () => { c.postMessage({ to: 'host', from: me, k: 'bye' }); c.close(); } }; }
  const Peer = await load(), peer = new Peer(SERVER); let c, dead = false;
  await limit(new Promise((ok, ng) => { peer.once('error', e => ng(err(e))); peer.once('open', () => { c = peer.connect(PRE + code, { reliable: true }); c.once('open', ok); c.once('error', e => ng(err(e))); c.on('data', m => !dead && on.msg(m)); c.on('close', () => { if (!dead) { dead = true; on.close(); } }); }); }), 20000, '相手の端末とつながりませんでした。学校や会社の回線では、直接つなげないことがあります').catch(e => { dead = true; peer.destroy(); throw e; });
  peer.on('error', e => console.warn('peer', e.type)); return { send: m => { if (c.open) c.send(m); }, close: () => { dead = true; peer.destroy(); } };
}
