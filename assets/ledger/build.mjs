/* My Budget: joins and shrinks the app into a few files and writes my-budget.html from page.html, and about-my-budget.html from about.html.
   Run after any change here:  node assets/ledger/build.mjs        (add "plain" to write a page that loads the files as they are)
   Every made file is named after its contents, so a phone can keep it for good and a new version is never mixed with an old one. */
import { readFile, writeFile, readdir, unlink } from 'node:fs/promises'; import { createHash } from 'node:crypto'; import { createRequire } from 'node:module'; import path from 'node:path'; import os from 'node:os';
const here = import.meta.dirname, root = path.resolve(here, '../..'), plain = process.argv[2] === 'plain', CSS = ['ledger', 'screens', 'news', 'move'];
const { build } = createRequire(process.env.ESBUILD || path.join(os.homedir(), 'Desktop/Vantage/package.json'))('esbuild');
/* what a first visit asks prices for: the sample's holdings and watch list, then the board */
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
const S = await import('./store.js'), { boardFor } = await import('./tickers.js'), { US_ZONE } = await import('./region.js');
const listFor = where => { const d = S.sample(where); return [...new Set([...d.holdings.map(h => h.symbol), ...d.watch, ...d.alerts.map(a => a.symbol), ...boardFor(where).map(b => b[0])])].join(','); };
const early = `<script>try{let s=localStorage.getItem('mb_first');if(!s&&!localStorage.getItem('ledger_v3'))s=${US_ZONE}.test(Intl.DateTimeFormat().resolvedOptions().timeZone)?'${listFor('us')}':'${listFor('ca')}';if(s){let u='/api/market?'+new URLSearchParams({op:'quotes',symbols:s});mbFirst={url:u,got:fetch(u,{cache:'no-store',signal:AbortSignal.timeout(15e3)}).then(r=>r.ok?r.json():null).then(d=>{if(d&&window.mbFirst)mbFirst.data=d;return d}).catch(()=>null)}}}catch(e){}</script>`;
let files, app, about;
if (plain) { files = [...CSS.map(n => `<link rel="stylesheet" href="/assets/ledger/${n}.css">`)]; app = 'app.js'; about = '<script type="module" src="/assets/ledger/about.js"></script>'; }
else {
  const out = await build({ absWorkingDir: here, entryPoints: { app: 'app.js', about: 'about.js' }, bundle: true, splitting: true, format: 'esm', minify: true, target: ['safari15.4', 'chrome105', 'firefox110'], external: ['./vendor/*'], outdir: here, entryNames: 'mb-[hash]', chunkNames: 'mb-[hash]', write: false, metafile: true, legalComments: 'none' });
  const css = await build({ absWorkingDir: here, stdin: { contents: CSS.map(n => `@import "./${n}.css";`).join('\n'), resolveDir: here, loader: 'css' }, bundle: true, minify: true, target: ['safari16.4', 'chrome111', 'firefox113'], external: ['*.woff2', '*.svg', '*.png', '*.webp'], outdir: here, entryNames: 'mb-[hash]', write: false });
  const made_ = [...out.outputFiles, ...css.outputFiles], keep = new Set(made_.map(f => path.basename(f.path)));
  for (const f of made_) await writeFile(f.path, f.contents);
  for (const n of await readdir(here)) if (/^mb-[A-Z0-9]{8}\.(js|css)$/.test(n) && !keep.has(n)) await unlink(path.join(here, n)); // only files this script made before
  // what the app needs to open without a connection
  const alone = [...made_.map(f => path.basename(f.path)), ...(await readdir(here)).filter(n => /\.woff2$|^icon.*\.(png|svg)$|^manifest\.json$|^upload\.css$/.test(n))].map(n => '/assets/ledger/' + n).sort(), text_ = await readFile(path.join(here, 'sw.js'), 'utf8');
  await writeFile(path.join(root, 'my-budget-sw.js'), text_.replace('/*version*/', await (async () => { const h = createHash('sha256').update(text_); for (const n of alone) h.update(n).update(await readFile(path.join(root, n))); return h.digest('hex').slice(0, 10); })()).replace('/*files*/', () => alone.map(n => `'${n}'`).join(', ')));
  const metas = Object.entries(out.metafile.outputs), [entry, m] = metas.find(([, o]) => o.entryPoint === 'app.js'), needs = m.imports.filter(i => i.kind === 'import-statement').map(i => i.path);
  app = path.basename(entry); files = [`<link rel="stylesheet" href="/assets/ledger/${path.basename(css.outputFiles[0].path)}">`, ...[entry, ...needs].map(p => `<link rel="modulepreload" href="/assets/ledger/${path.basename(p)}">`)];
  const [second, a] = metas.find(([, o]) => o.entryPoint === 'about.js'); about = [...a.imports.filter(i => i.kind === 'import-statement').map(i => `<link rel="modulepreload" href="/assets/ledger/${path.basename(i.path)}">`), `<script type="module" src="/assets/ledger/${path.basename(second)}"></script>`].join('\n');
  for (const f of made_) console.log(path.basename(f.path), Math.round(f.contents.length / 1024) + ' kB');
}
/* Donate shows in the draft. `node build.mjs ship` stops until it has a link to pay through, or show is off. */
const DONATE = { show: false, link: '' }; if (process.argv[2] === 'ship' && DONATE.show && !DONATE.link) throw new Error('Donate has no link yet. Add one, or set show to false.');
const foot = (await readFile(path.join(here, 'foot.html'), 'utf8')).trim().replace('<!--donate-->', DONATE.show ? '<li><a href="/my-budget-donate">Donate</a></li>' : '');
const page = (await readFile(path.join(here, 'page.html'), 'utf8')).replace('<!--foot-->', () => foot);
/* only the app's own files and the exact short scripts on this page may run: each is allowed by its fingerprint */
const whole = page.replace('<!--files-->', () => [early, ...files].join('\n')).replace('<!--app-->', `<script type="module" src="/assets/ledger/${app}"></script>`);
const marks = [...whole.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(([, s]) => `'sha256-${createHash('sha256').update(s).digest('base64')}'`);
await writeFile(path.join(root, 'my-budget.html'), whole.replace('<!--scripts-allowed-->', () => `<meta http-equiv="Content-Security-Policy" content="script-src 'self' 'wasm-unsafe-eval' ${marks.join(' ')}">`));
/* the page about the app takes its colours, type and thread chart from the app's own styles, and its answers for search engines from the questions on it */
const sheet = (await readFile(path.join(here, 'ledger.css'), 'utf8')).split('\n'), from = sheet.findIndex(l => l.startsWith(':root{--face')), base = sheet.slice(from, sheet.findIndex(l => l.startsWith('.i{'))), more = sheet.filter(l => /^(@media \(max-width:760px\)\{)?\.(flow|flow-src|flow-dest|flow-cats|glass|badge|foot)[.{ ]/.test(l) && !l.startsWith('.flow-note'));
const sizes = JSON.parse(await readFile(path.join(here, 'about/sizes.json'), 'utf8').catch(() => '{}')), plainText = t => t.replace(/<[^>]+>/g, '').trim();
const pic = (_, n, alt) => { const at = f => `/assets/ledger/about/${n}-${f}.webp?v=${sizes[`${n}-${f}`]?.[2]}`, [w, h] = sizes[n + '-d'] || [2, 1], [mw, mh] = sizes[n + '-m'] || [1, 1]; return `<source media="(max-width:760px) and (prefers-color-scheme:dark)" srcset="${at('m-dark')}" width="${mw}" height="${mh}"><source media="(max-width:760px)" srcset="${at('m')}" width="${mw}" height="${mh}"><source media="(prefers-color-scheme:dark)" srcset="${at('d-dark')}"><img src="${at('d')}" width="${w}" height="${h}" loading="lazy" decoding="async" alt="${alt}">`; };
const NAV = [['/about-my-budget', 'About'], ['/my-budget-how-it-works', 'How it works'], ['/my-budget-security', 'Security'], ['/my-budget-faq', 'FAQ']], nav = at => `<nav aria-label="About My Budget">${NAV.map(([u, n]) => `<a href="${u}"${u === at ? ' aria-current="page"' : ''}>${n}</a>`).join('')}</nav>`;
const extra = (await readFile(path.join(here, 'pages/pages.css'), 'utf8')).trim(), dress = (t, at) => t.replace('/*from-the-app*/', () => [...base, '.i{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round;display:block;flex:none}', ...more].join('\n')).replace('<!--nav-->', () => nav(at)).replace('<!--foot-->', () => foot);
const text = await readFile(path.join(here, 'about.html'), 'utf8'), bar = (await build({ absWorkingDir: here, entryPoints: ['bar.js'], bundle: true, minify: true, format: 'esm', write: false })).outputFiles[0].text.trim();
await writeFile(path.join(root, 'about-my-budget.html'), dress(text, '/about-my-budget').replace('/*pages*/', '').replace(/<!--pic:(\w+):(.*?)-->/g, pic).replace('<!--faq-json-->\n', '').replace('<!--files-->', () => about));
/* the pages the footer leads to: each is the about page's shell around its own words in pages/ */
for (const n of await readdir(path.join(here, 'pages'))) if (n.endsWith('.html')) {
  const body = await readFile(path.join(here, 'pages', n), 'utf8'), at = '/' + n.slice(0, -5), m = JSON.parse(body.match(/^<!--(\{.*\})-->/)[1]), out = path.join(root, n);
  if (m.donate && !DONATE.show) { await unlink(out).catch(() => {}); continue; }
  const faq = m.faq && [...body.matchAll(/<details><summary>(.*?)<\/summary><p>(.*?)<\/p><\/details>/g)].map(([, q, a]) => ({ '@type': 'Question', name: plainText(q), acceptedAnswer: { '@type': 'Answer', text: plainText(a) } }));
  const give = DONATE.link ? `<a class="go" href="${DONATE.link}" target="_blank" rel="noopener">Donate</a>` : '<span class="soon">The donate button goes here once there’s a link</span>', esc = s => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
  await writeFile(out, dress(text, at)
    .replace(/<title>.*?<\/title>/, `<title>${esc(m.title)}</title>`).replace(/(<meta (?:name|property)="(?:description|og:description|twitter:description)" content=")[^"]*/g, (_, a) => a + esc(m.description)).replace(/(<meta (?:name|property)="(?:og:title|twitter:title)" content=")[^"]*/g, (_, a) => a + esc(m.short)).replaceAll('https://ryangiang.com/about-my-budget', 'https://ryangiang.com' + at)
    .replace('/*pages*/', () => extra).replace('<!--faq-json-->\n', () => faq ? `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@type': 'FAQPage', url: 'https://ryangiang.com' + at, name: m.short, author: { '@type': 'Person', name: 'Ryan Giang', url: 'https://ryangiang.com/' }, mainEntity: faq })}</script>\n` : '')
    .replace(/<main[\s\S]*?<\/main>/, () => `<main id="main" tabindex="-1">\n${body.replace(/^<!--.*?-->\n/, '').replace('<!--give-->', give).trim()}\n<div class="doc-end"></div>\n</main>`).replace('<noscript><style>.threads{display:none}</style></noscript>\n', '')
    .replace('<!--files-->', () => `<script type="module">${bar}</script>`));
}
