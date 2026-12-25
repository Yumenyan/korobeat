// 一度開いた画面とコースはオフラインでも遊べるようにする。常に新しい版を優先し、つながらない時だけ控えを使う。
const NAME = 'korobeat-v15';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('korobeat-') && n !== NAME).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const r = e.request; if (r.method !== 'GET' || r.headers.has('range') || new URL(r.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(NAME);
    try { const res = await fetch(r, /\.(js|css|json)$/.test(new URL(r.url).pathname) ? { cache: 'no-cache' } : undefined); /* 更新直後に新旧のファイルが混ざらないよう、変わっていないかを毎回たずねる */ if (res.status === 200) { const copy = res.clone(); e.waitUntil(c.put(r, copy).catch(() => { })); } return res; }
    catch (err) { const hit = await c.match(r, { ignoreSearch: true }) || (r.mode === 'navigate' && await c.match('./')); if (hit) return hit; throw err; }
  })());
});
