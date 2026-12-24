// 小物モデルを頂点カラー+発光値つきの1メッシュにまとめるための道具
import { T, bindGlobals } from './patch.js';
import { mergeGeometries, RoundedBoxGeometry } from '../../vendor/three.min.js';
const _c = new T.Color(), _m = new T.Matrix4(), _q = new T.Quaternion(), _e = new T.Euler(), _p = new T.Vector3(), _s = new T.Vector3();
export class Kit {
  constructor() { this.parts = []; }
  // o: {c色, g発光, p位置, r回転, s拡縮, flat, c2:上側の色(縦グラデーション), warp:頂点関数}
  add(geo, o = {}) {
    let g = geo.index ? geo.toNonIndexed() : geo; for (const k of Object.keys(g.attributes)) if (!['position', 'normal'].includes(k)) g.deleteAttribute(k);
    const P = g.attributes.position, n = P.count; if (o.warp) for (let i = 0; i < n; i++) { _p.fromBufferAttribute(P, i); o.warp(_p); P.setXYZ(i, _p.x, _p.y, _p.z); }
    const col = new Float32Array(n * 3), gl = new Float32Array(n).fill(o.g || 0); const a = new T.Color(o.c ?? 0xffffff), b = o.c2 !== undefined ? new T.Color(o.c2) : a; g.computeBoundingBox(); const y0 = g.boundingBox.min.y, yh = g.boundingBox.max.y - y0 || 1;
    for (let i = 0; i < n; i++) { _c.copy(a).lerp(b, (P.getY(i) - y0) / yh); col.set([_c.r, _c.g, _c.b], i * 3); }
    g.setAttribute('color', new T.BufferAttribute(col, 3)); g.setAttribute('aGlow', new T.BufferAttribute(gl, 1));
    const s = o.s ?? 1; _m.compose(_p.set(...(o.p || [0, 0, 0])), _q.setFromEuler(_e.set(...(o.r || [0, 0, 0]))), Array.isArray(s) ? _s.set(...s) : _s.set(s, s, s)); if (o.flat !== false || o.warp) g.computeVertexNormals(); g.applyMatrix4(_m); this.parts.push(g); return this;
  }
  box(w, h, d, o) { return this.add(new T.BoxGeometry(w, h, d), o); }
  rbox(w, h, d, r, o) { return this.add(new RoundedBoxGeometry(w, h, d, 2, r), { flat: false, ...o }); }
  cyl(r1, r2, h, n, o) { return this.add(new T.CylinderGeometry(r1, r2, h, n), o); }
  cone(r, h, n, o) { return this.add(new T.ConeGeometry(r, h, n), o); }
  sph(r, a, b, o) { return this.add(new T.SphereGeometry(r, a, b), { flat: false, ...o }); }
  ico(r, d, o) { return this.add(new T.IcosahedronGeometry(r, d), o); }
  oct(r, o) { return this.add(new T.OctahedronGeometry(r, 0), o); }
  tor(r, t, a, b, o, arc) { return this.add(new T.TorusGeometry(r, t, a, b, arc), { flat: false, ...o }); }
  lathe(pts, n, o) { if (o?.sm) pts = new T.SplineCurve(pts.map(p => new T.Vector2(...p))).getPoints(pts.length * 5).map(v => [Math.max(0, v.x), v.y]); return this.add(new T.LatheGeometry(pts.map(p => new T.Vector2(...p)), n), { flat: false, ...o }); }
  ext(shape, depth, o, bevel = 0) { const g = new T.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1, curveSegments: 10 }); g.translate(0, 0, -depth / 2); return this.add(g, o); }
  tri(pts, o) { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pts.flat(), 3)); g.computeVertexNormals(); return this.add(g, o); } // 薄い面(両面描画)
  tube(pts, r, n, m, o) { return this.add(new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(p => new T.Vector3(...p))), n, r, m), { flat: false, ...o }); }
  rep(n, f) { for (let i = 0; i < n; i++) f(this, i, i / n); return this; }
  build() {
    const g = mergeGeometries(this.parts), P = g.attributes.position, N = g.attributes.normal, a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3();
    // つぶれた面などで法線が0になった頂点は、陰影の計算が壊れるので面の向きで埋める
    for (let i = 0; i < N.count; i++) { if (Math.hypot(N.getX(i), N.getY(i), N.getZ(i)) > 1e-3) continue; const t = i - i % 3; a.fromBufferAttribute(P, t); b.fromBufferAttribute(P, t + 1).sub(a); c.fromBufferAttribute(P, t + 2).sub(a); b.cross(c); if (b.lengthSq() > 1e-14) b.normalize(); else b.set(0, 1, 0); N.setXYZ(i, b.x, b.y, b.z); }
    return weld(g);
  }
}
// 同じ頂点をまとめる。形も色も変えずに、GPUが計算する頂点の数だけを減らす
function weld(g) {
  const at = ['position', 'normal', 'color', 'aGlow'].map(k => g.attributes[k]), n = at[0].count, W = 10, src = new Int32Array(n * W); for (let i = 0; i < n; i++) { let o = i * W; for (const a of at) for (let k = 0; k < a.itemSize; k++) src[o++] = Math.round(a.array[i * a.itemSize + k] * 8192); }
  let cap = 1; while (cap < n * 2) cap <<= 1; const tab = new Int32Array(cap).fill(-1), ix = new Uint32Array(n), keep = []; for (let i = 0; i < n; i++) { const o = i * W; let h = 7; for (let k = 0; k < W; k++) h = Math.imul(h ^ src[o + k], 16777619) ^ (h >>> 13); h = (h ^ h >>> 15) & cap - 1; for (;;) { const j = tab[h]; if (j < 0) { tab[h] = keep.length; ix[i] = keep.length; keep.push(i); break; } const p = keep[j] * W; let k = 0; while (k < W && src[p + k] === src[o + k]) k++; if (k === W) { ix[i] = j; break; } h = h + 1 & cap - 1; } }
  const r = new T.BufferGeometry(), m = keep.length; for (const k in g.attributes) { const a = g.attributes[k], s = a.itemSize, d = new Float32Array(m * s); for (let j = 0; j < m; j++) for (let q = 0; q < s; q++) d[j * s + q] = a.array[keep[j] * s + q]; r.setAttribute(k, new T.BufferAttribute(d, s)); }
  r.setIndex(new T.BufferAttribute(m < 65536 ? new Uint16Array(ix) : ix, 1)); r.computeBoundingSphere(); return r;
}
export const kit = f => { const k = new Kit(); f(k); return k.build(); };
export function gearShape(R, r, teeth, hole) { // 歯車の輪郭
  const s = new T.Shape(); for (let i = 0; i < teeth; i++) { const a = i / teeth * Math.PI * 2, w = Math.PI / teeth; [[r, 0], [r, w * 0.9], [R, w * 1.15], [R, w * 1.75]].forEach(([q, d], k) => { const x = Math.cos(a + d) * q, y = Math.sin(a + d) * q; if (!i && !k) s.moveTo(x, y); else s.lineTo(x, y); }); } s.closePath();
  if (hole) { const h = new T.Path(); h.absarc(0, 0, hole, 0, Math.PI * 2, true); s.holes.push(h); } return s;
}
// 頂点カラー+発光の標準マテリアル。vert/frag で世界ごとの揺れや模様を足せる
export function propMat({ rough = 0.65, metal = 0, glow = 2.2, vert = '', frag = '', env = 1, side = T.FrontSide, transparent = false, opacity = 1, head = '', rim = 0, rimColor = 0xffffff, blending } = {}) {
  const m = new T.MeshStandardMaterial({ vertexColors: true, roughness: rough, metalness: metal, envMapIntensity: env, side, transparent, opacity }); if (blending) m.blending = blending; m.userData.uGlow = { value: glow };
  const rc = { value: new T.Color(rimColor) };
  m.onBeforeCompile = s => { bindGlobals(s); s.uniforms.uGlow = m.userData.uGlow; s.uniforms.uRimC = rc;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aGlow; varying float vGlow; varying vec3 vObj; varying float vSeed;\n' + head).replace('#include <begin_vertex>', `#include <begin_vertex>
      vGlow = aGlow; vObj = position; vSeed = 0.0;
      #ifdef USE_INSTANCING
      vSeed = fract( instanceMatrix[3].x * 0.317 + floor( instanceMatrix[3].z * 2.0 ) * 0.1137 );
      #endif
      ${vert}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uGlow; uniform vec3 uRimC; varying float vGlow; varying vec3 vObj; varying float vSeed;\n' + head).replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      float glowK = vGlow; ${frag}
      totalEmissiveRadiance += diffuseColor.rgb * glowK * uGlow; diffuseColor.rgb *= 1.0 - min( 0.85, glowK * 0.7 );
      ${rim ? `totalEmissiveRadiance += uRimC * pow( 1.0 - clamp( dot( normalize( vViewPosition ), normal ), 0.0, 1.0 ), 3.0 ) * ${rim.toFixed(2)};` : ''}`);
  };
  m.customProgramCacheKey = () => 'p' + vert + frag + head + rim; return m;
}
export const NOISE = `
float h11(float n){return fract(sin(n*127.1)*43758.5453);} float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
#ifdef KB_LITE
float fbm(vec2 p){ return vn(p)*.625+vn(p*2.03+17.)*.3125; }
#else
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*vn(p);p=p*2.03+17.;a*=.5;}return s;}
#endif
`;
