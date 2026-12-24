// 曲の検索と縛り。縛りは解除するまで保存され、一覧・前後の移動・おまかせ・オートの連続再生のすべてに効く
import { DIFFS, diffIx } from '../core/difficulty.js'; import { WORLDS } from '../core/format.js'; import { store, save } from './store.js'; import { $, $$, el, esc, ic } from './dom.js';
export const SHORT = 40, LV = [1, 36], BP = [60, 240]; const none = () => ({ ai: false, short: false, lv: [...LV], bpm: [0, 500] });
export const F = store.filter = { ...none(), ...store.filter }; if (!F.v) { F.v = 2; if (F.lv[1] >= 30) F.lv[1] = LV[1]; } /* EXPERTの上限が30だったころの保存 */ let word = '';
// 全角半角・大文字小文字・ひらがなカタカナの違いを無視する
export const norm = s => String(s || '').normalize('NFKC').toLowerCase().replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 96)).replace(/[\s・〜~_\-!！。、.]/g, '');
const lvOn = () => F.lv[0] > LV[0] || F.lv[1] < LV[1], bpOn = () => F.bpm[0] > 0 || F.bpm[1] < 500;
export const count = () => F.ai + F.short + lvOn() + bpOn(), active = () => count() > 0 || !!word;
const lvAt = (m, i) => m.lv?.[i] ?? (i === 1 ? m.level : null), inLv = v => v != null && v >= F.lv[0] && (v <= F.lv[1] || F.lv[1] === LV[1]);
// レベル縛り中に選べる難易度。locked=まだ開いていない難易度かどうか
export const allows = (m, d) => !lvOn() || d !== 'm' && inLv(lvAt(m, diffIx(d))); // MASTERは別の階級なので、レベル縛り中は出さない
// 希望の難易度が範囲の外なら、範囲に入る一番近い難易度へ寄せる
export function diffIn(m, want, locked) {
  const w = diffIx(want), ok = DIFFS.map((q, i) => i).filter(i => !locked(m, DIFFS[i].id)); if (!lvOn()) return null; const a = ok.filter(i => inLv(lvAt(m, i))).sort((p, q) => Math.abs(p - w) - Math.abs(q - w)); return a.length ? DIFFS[a[0]].id : null;
}
export function pass(m, locked) {
  if (F.ai && m.ai) return false; if (F.short && !(m.seconds <= SHORT)) return false; if (bpOn() && (m.bpm < F.bpm[0] || m.bpm > F.bpm[1])) return false; if (lvOn() && !diffIn(m, 'n', locked)) return false;
  if (word) { const h = m.nk ||= norm(m.title) + '|' + norm(m.artist) + '|' + norm(WORLDS.find(w => w.id === m.world)?.name); if (!h.includes(word)) return false; } return true;
}
export const whyEmpty = (L, locked) => lvOn() && L.some(m => locked(m, 'x') && inLv(lvAt(m, 3))) ? 'この範囲のEXPERTは、同じ曲のHARDで60%まで進むと開きます。' : '条件を少し広げてみてください。';
export const html = () => `<div class="bar2"><label class="find">${ic('find')}<input type="text" id="q" enterkeyhint="search" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="曲名・アーティストで探す" aria-label="曲名で検索"><button class="clr" aria-label="検索を消す" hidden>${ic('x')}</button></label><button class="tile sm fbtn" id="bfil" aria-expanded="false">${ic('funnel')}しぼる<i class="bdg" hidden></i></button></div><div class="locks" aria-live="polite" hidden></div><div class="fp" hidden></div>`;
const bpS = v => v <= BP[0] ? 0 : v >= BP[1] ? 500 : v, bpV = v => Math.max(BP[0], Math.min(BP[1], v)), dual = (k, a, b, x, y) => `<div class="dual" data-dual="${k}"><i></i><input type="range" min="${a}" max="${b}" value="${x}" aria-label="下限"><input type="range" min="${a}" max="${b}" value="${y}" aria-label="上限"></div>`;
const tx = { lv: () => F.lv[1] === LV[1] ? `Lv ${F.lv[0]} 〜` : F.lv[0] === F.lv[1] ? `Lv ${F.lv[0]}` : `Lv ${F.lv[0]} – ${F.lv[1]}`, bpm: () => F.bpm[0] <= 0 && F.bpm[1] >= 500 ? 'すべて' : F.bpm[0] <= 0 ? `〜 ${F.bpm[1]}` : F.bpm[1] >= 500 ? `${F.bpm[0]} 〜` : `${F.bpm[0]} – ${F.bpm[1]}` };
// ch: 条件が変わった時に呼ぶ  n: いま何曲あるか
export function mount({ change, size, sound }) {
  const pan = $('.fp'), btn = $('#bfil'), q = $('#q'), clr = $('.clr'), go = () => { save(); paint(); change(); };
  const bar = () => $$('.dual', pan).forEach(d => { const [a, b] = $$('input', d), s = v => (v - a.min) / (a.max - a.min) * 100, l = s(+a.value), r = s(+b.value); d.firstChild.style.cssText = `left:${l}%;right:${100 - r}%`; a.style.zIndex = l > 60 ? 3 : 1; });
  const paint = () => {
    const n = count(), bd = $('.bdg', btn); bd.hidden = !n; bd.textContent = n; btn.classList.toggle('lit', n > 0); clr.hidden = !word; const lk = $('.locks'), chips = [F.ai && ['ai', 'AI楽曲なし'], F.short && ['short', `${SHORT}秒以下`], lvOn() && ['lv', tx.lv()], bpOn() && ['bpm', `BPM ${tx.bpm()}`]].filter(Boolean); lk.hidden = !chips.length;
    const h = chips.map(([k, t]) => `<button data-un="${k}" aria-label="${esc(t)}を解除">${t}${ic('x')}</button>`).join('') + (chips.length ? `<span class="cnt"></span><button class="all" data-un="all">すべて解除</button>` : ''); if (lk.dataset.h !== h) { lk.dataset.h = h; lk.innerHTML = h; } const c = $('.cnt', lk), s = size(); if (c) c.textContent = `${s}曲`;
    if (!pan.hidden) { for (const k of ['ai', 'short']) $(`[data-f=${k}]`, pan).checked = F[k]; $('.olv', pan).textContent = lvOn() ? tx.lv() : 'すべて'; $('.obp', pan).textContent = tx.bpm(); const g = $('.fok', pan); g.innerHTML = `<b>${s}</b>曲を見る`; bar(); }
  };
  const open = on => { if (on === !pan.hidden) return; sound(on ? '' : 'back'); btn.setAttribute('aria-expanded', on); if (!on) { pan.hidden = true; return; }
    pan.innerHTML = `<label class="fr"><span>AI作曲を表示しない<small>マイコースから、アプリの作曲機能で作った曲を隠す</small></span><input class="sw" type="checkbox" data-f="ai"></label><label class="fr"><span>ショートソング限定<small>${SHORT}秒以下の曲だけにする</small></span><input class="sw" type="checkbox" data-f="short"></label>
      <div class="fr v"><span>レベル縛り<b class="olv"></b></span>${dual('lv', LV[0], LV[1], F.lv[0], F.lv[1])}</div><div class="fr v"><span>BPM縛り<b class="obp"></b></span>${dual('bpm', BP[0], BP[1], bpV(F.bpm[0]), bpV(F.bpm[1]))}</div><p>解除するまで、おまかせや曲送りでもこの中からしか出ません。</p><div class="fb"><button class="tile" data-un="all">すべて解除</button><button class="tile pri fok"></button></div>`; pan.hidden = false; paint(); };
  pan.addEventListener('input', e => { const t = e.target, d = t.closest('.dual'); if (t.dataset.f) { F[t.dataset.f] = t.checked; sound(); return go(); } if (!d) return; const [a, b] = $$('input', d); if (+a.value > +b.value) t === a ? b.value = a.value : a.value = b.value; F[d.dataset.dual] = d.dataset.dual === 'lv' ? [+a.value, +b.value] : [bpS(+a.value), bpS(+b.value)]; paint(); clearTimeout(pan.t); pan.t = setTimeout(go, 160); });
  const un = e => { const b = e.target.closest('[data-un]'); if (!b) return e.target.closest('.fok') ? open(false) : 0; const z = none(), k = b.dataset.un; sound('back'); if (k === 'all') Object.assign(F, z); else F[k] = z[k]; if (!pan.hidden) { pan.hidden = true; open(true); } go(); };
  pan.onclick = un; $('.locks').onclick = un; btn.onclick = () => open(pan.hidden); let tm; q.oninput = () => { word = norm(q.value); clr.hidden = !word; clearTimeout(tm); tm = setTimeout(() => { paint(); change(true); }, 90); }; clr.onclick = () => { q.value = ''; word = ''; go(); q.focus(); };
  q.onkeydown = e => { if (e.key === 'Escape') { q.value = ''; word = ''; go(); q.blur(); } else if (e.key === 'Enter') { q.blur(); change(); } }; addEventListener('pointerdown', e => { if (!pan.hidden && !e.target.closest('.fp,#bfil')) open(false); }); void el;
  return { paint, close: () => open(false), clear: () => { q.value = ''; word = ''; Object.assign(F, none()); go(); } };
}
