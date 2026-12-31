/* My Budget without a connection. build.mjs fills in the version and the files and writes this as /my-budget-sw.js.
   Online, the page itself always comes from the web, so a new version is never held back. Prices, headlines and what the person typed never pass through here.
   To take it away for good: take the line that registers it out of app.js, and publish this file with only
     self.addEventListener('activate', e => e.waitUntil(caches.keys().then(l => Promise.all(l.filter(k => k.startsWith('mb-app-')).map(k => caches.delete(k)))).then(() => self.registration.unregister())));  */
const NOW = 'mb-app-640e5ff0b8', FILES = ['/assets/ledger/icon-180.png', '/assets/ledger/icon-192.png', '/assets/ledger/icon-512.png', '/assets/ledger/icon-mask-512.png', '/assets/ledger/icon.svg', '/assets/ledger/manifest.json', '/assets/ledger/mb-52VND537.css', '/assets/ledger/mb-FVHHOGAO.js', '/assets/ledger/mb-FXWYX7W5.js', '/assets/ledger/mb-IQUPPKDV.js', '/assets/ledger/mb-Q3LGF6GX.js', '/assets/ledger/mb-SAD6W5SZ.js', '/assets/ledger/upload.css'], PAGE = '/my-budget', MADE = /\/assets\/ledger\/mb-[A-Z0-9]{8}\.(?:js|css)/g;
/* a page is only kept beside the very files it names: a newer page over older files would open empty */
const keep = async res => { const t = await res.clone().text(); if ((t.match(MADE) || ['none']).every(f => FILES.includes(f))) await (await caches.open(NOW)).put(PAGE, res); };
const saved = async () => (await (await caches.open(NOW)).match(PAGE)) || caches.match(PAGE);
self.addEventListener('install', e => e.waitUntil((async () => {
  const c = await caches.open(NOW); await c.addAll(FILES.map(f => new Request(f, { cache: f.includes('/mb-') ? 'default' : 'reload' })));
  const res = await fetch(new Request(PAGE, { cache: 'reload' })); if (res.ok && !res.redirected) await keep(res); await self.skipWaiting();
})()));
/* the version before this one stays, for a tab still open on it */
self.addEventListener('activate', e => e.waitUntil((async () => {
  const old = (await caches.keys()).filter(k => k.startsWith('mb-app-') && k !== NOW); await Promise.all(old.slice(0, -1).map(k => caches.delete(k))); await self.clients.claim();
})()));
/* the newest page, or the saved one when nothing has answered within four seconds */
async function page(e) {
  const net = fetch(e.request).then(res => { if (res.ok && !res.redirected) e.waitUntil(keep(res.clone()).catch(() => {})); return res; }); e.waitUntil(net.catch(() => {}));
  const slow = new Promise(r => setTimeout(r, 4000)).then(saved);
  try { return await Promise.race([net, slow.then(s => s || net)]); } catch (x) { const s = await saved(); if (s) return s; throw x; }
}
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  if (e.request.mode === 'navigate') { if (u.pathname === PAGE) e.respondWith(page(e)); return; }
  if (FILES.includes(u.pathname)) e.respondWith(caches.open(NOW).then(c => c.match(u.pathname)).then(r => r || fetch(e.request)));
  else if (u.pathname.startsWith('/assets/ledger/mb-')) e.respondWith(caches.match(u.pathname).then(r => r || fetch(e.request)));
});
