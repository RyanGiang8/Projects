/* Lets the app open with no signal, with the hills already looked at. Online, the page itself always comes from the network, so a new version shows at once. */
const HOME = "/ski", BASE = "/ski/", V = "eb16ff4b", FILES = ["assets/About-Dj-wmrjI.js","assets/Compare-bwTzag1a.js","assets/Mountain-DNDI-Rxb.js","assets/MountainView-Br5XcOFa.js","assets/RegionView-BTFkPtLB.css","assets/RegionView-D6-H8CUn.js","assets/Trip-CqxWZ4PN.js","assets/board-BpAzFPxH.js","assets/controls-v7-2hhaB.js","assets/dataVersion-CNYAyVzk.js","assets/index-DhvKE4cK.js","assets/index-aGx1J6Bh.css","assets/jsx-runtime-DXIY11LY.js","assets/places-BDc-GwAw.js","assets/plan-AQfpHYr1.js","assets/prep.worker-BrF0lwh7.js","assets/radio-canada-big-latin-wght-normal-B3Cei0Yn.woff2","assets/radio-canada-latin-wght-normal-BGvq9k3d.woff2","assets/rank-BjJXJrpI.js","assets/three-BWmE2_UG.js","assets/trip-B0HsguvM.js","assets/ui-If1i3-sa.css","assets/units-CWkaJqMs.js","assets/verdict-CWSBGbb8.js","assets/weather-CfbNfuet.js","assets/wood-DfzCkXIr.js"], APP = `hw-app-${V}`, DATA = 'hw-data', ART = 'hw-art', MOST = { [DATA]: 80, [ART]: 90 };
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
