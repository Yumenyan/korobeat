// 部屋の進行役。部屋を作った人の端末だけで動き、全員の状態をまとめて配る。通信の方法は知らない(send を渡してもらう)。
// 流れ: lobby(コースを選ぶ) → load(全員の読み込み待ち) → race → lobby …。誰かが固まっても先へ進めるように、待つ所には必ず期限がある
export const MAX = 8, VER = 1, GRACE = 0.35; // GRACE: この秒数以内の差は同着とみなし、得点で順位を決める
const LOAD_LIMIT = 40000, QUIET = 15000, COUNT = 4200, num = (v, a, b, d = 0) => { v = +v; return Number.isFinite(v) ? Math.max(a, Math.min(b, v)) : d; };
export const cleanName = s => String(s ?? '').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f]/g, '').trim().slice(0, 12) || 'ななしさん';
// 完走者は時間の早い順、同着は得点順。完走していない人は進んだ距離の順で後ろにつく
export function order(list) {
  const fin = list.filter(p => p.fin).sort((a, b) => a.time - b.time), out = [];
  for (let i = 0; i < fin.length;) { let j = i; while (j < fin.length && fin[j].time - fin[i].time <= GRACE) j++; out.push(...fin.slice(i, j).sort((a, b) => b.score - a.score || a.time - b.time)); i = j; }
  return [...out, ...list.filter(p => !p.fin).sort((a, b) => Math.round(b.p / 3) - Math.round(a.p / 3) || b.score - a.score || b.p - a.p)];
}
// order() の並びに付ける順位。ほぼ同時で得点も同じなら同じ順位
export function ranks(list) {
  let k = 0; return list.map((p, i) => { const q = list[k]; if (!(i && p.fin && q.fin && p.score === q.score && Math.abs(p.time - q.time) <= GRACE)) k = i; return k + 1; });
}
export class Room {
  // send(id, msg), now()=ミリ秒, ids=選べるコースのid
  constructor({ send, now = () => performance.now(), ids = null }) { Object.assign(this, { send, now, ids, P: new Map(), phase: 'lobby', n: 0, course: null, at: 0, dirty: true, last: 0 }); }
  all(m) { for (const id of this.P.keys()) this.send(id, m); }
  state() { return { t: 'room', phase: this.phase, n: this.n, course: this.course, P: [...this.P.values()].map(p => ({ id: p.id, name: p.name, skin: p.skin, vote: p.vote, wins: p.wins, host: !!p.host, st: p.st })) }; }
  join(id, m, host) {
    if (this.P.has(id)) return; if (m?.v !== VER) return this.send(id, { t: 'no', why: 'ver' }); if (this.P.size >= MAX) return this.send(id, { t: 'no', why: 'full' });
    let name = cleanName(m.name), k = 2; const base = name; while ([...this.P.values()].some(p => p.name === name)) name = `${base.slice(0, 10)}${k++}`; // 同じ名前は番号で見分ける
    this.P.set(id, { id, name, skin: String(m.skin || '').slice(0, 24), vote: null, wins: 0, host, st: 'idle', seen: this.now(), p: 0, x: 0, y: 0, s: 0, score: 0, falls: 0 }); this.send(id, { t: 'hi', you: id }); this.dirty = true; this.tick();
  }
  leave(id) { const p = this.P.get(id); if (!p) return; this.P.delete(id); if (p.st === 'load' || p.st === 'run') this.gone = [...(this.gone || []), { ...p, st: 'out', left: true }]; this.dirty = true; this.advance(); this.tick(); }
  recv(id, m) {
    if (!m || typeof m !== 'object') return; if (m.t === 'hello') return this.join(id, m); const p = this.P.get(id); if (!p) return; p.seen = this.now();
    if (m.t === 'ping') return this.send(id, { t: 'pong', a: m.a, h: this.now() });
    if (m.t === 'vote') { const d = 'enhx'.includes(m.d) && String(m.d).length === 1 ? m.d : 'n', c = String(m.id || '').slice(0, 80); p.vote = c && (!this.ids || this.ids.includes(c)) ? { id: c, d } : null; this.dirty = true; return; }
    if (m.t === 'skin') { p.skin = String(m.skin || '').slice(0, 24); this.dirty = true; return; }
    if (m.n !== this.n) return; // 前のレースの遅れて届いた知らせは捨てる
    if (m.t === 'loaded' && p.st === 'load') { p.ok = true; this.dirty = true; this.advance(); }
    else if (m.t === 'fail' && p.st === 'load') { p.st = 'out'; this.dirty = true; this.advance(); }
    else if (m.t === 'pos' && p.st === 'run') { p.p = num(m.p, -40, 1e5); p.x = num(m.x, -4, 4); p.y = num(m.y, -20, 9); p.s = num(m.s, 0, 3) | 0; p.score = num(m.c, 0, 1e7) | 0; p.falls = num(m.f, 0, 9999) | 0; }
    else if (m.t === 'fin' && p.st === 'run') { const real = (this.now() - this.at) / 1000, t = num(m.time, 0, 36000, real); p.time = Math.abs(t - real) < 3 ? t : real; p.score = num(m.c, 0, 1e7) | 0; p.falls = num(m.f, 0, 9999) | 0; p.gems = num(m.g, 0, 9999) | 0; p.fin = true; p.st = 'fin'; this.dirty = true; this.advance(); }
    else if (m.t === 'retire' && (p.st === 'run' || p.st === 'load')) { p.st = 'out'; this.dirty = true; this.advance(); }
  }
  // 票の多いコースから。同票はくじ引き
  pick(rnd = Math.random) { const m = new Map(); for (const p of this.P.values()) if (p.vote) { const k = p.vote.id + '|' + p.vote.d; m.set(k, (m.get(k) || 0) + 1); } if (!m.size) return null; const top = Math.max(...m.values()), a = [...m].filter(e => e[1] === top).map(e => e[0]), [id, d] = a[Math.floor(rnd() * a.length)].split('|'); return { id, d }; }
  // chart は進行役の端末で作った譜面。全員が同じ譜面を走るように配る
  start(course, chart) { if (this.phase !== 'lobby' || !this.P.size) return false; this.n++; this.course = course; this.phase = 'load'; this.t0 = this.now(); this.gone = []; for (const p of this.P.values()) Object.assign(p, { st: 'load', ok: false, fin: false, p: 0, x: 0, y: 0, s: 0, score: 0, falls: 0, gems: 0, time: null }); this.dirty = true; this.tick(); this.all({ t: 'load', n: this.n, course, chart }); return true; }
  stop() { if (this.phase === 'race' || this.phase === 'load') { for (const p of this.P.values()) if (p.st === 'run' || p.st === 'load') p.st = 'out'; this.advance(); } } // 進行役がレースを締め切る
  advance() {
    const a = [...this.P.values()];
    if (this.phase === 'load') {
      const w = a.filter(p => p.st === 'load'); if (!w.length) { this.phase = 'lobby'; for (const p of a) p.st = 'idle'; this.dirty = true; this.all({ t: 'cancel', n: this.n }); return; }
      if (w.every(p => p.ok)) { this.phase = 'race'; this.at = this.now() + COUNT; for (const p of w) p.st = 'run'; this.all({ t: 'go', n: this.n, at: this.at }); this.dirty = true; }
    } else if (this.phase === 'race' && !a.some(p => p.st === 'run')) {
      const res = order([...a.filter(p => p.st === 'fin' || p.st === 'out'), ...(this.gone || [])]), w = res.filter(p => p.fin); if (w.length && res.length > 1) ranks(res).forEach((k, i) => { const q = k === 1 && this.P.get(res[i].id); if (q) q.wins++; });
      this.phase = 'lobby'; for (const p of a) p.st = 'idle'; this.all({ t: 'end', n: this.n, res: res.map(p => ({ id: p.id, name: p.name, skin: p.skin, fin: !!p.fin, left: !!p.left, time: p.time, p: p.p, score: p.score, falls: p.falls, gems: p.gems || 0 })) }); this.dirty = true;
    }
  }
  // 0.08秒ごとに呼ぶ
  tick() {
    const t = this.now(); if (this.phase === 'load' && t - this.t0 > LOAD_LIMIT) { for (const p of this.P.values()) if (p.st === 'load' && !p.ok) p.st = 'out'; this.advance(); }
    for (const p of [...this.P.values()]) if (!p.host && t - p.seen > QUIET) { this.send(p.id, { t: 'no', why: 'quiet' }); this.drop?.(p.id); this.leave(p.id); }
    if (this.dirty) { this.dirty = false; this.all(this.state()); } if (this.phase === 'race') this.all({ t: 'pos', n: this.n, a: [...this.P.values()].filter(p => p.st === 'run' || p.st === 'fin').map(p => [p.id, Math.round(p.p * 100) / 100, Math.round(p.x * 100) / 100, Math.round(p.y * 100) / 100, p.st === 'fin' ? 3 : p.s, p.score, p.falls]) });
  }
}
