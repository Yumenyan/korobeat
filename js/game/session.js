// 1プレイの進行: 入力 → 位置 → 判定 → 演出。時間は常に音楽の時計から逆算する。
// 状態: idle → ready(開始待ち。ボールだけ動かせる) → play → dead / clear
import { LANES, laneX, FLOOR, OBJ, BLIND, EVENTS, LAG, WIND, windAt, zone } from '../core/format.js';
import { supported, padAt, hitAt, jumpRows, jumpY, airProfile, airWalls, WALL_X, solve, xMax, ringMiss, BALL_R } from '../core/rules.js';
import { score, strike, pitchAt } from './foley.js'; import { human } from './human.js';
const HIT = BALL_R * 0.5;  // 球の半分が重なったら当たり(ルート探索側はもう少し余裕を見ている)
export class Session {
  // opt: rate=再生速度, perfect=ジェムを逃したら終了, dark=視界が狭い, magnet=ジェムに届く距離の追加, guard=身代わりの回数
  constructor({ engine, audio, course, buffer, settings, on = {}, auto = false, menu = false, opt = {} }) {
    Object.assign(this, { e: engine, a: audio, c: course, buf: buffer, set: settings, on, auto, menu, opt }); this.rate = opt.rate || 1; this.N = course.floor[0]?.length || LANES; this.XM = xMax(this.N); this.air = airProfile(course); this.wall = airWalls(course, this.air); this.WX = WALL_X(this.N);
    if (!course.route || course.route.length !== course.rows) { const s = solve(course); course.route = s.route; course.routeY = s.routeY; }
    if (auto) this.hand = human(course, { plain: menu, dark: !!opt.dark, rate: this.rate }); // オートの走り方
    this.rev = { flip: [], swap: [] }; for (const e of course.events || []) this.rev[e[1]]?.push(e); this.blindRows = (course.blind || BLIND) * course.timing.sub;
    this.zn = {}; for (const k of ['twin', 'slip', 'wind', 'lag', 'mute']) this.zn[k] = zone(course, k); this.tw = zone(course, 'twin', course.timing.sub); // tw=双子の当たり判定が始まっている列(現れて1拍後から)
    this.calls = menu ? [] : (course.events || []).filter(e => EVENTS[e[1]]?.master && e[2] > 0.5).map(e => ({ r: e[0], k: e[1], n: EVENTS[e[1]].name }));
    this.totalGems = 0; for (const r of course.obj) for (const o of r) if (o === '*') this.totalGems++;
    this.cues = menu ? [] : score(course); this.keys = { l: 0, r: 0 }; this.state = 'idle'; this.deaths = 0; this.pauses = 0; this.from = 0; this.safe = 0; this.reset(-course.timing.sub * 4);
  }
  rps() { return this.c.timing.rowsPerSec() * this.rate; }
  reset(row) { this.row = row; this.x = row < 0 ? 0 : this.c.route[Math.max(0, Math.min(this.c.rows - 1, Math.round(row)))]; this.tx = this.x; this.y = 0; this.jump = null; this.off = 0; this.state = 'idle'; this.vis = true; this.kv = 0; this.av = null; this.loose = false; this.blindTo = -Infinity; this.vx = 0; this.hist = []; this.lagK = 0; this.clk = 0; this.hushed(false); this.cn = this.calls ? this.calls.findIndex(q => q.r >= row) : -1; }
  in(k) { return !!this.zn[k]?.[Math.max(0, Math.floor(this.row))] && this.row >= 0 && !this.menu; }
  hushed(v) { if (!!this.mu !== v) { this.mu = v; this.a.mute?.(v); } }
  // from: 開始列。途中再開なら get/checks を引き継ぐ。ここではまだ曲は鳴らさない
  prepare(from = null, keep = null) {
    const t = this.c.timing, lead = t.sub * 4, e = this.e; this.from = from ?? 0; this.resumed = from != null; this.reset(this.from); this.row = this.from - (from == null ? lead : lead * 0.75); if (from == null) this.x = this.tx = 0; else this.enter();
    this.safe = from == null ? 0 : from + t.sub; // 途中再開は、再開地点の1拍後まで守られる
    this.got = new Set(keep?.got || []); this.checks = [...(keep?.checks || [])]; this.combo = this.maxCombo = 0; this.guard = this.opt.guard || 0; this.guarded = 0;
    e.track.taken = new Set([...this.got, ...this.checks.map(c => c.id)]); e.camMode = this.menu ? 'menu' : 'play'; e.clearT = 0; e.shake = 0; e.kick = 0; e.snap = true; e.dark = this.opt.dark && !this.menu ? 1 : 0; e.ball.reset(this.x, 0, -this.row * this.c.tileLen);
    const m = this.c.music; this.a.key = m.key ?? 0; this.a.minor = m.minor ?? 0; this.a.stop(); this.endAt = 0; this.sent = false; this.state = 'ready'; if (this.auto) this.x = this.tx = this.hand(this.row);
  }
  // 途中から始めるとき、そこが跳躍の途中なら跳んでいる姿勢で始める(床のない所を転がらないように)
  enter() {
    const c = this.c, n = Math.floor(this.row); if (n < 0) { this.x = this.tx = 0; return; } let j = null;
    for (let r = 0; r <= n && r < c.rows; r++) { if (j && r >= j.r + j.n) j = null; const ch = !j && padAt(c.floor[r], c.route[r]); if (ch) j = { r, n: jumpRows(ch, c.timing.sub), ch }; }
    for (let r = Math.max(0, n - Math.ceil(this.blindRows)); r < n && r < c.rows; r++) if (!(c.routeY[r] > 0)) this.dim(r, c.route[r]); // 暗闇の途中から始めるなら、暗いまま始める
    this.x = this.tx = c.route[Math.min(c.rows - 1, n)]; this.jump = j; this.y = j ? jumpY(j.ch, Math.min(1, (this.row - j.r) / j.n)) : 0;
  }
  go() { if (this.state !== 'ready') return; this.sound(this.resumed ? 0.5 : 0.02); this.state = 'play'; }
  start(from = null, keep = null) { this.prepare(from, keep); this.go(); }
  // これから鳴る音を、曲と同じ時計で少し先まで予約する。ジェムと跳躍は、いまの動きのまま届く時だけ
  ahead(dt) {
    const a = this.a; this.lead = Math.max((this.lead || 0) * 0.97, Math.min(0.1, 0.025 + dt * 1.6)); /* 画面の更新が遅い端末ほど早めに見込む */ if (this.menu || !this.buf || !a.playing || !this.cues) return; const c = this.c, t = c.timing, now = a.c.currentTime, at = r => a.when(t.rowToTime(r)) - now;
    while (this.ci < this.cues.length && at(this.cues[this.ci].r) < 0.1 + this.lead) { const q = this.cues[this.ci++], w = at(q.r); if (w > -0.03) strike(a, c, q, Math.max(0, w)); }
    while (this.pi < c.rows && at(this.pi) < this.lead) {
      const r = this.pi++, w = Math.max(0, at(r)); if (r <= this.row) continue; const j = this.jump, x = this.auto ? this.hand(r) : this.x + (this.tx - this.x) * 0.7, air = j && r < j.r + j.n; if (j && r === j.r + j.n && (this.shielded(r) || supported(c.floor[r], x)) && !padAt(c.floor[r], x)) { a.land(w); this.pre.add('l' + r); }
      for (let l = 0; l < this.N; l++) if (c.obj[r][l] === '*' && !this.got.has(r * this.N + l) && Math.abs(x - laneX(l, this.N)) < 0.55 + (this.opt.magnet || 0) && Math.abs(this.air[r] - (air ? jumpY(j.ch, (r - j.r) / j.n) : 0)) < 1.1) { a.gem(pitchAt(a, c, r), w); this.pre.add('g' + r); }
      const p = !air && padAt(c.floor[r], x); if (p) { a.jump(FLOOR[p].jump, pitchAt(a, c, r), w); this.pre.add('j' + r); }
    }
  }
  sound(fadeIn) { this.a.hush(); this.pre = new Set(); this.pi = Math.max(0, Math.ceil(this.row)); this.ci = this.cues.findIndex(q => q.r >= this.row); if (this.ci < 0) this.ci = this.cues.length; const t = this.c.timing, m = this.c.music, s = t.rowToTime(this.row); if (this.buf) this.a.play(this.buf, s, { gain: m.gain ?? 1, shift: m.audioShift || 0, fadeIn, rate: this.rate }); else { this.a.stop(); this.free = s; } }
  still() { return this.state === 'pause'; } // 止めている間は、置き直せない
  setTarget(x) { const m = this.row < 0 ? this.N / 2 - 0.95 /* 助走路の幅。ここからは絶対に落ちない */ : this.XM; this.tx = Math.max(-m, Math.min(m, x)); }
  // 反転。flip=天井を走る(画面の上下だけが入れ替わり、左右はそのまま) swap=動かした向きと逆へ進む
  turned(k) { let v = 0; for (const e of this.rev[k]) { if (e[0] > this.row) break; v = e[2]; } return v > 0.5; }
  nudge(dx) { if (this.still()) return; this.setTarget(this.tx + (this.turned('swap') ? -dx : dx)); }
  // マウスの位置についていく操作。v=カーソルの指すレーン。反転の境目でボールが急に飛ばないよう、動かした分だけ進め、戻ったあとは動かしながら少しずつカーソルへ寄せる
  aim(v) { if (this.still()) return;
    const w = this.turned('swap'), home = v; if (this.av == null) { this.av = v; if (w) this.loose = true; else this.setTarget(home); return; }
    const d = v - this.av; this.av = v; if (w) { this.loose = true; return this.setTarget(this.tx - d); } if (this.in('wind')) { this.loose = true; return this.setTarget(this.tx + d); } if (!this.loose) return this.setTarget(home);
    const x = this.tx + d, gap = home - x, s = Math.abs(d) * 0.6; if (Math.abs(gap) <= s) this.loose = false; this.setTarget(Math.abs(gap) <= s ? home : x + Math.sign(gap) * s);
  }
  // 盲目タイルを踏んだか
  dim(r, x) { const f = this.c.floor[r]; if (!this.menu && f && f[Math.round(x - laneX(0, this.N))] === 'b') this.blindTo = Math.max(this.blindTo, r + this.blindRows); }
  move(dt) {
    const k = this.keys.r - this.keys.l; if (k) { this.kv = Math.min(1, (this.kv || 0.35) + dt * 5); this.nudge(k * dt * 9.5 * this.kv * (this.set.keySpeed ?? 1)); } else this.kv = 0;
    if (this.in('wind')) this.setTarget(this.tx + windAt(this.row, this.c.timing.sub) * WIND * dt * this.rate);
    let to = this.tx; if (this.zn.lag) { this.clk += dt; this.hist.push([this.clk, to]); this.lagK = Math.max(0, Math.min(1, this.lagK + (this.in('lag') ? dt : -dt) * 2.5)); const at = this.clk - LAG * this.lagK; while (this.hist.length > 1 && this.hist[1][0] <= at) this.hist.shift(); if (this.lagK > 0) to = this.hist[0][1]; }
    if (this.in('slip')) { for (let i = 0; i < 3; i++) { const h = dt / 3; this.vx += ((to - this.x) * 150 - this.vx * 15) * h; this.x += this.vx * h; } } else { this.vx = 0; this.x += (to - this.x) * (1 - Math.exp(-dt * 30)); }
    // 空中の外壁。外へ抜けようとしても、壁に沿ってすべるだけ
    if (this.jump && this.wall[Math.max(0, Math.ceil(this.row))]) { const w = this.WX; this.tx = Math.max(-w, Math.min(w, this.tx)); if (Math.abs(this.x) > w) this.x += (Math.sign(this.x) * w - this.x) * (1 - Math.exp(-dt * 26)); }
  }
  // 道すじの上の横位置(検査用。オートの走りは human.js)。列の中心では必ずルートの上を通り、その間だけを行き過ぎない曲線でつなぐ(角を丸めて壁や穴に触れないように)
  routeX(row) {
    const R = this.c.route, n = this.c.rows, sub = this.c.timing.sub, at = i => i < 0 ? R[0] * Math.max(0, 1 + i / (sub * 2)) : R[Math.min(n - 1, i)], i = Math.floor(row), f = row - i, a = at(i), b = at(i + 1), d = b - a, m = (p, q) => p * q <= 0 ? 0 : 2 * p * q / (p + q), g = m(a - at(i - 1), d), h = m(d, at(i + 2) - b), u = f * f, v = u * f;
    return a + (3 * u - 2 * v) * d + (v - 2 * u + f) * g + (v - u) * h;
  }
  progress() { return Math.max(0, Math.min(1, this.row / this.c.rows)); }
  pause() { if (this.state !== 'play') return; this.state = 'pause'; if (this.buf) { this.a.hush(); this.a.pause(); } }
  resume() { if (this.state !== 'pause') return; this.state = 'play'; this.pauses++; this.sound(0.25); } // 再開しても守られない。止めた場所・姿勢のまま続きから
  quit() { this.state = 'idle'; this.hushed(false); if (!this.menu) this.a.hush(); this.a.stop(0.25); this.e.dark = 0; }
  // 守られている間だけ true。穴の上でも落ちず、障害物もすり抜ける
  shielded(row = this.row) { return this.auto || row < this.safe; }
  die(kind) {
    if (this.state !== 'play') return;
    if (this.guard > 0 && kind !== 'miss') { this.guard--; this.guarded++; this.safe = this.row + 1.3 * this.rps(); this.off = 0; this.e.burst('check', this.x, this.y + 0.3, -this.row * this.c.tileLen); this.e.shake = 0.6; this.e.kick = 0.6; this.a.guard(); this.on.guard?.(this.guard); return; }
    this.state = 'dead'; this.blindTo = -Infinity; this.hushed(false); this.deadT = 0; this.deaths++; this.a.hush(); const v = this.set.vibrate && navigator.vibrate;
    if (kind === 'fall') { this.fallV = 0; this.a.fall(); this.e.shake = 0.3; } else { this.e.burst('crash', this.x, this.y, -this.row * this.c.tileLen); this.vis = false; this.e.shake = 1; this.e.kick = 0.5; this.a.crash(); }
    if (v) navigator.vibrate(kind === 'fall' ? 50 : [40, 30, 60]); this.a.die(); this.kind = kind;
  }
  update(dt) {
    const c = this.c, t = c.timing, sub = t.sub;
    if (this.state === 'ready') { this.move(dt); return; }
    if (this.state === 'play') {
      let tm; if (this.buf) tm = this.a.time(); else tm = this.free += dt * this.rate; let row = t.timeToRow(tm); if (row < this.row) row = this.row; this.ahead(dt); const adv = row - this.row, x0 = this.x;
      if (this.auto) { this.x = this.tx = this.hand(row); } else this.move(dt);
      const r0 = this.row; for (let r = Math.floor(this.row) + 1; r <= Math.floor(row) && this.state === 'play'; r++) { const f = adv > 0 ? (r - r0) / adv : 1; this.cross(r, this.auto ? this.hand(r) : x0 + (this.x - x0) * f); if (this.jump && r >= this.jump.r + this.jump.n) this.landAt(r); } if (this.state === 'play') { this.row = row; if (this.zn.mute) this.hushed(this.in('mute')); while (this.cn >= 0 && this.cn < this.calls.length && row >= this.calls[this.cn].r - sub * 2) { const q = this.calls[this.cn++]; this.on.trick?.(q); } }
      if (this.jump) { const u = Math.min(1, (this.row - this.jump.r) / this.jump.n); this.y = jumpY(this.jump.ch, u); } else this.y = 0;
      // 足場。列の中心を通る瞬間は cross() が見る。ここでは、遅い曲で列の間に横へはみ出したまま浮かないようにする
      if (this.state === 'play' && !this.jump && !this.shielded(row) && row < c.rows - 0.4) { const r = Math.round(row); this.off = r < 0 || supported(c.floor[r], this.x) && (!this.tw?.[r] || supported(c.floor[r], -this.x)) ? 0 : this.off + dt; if (this.off > 0.07) this.die('fall'); }
      if (row > c.rows + sub * 1.5 && this.state === 'play') { this.state = 'clear'; this.clearT = 0; this.hushed(false); if (!this.menu) { this.e.camMode = 'clear'; this.e.clearT = 0; this.e.kick = 1; this.e.burst('clear', this.x, 0, -(this.row + 5) * c.tileLen); this.a.clear(); } this.on.clear?.(this.result()); }
    } else if (this.state === 'dead') { this.deadT += dt; if (this.kind === 'fall') { this.fallV += dt * 22; this.y -= this.fallV * dt; this.row += dt * this.rps() * 0.45 * Math.max(0, 1 - this.deadT); if (this.y < -14) this.vis = false; } if (!this.sent && this.deadT > 0.75) { this.sent = true; this.on.dead?.(this.result()); } }
    else if (this.state === 'clear') { this.clearT += dt; this.row = Math.min(c.rows + 26, this.row + dt * this.rps() * Math.max(0.0, 1 - this.clearT * 0.35)); this.x += (0 - this.x) * dt * 2; if (this.clearT > 0.5 && this.clearT < 3 && Math.random() < dt * 3) this.e.burst('clear', 0, 0, -(this.row + 6) * c.tileLen); }
  }
  landAt(r) {
    const j = this.jump, z = -r * this.c.tileLen, k = FLOOR[j.ch].jump, fr = r < this.c.rows ? this.c.floor[r] : null; this.jump = null;
    if (this.shielded(r) || supported(fr, this.x)) { this.e.ball.squash(-5 - k * 1.6); if (!padAt(fr, this.x) && !this.menu && !this.pre?.has('l' + r)) this.a.land(); this.e.ripple(this.x, z, 0.7 + k * 0.2); this.e.burst('land', this.x, 0, z); if (k > 1) this.e.kick = Math.max(this.e.kick, 0.25 * k); }
    if (fr && !this.shielded(r) && !(supported(fr, this.x) && (!this.tw?.[r] || supported(fr, -this.x)))) { this.row = r; this.y = 0; return this.die('fall'); } if (fr && this.state === 'play') { this.dim(r, this.x); this.pad(r); }
  }
  pad(r) {
    const x = this.auto ? this.hand(r) : this.x, ch = padAt(this.c.floor[r], x) || (this.tw?.[r] && padAt(this.c.floor[r], -x)); if (!ch || this.jump) return; const n = jumpRows(ch, this.c.timing.sub);
    this.jump = { r, n, ch }; this.e.ball.squash(6 + FLOOR[ch].jump); this.e.ripple(this.x, -r * this.c.tileLen, 1); if (!this.menu && !this.pre?.has('j' + r)) this.a.jump(FLOOR[ch].jump, pitchAt(this.a, this.c, r));
  }
  cross(r, x) { // 列の中心を通過した瞬間の判定
    const c = this.c; if (r < 0 || r >= c.rows) return; const y = this.jump ? jumpY(this.jump.ch, Math.min(1, (r - this.jump.r) / this.jump.n)) : 0, ob = c.obj[r], z = -r * c.tileLen, live = r >= this.from; let missed = false;
    for (let l = 0; l < this.N; l++) {
      const id = r * this.N + l, o = ob[l];
      if (o === '*' && live && !this.got.has(id)) {
        if (Math.abs(x - laneX(l, this.N)) < 0.68 + (this.opt.magnet || 0) && Math.abs(this.air[r] - y) < 1.1) { this.got.add(id); this.combo++; this.maxCombo = Math.max(this.maxCombo, this.combo); this.e.track.taken.add(id); this.e.burst('gem', laneX(l, this.N), this.air[r] + 0.45, z); if (!this.menu) { if (!this.pre?.has('g' + r)) this.a.gem(pitchAt(this.a, c, r)); this.on.gem?.(this.got.size, this.combo); } }
        else { this.combo = 0; missed = true; }
      } else if (o === 'C' && live && !this.checks.some(k => k.id === id)) { this.checks.push({ id, r }); this.e.track.taken.add(id); this.e.burst('check', laneX(l, this.N), 0.8, z); this.e.ripple(x, z, 1.8); this.e.kick = Math.max(this.e.kick, 0.6); if (!this.menu) { this.a.check(); this.on.check?.(this.checks.length); } }
      if (OBJ[o].solid && !this.menu && Math.abs(x - laneX(l, this.N)) < 1.3) this.e.shake = Math.max(this.e.shake, o === 'H' ? 0.42 : 0);
      if (o === 'W' && !this.menu) this.e.shake = Math.max(this.e.shake, 0.3);
    }
    if (this.wall[r] && y > 0) x = Math.max(-this.WX, Math.min(this.WX, x));
    // 端のレーンの仕掛けは、その外側もふさいでいるものとして見る(床の端すれすれを抜けられないように)
    const E = laneX(this.N - 1, this.N), bump = x => { const hx = Math.abs(x) > E ? Math.sign(x) * E : x; return hitAt(ob, x, y, HIT) >= 0 || (hx !== x && hitAt(ob, hx, y, 0) >= 0); }, tw = !!this.tw?.[r];
    if (!this.shielded(r) && tw && (bump(-x) || (!this.jump && !supported(c.floor[r], -x)))) { this.row = r; this.y = y; this.e.burst('crash', -x, y, z); this.die('hit'); if (this.state !== 'play') { this.x = x; return; } }
    if (!this.shielded(r) && (bump(x) || ringMiss(ob, x))) { this.row = r; this.y = y; this.die('hit'); if (this.state !== 'play') { this.x = x; return; } }
    // 穴の真ん中を通ったら、1マスでも落ちる
    if (!this.jump && !this.shielded(r) && !supported(c.floor[r], x)) { this.row = r; this.y = 0; this.x = x; return this.die('fall'); }
    if (missed && this.opt.perfect && !this.auto) { this.row = r; this.y = y; return this.die('miss'); }
    if (!this.jump) { this.dim(r, x); this.pad(r); }
  }
  view() { return { twin: this.in('twin') && this.state !== 'clear', wind: this.in('wind'), blind: this.row < this.blindTo && this.state !== 'clear', swap: !this.menu && this.turned('swap') && this.state !== 'clear', n: this.N, pos: this.row, x: this.x, y: this.y, on: !this.jump && this.state !== 'dead', vis: this.vis, shield: !this.auto && !this.menu && this.state !== 'dead' && this.state !== 'clear' && this.safe > 0 && this.row < this.safe, guard: this.guard > 0 && !this.menu }; }
  result() { return { progress: this.state === 'clear' ? 1 : this.progress(), gems: this.got.size, total: this.totalGems, checks: this.checks.length, checkRow: this.checks.length ? Math.max(...this.checks.map(c => c.r)) : null, kind: this.kind, clear: this.state === 'clear', deaths: this.deaths, combo: this.maxCombo, guarded: this.guarded, resumed: this.resumed, seconds: Math.max(0, (this.row - this.from) / this.rps()), keep: { got: [...this.got], checks: this.checks.map(c => ({ ...c })) } }; }
}
