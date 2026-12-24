// ボールと軌跡の見本。その場で描くと1つ0.1秒ほどかかり、一覧を開くと全部で数秒固まるので、描いた画像を assets/balls/ に入れてある。
// まだ画像のない新しいボールだけ、ゲームと同じレンダラーでその場で描く。見た目を変えた時は、draw() の結果を webp で入れ直す
import { T } from '../game/patch.js'; import { Ball, trailMat } from '../game/ball.js'; import { TRAILS } from '../game/trails.js';
const cache = new Map(), N = 176; let S;
function stage(engine) {
  if (S) return S; const sc = new T.Scene(), cm = new T.PerspectiveCamera(24, 1, 0.1, 20), b = new Ball(2); cm.position.set(0, 0.3, 2.15); cm.lookAt(0, 0, 0); sc.add(new T.HemisphereLight(0xffffff, 0x8090b0, 1.6)); const dl = new T.DirectionalLight(0xffffff, 2.6); dl.position.set(-1.5, 2.4, 2); sc.add(dl, b.mesh);
  const u = { col: { value: new T.Color('#fff') }, k: { value: 1.35 } }, pl = new T.Mesh(new T.PlaneGeometry(1, 1), null); pl.scale.set(-1.05, 0.34, 1); pl.position.set(-0.2, -0.02, -0.02); sc.add(pl);
  return S = { sc, cm, b, pl, u, rt: new T.WebGLRenderTarget(N, N, { samples: 4, type: T.UnsignedByteType }), px: new Uint8Array(N * N * 4) };
}
const BAKED = new Set('aurora beach brass choco circuit comet corona crest crown dice disco eclipse galaxy ink kaleido koi koro lava melon mikan moss neon pearl pulse sakura soda stained star1 storm t-auto t-beat t-bubble t-check t-comet t-dash t-flame t-gold t-grape t-mint t-petal t-rainbow t-red t-twin t-wave t-white tide void wood yarn'.split(' '));
export function thumb(engine, id) { const n = id.replace(':', '-'); return BAKED.has(n) ? `assets/balls/${n}.webp` : draw(engine, id); }
export function draw(engine, id) {
  if (cache.has(id)) return cache.get(id); const s = stage(engine), r = engine.r, tr = id.startsWith('t:'); s.sc.environment = engine.scene.environment;
  if (tr) { const t = TRAILS.find(t => t.id === id.slice(2)); s.pl.material?.dispose?.(); s.pl.material = trailMat(t, s.u); s.pl.scale.y = 0.26 * t.w; s.pl.visible = true; s.b.setSkin('pearl'); s.b.mesh.scale.setScalar(0.5); s.b.mesh.position.set(0.3, 0, 0); s.u.col.value.set(engine.def?.trail || '#ffffff'); }
  else { s.pl.visible = false; s.b.setSkin(id); s.b.mesh.scale.setScalar(1); s.b.mesh.position.set(0, 0, 0); s.b.mesh.rotation.set(0.5, 0.3, 0.35); }
  const cc = r.getClearColor(new T.Color()).clone(), ca = r.getClearAlpha(); r.setRenderTarget(s.rt); r.setClearColor(0, 0); r.clear(); r.render(s.sc, s.cm); r.readRenderTargetPixels(s.rt, 0, 0, N, N, s.px); r.setRenderTarget(null); r.setClearColor(cc, ca);
  const c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d'), im = x.createImageData(N, N), g = i => 255 * Math.pow(Math.min(1, i), 1 / 2.2);
  for (let y = 0; y < N; y++) for (let i = 0; i < N; i++) { const a = (y * N + i) * 4, o = ((N - 1 - y) * N + i) * 4, al = s.px[a + 3] / 255; if (al > 0) { for (let q = 0; q < 3; q++) im.data[o + q] = g(s.px[a + q] / 255 / al); im.data[o + 3] = al * 255; } }
  x.putImageData(im, 0, 0); const url = c.toDataURL(); cache.set(id, url); return url;
}
