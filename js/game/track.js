// タイルと仕掛けの描画。すべて「到達まであと何列か」の関数なので、巻き戻しても編集しても常に曲と一致する。
import { T, G, bindGlobals } from './patch.js';
import { kit, propMat, NOISE } from './kit.js';
import { RoundedBoxGeometry } from '../../vendor/three.min.js';
import { LANES, laneX, FLOOR, OBJ, zone, windAt, TURN_AT, NEAR, MEMO } from '../core/format.js';
import { airProfile, airWalls, revealRows } from '../core/rules.js';
import { rgb, send } from './env.js';
import { BEAMS } from './beams.js'; import { CARRIERS } from './carriers.js'; import { WALLS } from './walls.js';
const ZA = new T.Vector3(0, 0, 1), qz = new T.Quaternion(), m4 = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), p = new T.Vector3(), s = new T.Vector3(), col = new T.Color();
const cl = v => v < 0 ? 0 : v > 1 ? 1 : v, ss = v => (v = cl(v), v * v * (3 - 2 * v)), back = v => { v = cl(v) - 1; return 1 + 2.7 * v * v * v + 1.7 * v * v; }, frac = v => v - Math.floor(v);
const h = (r, l) => frac(Math.sin(r * 12.9898 + l * 78.233) * 43758.5453);
const KIND = { '#': 0, '+': 1, j: 2, J: 3, K: 4, c: 5, r: 6, m: 7, n: 6, v: 0, b: 9 };
export const VIEW = 58, BACK = 9;

function tileMaterial(def) {
  const t = def.tile, m = new T.MeshStandardMaterial({ roughness: t.rough ?? 0.6, metalness: t.metal ?? 0, envMapIntensity: t.env ?? 1, transparent: !!t.alpha, opacity: t.alpha ?? 1 });
  m.onBeforeCompile = sh => { bindGlobals(sh);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aI; varying vec4 vI; varying vec3 vO, vN2, vWp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvI = aI; vO = position; vN2 = normal; vWp = (instanceMatrix * vec4(position,1.)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec4 vI; varying vec3 vO, vN2, vWp; uniform vec4 uBall; uniform vec4 uRip[3]; ${NOISE}\n${t.surf}\nfloat gRough; vec3 gEmi;
      vec3 hueOf(float k){ return k < 2.5 ? ${rgb(def.pads[0])} : k < 3.5 ? ${rgb(def.pads[1])} : ${rgb(def.pads[2])}; }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      { vec2 P = vO.xz; float top = smoothstep(.6,.9,vN2.y), k = floor(vI.x+.5), gl = vI.y; float ed = max(abs(P.x),abs(P.y)); vec3 emi = vec3(0.); vec3 c = diffuseColor.rgb; float ro = roughness; vec3 acc = ${rgb(def.accent)};
        surf(P, top, vI.z, c, ro, emi);
        if (k == 1.) { float r = 1.-smoothstep(.30,.42,ed); emi += acc*top*(r*(.08 + gl*1.15) + (1.-smoothstep(.02,.05,abs(ed-.36)))*(.5+gl*.8)); }
        if (k >= 2. && k <= 4.) { vec3 pc = hueOf(k); float d = length(P); float ring = fract(d*3. - uTime*1.6 - uBeat*.2); float w = smoothstep(.55,.9,ring)*(1.-smoothstep(.40,.48,d)); float ch = abs(abs(P.x)*.9 + P.y - .02); float v = (1.-smoothstep(.04,.08,ch))*step(abs(P.x),.26); c = mix(c, pc*.35, top*.8); emi += pc*top*(w*1.1 + v*2.4 + (1.-smoothstep(.03,.06,abs(d-.42)))*2.) + pc*(1.-top)*.7; emi *= .75 + uBeat*.7 + gl*2.; }
        if (k == 5.) { vec2 z = P*5.+vI.z*9.; float n = abs(vn(z)-.5)+abs(vn(z*2.1)-.5)*.5; float cr = 1.-smoothstep(.03,.09,n); c *= 1.-top*cr*.7; emi += ${rgb(def.crack ?? def.accent)}*top*cr*(.35+gl*2.); }
        if (k == 6.) { emi += acc*(1.-top)*.35 + acc*top*(1.-smoothstep(.02,.05,abs(ed-.42)))*.7; }
        if (k == 7.) { float a = abs(abs(P.x)-.27-abs(P.y)*-.5); emi += ${rgb(def.pads[1])}*top*(1.-smoothstep(.03,.07,a))*step(abs(P.y),.17)*step(.16,abs(P.x))*(1.1+uBeat); }
        if (k == 8.) { vec3 dc = ${rgb(def.danger)}; float st = smoothstep(.42,.5,abs(fract((P.x+P.y)*3.-uTime*.5)-.5)*2.); emi += dc*top*((1.-smoothstep(.02,.06,abs(ed-.41)))*1.1 + st*.22*(1.-smoothstep(.38,.42,ed)))*(.7+uBeat*.6); }
        if (k == 9.) { c *= .05; ro = .35; vec2 z = vec2(P.x, abs(P.y)); float e1 = length(z+vec2(0.,.22))-.42, ln = (1.-smoothstep(.015,.045,abs(e1)))*step(abs(P.x),.36), pu = 1.-smoothstep(.07,.1,length(P)); emi = vec3(.72,.5,1.)*top*(ln*1.5 + pu*1.7 + (1.-smoothstep(.02,.05,abs(ed-.44)))*.9)*(.8+uBeat*.5); }
        for (int i=0;i<3;i++) { float d = distance(vWp.xz, uRip[i].xy), R = uRip[i].z*9.; emi += acc*uRip[i].w*exp(-uRip[i].z*2.6)*exp(-(d-R)*(d-R)*2.56)*top*1.6; }
        float bd = distance(vWp.xz, uBall.xz), bh = max(uBall.y, 0.); emi += acc*uBall.w*top*exp(-bd*bd*1.6)*.28/(1.+bh*2.); c *= 1.-top*.62*exp(-bd*bd*(9./(1.+bh*2.)))/(1.+bh*3.);
        c = mix(c, c*1.25+acc*.05, gl*.3); diffuseColor.rgb = c; gRough = ro; gEmi = emi + acc*vI.w*top; }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(gRough,.03,1.);').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += gEmi;'); };
  m.customProgramCacheKey = () => 'tile' + def.id; return m;
}

