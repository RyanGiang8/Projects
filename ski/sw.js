/* Lets the app open with no signal, with the hills already looked at. Online, the page itself always comes from the network, so a new version shows at once. */
const HOME = "/ski", BASE = "/ski/", V = "90396240", FILES = ["assets/About-Cbg2Svb9.js","assets/Compare-e1WEH-uw.js","assets/Map-x6jRkLUd.js","assets/Mountain-Ijj2wQeD.js","assets/MountainView-CyvgAc72.js","assets/Trip-Y7FR4xNb.js","assets/board-BpAzFPxH.js","assets/controls-BKw5e0ck.js","assets/dataVersion-CpzvyCrO.js","assets/far.worker-CIe_TrSl.js","assets/index-B1ZNwG09.js","assets/index-BxlBzfWB.css","assets/jsx-runtime-DXIY11LY.js","assets/keys-WWcxXMzp.js","assets/match-CIeZdzPQ.js","assets/places-CGa4vAIt.js","assets/prep.worker-Bkn_TjT3.js","assets/radio-canada-latin-wght-normal-BGvq9k3d.woff2","assets/rank-D94jfF9F.js","assets/ribbons-Csf6m5Au.js","assets/three-BQa5mDAt.js","assets/trip-CaIRw-_E.js","assets/ui-DnVL0tqA.css","assets/units-DIb8hEAw.js","assets/verdict-DUwuk7fK.js","assets/weather-CfbNfuet.js","assets/winter.worker-7ziyXr8q.js","assets/wood-D8GtAvLz.js"], APP = `hw-app-${V}`, DATA = 'hw-data', ART = 'hw-art', MOST = { [DATA]: 80, [ART]: 90 };
self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil((async () => { const c = await caches.open(APP); await c.add(new Request(HOME, { cache: 'reload' })); await Promise.allSettled(FILES.map((f) => c.add(BASE + f))); })()); });
// The version before this one stays, for a page still open on it.
self.addEventListener('activate', (e) => e.waitUntil((async () => { const old = (await caches.keys()).filter((k) => k.startsWith('hw-app-') && k !== APP); await Promise.all(old.slice(0, -1).map((k) => caches.delete(k))); await self.clients.claim(); })()));

async function keep(name, req, res) {
  if (res.status !== 200 || res.type !== 'basic') return;
  try { const c = await caches.open(name); await c.put(req, res); const all = await c.keys(); await Promise.all(all.slice(0, Math.max(0, all.length - MOST[name])).map((k) => c.delete(k))); } catch { /* storage full: carry on without */ }
}
const first = async (name, e) => { const hit = await caches.match(e.request); if (hit) return hit; const res = await fetch(e.request); e.waitUntil(keep(name, e.request, res.clone())); return res; };
/** The newest page, or the saved one when there is no answer within a few seconds. */
async function page(e) {
  const saved = async () => (await (await caches.open(APP)).match(HOME)) ?? caches.match(HOME), net = fetch(e.request).then((res) => { if (res.status === 200) { const copy = res.clone(); e.waitUntil(caches.open(APP).then((c) => c.put(HOME, copy)).catch(() => {})); } return res; });
  e.waitUntil(net.catch(() => {}));
  const slow = new Promise((r) => setTimeout(r, 4000)).then(saved);
  try { return await Promise.race([net, slow.then((s) => s ?? net)]); } catch (x) { const s = await saved(); if (s) return s; throw x; }
}
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  if (e.request.mode === 'navigate') { if (u.pathname === HOME || u.pathname === BASE) e.respondWith(page(e)); return; }
  if (!u.pathname.startsWith(BASE)) return; const p = u.pathname.slice(BASE.length);
  if (p.startsWith('assets/')) e.respondWith(caches.match(e.request).then((hit) => hit ?? fetch(e.request)));
  else if (p.startsWith('data/') && u.searchParams.has('v')) e.respondWith(first(DATA, e)); // named by its contents, so a saved copy is never out of date
  else if (p.startsWith('art/')) e.respondWith(fetch(e.request).then((res) => { e.waitUntil(keep(ART, e.request, res.clone())); return res; }, async (x) => { const hit = await caches.match(e.request); if (hit) return hit; throw x; }));
});
