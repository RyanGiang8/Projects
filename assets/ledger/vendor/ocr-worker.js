/* My Budget: starts tesseract's worker. Its engine is stored as text inside its own script and unpacked with fetch('data:...'),
   which the site's content policy refuses, so that one step is done here instead. Everything else passes through. */
const net = self.fetch.bind(self);
self.fetch = (url, opt) => {
  if (typeof url !== 'string' || !url.startsWith('data:')) return net(url, opt);
  const s = atob(url.slice(url.indexOf(',') + 1)), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
  return Promise.resolve(new Response(b, { headers: { 'Content-Type': 'application/wasm' } }));
};
importScripts('worker.min.js');