export class Track {
  constructor(def, env, course, quality) {
    this.def = def; this.g = new T.Group(); this.sig = null; this.taken = new Set(); this.quality = quality;
    const tg = def.tile.geo ? def.tile.geo() : new RoundedBoxGeometry(1, 0.34, 1, quality > 1 ? 2 : 1, 0.05); tg.translate(0, -0.17, 0); this.N = (VIEW + BACK + 34) * (this.lanes = Math.max(LANES, course?.floor[0]?.length || 0));
    this.tiles = new T.InstancedMesh(tg, tileMaterial(def), this.N); this.aI = new T.InstancedBufferAttribute(new Float32Array(this.N * 4), 4).setUsage(T.DynamicDrawUsage); tg.setAttribute('aI', this.aI); this.tiles.instanceColor = new T.InstancedBufferAttribute(new Float32Array(this.N * 3), 3); this.tiles.receiveShadow = true; this.tiles.castShadow = quality > 0; this._add(this.tiles);
    this.ca = new T.Color(def.tile.a); this.cb = new T.Color(def.tile.b); this.cc = [def.tile.a2 ?? def.tile.a, def.tile.b2 ?? def.tile.b].map(c => new T.Color(c));
    const sk = def.skins(), mat = def.propMat ? def.propMat() : propMat({ rough: 0.55, glow: 2.4 }); this.mat = mat; this.im = {};
    sk.A ??= (WALLS[def.id] || WALLS.garden)(); Object.assign(sk, BEAMS(def)); sk.base ??= kit(k => k.cyl(0.34, 0.4, 0.05, 20, { c: def.accent, g: 0.5, p: [0, 0.025, 0] })); sk.halo ??= kit(k => k.tor(0.4, 0.022, 6, 36, { c: '#ffffff', g: 1, r: [Math.PI / 2, 0, 0] })); sk.goal ??= kit(k => k.tor(6.6, 0.26, 10, 72, { c: def.accent, g: 1.1 }).tor(7.2, 0.08, 6, 72, { c: '#ffffff', g: 1 })); sk.Q ??= (CARRIERS[def.id] || CARRIERS.garden)();
    // 門は、くぐり口の上端がカメラの目線より上に来る大きさまで広げる。目線より上にある物は、先の床に決して重ならない
    { const a = sk.G.attributes.position; let lo = 99; for (let i = 0; i < a.count; i++) if (Math.abs(a.getX(i)) < 2.2 && a.getY(i) > 1.2) lo = Math.min(lo, a.getY(i)); this.gs = Math.max(1, 6.3 / lo); sk.G.scale(this.gs, this.gs, this.gs); }
    for (const k in sk) { const max = { G: 24, goal: 2, C: 4, P: 300, H: 260, A: 640, R: 260, base: 520, L: 460, l: 420, F: 200, E: 200, twin: 1, gust: 60, sign: 60 }[k] ?? 170, im = new T.InstancedMesh(sk[k], mat, max); im.castShadow = quality > 0 && !['halo', 'base', 'gem', 'L', 'l', 'E', 'mark', 'turn', 'roll', 'ring', 'twin', 'sign', 'gust'].includes(k); im.receiveShadow = quality > 1; im.instanceColor = new T.InstancedBufferAttribute(new Float32Array(max * 3).fill(1), 3); im.instanceMatrix.setUsage(T.DynamicDrawUsage); this.im[k] = im; this._add(im); }
    if (course) this.setCourse(course);
  }
  _add(m) { m.frustumCulled = false; this.g.add(m); }
  setCourse(c) { this.c = c; this.L = c.tileLen; this.air = airProfile(c); this.wall = airWalls(c, this.air); this.rv = revealRows(c.timing); this.taken.clear();
    // 先の道の見え方を変える仕掛け。sl=ずれる道で、2拍ごとの区切りが何マスずれて見えるか
    this.zn = null; for (const k of ['slide', 'over', 'memo', 'near', 'wind']) { const z = zone(c, k); if (z) (this.zn ||= {})[k] = z; } const w = (c.floor[0]?.length || LANES) > 7 ? 3 : 2; this.sl = r => { const b = Math.floor(r / (c.timing.sub * 2)), v = h(b, 3); return (b & 1 ? 1 : -1) * (v < 0.5 ? w - 1 : w); }; this.th = 0; this.vs = 1; }
  put(k, x, y, z, sx = 1, sy = sx, sz = sx, rx = 0, ry = 0, rz = 0, b = 1) { const im = this.im[k], i = im.count; if (i >= im.instanceMatrix.count) return; q.setFromEuler(e.set(rx, ry, rz)); if (this.th) { const C = Math.cos(this.th), D = Math.sin(this.th), X = x * C - y * D; y = x * D + y * C; x = X; q.premultiply(qz.setFromAxisAngle(ZA, this.th)); } const v = this.vs; m4.compose(p.set(x, y, z), q, s.set(sx * v, sy * v, sz * v)); im.setMatrixAt(i, m4); im.instanceColor.setXYZ(i, b, b, b); im.count++; }
  // pos: 現在の列(実数)  ball:{x,y,grounded}  sig:{beat,...}
  update(pos, t, ball, sig, opts = {}) {
    const c = this.c, W = c.floor[0]?.length || LANES, wd = (W - LANES) / 2, L = this.L, d = this.def, sub = c.timing.sub, view = Math.min(96, Math.round(VIEW / Math.sqrt(L))), r0 = Math.floor(pos) - Math.ceil(BACK / L), r1 = Math.floor(pos) + view; for (const k in this.im) this.im[k].count = 0; let n = 0; this.th = 0; this.vs = 1; const rps = c.timing.rowsPerSec(0), zn = opts.flat ? null : this.zn; const flat = opts.flat, U = 1 / Math.max(L, 0.001);
    for (let r = r0; r <= r1 && n < this.N - W; r++) {
      const da = r - pos, z = -r * L, inR = r >= 0 && r < c.rows, run = r < 0 ? (r > -26) : r < c.rows + 40; if (!inR && !run) continue; const fr = inR ? c.floor[r] : null, or = inR ? c.obj[r] : null;
      let ox = 0, seen = 1, memo = false; this.th = 0; this.vs = 1; if (zn && inR) { const s = da / rps; if (zn.slide?.[r]) ox = this.sl(r) * ss((s - TURN_AT) / 0.3); if (zn.over?.[r]) this.th = Math.PI * ss((s - TURN_AT) / 0.32); if (zn.near?.[r]) seen = cl((NEAR - s) / 0.14); if (zn.memo?.[r] && da > 0.4) { seen = Math.min(seen, cl((s - MEMO) / 0.13)); memo = true; } this.vs = seen; if (seen < 0.01 && !memo) continue; }
      // 空中の外壁: 浮き壁や空中の光線がある列の両外に立ち、外側から跳び抜けられないことを見せる
      if (inR && this.wall[r] === 2) { const u = flat ? 1 : ss((view - 12 - da) / 7) * (1 - ss((-da * L - 0.9) / 1.2)); if (u > 0.01) for (const s of [-1, 1]) { const X = s * (W / 2 + 0.5); this.put('A', X, this.air[r] + 0.42 - (1 - u) * 1.6, z, 0.5 + 0.5 * u, u, 1, 0, 0, 0, 0.8 + sig.beat * 0.2); this.put('A', X, this.air[r] - 0.9 - (1 - u) * 1.6, z, 0.5 + 0.5 * u, u, 1, 0, 0, 0, 0.55); } }
      const lowR = inR ? c.env.low[r] || 0 : 0, near = Math.exp(-Math.abs(da) * 0.5);
      for (let l = 0; l < W; l++) {
        const ch = fr ? fr[l] : r < 0 ? (l > 0 && l < W - 1 ? '#' : '.') : '#'; const X = laneX(l, W) + ox, sd = h(r, l);
        if (ch !== '.' && seen > 0.01) {
          let x = X, y = 0, rx = 0, ry = 0, rz = 0, sc = 1, em = 0; const w0 = view - da - sd * 7, tin = flat ? 1 : cl(w0 / 13);
          if (tin <= 0) continue; if (tin < 1) { const o = d.tileIn(tin, sd, l); y += o.y || 0; x += o.x || 0; rx += o.rx || 0; ry += o.ry || 0; rz += o.rz || 0; sc = o.s ?? 1; }
          if (ch === 'r' && !flat) { const u = back((sub * 1.6 - da) / (sub * 0.6)); y -= 1.9 * (1 - u); em += da < sub * 1.6 && da > 0 ? 0.5 : 0; }
          if (ch === 'n' && !flat) { const w = this.rv, u = back((w - da) / (w * 0.45)); y -= 3.4 * (1 - u); em += da < w && da > 0 ? 0.6 : 0; }
          if (ch === 'v') { if (flat) { sc = 0.62; } else { const w = this.rv, u = cl((w - da) / (w * 0.7)); if (u >= 1) continue; y += Math.sin(t * 5 + r * 1.7 + l) * 0.035 - u * u * 7; rx += u * (sd - 0.5) * 4; rz += u * (sd - 0.4) * 3; sc *= 1 - u * 0.5; } } // 幻: かすかに揺れ、乗る直前に落ちる
          if (ch === 'm' && !flat && da > sub) { const b = da / sub, k0 = Math.floor(b), f = b - k0, dir = sd > 0.5 ? 1 : -1, o = k => k <= 0 ? 0 : (k & 1 ? dir : -dir) * 0.8; const j = Math.floor(r / sub); x += o(k0) + (o(k0 - 1) - o(k0)) * ss(1 - f / 0.3) * 1; void j; }
          const under = ball && ball.on && Math.abs(da) < 0.6 + 0.1 && Math.abs(ball.x - x) < 0.62; if (under) y -= 0.05; else if (ball && da < 0 && da > -3 && !flat) y -= 0.05 * Math.exp(da * 2) * (Math.abs(ball.x - x) < 0.7 ? 1 : 0);
          if (!flat && da < 0) { if (ch === 'c') { const u = Math.max(0, -da / sub - 0.15); y -= u * u * 9; rx += u * (sd - 0.5) * 5; rz += u * (sd - 0.4) * 4; } else if (da < -3 / L) { const u = cl((-da - 3 / L - sd * 2) * L / 7), o = d.tileOut(u, sd, l); y += o.y || 0; x += o.x || 0; rx += o.rx || 0; rz += o.rz || 0; sc *= o.s ?? 1; } } else if (ch === 'c' && da < sub * 0.6 && !flat) { x += Math.sin(t * 60 + sd * 9) * 0.012; }
          const beatWave = Math.max(0, 1 - Math.abs(frac(-da / sub) * 1) * 2.2) * 0; const gl = cl((ch === '+' ? sig.beat * 0.55 * (r % sub === 0 ? 1 : 0.35) + near * (da < 0.4 ? 1.1 : 0.15) : near * (da < 0.4 ? 0.7 : 0)) + beatWave);
          sc *= seen; q.setFromEuler(e.set(rx, ry, rz)); if (this.th) { const C = Math.cos(this.th), D = Math.sin(this.th); p.set(x * C - y * D, x * D + y * C, z); q.premultiply(qz.setFromAxisAngle(ZA, this.th)); } else p.set(x, y, z); m4.compose(p, q, s.set(0.955 * sc, sc, (L - 0.045) * sc)); this.tiles.setMatrixAt(n, m4); const bar = (r + l) & 1, k = c.bars && 0; void k;
          col.copy(bar ? this.ca : this.cb).lerp(this.cc[bar ? 0 : 1], sig.mood); this.tiles.instanceColor.setXYZ(n, col.r, col.g, col.b); this.aI.setXYZW(n, or && (ch === '#' || ch === '+') && (or[l] === 'Z' ? da < this.rv || flat : or[l] === 'z' ? da > this.rv || flat : OBJ[or[l]]?.solid) ? 8 : KIND[ch] ?? 0, gl, sd, em); n++;
          if ((ch === 'j' || ch === 'J' || ch === 'K') && tin > 0.9 && da > -1) { const hh = FLOOR[ch].jump; for (let a = 0; a < (hh > 2 ? 3 : hh); a++) { const u = frac(t * 1.2 + a / 3); this.put('halo', x, 0.1 + u * (0.7 + hh * 0.25), z, 1 - u * 0.5, 1, 1 - u * 0.5, 0, 0, 0, (1 - u) * 0.9); } }
        }
        const o = or ? or[l] : '.'; if (o === '.' || o === undefined) continue; if (memo) { const keep = o === '*' || o === 'Y' || o === 'C'; this.vs = keep ? 1 : seen; if (!keep && seen < 0.01) continue; } /* 消える道でも、ジェムと輪は残って道しるべになる */ // 通り過ぎた物はカメラの前を塞がないように引っ込める
        const past = flat || o === 'G' || o === 'C' ? 1 : 1 - ss((-da * L - 1.3) / 1.6), g = flat ? 1 : back((view - 7 - da - sd * 4) / 9) * past; if (g <= 0.01) continue; const b = 1 + sig.beat * 0.25, fall = 0;
        const sz = Math.min(1.15, Math.max(0.8, L));
        switch (o) {
          case 'P': this.put('P', X, 0, z, 1, g * (1 + sig.beat * 0.04), sz, 0, d.turn ? sd * 6.28 : 0, 0, b); break;
          case 'R': { const u = flat ? 1 : back((sub * 2.35 - da) / (sub * 0.4)) * past; this.put('base', X, 0, z, g, g, g, 0, 0, 0, da > 0 && da < sub * 4 ? 1 + 1.5 * (0.5 + 0.5 * Math.cos(da / sub * 6.283)) : 0.6); if (u > 0.02) this.put('R', X, 0, z, 0.6 + 0.4 * u, u, 0.6 + 0.4 * u, 0, sd * 6.28, 0, b); break; }
          case 'D': { const side = X < 0 ? -1 : X > 0 ? 1 : sd > 0.5 ? 1 : -1, u = flat ? 1 : ss((sub * 2.6 - da) / (sub * 0.6)); this.put('D', X + side * (1 - u) * (3.2 + Math.abs(X)), (1 - u) * 0.0, z, g, g, sz, 0, 0, flat ? 0 : -side * Math.sin(u * Math.PI) * 0.18, b); break; }
          case 'H': case 'h': { const v = flat ? (o === 'H' ? 1 : 0.6) : frac(-da / sub + (o === 'h' ? 0.55 : 0)); let y = v < 0.12 ? 0 : v < 0.62 ? 3.1 * ss((v - 0.12) / 0.5) : v < 0.84 ? 3.1 : 3.1 * (1 - Math.pow((v - 0.84) / 0.16, 2.6)); if (flat && o === 'h') y = 2.6; this.put('H', X, y + (1 - g) * 5, z, 1, 1, sz, 0, 0, 0, v < 0.1 ? 1.6 : 1); if (y > 0.4) this.put('base', X, 0.01, z, 1.05, 1, 1.05, 0, 0, 0, o === 'H' ? 0.5 + (1 - y / 3.1) : 0.35); break; }
          case 'S': { const sg = X > 0 ? 1 : X < 0 ? -1 : (sd > 0.5 ? 1 : -1), A = 1.5, len = 6.4, th = Math.asin(A / len) * (flat ? 1 : Math.cos(Math.PI * da / sub)) * sg; this.put('S', X - sg * A, 0.42 + len + (1 - g) * 6, z, 1, 1, 1, 0, 0, th, b); break; }
          case 'O': { // 手前へ転がってくる。まだ床の現れていない遠くでは出さず、床の切れ目は世界ごとの乗り物が下から支えて渡す
            const off = flat ? 0 : Math.max(-4, da) * 0.8, at = r + off, k = flat ? 1 : back((view - 15 - da - off) / 6) * past; if (k <= 0.01) break; const gap = i => i >= 0 && i < c.rows && c.floor[i][l] === '.' ? 1 : 0, i0 = Math.floor(at), w = flat ? 0 : ss((gap(i0) + (gap(i0 + 1) - gap(i0)) * (at - i0)) * 1.7), y = w * 0.05 * Math.sin(t * 5 + sd * 9);
            this.put('O', X, 0.42 + y, z - off * L, k, k, k, (pos - r) * L * 2.3, 0, 0, b); if (w > 0.02) this.put('Q', X, y - (1 - w) * 0.5, z - off * L, k * (0.4 + 0.6 * w), k * w, k * (0.4 + 0.6 * w), 0, 0, 0, 1.15 + sig.beat * 0.4); break; }
          case 'A': { const u = flat ? 1 : ss((view - 12 - da) / 7) * (1 - ss((-da * L - 0.9) / 1.2)); if (u > 0.01) this.put('A', X, this.air[r] + 0.42 - (1 - u) * 1.6, z, 0.5 + 0.5 * u, u, 1, 0, 0, 0, b); break; }
          // 光線: 遠くでは細い予告の線、1拍半前から太くなり、到達時には必ず出ている
          case 'L': { const u = flat ? 1 : 0.1 + 0.9 * back((sub * 1.9 - da) / (sub * 0.5)), k = u * past, first = !(r > 0 && c.obj[r - 1][l] === 'L'), ay = this.air[r]; if (ay > 0.05) { // 空中の光線は、ボールが飛ぶ高さに太く描く。床の高さに描くと、上を通れるように見えてしまう
            const v = flat ? 1 : ss((view - 12 - da) / 7) * (1 - ss((-da * L - 0.9) / 1.2)); if (v > 0.02) { const w = v * (1.7 + sig.beat * 0.2); this.put('L', X, ay + 0.42, z, w, w, L * 1.3, 0, 0, 0, da > sub * 1.9 ? 0.8 + sig.beat * 0.4 : 1.25 + sig.beat * 0.35); if (first) this.put('lens', X, ay + 0.42, z + L * 0.65, v * 1.15, v * 1.15, v, 0, 0, t * 2, b); } if (!fr || fr.every(q => q === '.')) break; } if (k > 0.02) this.put('L', X, 0.42, z, k * (1 + sig.beat * 0.12), k * (1 + sig.beat * 0.12), L * 1.01, 0, 0, 0, da > sub * 1.9 ? 0.35 + sig.beat * 0.5 : 1.15 + sig.beat * 0.35); if (first) this.put('lens', X, 0.42, z + L * 0.5, g, g, g, 0, 0, t * 2, b); break; }
          case 'l': { const u = flat ? 1 : 0.12 + 0.88 * back((sub * 1.9 - da) / (sub * 0.5)), k = u * past; if (k > 0.02) this.put('l', X, 0.46, z, 1.01, k * (1 + sig.beat * 0.12), k, 0, 0, 0, da > sub * 1.9 ? 0.4 + sig.beat * 0.5 : 1.2 + sig.beat * 0.35); if (or[l - 1] !== 'l') this.put('post', X - 0.5, 0, z, g, g, g, 0, 0, 0, b); if (or[l + 1] !== 'l') this.put('post', X + 0.5, 0, z, g, g, g, 0, 0, 0, b); break; }
          case 'E': { const w = flat ? 0 : Math.max(-3, da), dir = X < 0 ? 1 : X > 0 ? -1 : sd > 0.5 ? 1 : -1, x = X + dir * Math.max(-4.5, Math.min(4.5, w / sub * 1.5)), k = flat ? 1 : cl((sub * 5 - da) / sub) * past; this.put('mark', X, 0.02, z, g, 1, g, 0, 0, 0, 0.7 + sig.beat); if (k > 0.01) this.put('E', x, 0.5, z - w * L * 0.9, k, k, k, 0, flat ? 0 : Math.atan2(-dir * 1.5 / sub, L * 0.9), t * 6, 1.1 + sig.beat * 0.3); break; }
          case 'F': { const u = flat ? 1 : cl((sub * 2.3 - da) / (sub * 1.15)), y = (1 - u * u) * 11; this.put('mark', X, 0.02, z, g * (0.5 + 0.5 * u), 1, g * (0.5 + 0.5 * u), 0, 0, 0, u < 1 ? 1 + sig.beat : 0.5); if (u > 0) this.put('F', X, y, z, past, past, past, 0, sd * 6.28 + (1 - u) * 4, 0, b); break; }
          case 'Z': { const w = this.rv, u = flat ? 1 : back((w - da) / (w * 0.4)) * past; if (da > 0 || flat) this.put('mark', X, 0.015, z, g * 0.6, 1, g * 0.6, 0, 0, 0, flat ? 0.6 : 0.16); if (u > 0.02) this.put('A', X, 0.66 * u, z, 0.9, u, 1, 0, 0, 0, flat ? 0.6 : b * 1.1); break; }
          case 'z': { const w = this.rv, u = flat ? 1 : 1 - ss((w - da) / (w * 0.55)); if (u > 0.02) this.put('A', X + (flat ? 0 : Math.sin(t * 6 + r) * 0.025), 0.66 * g - (1 - u) * 1.2, z, 0.9 * g, (flat ? 0.5 : u) * g, 1, 0, 0, 0, b * 0.8); break; }
          case 'Y': this.put('ring', X, 0.6 + this.air[r], z, g, g, g, 0, 0, t * 1.5, 1.1 + sig.beat * 0.6); break;
          case 'B': this.put('B', X, 0, z, 1, g, 1, 0, 0, 0, b); break;
          case 'T': if ((sig.deco ?? 1) < 1 && Math.floor(r / (sub * 2)) & 1) break; { const u = flat ? 1 : back((sub * 4.15 - da - 0) / (sub * 0.42)) * (1 - ss((-da * L - 2.5) / 3)), w = flat ? 0.7 : 2.3, X2 = (flat ? 3.1 : 4.7) + wd; for (const s of [-1, 1]) { this.put('base', s * X2, 0, z, w * 1.25, 1, w * 1.25, 0, 0, 0, da > sub * 3.7 ? 1.5 + Math.sin(t * 30) * 0.6 : 0.8 + sig.beat); if (u > 0.02) this.put('P', s * X2, 0, z, w, u * w * (1.15 + 0.35 * h(r, s + 9)) * (1 + sig.beat * 0.05), w, 0, d.turn ? h(r, s) * 6.28 : 0, flat ? 0 : -s * 0.05, b + (da > sub * 3.4 && da < sub * 4 ? 1 : 0)); } break; }
          case 'W': if ((sig.deco ?? 1) < 1 && Math.floor(r / (sub * 2)) & 1) break; { const v = flat ? 0 : frac(-da / sub), y = v < 0.1 ? 0 : v < 0.6 ? 4.6 * ss((v - 0.1) / 0.5) : v < 0.84 ? 4.6 : 4.6 * (1 - Math.pow((v - 0.84) / 0.16, 2.6)), w = flat ? 0.7 : 2, k = flat ? 1 : 1 - ss((-da * L - 4) / 3), X2 = (flat ? 3.1 : 4.8) + wd; for (const s of [-1, 1]) { this.put('base', s * X2, 0.02, z, w * 1.5, 1, w * 1.5, 0, 0, 0, v < 0.2 ? 2.4 : 0.6); this.put('H', s * X2, y + (1 - g * k) * 14, z, w, w, w, 0, 0, 0, v < 0.12 ? 1.8 : 1); } break; }
          case 'G': if ((sig.deco ?? 1) < 0.3 && !flat) break; /* 当たらない飾りなので、演出「最小」では出さない */ this.put('G', 0, 0, z, (flat ? 1 / this.gs : 1) * W / LANES, flat ? 1 / this.gs : g, flat ? 1 / this.gs : 1, 0, 0, 0, da < 0 ? 1 + 3 * Math.exp(da * 0.5) : 0.8 + sig.beat * 0.5); break;
          case '*': if (!this.taken.has(r * W + l)) { const a = this.air[r]; this.put('gem', X, 0.48 + a + Math.sin(t * 3 + r) * 0.05, z, g * (0.95 + sig.beat * 0.12), undefined, undefined, 0, t * 2.2 + r, 0, 1 + sig.beat * 0.4); } break;
          case 'C': { const got = this.taken.has(r * W + l), u = got ? Math.min(1, Math.max(0, pos - r) / sub) : 0; if (u < 1) this.put('C', X, 0.75 + this.air[r] + u * 3 + Math.sin(t * 2) * 0.07, z, g * (1 - u), undefined, undefined, 0, t * 1.5 + u * 12, 0, 1.2 + sig.beat * 0.6 + u * 3); break; }
        }
      }
    }
    // 反転が切り替わる列の合図。入る時は明るく、戻る時は暗く、列の全部の床に出す
    if (opts.events && !flat) for (const [k, g] of [['swap', 'turn'], ['flip', 'roll']]) for (const e of opts.events[k] || []) { const r = e[0], da = r - pos; if (da < -1 || da > view - 14 || r >= c.rows) continue; const y = 0.05 + this.air[r], on = e[2] > 0.5; for (let l = 0; l < W; l++) if (c.floor[r][l] !== '.' || y > 0.06) this.put(g, laneX(l, W), y, -r * L, 1.15, 1, 1.15, 0, 0, 0, (on ? 1.2 : 0.45) + sig.beat * 0.5); for (const s of [-1, 1]) this.put(g, s * (W / 2 + 0.9), 0.7, -r * L, 2, 2, 2, Math.PI / 2, 0, 0, (on ? 1.3 : 0.5) + sig.beat * 0.5); }
    this.th = 0; this.vs = 1;
    // そのほかの仕掛けは、始まりと終わりに同じ形のしるしを両脇へ立てる。何が始まるかは画面の札に出る
    if (opts.events && !flat) for (const k of ['twin', 'slip', 'wind', 'lag', 'slide', 'over', 'memo', 'near', 'bolt', 'spin', 'mute']) for (const e of opts.events[k] || []) { const r = e[0], da = r - pos; if (da < -1 || da > view - 14 || r >= c.rows) continue; for (const s of [-1, 1]) this.put('sign', s * (W / 2 + 0.7), 0.8, -r * L, 1.2, 1.2, 1.2, 0, t * 2, 0, (e[2] > 0.5 ? 1.3 : 0.45) + sig.beat * 0.5); }
    if (opts.wind && !flat) for (let i = 0; i < 26; i++) { const d = windAt(pos, sub), u = frac(t * 0.9 + h(i, 5)), y = 0.12 + h(i, 6) * 0.9, k = Math.sin(u * Math.PI); this.put('gust', d * (u - 0.5) * (W + 5), y, -(pos + 1 + h(i, 7) * 15 / L) * L, k * 1.1, 1, 1, 0, d > 0 ? 0 : Math.PI, 0, 0.9 + k * 0.5); }
    if (opts.twin && !flat) this.put('twin', -ball.x, ball.y + 0.32, -pos * L, 1, 1, 1, -pos * L * 3, 0, 0, 1.1 + sig.beat * 0.4);
    if (opts.swap > 0.02 && ball.vis) this.put('turn', ball.x, ball.y + 1.05, -pos * L, 0.95 * opts.swap, 1, 0.95 * opts.swap, 0.75, 0, 0, 1.2 + sig.beat * 0.4);
    const gz = -(c.rows + 6) * L; if (c.rows + 6 - pos < view) { this.put('goal', 0, 2.8, gz, 1, 1, 1, 0, 0, t * 0.4, 1.2 + sig.beat); this.put('goal', 0, 2.8, gz - 0.5, 0.86, 0.86, 1, 0, 0, -t * 0.6, 0.7); }
    this.tiles.count = n; send(this.tiles.instanceMatrix, n); send(this.tiles.instanceColor, n); send(this.aI, n);
    for (const k in this.im) { const i = this.im[k]; i.visible = i.count > 0; send(i.instanceMatrix, i.count); send(i.instanceColor, i.count); }
  }
  dispose() { this.g.traverse(o => { o.geometry?.dispose(); o.material?.dispose?.(); o.dispose?.(); }); }
}
