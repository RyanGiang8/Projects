/* My Budget: joins and shrinks the app into a few files and writes my-budget.html from page.html.
   Run after any change here:  node assets/ledger/build.mjs        (add "plain" to write a page that loads the files as they are)
   Every made file is named after its contents, so a phone can keep it for good and a new version is never mixed with an old one. */
import { readFile, writeFile, readdir, unlink } from 'node:fs/promises'; import { createRequire } from 'node:module'; import path from 'node:path'; import os from 'node:os';
const here = import.meta.dirname, root = path.resolve(here, '../..'), plain = process.argv[2] === 'plain', CSS = ['ledger', 'screens', 'news', 'move'];
const { build } = createRequire(process.env.ESBUILD || path.join(os.homedir(), 'Desktop/Vantage/package.json'))('esbuild');
/* what a first visit asks prices for: the sample's holdings and watch list, then the board */
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
const S = await import('./store.js'), BOARD = [...(await readFile(path.join(here, 'board.js'), 'utf8')).match(/BOARD = \[([\s\S]*?)\n\]/)[1].matchAll(/\[['"]([^'"]+)['"]/g)], made = S.sample() || S.db, d = made.holdings ? made : S.db;
const first = [...new Set([...d.holdings.map(h => h.symbol), ...d.watch, ...d.alerts.map(a => a.symbol), ...BOARD.map(b => b[1])])].join(',');
const early = `<script>try{let s=localStorage.getItem('mb_first');if(!s&&!localStorage.getItem('ledger_v3'))s='${first}';if(s){let u='/api/market?'+new URLSearchParams({op:'quotes',symbols:s});mbFirst={url:u,got:fetch(u,{cache:'no-store',signal:AbortSignal.timeout(15e3)}).then(r=>r.ok?r.json():null).then(d=>{if(d&&window.mbFirst)mbFirst.data=d;return d}).catch(()=>null)}}}catch(e){}</script>`;
let files, app;
if (plain) { files = [...CSS.map(n => `<link rel="stylesheet" href="/assets/ledger/${n}.css">`)]; app = 'app.js'; }
else {
  const out = await build({ absWorkingDir: here, entryPoints: { app: 'app.js' }, bundle: true, splitting: true, format: 'esm', minify: true, target: ['safari15.4', 'chrome105', 'firefox110'], external: ['./vendor/*'], outdir: here, entryNames: 'mb-[hash]', chunkNames: 'mb-[hash]', write: false, metafile: true, legalComments: 'none' });
  const css = await build({ absWorkingDir: here, stdin: { contents: CSS.map(n => `@import "./${n}.css";`).join('\n'), resolveDir: here, loader: 'css' }, bundle: true, minify: true, target: ['safari16.4', 'chrome111', 'firefox113'], external: ['*.woff2', '*.svg', '*.png', '*.webp'], outdir: here, entryNames: 'mb-[hash]', write: false });
  const made_ = [...out.outputFiles, ...css.outputFiles], keep = new Set(made_.map(f => path.basename(f.path)));
  for (const f of made_) await writeFile(f.path, f.contents);
  for (const n of await readdir(here)) if (/^mb-[A-Z0-9]{8}\.(js|css)$/.test(n) && !keep.has(n)) await unlink(path.join(here, n)); // only files this script made before
  const metas = Object.entries(out.metafile.outputs), [entry, m] = metas.find(([, o]) => o.entryPoint === 'app.js'), needs = m.imports.filter(i => i.kind === 'import-statement').map(i => i.path);
  app = path.basename(entry); files = [`<link rel="stylesheet" href="/assets/ledger/${path.basename(css.outputFiles[0].path)}">`, ...[entry, ...needs].map(p => `<link rel="modulepreload" href="/assets/ledger/${path.basename(p)}">`)];
  for (const f of made_) console.log(path.basename(f.path), Math.round(f.contents.length / 1024) + ' kB');
}
const page = await readFile(path.join(here, 'page.html'), 'utf8');
await writeFile(path.join(root, 'my-budget.html'), page.replace('<!--files-->', () => [early, ...files].join('\n')).replace('<!--app-->', `<script type="module" src="/assets/ledger/${app}"></script>`));
