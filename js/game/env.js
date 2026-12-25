// 世界の実行環境: 空・光・霧・背景の無限スクロール・粒子
import { T, G, bindGlobals } from './patch.js';
import { NOISE } from './kit.js';
import { mulberry } from '../core/format.js';
export const rgb = h => { const c = new T.Color(h); return `vec3(${c.r.toFixed(4)},${c.g.toFixed(4)},${c.b.toFixed(4)})`; };
// 使った分だけをGPUへ送る
export const send = (a, n) => { a.clearUpdateRanges(); if (n) { a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; } };
const lerpC = (o, a, b, t) => o.copy(a).lerp(b, t);
const _m = new T.Matrix4(), _q = new T.Quaternion(), _e = new T.Euler(), _p = new T.Vector3(), _s = new T.Vector3();
export class Env {
  constructor(def, quality) {
    this.def = def; this.q = quality; this.group = new T.Group(); this.scat = []; this.followers = []; this.ticks = []; this.disposables = [];
    const C = this.C = {}; for (const k in def.colors) C[k] = def.colors[k].map(c => new T.Color(c));
    this.fog = new T.FogExp2(C.fog[0].clone(), def.fog[0]);
    this.hemi = new T.HemisphereLight(C.hemiSky[0], C.hemiGround[0], 1); this.sun = new T.DirectionalLight(C.sun[0], 1); this.sun.castShadow = true;
    const s = this.sun.shadow; s.mapSize.set(...(quality > 1 ? [2048, 2048] : [1024, 1024])); Object.assign(s.camera, { left: -9, right: 9, top: 14, bottom: -12, near: 1, far: 50 }); s.bias = -0.0006; s.normalBias = 0.03; s.radius = 3;
    this.group.add(this.hemi, this.sun, this.sun.target);
    this.skyMat = new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, fog: false, vertexShader: '#define KB_NOTIME\n#include <common>\nvarying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position,1.); gl_Position = p.xyww; }', fragmentShader: `#include <common>\nvarying vec3 vD; ${NOISE} ${def.sky} void main(){ gl_FragColor = vec4(max(sky(normalize(vD)), 0.), 1.); }` });
    this.sky = new T.Mesh(new T.SphereGeometry(10, 48, 32), this.skyMat); this.sky.frustumCulled = false; this.sky.renderOrder = 10; /* 物で隠れる所の空は計算しない */ this.group.add(this.sky);
    def.build(this); this.group.position.y = -1.6; // 景色より道を高く通し、見下ろす形にする
  }
  // z方向に等間隔で並べ、カメラに合わせて使い回す背景物
  scatter({ geo, mat, every, range = 150, back = 12, place, move, par = 1, cast = false, grow = 25, order }) {
    const n = Math.ceil((range + back) / every) + 2, m = new T.InstancedMesh(geo, mat, n); m.frustumCulled = false; m.castShadow = cast && this.q > 0; if (order) m.renderOrder = order; m.instanceMatrix.setUsage(T.DynamicDrawUsage); this.group.add(m);
    this.scat.push({ m, every, range, back, place, move, par, n, grow, cache: new Map(), seed: this.scat.length * 977 + 5 }); return m;
  }
  add(mesh, follow = {}) { mesh.frustumCulled = false; this.group.add(mesh); this.followers.push({ mesh, x: mesh.position.x, y: mesh.position.y, z: mesh.position.z, kx: follow.x ?? 0.9, kz: follow.z ?? 1 }); return mesh; }
  tick(f) { this.ticks.push(f); }
  // 画面を満たす粒子。カメラ周囲の箱の中を巡回する
  points({ n, box = [40, 24, 80], size = 0.2, colors = ['#fff'], vel = [0, 0, 0], sway = 0, shape = 'smoothstep(.5,.1,length(p))', glow = 1, add = false, center = [0, 4, -28], opacity = 1, twinkle = 0 }) {
    n = Math.round(n * [0.35, 0.7, 1][this.q]); const g = new T.BufferGeometry(), r = mulberry(n + this.scat.length), P = new Float32Array(n * 3), A = new Float32Array(n * 4), Cc = new Float32Array(n * 3), cs = colors.map(c => new T.Color(c));
    for (let i = 0; i < n; i++) { P.set([r() * box[0], r() * box[1], r() * box[2]], i * 3); A.set([r(), 0.5 + r(), r() * 6.28, r()], i * 4); const c = cs[Math.floor(r() * cs.length)]; Cc.set([c.r * glow, c.g * glow, c.b * glow], i * 3); }
    g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('a', new T.BufferAttribute(A, 4)); g.setAttribute('color', new T.BufferAttribute(Cc, 3));
    const u = { cam: { value: new T.Vector3() }, box: { value: new T.Vector3(...box) }, vel: { value: new T.Vector3(...vel) }, ctr: { value: new T.Vector3(...center) }, px: { value: 500 }, op: { value: opacity } };
    const m = new T.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, blending: add ? T.AdditiveBlending : T.NormalBlending, vertexShader: `#include <common>\nattribute vec4 a; attribute vec3 color; varying vec3 vC; varying float vA; varying float vR; uniform vec3 cam, box, vel, ctr; uniform float px; void main(){ vec3 q = position + vel*uTime*a.y; q += ${sway.toFixed(2)}*vec3(sin(uTime*1.3*a.y+a.z), sin(uTime*.9*a.y+a.z*2.), cos(uTime*1.1*a.y+a.z)); vec3 b = cam + ctr; vec3 transformed = b + mod(q - b, box) - box*.5; vec3 e = abs(transformed - b)/(box*.5); vA = smoothstep(1.,.8,max(e.x,max(e.y,e.z))); vA *= 1. - ${twinkle.toFixed(2)}*(.5+.5*sin(uTime*3.*a.y+a.z*9.)); vC = color; vR = a.z + uTime*(a.x-.5)*4.; #include <project_vertex>\n gl_PointSize = px*${size.toFixed(3)}*(.6+a.w*.8)/max(.5,-mvPosition.z); vA *= smoothstep(.6, 2.5, -mvPosition.z); }`.replace('#include <project_vertex>', '\n#include <project_vertex>'), fragmentShader: `varying vec3 vC; varying float vA, vR; uniform float op; void main(){ vec2 p = gl_PointCoord-.5; float cs=cos(vR), sn=sin(vR); vec2 r = mat2(cs,-sn,sn,cs)*p; float s = ${shape}; if (s*vA < .01) discard; gl_FragColor = vec4(vC, s*vA*op); }` });
    const o = new T.Points(g, m); o.frustumCulled = false; o.renderOrder = 5; this.group.add(o); this.tick((e, cam) => { u.cam.value.set(cam.position.x * 0.8, 0, cam.position.z); u.px.value = e.viewH * 1.1; }); this.tick((e, cam, t, dt, sig) => g.setDrawRange(0, Math.ceil(n * (sig.parts ?? 1)))); return o;
  }
  update(cam, ballZ, t, dt, sig) {
    const d = this.def, k = sig.mood, C = this.C, L = d.light; this.viewH = sig.viewH;
    lerpC(this.fog.color, C.fog[0], C.fog[1], k); this.fog.density = d.fog[0] + (d.fog[1] - d.fog[0]) * k;
    lerpC(this.hemi.color, C.hemiSky[0], C.hemiSky[1], k); lerpC(this.hemi.groundColor, C.hemiGround[0], C.hemiGround[1], k); lerpC(this.sun.color, C.sun[0], C.sun[1], k);
    this.hemi.intensity = L.hemi[0] + (L.hemi[1] - L.hemi[0]) * k; this.sun.intensity = (L.sun[0] + (L.sun[1] - L.sun[0]) * k) * (1 + sig.beat * (L.pulse || 0));
    const z = ballZ - 7; this.sun.target.position.set(0, 0, z); this.sun.position.set(L.dir[0] * 22, L.dir[1] * 22, z + L.dir[2] * 22); this.sky.position.copy(cam.position);
    for (const f of this.followers) f.mesh.position.set(f.x + cam.position.x * f.kx, f.y, f.z + cam.position.z * f.kz);
    const few = (sig.deco ?? 1) < 0.3; /* 演出「最小」: 背景の飾りを半分に間引く(左右の対ごと) */
    for (const s of this.scat) {
      const cz = cam.position.z * s.par, off = cam.position.z * (1 - s.par), i0 = Math.ceil((-cz - s.back) / s.every); let c = 0;
      for (let i = i0; c < s.n; i++) {
        const dist = i * s.every + cz; if (dist > s.range) break; let o = s.cache.get(i);
        if (!o) { const r = mulberry((i * 2654435761 ^ s.seed * 40503) >>> 0); r(); o = { x: 0, y: 0, z: 0, s: 1, rx: 0, ry: 0, rz: 0, u: r(), i }; if (s.place(i, r, o) === false) o.skip = true; o.y0 = o.y; o.x0 = o.x; o.s0 = o.s; s.cache.set(i, o); if (s.cache.size > s.n * 2) for (const q of s.cache.keys()) if (q < i0 - 2) s.cache.delete(q); }
        if (o.skip || (few && (i >> 1) & 1)) continue; if (s.move) s.move(o, t, sig, dist); let g = s.grow ? Math.min(1, (s.range - dist) / s.grow) : 1; g = g * g * (3 - 2 * g); const a = o.s;
        _p.set(o.x, o.y, -i * s.every + o.z + off); _q.setFromEuler(_e.set(o.rx, o.ry, o.rz)); Array.isArray(a) ? _s.set(a[0] * g, a[1] * g, a[2] * g) : _s.setScalar(a * g); s.m.setMatrixAt(c++, _m.compose(_p, _q, _s));
      }
      s.m.count = c; s.m.visible = c > 0; send(s.m.instanceMatrix, c);
    }
    for (const f of this.ticks) f(this, cam, t, dt, sig);
  }
  // 反射用の環境マップ
  envMap(renderer) { const s = new T.Scene(); const sky = new T.Mesh(this.sky.geometry, this.skyMat); sky.frustumCulled = false; s.add(sky); const pm = new T.PMREMGenerator(renderer); const v = G.uMood.value; G.uMood.value = 0.45; const cm = this.skyMat.vertexShader; const rt = pm.fromScene(s, 0.03, 0.1, 100); G.uMood.value = v; pm.dispose(); this.rt = rt; return rt.texture; }
  dispose() { this.rt?.dispose(); this.group.traverse(o => { o.geometry?.dispose(); if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => m.dispose()); o.dispose?.(); }); }
}
// 波・地面など、ワールド座標でGLSLを書く平面
export function planeMat(frag, { uniforms = {}, vert = '', transparent = false, add = false } = {}) {
  return new T.ShaderMaterial({ uniforms: { ...T.UniformsUtils.clone(T.UniformsLib.fog), ...uniforms }, fog: true, transparent, depthWrite: !transparent, blending: add ? T.AdditiveBlending : T.NormalBlending, side: T.DoubleSide,
    vertexShader: `#include <common>\n#include <fog_pars_vertex>\nvarying vec3 vW; varying vec2 vU; ${NOISE} void main(){ vU = uv; vec3 transformed = position; vec4 wp = modelMatrix*vec4(transformed,1.); vW = wp.xyz; ${vert}\n#include <project_vertex>\n#include <fog_vertex>\n}`,
    fragmentShader: `#include <common>\n#include <fog_pars_fragment>\nvarying vec3 vW; varying vec2 vU; ${NOISE} void main(){ vec4 c = vec4(1.); ${frag}\n gl_FragColor = c;\n#include <fog_fragment>\n}` });
}
