// 画面の手ざわり。押した所からはじける欠片、場面の切り替わりで走るタイルの幕、数字の回転。3Dの描画には触れず、合成だけで動くものに限る
import { $, el } from './dom.js';
const H = document.documentElement, still = matchMedia('(prefers-reduced-motion:reduce)'), calm = { get matches() { return still.matches || H.dataset.fx === 'min'; } };
// 欠片の形は世界ごと: 花びら・折り紙・泡・歯・四角・氷・菱・粒・星・火花・頁・星
const CUT = { garden: 'ellipse(50% 30%)', paper: 'polygon(0 0,100% 30%,40% 100%)', abyss: 'circle(50%)', clock: 'polygon(30% 0,70% 0,70% 30%,100% 30%,100% 70%,70% 70%,70% 100%,30% 100%,30% 70%,0 70%,0 30%,30% 30%)', neon: 'polygon(0 35%,100% 35%,100% 65%,0 65%)', aurora: 'polygon(50% 0,72% 50%,50% 100%,28% 50%)', dune: 'polygon(50% 0,100% 50%,50% 100%,0 50%)', candy: 'circle(42%)', orbit: 'polygon(50% 0,60% 40%,100% 50%,60% 60%,50% 100%,40% 60%,0 50%,40% 40%)', forge: 'polygon(45% 0,60% 0,56% 100%,48% 100%)', library: 'polygon(0 10%,90% 0,100% 90%,10% 100%)', circus: 'polygon(50% 0,63% 36%,100% 38%,70% 60%,81% 100%,50% 76%,19% 100%,30% 60%,0 38%,37% 36%)' };
const lay = document.createElement('div'); lay.id = 'juice'; lay.setAttribute('aria-hidden', 'true'); document.body.append(lay);
export function pop(x, y, n = 9, r = 58, col) {
  if (calm.matches || lay.childElementCount > 90) return; const cut = CUT[H.dataset.w] || CUT.dune, cs = col || ['var(--b)', 'var(--a)', '#fff'];
  for (let i = 0; i < n; i++) { const p = document.createElement('i'), a = i / n * 6.283 + Math.random() * 0.6, d = r * (0.6 + Math.random() * 0.7), s = 7 + Math.random() * 11; p.style.cssText = `left:${x - s / 2}px;top:${y - s / 2}px;width:${s}px;height:${s}px;background:${cs[i % cs.length]};clip-path:${cut}`; lay.append(p);
    p.animate([{ transform: `rotate(${a}rad) scale(.3)`, opacity: 1 }, { transform: `translate(${Math.cos(a) * d}px,${Math.sin(a) * d}px) rotate(${a * 3}rad) scale(1)`, opacity: 1, offset: 0.55 }, { transform: `translate(${Math.cos(a) * d * 1.2}px,${Math.sin(a) * d * 1.2 + 16}px) rotate(${a * 5}rad) scale(0)`, opacity: 0 }], { duration: 420 + Math.random() * 200, easing: 'cubic-bezier(.1,.8,.4,1)' }).onfinish = () => p.remove(); }
}
export const popAt = (e, n, r) => { const b = e?.getBoundingClientRect?.(); if (b?.width) pop(b.left + b.width / 2, b.top + b.height / 2, n, r); };
// タイルの幕。閉じる→(読み込み)→開く
let cur = null; export function curtain(shut) {
  if (calm.matches) return Promise.resolve(); if (shut) { cur?.remove(); cur = el(`<div class="curt">${'<i></i>'.repeat(7)}</div>`); document.body.append(cur); }
  const c = cur; if (!c) return Promise.resolve(); if (!shut) cur = null; const A = [...c.children].map((q, i) => q.animate(shut ? [{ transform: 'translateY(102%)' }, { transform: 'none' }] : [{ transform: 'none' }, { transform: 'translateY(-102%)' }], { duration: 230, delay: i * 26, fill: 'both', easing: shut ? 'cubic-bezier(.3,0,.2,1)' : 'cubic-bezier(.6,0,.4,1)' }));
  return Promise.race([A.at(-1).finished.catch(() => { }), new Promise(ok => setTimeout(ok, 480))]).then(() => { if (!shut) c.remove(); });
}
export const replay = (e, k) => { if (!e) return; e.classList.remove(k); void e.offsetWidth; e.classList.add(k); };
addEventListener('pointerdown', e => { const b = e.target.closest?.('.tile,.song,.diffs button,.seg button,.tabs button,.locks button,.moods button,.skin'); if (!b || b.disabled || b.closest('#hud')) return; pop(e.clientX, e.clientY, b.matches('.pri') ? 14 : 8, b.matches('.pri') ? 92 : 50); }, { passive: true }); void $;
