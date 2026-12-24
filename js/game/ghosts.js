// いっしょに走っている人の球。半透明で、頭の上に名前を出す。届くまでの遅れ(約0.1秒)を見込み、届いた位置の間は、曲の速さで進んでいるものとして埋める
import { T } from './patch.js'; import { Ball } from './ball.js'; import { BALL_R } from '../core/rules.js';
export const TINT = ['#ffd23f', '#4fd8ff', '#ff6fa8', '#7df08a', '#ff9a4a', '#b08cff', '#ffffff', '#ff5a5a'];
function tag(name, col) {
  const c = document.createElement('canvas'), x = c.getContext('2d'), f = '900 44px "Koro","Koro Rare",sans-serif'; x.font = f; const w = Math.ceil(x.measureText(name).width) + 44; c.width = w; c.height = 76; x.font = f; x.fillStyle = '#0b1024d0'; x.beginPath(); x.moveTo(12, 0); x.lineTo(w, 0); x.lineTo(w - 12, 58); x.lineTo(w / 2 + 12, 58); x.lineTo(w / 2, 76); x.lineTo(w / 2 - 12, 58); x.lineTo(0, 58); x.fill(); x.fillStyle = col; x.textBaseline = 'middle'; x.textAlign = 'center'; x.fillText(name, w / 2, 30);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; const m = new T.Mesh(new T.PlaneGeometry(w / 76 * 0.3, 0.3), new T.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, depthTest: false, fog: false })); m.renderOrder = 20; return m;
}
export class Ghosts {
  constructor(engine) { this.e = engine; this.m = new Map(); this.g = new T.Group(); engine.scene.add(this.g); }
  add(id, name, skin, col) { const b = new Ball(0); b.setSkin(skin); b.mesh.castShadow = false; b.mesh.material.transparent = true; b.mesh.material.opacity = 0.62; b.tu.col.value.set(col); b.tu.k.value = 0.6; const l = tag(name, col); this.g.add(b.group, l); this.m.set(id, { b, l, row: 0, x: 0, y: 0, s: 0, at: 0, r: null, vx: 0, vy: 0 }); }
  set(id, row, x, y, s) { const o = this.m.get(id); if (o) Object.assign(o, { row, x, y, s, at: performance.now() - 110 }); }
  // rps=1秒に進む列数, me=自分の列
  update(dt, rps, L, me, fade = 1) {
    for (const o of this.m.values()) {
      if (!o.at) { o.b.group.visible = o.l.visible = false; continue; } const age = Math.min(0.6, (performance.now() - o.at) / 1000), want = o.row + (o.s === 1 ? age * rps : 0); if (o.r == null || Math.abs(want - o.r) > rps * 0.8) { o.r = want; o.vx = o.x; o.vy = o.y; o.b.reset(o.x, o.y, -want * L); } else { o.r += (o.s === 1 ? rps * dt : 0); o.r += (want - o.r) * Math.min(1, dt * 8); } const k = Math.min(1, dt * 16); o.vx += (o.x - o.vx) * k; o.vy += (o.y - o.vy) * k;
      const d = o.r - me, on = o.s < 2 && d > -7 && d * L < 60; o.b.group.visible = o.l.visible = on; if (!on) continue; o.b.update(o.vx, o.vy, -o.r * L, dt, true); const near = Math.abs(d * L) < 1.2 && fade < 1 ? 0.4 : 1; o.b.mesh.material.opacity = 0.62 * near; o.l.material.opacity = 0.9 * near; o.l.position.set(o.vx, o.vy + BALL_R * 2 + 0.42, -o.r * L); const q = 1 + Math.max(0, d * L) * 0.045; o.l.scale.set(q, q, q);
    }
  }
  dispose() { for (const o of this.m.values()) { o.b.geo.dispose(); o.b.mesh.material.dispose(); o.b.trail.material.dispose(); o.b.trail.geometry.dispose(); o.b.shell.material.dispose(); o.b.shell.geometry.dispose(); o.l.material.map.dispose(); o.l.material.dispose(); o.l.geometry.dispose(); } this.m.clear(); this.e.scene.remove(this.g); }
}
