// 音楽の再生時計と効果音(すべてその場で合成)
const SEMI = [0, 2, 4, 7, 9], SEMIM = [0, 3, 5, 7, 10];
export class AudioSys {
  constructor() { this.musicVol = 0.9; this.sfxVol = 0.8; this.latency = 0; this.key = 0; this.minor = 0; }
  ctx() {
    if (!this.c) { const c = this.c = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' }); this.comp = c.createDynamicsCompressor(); this.comp.threshold.value = -4; this.comp.ratio.value = 12; this.comp.attack.value = 0.002; this.comp.release.value = 0.15; this.comp.connect(c.destination); this.mg = c.createGain(); this.mg.gain.value = this.musicVol; this.lp = c.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 20000; this.lp.connect(this.mg); this.mg.connect(this.comp); this.sg = c.createGain(); this.sg.gain.value = this.sfxVol; this.sg.connect(this.comp); this.fx = c.createGain(); this.fx.connect(this.sg);
      const L = c.sampleRate * 1.1 | 0, b = c.createBuffer(2, L, c.sampleRate); for (let k = 0; k < 2; k++) { const d = b.getChannelData(k); for (let i = 0; i < L; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / L, 3.2); } this.rv = c.createConvolver(); this.rv.buffer = b; const rg = c.createGain(); rg.gain.value = 0.22; this.rv.connect(rg); rg.connect(this.sg); const N = c.sampleRate, nb = this.nb = c.createBuffer(1, N, N), nd = nb.getChannelData(0); for (let i = 0; i < N; i++) nd[i] = Math.random() * 2 - 1; } return this.c;
  }
  async unlock() { const c = this.ctx(); if (c.state !== 'running') { try { await c.resume(); } catch { } } return c.state === 'running'; }
  setVol(m, s) { this.musicVol = m; this.sfxVol = s; if (this.c) { this.mg.gain.setTargetAtTime(m, this.c.currentTime, 0.02); this.sg.gain.setTargetAtTime(s, this.c.currentTime, 0.02); } }
  // 曲だけを消す(無音の区間)。効果音は鳴る
  mute(v) { if (this.c) this.mg.gain.setTargetAtTime(v ? 0 : this.musicVol, this.c.currentTime, v ? 0.03 : 0.012); }
  decode(buf) { return this.ctx().decodeAudioData(buf.slice(0)); }
  // --- 音楽 --- songTime = 曲ファイル上の秒。負の時刻から始めて無音の助走を作れる
  play(buffer, from, { rate = 1, gain = 1, fadeIn = 0.02, shift = 0 } = {}) {
    this.stop(0.03); const c = this.ctx(), s = c.createBufferSource(), g = c.createGain(), now = c.currentTime + 0.06; s.buffer = buffer; s.playbackRate.value = rate; s.connect(g); g.connect(this.lp); this.lp.frequency.cancelScheduledValues(0); this.lp.frequency.setValueAtTime(20000, c.currentTime); const f = from + shift;
    g.gain.setValueAtTime(0, now); if (f >= 0) { s.start(now, Math.min(f, buffer.duration)); g.gain.linearRampToValueAtTime(gain, now + fadeIn); } else { s.start(now - f / rate, 0); g.gain.setValueAtTime(gain, now - f / rate); } this.src = s; this.gain = g; this.base = from; this.t0 = now; this.rate = rate; this.playing = true; this.smooth = null; s.onended = () => { if (this.src === s) this.ended = true; }; this.ended = false;
  }
  // 描画に使う曲時刻。AudioContextの粗い時計を performance.now で補間し、出力遅延ぶん戻す
  time() {
    const c = this.c; if (!this.playing) return this.base ?? 0; const raw = this.base + (c.currentTime - this.t0) * this.rate, p = performance.now() / 1000; if (!this.smooth) this.smooth = { a: raw, p }; const est = this.smooth.a + (p - this.smooth.p) * this.rate, err = raw - est; const v = Math.abs(err) > 0.08 ? raw : est + err * 0.06; this.smooth = { a: v, p }; const ol = Math.min(0.25, c.outputLatency || c.baseLatency || 0); return v - (ol + this.latency) * this.rate;
  }
  // 曲のその時刻が、AudioContextの時計でいつ鳴るか。効果音を曲と同じ時計で予約するのに使う
  when(sec) { return this.t0 + (sec - this.base) / this.rate; }
  // まだ鳴っていない予約を取り消す(止めた・倒れた・一時停止した時)
  hush() { if (!this.c) return; const f = this.fx, t = this.c.currentTime; f.gain.setValueAtTime(1, t); f.gain.linearRampToValueAtTime(0, t + 0.03); setTimeout(() => f.disconnect(), 400); this.fx = this.c.createGain(); this.fx.connect(this.sg); }
  // 出力先。bus=予約用の取り消せる経路 pan=左右
  out(v, bus, pan) { let n = v; if (pan) { const p = this.c.createStereoPanner(); p.pan.value = pan; n.connect(p); n = p; } n.connect(bus ? this.fx : this.sg); return n; }
  pause() { if (!this.playing) return; this.base = this.time(); this.stop(0.05); }
  stop(fade = 0.05) { const s = this.src, g = this.gain; if (s) { const t = this.c.currentTime; try { g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0, t + fade); s.stop(t + fade + 0.02); } catch { } } this.src = null; this.playing = false; }
  die() { if (!this.src) return; const t = this.c.currentTime, s = this.src; s.playbackRate.cancelScheduledValues(t); s.playbackRate.setValueAtTime(this.rate, t); s.playbackRate.exponentialRampToValueAtTime(0.35, t + 0.7); this.lp.frequency.setValueAtTime(9000, t); this.lp.frequency.exponentialRampToValueAtTime(220, t + 0.6); this.base = this.time(); this.playing = false; const g = this.gain; g.gain.setValueAtTime(g.gain.value, t + 0.35); g.gain.linearRampToValueAtTime(0, t + 0.95); s.stop(t + 1); this.src = null; }
  // --- 効果音 ---
  note(deg, oct = 5) { const s = this.minor ? SEMIM : SEMI; const n = ((deg % 5) + 5) % 5, o = Math.floor(deg / 5); return 440 * Math.pow(2, (this.key - 9 + s[n] + (oct - 4 + o) * 12) / 12); }
  tone(f, { t = 0, d = 0.3, type = 'sine', g = 0.2, f2, a = 0.003, rev = 0, det = 0, pan = 0, bus = 0 } = {}) { const c = this.ctx(); if (c.state !== 'running') return; const n = c.currentTime + t, o = c.createOscillator(), v = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, n); o.detune.value = det; if (f2) o.frequency.exponentialRampToValueAtTime(f2, n + d); v.gain.setValueAtTime(0, n); v.gain.linearRampToValueAtTime(g, n + a); v.gain.exponentialRampToValueAtTime(0.0001, n + d); o.connect(v); this.out(v, bus, pan); if (rev) v.connect(this.rv); o.start(n); o.stop(n + d + 0.02); }
  hiss({ t = 0, d = 0.3, g = 0.2, f = 2000, f2, q = 1, type = 'bandpass', pan = 0, bus = 0 } = {}) { const c = this.ctx(); if (c.state !== 'running') return; const n = c.currentTime + t, s = c.createBufferSource(), b = c.createBiquadFilter(), v = c.createGain(); s.buffer = this.nb; s.loop = true; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, n); if (f2) b.frequency.exponentialRampToValueAtTime(f2, n + d); v.gain.setValueAtTime(g, n); v.gain.exponentialRampToValueAtTime(0.0001, n + d); s.connect(b); b.connect(v); this.out(v, bus, pan); s.start(n, Math.random()); s.stop(n + d + 0.02); }
  gem(f, t = 0) { while (f < 700) f *= 2; this.tone(f, { t, d: 0.42, g: 0.16, rev: 1, bus: 1 }); this.tone(f * 2, { t, d: 0.25, g: 0.08, rev: 1, bus: 1 }); this.tone(f * 3.01, { t, d: 0.1, g: 0.04, bus: 1 }); }
  jump(k, f, t = 0) { while (f > 440) f /= 2; this.tone(f, { t, d: 0.2 + k * 0.07, f2: f * (k > 2 ? 4 : 2), type: 'triangle', g: 0.2, bus: 1 }); this.hiss({ t, d: 0.16 + k * 0.06, g: 0.08, f: 900, f2: 4200, bus: 1 }); }
  land(t = 0) { this.tone(150, { t, d: 0.14, f2: 55, g: 0.3, bus: 1 }); this.hiss({ t, d: 0.07, g: 0.09, f: 1800, bus: 1 }); }
  check() { [0, 2, 4, 5, 7].forEach((d, i) => { const f = this.note(d, 5); this.tone(f, { t: i * 0.06, d: 0.7, g: 0.11, rev: 1 }); this.tone(f * 2, { t: i * 0.06, d: 0.4, g: 0.05, rev: 1 }); }); }
  crash() { this.hiss({ d: 0.5, g: 0.5, f: 3200, f2: 300, q: 0.6 }); this.tone(190, { d: 0.4, f2: 38, g: 0.5, type: 'triangle' }); [2100, 2900, 3700, 4500].forEach((f, i) => this.tone(f, { t: 0.02 + i * 0.03, d: 0.18, g: 0.05 })); }
  guard() { [0, 3, 5].forEach((d, i) => this.tone(this.note(d, 5), { t: i * 0.05, d: 0.5, g: 0.13, type: 'triangle', rev: 1 })); this.hiss({ d: 0.35, g: 0.2, f: 5200, f2: 1200 }); }
  coin(i = 0) { this.tone(1320 + i * 60, { d: 0.07, g: 0.06, type: 'square' }); this.tone(1760 + i * 60, { t: 0.05, d: 0.16, g: 0.06, type: 'square' }); }
  fanfare(k) { const n = [[0, 2, 4], [0, 2, 4, 5], [0, 2, 4, 5, 7], [0, 2, 4, 5, 7, 9, 10]][k]; n.forEach((d, i) => { const f = this.note(d, 5); this.tone(f, { t: i * 0.07, d: 0.5 + k * 0.2, g: 0.11, rev: 1 }); this.tone(f * 1.005, { t: i * 0.07, d: 0.4, g: 0.05, type: 'triangle', rev: 1 }); }); if (k > 1) this.hiss({ d: 1 + k * 0.3, g: 0.1, f: 4000, f2: 10000, type: 'highpass' }); }
  fall() { this.tone(700, { d: 0.75, f2: 90, g: 0.17, type: 'triangle' }); this.hiss({ d: 0.6, g: 0.1, f: 1500, f2: 200 }); }
  clear() { [[0, 0], [2, 0.09], [4, 0.18], [5, 0.27], [7, 0.4], [10, 0.55]].forEach(([d, t]) => { const f = this.note(d, 5); this.tone(f, { t, d: 1.1, g: 0.12, rev: 1 }); this.tone(f, { t, d: 0.7, g: 0.05, type: 'triangle', det: 8, rev: 1 }); }); this.hiss({ d: 1.2, g: 0.09, f: 6000, f2: 9000, type: 'highpass' }); }
  ui(k = 'tap') { if (!this.c) return; if (k === 'tap') this.tone(880, { d: 0.09, f2: 1320, g: 0.1 }); else if (k === 'move') this.tone(520, { d: 0.07, f2: 700, g: 0.07, type: 'triangle' }); else if (k === 'back') this.tone(740, { d: 0.1, f2: 440, g: 0.09 }); else if (k === 'go') { this.tone(523, { d: 0.14, g: 0.1 }); this.tone(784, { t: 0.07, d: 0.16, g: 0.1 }); this.tone(1046, { t: 0.14, d: 0.32, g: 0.12, rev: 1 }); } else if (k === 'click') this.tone(1800, { d: 0.03, g: 0.18, type: 'square' }); else if (k === 'clickHi') this.tone(2600, { d: 0.04, g: 0.24, type: 'square' }); }
}
