/* My Budget: upload. A statement, receipt, screenshot or bank export is read on this device, checked by the person, then added to Activity.
   The PDF and picture readers are large, so they load only when a file needs them. ctx: commit, landed and recordedAs from app.js */
import * as S from './store.js';
import * as R from './read.js';
import * as H from './holdings.js';
import { html, $, dialog, field, options, date, cash, signed, icon } from './ui.js';
import { chev } from './activity.js';
import { fold } from './move.js';
import { KINDS, kindFrom } from './region.js';

const here = new URL('.', import.meta.url).href, TYPES = 'image/*,application/pdf,.pdf,.csv,.ofx,.qfx,.qbo,.txt,text/csv,text/plain';
const style = () => $('link[data-upload]') ? null : new Promise(done => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = here + 'upload.css'; l.dataset.upload = ''; l.onload = l.onerror = done; document.head.append(l); });
class Plain extends Error {} // says something the person can act on
const STOPPED = Symbol('stopped');

/* ---------- reading pictures ---------- */
async function pictureOf(file) {
  let bmp; try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch {
    throw new Plain(/hei[cf]/i.test(file.name + file.type) ? 'This browser can’t open HEIC photos. Save it as a JPEG, or take a screenshot of it, and choose that.' : 'This picture couldn’t be opened. Try a JPEG or PNG.');
  }
  // small text is read better larger, and a full-size photo is more than the reader needs
  const long = Math.max(bmp.width, bmp.height), short = Math.min(bmp.width, bmp.height);
  const k = short < 1000 ? Math.min(3, 1200 / short) : long > 2800 && long / short < 1.9 ? 2800 / long : 1, fit = Math.min(1, Math.sqrt(12e6 / (bmp.width * bmp.height * k * k)));
  const c = canvas(Math.round(bmp.width * k * fit), Math.round(bmp.height * k * fit)), x = c.getContext('2d', { willReadFrequently: true });
  x.imageSmoothingQuality = 'high'; x.drawImage(bmp, 0, 0, c.width, c.height); bmp.close?.(); return c;
}
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
/* grey, dark text on light, with shadows evened out */
function clean(c) {
  const x = c.getContext('2d', { willReadFrequently: true }), { width: w, height: h } = c, img = x.getImageData(0, 0, w, h), p = img.data, g = new Uint8Array(w * h), count = new Uint32Array(256);
  for (let i = 0, n = 0; n < g.length; i += 4, n++) count[g[n] = (p[i] * 299 + p[i + 1] * 587 + p[i + 2] * 114) / 1000]++;
  let half = 0, middle = 0; while ((half += count[middle]) < g.length / 2) middle++;
  if (middle < 90) for (let n = 0; n < g.length; n++) g[n] = 255 - g[n];
  // how bright the paper is around each spot: the bright end of each small square, smoothed over its neighbours
  const B = 24, bw = Math.ceil(w / B), bh = Math.ceil(h / B), paper = new Float32Array(bw * bh);
  for (let by = 0; by < bh; by++) for (let bx = 0; bx < bw; bx++) { const v = []; for (let y = by * B; y < Math.min(h, by * B + B); y += 3) for (let X = bx * B; X < Math.min(w, bx * B + B); X += 3) v.push(g[y * w + X]); v.sort((a, b) => a - b); paper[by * bw + bx] = v[Math.floor(v.length * .85)]; }
  const lo = Math.min(...paper), hi = Math.max(...paper), uneven = hi - lo > 40;
  // a receipt on a table: find the paper and blank out everything around it
  const off = uneven ? around(paper, bw, bh) : null;
  let rough = 0; for (let n = 1; n < g.length; n += 97) rough += Math.abs(g[n] - g[n - 1]) > 9 ? 1 : 0; const grainy = rough > g.length / 97 * .3;
  if (grainy) { const q = g.slice(); for (let y = 1; y < h - 1; y++) for (let X = 1, n = y * w + 1; X < w - 1; X++, n++) g[n] = (q[n - w - 1] + q[n - w] + q[n - w + 1] + q[n - 1] + q[n] * 2 + q[n + 1] + q[n + w - 1] + q[n + w] + q[n + w + 1]) / 10; }
  const soft = new Float32Array(paper.length);
  for (let by = 0; by < bh; by++) for (let bx = 0; bx < bw; bx++) { let s = 0, k = 0; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const v = paper[(by + j) * bw + bx + i]; if (by + j >= 0 && by + j < bh && bx + i >= 0 && bx + i < bw) { s += v; k++; } } soft[by * bw + bx] = Math.max(110, s / k); }
  for (let y = 0, n = 0; y < h; y++) for (let X = 0; X < w; X++, n++) {
    let v = g[n];
    if (uneven) { const fx = Math.min(bw - 1.001, Math.max(0, X / B - .5)), fy = Math.min(bh - 1.001, Math.max(0, y / B - .5)), i = fx | 0, j = fy | 0, a = fx - i, b = fy - j, at = (r, q) => soft[Math.min(bh - 1, r) * bw + Math.min(bw - 1, q)]; v = v * 245 / ((at(j, i) * (1 - a) + at(j, i + 1) * a) * (1 - b) + (at(j + 1, i) * (1 - a) + at(j + 1, i + 1) * a) * b); }
    if (off && off[(y / B | 0) * bw + (X / B | 0)]) v = 255;
    p[n * 4] = p[n * 4 + 1] = p[n * 4 + 2] = v; p[n * 4 + 3] = 255;
  }
  x.putImageData(img, 0, 0); return c;
}
/* the squares outside the largest bright shape, when that shape is plainly a sheet lying on something darker */
function around(paper, bw, bh) {
  const v = [...paper].sort((a, b) => a - b), n = v.length; let cut = 0, best = 0, sum = v.reduce((a, b) => a + b, 0), left = 0;
  for (let i = 1; i < n; i++) { left += v[i - 1]; const a = left / i, b = (sum - left) / (n - i), s = i * (n - i) * (a - b) ** 2; if (s > best) { best = s; cut = (v[i - 1] + v[i]) / 2; } }
  const mark = new Int32Array(n); let id = 0, top = 0, big = 0;
  for (let s = 0; s < n; s++) if (paper[s] > cut && !mark[s]) { id++; let size = 0; const todo = [s]; mark[s] = id; while (todo.length) { const i = todo.pop(), x = i % bw; size++; for (const j of [x && i - 1, x < bw - 1 && i + 1, i - bw, i + bw]) if (j !== false && j >= 0 && j < n && paper[j] > cut && !mark[j]) { mark[j] = id; todo.push(j); } } if (size > top) { top = size; big = id; } }
  if (top < n * .08 || top > n * .92) return null;
  // the sheet's own rows and columns, so dark print or a fold inside it is kept
  const off = new Uint8Array(n).fill(1); let kept = 0;
  for (let y = 0; y < bh; y++) { let a = -1, b = -1; for (let x = 0; x < bw; x++) if (mark[y * bw + x] === big) { if (a < 0) a = x; b = x; } for (let x = a + 1; a >= 0 && x < b; x++) { off[y * bw + x] = 0; kept++; } }
  return kept > n * .05 ? off : null;
}
/* how many degrees the lines of text lean: the tilt at which rows of ink and rows of paper stand furthest apart */
function lean(c) {
  const k = Math.min(1, 900 / Math.max(c.width, c.height)), s = canvas(Math.round(c.width * k), Math.round(c.height * k)), x = s.getContext('2d', { willReadFrequently: true }); x.drawImage(c, 0, 0, s.width, s.height);
  const p = x.getImageData(0, 0, s.width, s.height).data; let ink = []; const seek = (dark, step) => { ink = []; for (let y = 1; y < s.height; y++) for (let X = 0; X < s.width; X++) { const i = (y * s.width + X) * 4; if (p[i] < dark && p[i - s.width * 4] > p[i] + step) ink.push(X, y); } };
  seek(150, 25); if (ink.length < 1200) seek(195, 9); // a soft photo has no crisp edges
  if (ink.length < 400) return 0;
  const score = deg => { const t = Math.tan(deg * Math.PI / 180), rows = new Float32Array(s.height * 2 + s.width); for (let i = 0; i < ink.length; i += 2) rows[Math.round(ink[i + 1] - ink[i] * t + s.width / 2)]++; let v = 0; for (const n of rows) v += n * n; return v; };
  let best = 0, top = score(0) * 1.04; for (let d = -9; d <= 9; d += .5) { const v = score(d); if (v > top) { top = v; best = d; } }
  if (best) for (let d = best - .4; d <= best + .4; d += .1) { const v = score(d); if (v > top) { top = v; best = d; } }
  return best;
}
function turned(c, deg) {
  const r = deg * Math.PI / 180, w = Math.round(Math.abs(c.width * Math.cos(r)) + Math.abs(c.height * Math.sin(r))), h = Math.round(Math.abs(c.width * Math.sin(r)) + Math.abs(c.height * Math.cos(r))), o = canvas(w, h), x = o.getContext('2d', { willReadFrequently: true });
  x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.translate(w / 2, h / 2); x.rotate(r); x.drawImage(c, -c.width / 2, -c.height / 2); return o;
}
/* a blurred picture with its edges brought back: each point is pushed away from the average around it */
function crisp(c) {
  const o = canvas(c.width, c.height), x = o.getContext('2d', { willReadFrequently: true }); x.drawImage(c, 0, 0); const { width: w, height: h } = c, img = x.getImageData(0, 0, w, h), p = img.data, g = new Float32Array(w * h), t = new Float32Array(w * h), R = Math.max(3, Math.round(w / 420));
  for (let n = 0; n < g.length; n++) g[n] = p[n * 4];
  for (let y = 0; y < h; y++) { let s = 0; const at = X => g[y * w + Math.min(w - 1, Math.max(0, X))]; for (let X = -R; X <= R; X++) s += at(X); for (let X = 0; X < w; X++) { t[y * w + X] = s / (2 * R + 1); s += at(X + R + 1) - at(X - R); } }
  for (let X = 0; X < w; X++) { let s = 0; const at = y => t[Math.min(h - 1, Math.max(0, y)) * w + X]; for (let y = -R; y <= R; y++) s += at(y); for (let y = 0; y < h; y++) { const n = y * w + X, v = Math.max(0, Math.min(255, g[n] + 2.2 * (g[n] - s / (2 * R + 1)))); p[n * 4] = p[n * 4 + 1] = p[n * 4 + 2] = v; s += at(y + R + 1) - at(y - R); } }
  x.putImageData(img, 0, 0); return o;
}
/* one reader for the whole batch, put away when the batch is done */
function eyes(job) {
  let worker = null, tell = () => {};
  const start = async () => {
    const T = (await import('./vendor/tesseract.esm.min.js')).default; job.check();
    worker = await T.createWorker('eng', 1, { workerPath: here + 'vendor/ocr-worker.js', corePath: here + 'vendor', langPath: here + 'vendor', workerBlobURL: false, gzip: true, cacheMethod: 'none', logger: m => tell(m), errorHandler: () => {} });
    await worker.setParameters({ tessedit_pageseg_mode: '6', user_defined_dpi: '300' });
  };
  const see = async c => { const { data } = await worker.recognize(c, {}, { blocks: true, text: false, hocr: false, tsv: false }); job.check(); return { width: c.width, words: (data.words || []).filter(w => w.text.trim()).map(w => ({ s: w.text.normalize('NFKC').replace(/[\u2212\u2013\u2014]/g, '-').replace(/[\u2018\u2019]/g, '\''), x0: w.bbox.x0, x1: w.bbox.x1, y0: w.bbox.y0, y1: w.bbox.y1, c: w.confidence })), sure: data.confidence }; };
  const good = p => p.sure > 55 && p.words.some(w => /\d[.,]\d{2}\b/.test(w.s));
  return {
    async read(c, say) {
      tell = m => { if (m.status === 'recognizing text') say('Reading the words', .25 + m.progress * .7); else if (/loading|initiali/.test(m.status)) say('Getting the picture reader ready', .02 + (m.progress || 0) * .2); };
      if (!worker) { say('Getting the picture reader ready', .02); await start(); } job.check();
      clean(c); const d = lean(c); if (d) c = turned(c, -d);
      let page = await see(c);
      if (!good(page)) { // sideways or upside down: try the other ways round on a smaller copy first
        const s = canvas(c.width >> 1, c.height >> 1); s.getContext('2d').drawImage(c, 0, 0, s.width, s.height); let way = 0, top = Math.max(50, page.sure + 5);
        for (const deg of [90, 270, 180]) { say('Turning the picture', .3); const p = await see(turned(s, deg)); if (p.sure > top && p.words.length > 4) { top = p.sure; way = deg; } }
        if (way) page = await see(turned(c, way));
      }
      if (page.sure < 84) { say('Sharpening the picture', .3); const p = await see(crisp(c)); if (p.sure > page.sure + 1) page = p; }
      return page;
    },
    stop() { worker?.terminate(); worker = null; }
  };
}

/* ---------- reading PDFs ---------- */
async function pdfPages(file, job, say, look) {
  say('Opening the PDF', .04);
  const lib = await import('./vendor/pdf.min.mjs'); job.check(); lib.GlobalWorkerOptions.workerSrc = here + 'vendor/pdf.worker.min.mjs';
  const task = lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false, disableFontFace: true, useSystemFonts: true, verbosity: 0 });
  job.onstop(() => task.destroy());
  task.onPassword = (give, why) => job.password(why === lib.PasswordResponses.INCORRECT_PASSWORD).then(give, () => task.destroy());
  let doc; try { doc = await task.promise; } catch (e) { job.check(); throw new Plain('This PDF couldn’t be opened. It may be damaged. Download it again from your bank and try once more.'); }
  job.check(); const pages = [], notes = [], blank = [], n = Math.min(doc.numPages, 60);
  for (let i = 1; i <= n; i++) {
    say(`Reading page ${i} of ${n}`, .1 + .85 * (i - 1) / n);
    const page = await doc.getPage(i), v = page.getViewport({ scale: 1 }), text = await page.getTextContent(); job.check();
    const got = R.pageFromPdf(text.items.filter(t => t.str).map(t => { const m = lib.Util.transform(v.transform, t.transform); return { str: t.str, x: m[4], y: m[5], w: t.width, h: Math.hypot(m[2], m[3]) }; }), v.width);
    pages.push(got); if (got.words.filter(w => /[a-z]{2}/i.test(w.s)).length < 6) blank.push(i);
  }
  if (doc.numPages > n) notes.push(`Only the first ${n} pages were read.`);
  // pages that are pictures of paper: draw them and read those
  const seen = blank.length === n ? blank.slice(0, 12) : blank.filter(i => pages[i - 1].words.length || blank.length < n).slice(0, 12); let ocr = false;
  for (const [k, i] of seen.entries()) {
    const page = await doc.getPage(i), v0 = page.getViewport({ scale: 1 }), ops = blank.length === n || (await page.getOperatorList()).fnArray.some(f => f === lib.OPS.paintImageXObject || f === lib.OPS.paintInlineImageXObject); job.check(); if (!ops) continue;
    const v = page.getViewport({ scale: 1900 / Math.min(v0.width, v0.height) }), c = canvas(Math.round(v.width), Math.round(v.height)); await page.render({ canvasContext: c.getContext('2d', { willReadFrequently: true }), viewport: v }).promise; job.check();
    pages[i - 1] = await look.read(c, (t, f) => say(seen.length > 1 ? `${t}, page ${k + 1} of ${seen.length}` : t, .1 + .88 * (k + f) / seen.length)); ocr = true;
  }
  if (blank.length === n && n > 12) notes.push('This is a long scan, so only the first 12 pages were read.');
  task.destroy(); return { pages, notes, ocr };
}

/* ---------- one file ---------- */
async function readFile(file, job, say, look) {
  const name = file.name || '', type = file.type || '', opt = { today: S.today(), taken: null, picture: false };
  if (file.size > 60e6) throw new Plain('This file is over 60 MB. Choose a smaller one, or only the pages you need.');
  const head = new Uint8Array(await file.slice(0, 200000).arrayBuffer()), sig = String.fromCharCode(...head.subarray(0, 8)); job.check();
  if (sig.startsWith('%PDF') || /pdf/.test(type)) {
    const { pages, notes, ocr } = await pdfPages(file, job, say, look), owned = H.fromPages(pages); if (owned) return { ...owned, notes: [...owned.notes, ...notes], ocr }; const doc = R.readPages(pages, opt);
    if (!doc.rows.length) throw new Plain(doc.words < 8 ? 'No words could be read in this PDF.' : 'No transactions were found in this PDF. Look for the statement that lists each purchase, or export a CSV from your bank.');
    return { ...doc, notes: [...doc.notes, ...notes], ocr };
  }
  if (/^image\//.test(type) || /\.(jpe?g|png|webp|gif|bmp|avif|hei[cf])$/i.test(name)) {
    say('Opening the picture', .01); opt.taken = R.takenOn(name, head); opt.picture = true;
    const c = await pictureOf(file); job.check(); const page = await look.read(c, say), known = !!opt.taken, owned = H.fromPages([page]); if (owned) return { ...owned, ocr: true, picture: true }; opt.taken ||= opt.today;
    const again = taken => R.readPages([page], { ...opt, taken }), doc = again(opt.taken);
    if (!doc.rows.length) throw new Plain(page.sure < 60 && page.words.length ? 'This picture is too blurry to read. Tap the page on your screen to focus, hold still, and take it again.' : page.words.length < 6 ? 'No words could be read in this picture. Hold the phone flat over the page in good light and try again.' : 'No amounts could be matched to a purchase in this picture. Try one that shows the names and the amounts together.');
    return { ...doc, ocr: true, picture: true, again: !known && doc.leans ? again : null, taken: opt.taken };
  }
  if (/^PK|^\u00d0\u00cf/.test(sig) || /\.(xlsx?|numbers|docx?)$/i.test(name)) throw new Plain('Spreadsheets can’t be read yet. Save it as CSV and choose that.');
  say('Reading the rows', .5); const buf = await file.arrayBuffer(); job.check();
  let text = new TextDecoder('utf-8').decode(buf); if (text.includes('\ufffd')) text = new TextDecoder('windows-1252').decode(buf); // older French exports
  const owned = /<OFX>|OFXHEADER/i.test(text) ? null : H.fromCsv(text); if (owned) return owned;
  const doc = R.readText(text, name); if (!doc.rows.length) throw new Plain(doc.error || 'No transactions were found in this file.');
  return doc;
}

/* ---------- where rows belong ---------- */
const low = s => String(s).toLowerCase(), LOAN = /loan|mortgage|line of credit|pr[eê]t|hypoth/i;
const cards = () => S.db.accounts.filter(a => a.kind === 'debt' && !LOAN.test(a.name)), purses = () => S.db.accounts.filter(a => a.kind === 'cash');
const everyday = not => { const p = purses().filter(a => a.id !== not); return p.find(a => !/saving|tfsa|[ée]pargne/i.test(a.name)) || p[0]; };
const newName = d => (d.kind === 'card' ? [d.bank === 'American Express' ? '' : d.bank, d.brand || (d.bank === 'American Express' ? 'Amex' : 'card')] : [d.bank, d.saving ? 'savings' : 'chequing']).filter(Boolean).join(' ').replace(/^./, c => c.toUpperCase());
function suggest(d) {
  // the same lines came in before, into an account that may since have been changed: they belong there
  const was = {}; for (const r of d.rows) { const t = S.db.tx.find(t => t.read && t.read.desc === r.desc && t.read.date === (r.date || '') && t.read.amount === Math.abs(r.amount)); if (t) was[t.read.account] = (was[t.read.account] || 0) + 1; }
  const again = Object.keys(was).sort((a, b) => was[b] - was[a]).find(id => S.db.accounts.some(a => a.id === id)); if (again && was[again] * 2 >= d.rows.length) return again;
  const last = S.db.accounts.find(a => a.id === S.db.settings.lastAccount), named = (list, ...words) => { for (const w of words.filter(Boolean)) { const f = list.filter(a => low(a.name).includes(low(w))); if (f.length === 1) return f[0].id; } };
  if (d.kind === 'card') { const other = ['visa', 'mastercard', 'amex'].filter(b => b !== low(d.brand)); return named(cards(), d.brand, d.bank) || (cards().length === 1 && !(d.brand && other.some(b => low(cards()[0].name).includes(b))) ? cards()[0].id : 'new'); }
  if (d.kind === 'receipt') return named(cards(), d.brand) || last?.id || S.db.accounts[0]?.id || 'new';
  if (d.saving) return named(purses(), 'saving', d.bank) || 'new';
  return named(purses(), d.bank) || (last?.kind === 'cash' ? last.id : everyday()?.id) || 'new';
}
/* the other side of a payment or transfer, when exactly one account fits */
function otherSide(move, account, d) {
  if (d.kind === 'card') return everyday(account)?.id || '';
  const w = move.word || '', list = S.db.accounts.filter(a => a.id !== account), pick = l => l.length === 1 ? l[0].id : '';
  if (/visa|mastercard|amex/.test(w)) return pick(list.filter(a => a.kind === 'debt' && low(a.name).includes(w)));
  if (/card|carte/.test(w)) return pick(cards().filter(a => a.id !== account));
  if (/saving|epargne|tfsa|celi/.test(w)) return pick(list.filter(a => a.kind === 'cash' && /saving|[ée]pargne|tfsa|celi/i.test(a.name)));
  return /cheq/.test(w) ? pick(list.filter(a => a.kind === 'cash' && /cheq/i.test(a.name))) : '';
}
/* a category for a line: from its name, or from the longer name the file gave it. Money back on a card is a refund */
function guess(r, f) {
  const type = r.way === 'in' ? 'income' : 'expense', from = [r.desc, ...(r.desc === r.short ? [r.read.desc] : [])].find(d => !S.unsure(d, type));
  r.category = from ? S.guessCategory(from, type) : type === 'expense' ? 'Other' : f.doc.kind === 'card' ? 'Refunds' : 'Other income'; r.ask = !from && r.category !== 'Refunds';
}

export async function openUpload(ctx, given) {
  await style();
  const files = []; // { name, doc, account, rows, wrong }
  let job = null, step = 0, go = null, form = null, tools = null;
  const box = () => $('#up', form), foot = () => $('footer', form), all = () => files.flatMap(f => f.rows), ticked = () => all().filter(r => r.on);

  /* ---------- holdings ---------- */
  const owned = () => files.flatMap(f => f.hold || []), bought = () => owned().filter(h => h.on);
  const many = v => (+v).toLocaleString('en-CA', { maximumFractionDigits: 4 }), plenty = v => `${many(v)} ${+v === 1 ? 'share' : 'shares'}`, each = h => h.avg == null ? '' : `${cash(h.avg)} ${h.currency && h.currency !== S.home() ? h.currency : ''}`.trim();
  const keyOf = h => h.custom ? h.name.toUpperCase().slice(0, 40) : h.symbol || null;
  /* which account a row is about: the one named for the file, else wherever this is already held. Null means it is in several, and they are looked at together */
  const placed = (own, place) => { if (place) return place; const l = [...new Set(own.trades.map(t => t.place || ''))]; return l.length > 1 ? null : l[0] ?? ''; };
  const heldIn = (own, at) => at == null ? S.position(own).shares : S.position({ ...own, trades: own.trades.filter(t => (t.place || '') === at) }).shares;
  /* what a list of trades has that the portfolio doesn't. `part`: it is clearly the same holding, so only the rest is added */
  function fresh(h, own, at) {
    const here = l => (l || []).filter(x => at == null || (x.place || '') === at), left = here(own.trades), paid = here(own.divs), take = (l, same) => { const i = l.findIndex(same); return i >= 0 && !!l.splice(i, 1); };
    let trades = h.trades.filter(t => !take(left, x => x.date === t.date && x.type === t.type && Math.abs(x.shares - t.shares) < 1e-4 && Math.abs(x.price - t.price) <= t.price * .01 + .005)); const some = trades.length < h.trades.length, level = Math.abs(heldIn(own, at) - h.shares) < 1e-4;
    if (level) trades = []; // the share count agrees already, however it was entered
    return { trades, divs: (h.divs || []).filter(v => !take(paid, x => x.date === v.date && Math.abs(x.amount - v.amount) < .005)), part: h.only || some || level };
  }
  function known(h) {
    const own = S.db.holdings.find(x => x.symbol === keyOf(h)); h.own = null; h.why = ''; if (!own) { if (h.only) { h.on = false; h.why = 'Dividends only. Add this holding first, then its dividends can be added to it'; } return; } const named = files.find(f => f.hold?.includes(h))?.place || '', at = placed(own, named), has = heldIn(own, at); if (!has && named) return void (h.own = own, h.has = 0); h.own = own; h.has = has; h.on = false;
    if (h.trades) { const n = fresh(h, own, at), said = [[n.trades.length, 'trade'], [n.divs.length, 'dividend']].filter(x => x[0]).map(([k, w]) => `${k} ${w}${k === 1 ? '' : 's'}`).join(' and '); if (n.part) { h.on = !!said; h.why = said ? `Adds ${said} you don’t have yet` : 'Already in your portfolio'; return; } }
    h.why = Math.abs(has - h.shares) < 1e-4 ? 'Already in your portfolio' : h.trades ? `Your portfolio already has ${plenty(has)}. Tick to add these trades to it` : `Your portfolio has ${plenty(has)}, this says ${many(h.shares)}. Tick to match it`;
  }
  /* the portfolio an account in a file belongs in: its kind when that is known, else its own name. Only the end of an account number is kept */
  const placeFor = (s, known) => { const kind = s && kindFrom(s, S.region()); return kind ? S.folios().find(x => x.kind === kind)?.name || KINDS[kind].name : !s || known ? '' : /\p{L}{3}/u.test(s) ? s.replace(/\d{4,}/g, '').replace(/\s+/g, ' ').trim().slice(0, 30) : 'Account ' + s.replace(/\W/g, '').slice(-4); };
  const holdCard = h => { const id = owned().indexOf(h), says = [h.why, ...h.flags].filter(Boolean); return html`<li class="up-row hold ${h.on ? '' : 'off'}" data-h="${id}"><label class="up-tick"><input type="checkbox" data-q="on" ${h.on ? html`checked` : ''} aria-label="Add ${h.name || h.symbol}"></label><button type="button" class="up-main" data-up="hold" aria-expanded="${String(!!h.open)}"><span class="up-name">${h.name || h.symbol || 'No name'}</span><span class="up-amt">${h.only ? cash(h.divs.reduce((s, x) => s + x.amount, 0)) : plenty(h.shares)}</span><span class="up-date">${h.custom ? 'Not listed' : h.symbol || 'No ticker'}</span><span class="up-cat">${h.trades ? `${h.only ? '' : `${h.trades.length} ${h.trades.length === 1 ? 'trade' : 'trades'}`}${h.divs ? `${h.only ? '' : ', '}${h.divs.length} ${h.divs.length === 1 ? 'dividend' : 'dividends'}` : ''}` : each(h)}</span><span class="chev">${chev}</span>${says.map(t => html`<span class="up-why ${h.why && t === h.why ? 'mute' : ''}">${t}</span>`)}</button>
    ${h.open ? html`<div class="up-edit"><div class="two">${field('Ticker', html`<input data-q="symbol" value="${h.symbol}" maxlength="15" autocapitalize="characters" autocomplete="off" spellcheck="false">`, h.custom ? 'Not on an exchange, so its price is kept by hand.' : 'Toronto ones end in .TO, such as RY.TO.')}${field('Shares or units', html`<input data-q="shares" type="number" step="any" min="0" inputmode="decimal" value="${h.shares}" ${h.trades ? html`disabled` : ''}>`)}</div>${h.trades ? html`<ul class="hold-tr">${h.trades.map(t => html`<li><span>${date(t.date, 'mdy')}</span><span>${t.type === 'buy' ? 'Bought' : 'Sold'} ${many(t.shares)} at ${cash(t.price)}</span></li>`)}${(h.divs || []).map(x => html`<li><span>${date(x.date, 'mdy')}</span><span>Dividend of ${cash(x.amount)}</span></li>`)}</ul>` : field(`Average cost each${h.currency ? `, in ${h.currency}` : ''}`, html`<input data-q="avg" type="number" step="any" min="0" inputmode="decimal" value="${h.avg == null ? '' : +h.avg.toFixed(4)}">`)}<button type="button" class="quiet" data-up="held">Done</button></div>` : ''}</li>`; };
  const holdGroup = f => { const must = f.hold.filter(h => h.flags.length || h.why && Math.abs((h.has || 0) - h.shares) > 1e-4), rest = f.hold.filter(h => !must.includes(h)), part = (t, l) => l.length ? html`${t ? html`<h4>${t}</h4>` : ''}<ul>${l.map(holdCard)}</ul>` : ''; return html`<section class="up-doc" data-f="${files.indexOf(f)}"><div><h3>${f.name}</h3><p>${f.hold.length} ${f.hold.length === 1 ? 'holding' : 'holdings'} found</p></div>${ctx.placeField(f.place || '')}${f.doc.notes.map(n => html`<p class="up-sum"><span>${n}</span></p>`)}${(f.doc.off || []).map(([sum, says]) => html`<p class="up-sum no"><span>The holdings read here add up to ${cash(sum)}, but the file’s total says ${cash(says)}. One may be missing or misread.</span></p>`)}${f.doc.picture || f.doc.ocr ? html`<p class="up-sum"><span>This was read from a picture, so look over the numbers.</span></p>` : ''}${part(must.length ? 'Check these first' : '', must)}${part(must.length ? 'The rest' : '', rest)}<p class="up-sum"><span>Cash and totals aren’t added.</span></p></section>`; };
  const holdDraw = (li, h, focus) => { const t = document.createElement('ul'); t.innerHTML = String(holdCard(h)); const next = t.firstElementChild; li.replaceWith(next); if (focus) $(focus, next)?.focus({ preventScroll: true }); count(); };
  async function holdEdit(li, h, k, v) {
    if (k === 'on') { h.on = v; li.classList.toggle('off', !v); return count(); }
    if (k === 'shares') h.shares = +v || 0; if (k === 'avg') h.avg = v === '' ? null : +v || 0;
    if (k === 'symbol') { const s = v.trim().toUpperCase(); h.symbol = s; h.lost = false; h.flags = []; if (!s) { h.lost = !h.custom; h.on = false; } else { h.custom = h.fixed = false; let q = null; try { q = (await ctx.feed.quotes([s]))[0]; } catch { /* said below */ } if (h.symbol !== s) return; if (q) { Object.assign(h, { name: q.name || h.name, currency: q.currency, found: true, on: true }); } else { h.lost = true; h.on = false; h.flags = [`${s} wasn’t found. Check the ticker`]; } } }
    known(h); if (k !== 'symbol' && !h.own && h.shares > 0 && !h.lost) h.on = true; if (li.isConnected) holdDraw(li, h, `[data-q=${k}]`);
  }
  /* what is written: a starting position, the trades themselves, or one trade that makes up the difference */
  function keepHoldings(list, place = '') {
    const before = structuredClone(S.db.holdings), watch = [...S.db.watch], today = S.today();
    for (const h of list) {
      const s = keyOf(h), own = S.db.holdings.find(x => x.symbol === s), at = own ? placed(own, place) : place, to = at ?? [...new Set(own.trades.map(t => t.place || ''))].sort((x, y) => heldIn(own, y) - heldIn(own, x))[0], as = t => ({ id: S.uid(), fee: 0, place: to, ...t });
      if (h.only && !own) continue; const add = own && h.trades ? (n => n.part ? n : null)(fresh(h, own, at)) : null;
      const start = h.trades ? (add ? add.trades : h.trades).map(as) : own && (at == null || own.trades.some(t => (t.place || '') === at)) ? (d => d ? [as({ date: today, type: d > 0 ? 'buy' : 'sell', shares: Math.abs(+d.toFixed(6)), price: h.price || h.avg || 0 })] : [])(h.shares - heldIn(own, at)) : [as({ date: '2000-01-01', type: 'buy', shares: h.shares, price: h.avg || 0, opening: true })];
      if (own) own.trades.push(...start); else S.db.holdings.push({ id: S.uid(), symbol: s, name: h.name || s, sector: '', type: '', currency: h.currency || S.home(), account: place, manual: h.custom ? h.price || h.avg || 0 : null, custom: !!h.custom, trades: start });
      if (h.divs) { const x = own || S.db.holdings[S.db.holdings.length - 1], cur = /^[A-Z]{3}$/.test(h.currency) ? h.currency : x.currency === 'GBp' ? 'GBP' : x.currency; x.divs ||= []; for (const v of add ? add.divs : h.divs) x.divs.push({ id: S.uid(), ...v, cur, place: to ?? '' }); }
      S.db.watch = S.db.watch.filter(x => x !== s);
    }
    return () => { S.db.holdings = before; S.db.watch = watch; };
  }

  /* the balance a bank statement ends on, when nobody has said what the account holds on that day or since */
  function closes(f) {
    const a = S.db.accounts.find(x => x.id === f.account), d = f.doc, l = d.rows.filter(r => r.date); if (S.db.sample || a?.kind !== 'cash' || d.kind !== 'bank' || !l.length) return null;
    const day = l.reduce((m, r) => r.date > m ? r.date : m, ''), near = (x, y) => Math.abs(x - y) < .005, run = l.length > 2 && l.every(r => r.bal != null), up = run && l.every((r, i) => !i || near(l[i - 1].bal + r.amount, r.bal)), down = run && !up && l.every((r, i) => !i || near(r.bal + l[i - 1].amount, l[i - 1].bal));
    const figure = d.check?.ok ? d.check.closing : up ? l[l.length - 1].bal : down ? l[0].bal : null; if (figure == null || day > S.today() || S.saidOn(a) >= day) return null;
    const adds = f.rows.filter(r => r.on && r.date).reduce((s, r) => s + (r.way === 'in' || r.way === 'move' && mover(r) ? r.amount : -r.amount), 0); return near(S.balance(a, day) + adds, figure) ? null : { day, figure, on: f.says?.on ?? true };
  }
  /* what the app already knows about each row: its category, and whether it's here already */
  function assess(f) {
    const { doc, account } = f, whole = f.rows.filter(r => r.amount > 0), type = r => r.way === 'in' ? 'income' : 'expense';
    for (const r of f.rows) { r.why = ''; r.known = null; if (!r.picked && r.way !== 'move') guess(r, f); }
    const lines = whole.map(r => ({ r, date: r.date, desc: r.desc, amount: r.amount, type: type(r), read: r.read })), used = S.markKnown(lines, account, !!doc.swap);
    for (const { r, dup, match, has } of lines) if (dup) {
      r.known = has || match;
      r.why = match ? ctx.recordedAs(match) : has.date === r.date && has.amount === r.amount ? 'Already in Activity' : `Already in Activity as ${has.desc}, ${cash(has.amount)} on ${date(has.date)}`;
    }
    // what a line or an entry says now, and what the file said before it was corrected
    const told = x => x.read ? [x, x.read] : [x], near = (a, b, days) => a.date && b.date && Math.abs(S.daysBetween(a.date, b.date)) <= days, same = (a, b) => (+a.amount).toFixed(2) === (+b.amount).toFixed(2), alike = (x, y, ok) => told(x).some(a => told(y).some(b => same(a, b) && ok(a, b))), first = s => S.merchant(s).split(' ')[0];
    for (const r of whole) if (!r.why) {
      // a card payment seen from its other side, or a receipt for something already there, a few days apart
      const t = S.db.tx.find(t => !used.has(t) && t.type !== 'adjust' && (r.way === 'move' ? t.type === 'transfer' && (t.account === account || t.to === account) && alike(r, t, (a, b) => near(a, b, 5)) : (t.type === 'income') === (r.way === 'in') && t.type !== 'transfer' && alike(r, t, (a, b) => first(a.desc) && first(a.desc) === first(b.desc) && near(a, b, 4) && (doc.kind === 'receipt' || t.date !== r.date))));
      if (t) { used.add(t); r.why = `Already in Activity: ${t.desc}, ${date(t.date)}`; r.known = t; continue; }
      const g = files.slice(0, files.indexOf(f)).find(g => g.rows.some(q => q.on && !used.has(q) && q.way === r.way && alike(r, q, (a, b) => first(a.desc) === first(b.desc) && near(a, b, g.doc.kind === 'receipt' || doc.kind === 'receipt' ? 4 : 0) || r.way === 'move' && near(a, b, 5)) && used.add(q)));
      if (g) { r.why = `Also in ${g.name}`; r.known = g; }
    }
    for (const r of f.rows) if (!r.touched) r.on = !r.why && !r.stay;
    // the very same lines, uploaded to another account before: they move here instead of counting twice
    const left = whole.filter(r => !r.why && !r.stay), twin = new Map(), taken = new Set(); f.twin = null;
    for (const r of left) { const t = S.db.tx.find(t => !taken.has(t) && t.read && t.read.account !== account && t.read.date === r.read.date && t.read.desc === r.read.desc && t.read.amount === r.read.amount); if (t) { taken.add(t); twin.set(r, t); } }
    const from = [...new Set([...twin.values()].map(t => t.read.account))]; if (twin.size > 1 && twin.size >= left.length / 2 && from.length === 1 && S.accountName(from[0])) f.twin = { from: from[0], of: twin, some: twin.size < left.length };
    f.says = closes(f);
  }
  function take(f) {
    const { doc } = f;
    f.rows = doc.rows.map(x => ({ date: x.date || '', desc: R.shortName(x.desc), short: R.shortName(x.desc), amount: Math.abs(x.amount), way: x.amount > 0 ? 'in' : 'out', read: { date: x.date || '', desc: x.desc, amount: Math.abs(x.amount), way: x.amount > 0 ? 'in' : 'out' }, move: x.move, other: '', category: 'Other', notes: x.notes, flags: [...x.flags, ...(x.pending && x.date ? ['Still pending, so it may change'] : [])], on: true, open: false }));
    settle(f);
  }
  /* Told it is a card after all: there, most lines are purchases. So a file that came out mostly as money in was read the wrong way round, and is turned. Back to a bank account turns it back */
  const mostlyIn = f => f.doc.rows.filter(r => r.amount > 0).length > f.doc.rows.length / 2;
  function turn(f) { f.doc.rows.forEach(r => { r.amount = -r.amount; r.move = R.moveOf(r, f.doc.kind); }); take(f); }
  function asCard(f) {
    const card = S.db.accounts.find(a => a.id === f.account)?.kind === 'debt', { doc } = f;
    if (card && doc.kind === 'bank' && !doc.check?.ok && mostlyIn(f)) { doc.kind = 'card'; doc.turned = true; turn(f); } else if (!card && doc.turned) { doc.kind = 'bank'; doc.turned = false; turn(f); }
  }
  /* payments to a card and moves between accounts are neither spending nor income */
  function settle(f) {
    for (const r of f.rows) if (r.move && !r.touched) {
      const was = r.move.side === 'to' ? 'out' : 'in', to = otherSide(r.move, f.account, f.doc); r.stay = false; r.flags = r.flags.filter(x => !x.startsWith('Looks like') && !x.startsWith('A payment to'));
      if (to) { r.way = 'move'; r.other = to; }
      else { r.way = was; if (f.doc.kind === 'card') { r.stay = true; r.flags.push('A payment to this card. Left out so it isn’t counted as money in'); } else if (S.db.accounts.length > 1) r.flags.push('Looks like a move between accounts'); }
    }
    assess(f);
  }

  /* ---------- the steps ---------- */
  const note = () => S.db.sample ? html`<p class="up-note">These would join the sample numbers. To start clean, <button type="button" class="link" data-act="setup">use your own numbers</button> first.</p>` : '';
  const wrongs = () => files.wrong?.length ? html`<ul class="up-wrong" role="alert">${files.wrong.map(w => html`<li><b>${w.name}</b> ${w.text}</li>`)}</ul>` : '';
  const accept = html`<input type="file" name="file" multiple accept="${TYPES}">`;
  function draw(n = step) {
    step = n; const d = form.closest('dialog'); d.classList.toggle('wide', n === 1); foot().hidden = n !== 1 || !!job; tools.fail('');
    if (job) return reading();
    if (n === 1 && files.length) return check();
    step = 0; d.classList.remove('wide'); foot().hidden = true;
    box().innerHTML = html`${wrongs()}<label class="up-drop">${icon('file')}<b>Take a photo or choose a file</b><span>A bank or card statement, a receipt, or what you own at a broker. PDFs, photos, screenshots and CSVs all work, several at once.</span><span class="up-desk">You can also drop files here or paste a picture.</span>${accept}</label><p class="up-note">Files are read on this device and never leave it. For investments, only the name or symbol is looked up to get a price.</p>${files.length ? html`<button type="button" class="quiet" data-up="back">Back to the ${all().length + owned().length} found</button>` : note()}`;
  }
  function reading() {
    box().innerHTML = html`<div class="up-read"><p class="up-file"></p><progress max="1" value="0" aria-label="Reading"></progress><p class="up-say" role="status">Starting</p><div class="up-ask" hidden></div><button type="button" class="quiet" data-up="stop">Stop</button></div>`; $('[data-up=stop]', form).focus({ preventScroll: true });
  }
  async function run(list) {
    list = [...list]; if (!list.length || job) return;
    const stops = []; let off = false, asking = null;
    const mine = job = { check() { if (off) throw STOPPED; }, onstop: f => stops.push(f), stop() { off = true; asking?.(); stops.forEach(f => { try { f(); } catch {} }); }, password: again => new Promise((yes, no) => { asking = no; ask(again, yes); }) };
    const look = eyes(mine), found = []; mine.onstop(look.stop); files.wrong = []; draw();
    const ask = (again, yes) => {
      const a = $('.up-ask', form); if (!a) return; a.hidden = false; $('.up-say', form).textContent = '';
      a.innerHTML = html`${field('This PDF has a password', html`<input type="password" id="up-pass" autocomplete="off">`, again ? 'That password didn’t open it. Try again.' : 'It’s used once to open the file and isn’t kept.')}<button type="button" class="solid" id="up-open">Open</button>`;
      const i = $('#up-pass', a), send = () => { if (!i.value) return i.focus(); const v = i.value; i.value = ''; a.hidden = true; a.replaceChildren(); yes(v); }; i.focus(); $('#up-open', a).onclick = send; i.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); send(); } };
    };
    for (const [i, file] of list.entries()) {
      const name = file.name || 'Pasted picture', show = $('.up-file', form); if (show) show.textContent = list.length > 1 ? `${name}, ${i + 1} of ${list.length}` : name;
      const say = (t, v) => { const p = $('.up-say', form), b = $('.up-read progress', form); if (p && p.textContent !== t) p.textContent = t; if (b) b.value = (i + v) / list.length; };
      try { const doc = await readFile(file, mine, say, look); if (doc.kind === 'holdings') { say('Finding each one on its exchange', .97); doc.rows.forEach(r => { r.account = placeFor(r.account); }); doc.rows = await H.match(doc.rows, ctx.feed); mine.check(); const parts = [...new Set(doc.rows.map(r => r.account))]; if (parts.length > 1) { parts.forEach((p, k) => found.push({ name: p ? `${p}, from ${name}` : name, place: p, doc: { ...doc, rows: doc.rows.filter(r => r.account === p), notes: k ? [] : doc.notes, off: k ? [] : doc.off } })); continue; } found.push({ name, place: parts[0] || '', doc }); } else found.push({ name, doc }); }
      catch (e) { if (off || e === STOPPED) break; if (!(e instanceof Plain)) console.warn(e); files.wrong.push({ name, text: e instanceof Plain ? e.message : e.message === 'offline' ? 'Prices couldn’t be reached, so the tickers can’t be checked. Try again when you’re connected.' : !navigator.onLine ? 'PDFs and photos need a connection to be read. A CSV from your bank doesn’t.' : 'Something went wrong while reading this file. Try again, or use a CSV from your bank.' }); }
    }
    look.stop(); if (job !== mine) return; job = null; if (!form.isConnected) return;
    if (!off) for (const f of found) { files.push(f); if (f.doc.kind === 'holdings') { f.rows = []; f.hold = f.doc.rows; f.place ||= placeFor(f.name.replace(/[_-]+/g, ' '), true); f.hold.forEach(known); } else { f.account = suggest(f.doc); take(f); } }
    if (found.length && !off) form.dispatchEvent(new Event('input')); // from here there is something to lose
    if (found.length && !off) { if (step === 1) draw(1); else go(1); } else draw(files.length ? step : 0);
    // the Stop button had the focus and is gone: what was read takes it, so a screen reader starts there
    setTimeout(() => { if (form.isConnected && (document.activeElement === document.body || document.activeElement?.tagName === 'DIALOG')) { const h = $('.up-wrong', form) || [...form.querySelectorAll('.up-doc h3')].at(-1); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); } } }, 60);
  }

  /* ---------- checking ---------- */
  const names = f => [...S.db.accounts.map(a => [a.id, a.name]), ['new', `New account: ${newName(f.doc)}`]];
  const said = r => r.way === 'move' ? `Moved ${mover(r) ? 'from' : 'to'} ${S.db.accounts.find(a => a.id === r.other)?.name || 'another account'}` : r.ask ? html`<em>Choose a category</em>` : r.category;
  const mover = r => r.move ? r.move.side === 'from' : files.find(f => f.rows.includes(r)).doc.kind === 'card';
  const line = r => html`<span class="up-name">${r.desc || 'No name'}</span><span class="up-amt ${r.way === 'in' ? 'up' : ''}">${r.amount > 0 ? r.way === 'in' ? signed(r.amount) : r.way === 'move' ? cash(r.amount) : cash(-r.amount) : 'No amount'}</span><span class="up-date">${r.date ? date(r.date, r.date.slice(0, 4) === S.today().slice(0, 4) ? 'md' : 'mdy') : 'No date'}</span><span class="up-cat">${said(r)}</span>${r.why || r.flags.length ? html`<span class="up-why ${r.why ? 'mute' : ''}">${[r.why, ...r.flags].filter(Boolean).join('. ')}</span>` : ''}${chev}`;
  const card = r => { const id = all().indexOf(r); return html`<li class="up-row ${r.on ? '' : 'off'}" data-r="${id}"><label class="up-tick"><input type="checkbox" data-k="on" ${r.on ? html`checked` : ''} aria-label="Add ${r.desc || 'this one'}, ${cash(r.amount)}"></label><button type="button" class="up-main" data-up="open" aria-expanded="${String(r.open)}">${line(r)}</button>${r.open ? edit(r, id) : ''}</li>`; };
  const kinds = r => html`${r.ask ? html`<option value="">Choose a category</option>` : ''}${options(r.way === 'in' ? S.INCOME_CATS : S.SPEND_CATS, r.ask ? '' : r.category)}`;
  const edit = (r, id) => { const f = files.find(f => f.rows.includes(r)), others = S.db.accounts.filter(a => a.id !== f.account); return html`<div class="up-edit">${field('Name', html`<input data-k="desc" value="${r.desc}" maxlength="80" autocomplete="off">`)}<div class="two">${field('Amount ($)', html`<input data-k="amount" type="number" step="0.01" min="0" inputmode="decimal" value="${r.amount ? r.amount.toFixed(2) : ''}">`)}${field('Date', html`<input data-k="date" type="date" value="${r.date}">`)}</div>
    <fieldset class="seg"><legend class="sr">Which way the money went</legend>${[['out', 'Spent'], ['in', 'Received'], ...(others.length ? [['move', 'Moved']] : [])].map(([v, l]) => html`<label><input type="radio" name="up-way-${id}" data-k="way" value="${v}" ${v === r.way ? html`checked` : ''}><span>${l}</span></label>`)}</fieldset>
    ${r.way === 'move' ? field(mover(r) ? 'From' : 'To', html`<select data-k="other"><option value="">Choose one</option>${options(others.map(a => [a.id, a.name]), r.other)}</select>`) : field('Category', html`<select data-k="category">${kinds(r)}</select>`)}<button type="button" class="quiet" data-up="done">${r.flags.length ? 'Looks right' : 'Done'}</button></div>`; };
  const verdict = d => d.check?.ok ? html`<p class="up-sum ok">${icon('check')}<span>Adds up to the closing balance, ${cash(d.check.closing)}.</span></p>` : d.check?.last != null ? html`<p class="up-sum"><span>Every row fits the balance beside it, up to ${cash(d.check.last)}. The statement closes at ${cash(d.check.closing)}, so a page may be missing.</span></p>` : d.check ? html`<p class="up-sum no"><span>${cash(d.check.off)} doesn’t add up between the opening and closing balance. ${d.rows.some(r => r.flags.length) ? 'Check the marked rows, and whether one is missing.' : 'A row may be missing or misread, so compare the list with the statement.'}</span></p>` : d.kind === 'receipt' || !d.ocr && !d.period ? '' : html`<p class="up-sum"><span>${d.picture ? 'This was read from a picture, so look over the amounts.' : 'There’s no opening and closing balance to check against, so look over the amounts.'}</span></p>`;
  function group(f) {
    const must = [], rest = [], here = []; f.rows.forEach(r => (r.why ? here : r.flags.length ? must : rest).push(r));
    const newest = l => l.sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : 0), part = (title, l) => l.length ? html`${title ? html`<h4>${title}</h4>` : ''}<ul>${newest(l).map(card)}</ul>` : '';
    const days = f.rows.map(r => r.date).filter(Boolean).sort(), span = days.length ? days[0] === days[days.length - 1] ? date(days[0], 'mdy') : `${date(days[0], days[0].slice(0, 4) === days[days.length - 1].slice(0, 4) ? 'md' : 'mdy')} to ${date(days[days.length - 1], 'mdy')}` : '';
    return html`<section class="up-doc" data-f="${files.indexOf(f)}"><div><h3>${f.name}</h3><p>${f.rows.length} found${span ? `, ${span}` : ''}</p></div>${verdict(f.doc)}${f.doc.notes.map(n => html`<p class="up-sum"><span>${n}</span></p>`)}
      <div class="two">${field('Account', html`<select data-f-account>${options(names(f), f.account)}</select>`)}${f.doc.again ? field('When was this screenshot taken?', html`<input type="date" data-f-taken value="${f.doc.taken}" max="${S.today()}">`, '“Today” and “Yesterday” count from this day.') : ''}</div>${f.twin ? html`<label class="up-also"><input type="checkbox" data-f-twin ${f.twin.off ? '' : html`checked`}><span>${f.twin.some ? `${f.twin.of.size} of these` : 'These'} are in ${S.accountName(f.twin.from)} now. Move them to ${S.accountName(f.account)}</span></label>` : ''}${f.says ? html`<label class="up-also"><input type="checkbox" data-f-says ${f.says.on ? html`checked` : ''}><span>Set ${S.accountName(f.account)} to ${cash(f.says.figure)}, its balance on ${date(f.says.day)}</span></label>` : ''}<p class="up-tip">Tap a row to change it.</p>
      ${f.doc.swap || f.doc.kind !== 'receipt' && !f.doc.check?.ok && !f.doc.rows.some(r => r.bal != null) && f.rows.length > 2 && mostlyIn(f) ? html`<button type="button" class="quiet" data-up="swap">Swap spent and received</button>` : ''}
      ${part(must.length ? 'Check these first' : '', must)}${part(must.length ? 'The rest' : '', rest)}${part('Already here, left out', here)}</section>`;
  }
  function check() {
    foot().hidden = false; if (files.some(f => f.rows.length || f.hold?.length)) box().innerHTML = html`${wrongs()}<p class="up-total" aria-live="polite"></p>${files.map(f => f.hold ? holdGroup(f) : group(f))}<div class="row up-more"><label class="quiet filebtn">Add another file${accept}</label></div>${note()}`;
    count();
  }
  const shifts = t => { const f = files.find(f => f.twin && !f.twin.off); return f && t.length && t.every(r => f.twin.of.has(r)) ? f : null; };
  function count() {
    const t = ticked(), sum = w => t.filter(r => r.way === w).reduce((s, r) => s + (+r.amount || 0), 0), out = sum('out'), inn = sum('in'), mv = sum('move'), p = $('.up-total', form);
    const hs = bought(), worth = hs.length ? `${hs.length} ${hs.length === 1 ? 'holding' : 'holdings'}` : '', only = !all().length && owned().length;
    if (p) p.textContent = t.length || hs.length ? 'Adding: ' + [out && `${cash(out)} out`, inn && `${cash(inn)} in`, mv && `${cash(mv)} moved`, worth].filter(Boolean).join(', ') : only && owned().every(h => h.why) ? 'All of this is already in your portfolio.' : !only && all().every(r => r.why) ? 'All of this is already in Activity.' : 'Nothing is ticked.';
    const b = $('footer .solid', form); if (b) b.textContent = hs.length ? t.length ? `Add ${t.length + hs.length}` : `Add ${hs.length} to Portfolio` : t.length ? shifts(t) ? `Move ${t.length} to ${S.accountName(shifts(t).account)}` : `Add ${t.length} to Activity` : only ? 'Add to Portfolio' : 'Add to Activity';
  }
  const rowOf = e => { const li = e.target.closest('.up-row'); return li && { li, r: all()[li.dataset.r] }; };
  const redraw = (li, r, focus) => { const t = document.createElement('ul'); t.innerHTML = String(card(r)); const next = t.firstElementChild; li.replaceWith(next); if (focus) $(focus, next)?.focus({ preventScroll: true }); return next; };
  function onClick(e) {
    const b = e.target.closest('[data-up]'); if (!b) return; const what = b.dataset.up;
    if (what === 'stop') { const j = job; job = null; j?.stop(); draw(files.length ? step : 0); }
    if (what === 'back') go(1);
    if (what === 'swap') { const f = files[b.closest('.up-doc').dataset.f]; f.doc.turned = false; turn(f); check(); }
    const hl = e.target.closest('[data-h]'); if (hl) { const h = owned()[hl.dataset.h]; h.open = what === 'hold' ? !h.open : false; if (what === 'held') h.flags = h.lost ? h.flags : []; return holdDraw(hl, h, '.up-main'); }
    const at = rowOf(e); if (!at) return;
    if (what === 'open') { at.r.open = !at.r.open; fold(at.li.parentNode, () => redraw(at.li, at.r, '.up-main')); }
    if (what === 'done') { at.r.open = false; at.r.flags = []; fold(at.li.parentNode, () => redraw(at.li, at.r, '.up-main')); }
  }
  function onChange(e) {
    const x = e.target, sec = x.closest('.up-doc'), f = sec && files[sec.dataset.f];
    if (x.type === 'file') { const l = [...x.files]; x.value = ''; return run(l); }
    if ('fAccount' in x.dataset) { f.account = x.value; asCard(f); settle(f); check(); return $(`[data-f="${sec.dataset.f}"] [data-f-account]`, form).focus({ preventScroll: true }); }
    if ('fTwin' in x.dataset) { f.twin.off = !x.checked; return count(); }
    if ('fSays' in x.dataset) { f.says.on = x.checked; return; }
    if ('fTaken' in x.dataset) { if (!x.value) return; const again = f.doc.again; f.doc = { ...f.doc, ...again(x.value), again, taken: x.value }; take(f); return check(); }
    if (x.name === 'place' || x.name === 'newplace') {
      const doc = x.closest('.up-doc'), f = files[doc.dataset.f], own = $('[name=newplace]', doc), pick = $('[name=place]', doc); own.closest('label').hidden = pick.value !== '+new'; if (x === pick && !own.closest('label').hidden) own.focus();
      f.place = ctx.placeIn({ place: pick.value, newplace: own.value }); for (const h of f.hold) { const was = h.why; known(h); if (was && !h.why && !h.lost && !h.flags.length) h.on = true; const li = $(`[data-h="${owned().indexOf(h)}"]`, doc); if (li) holdDraw(li, h); } return;
    }
    const hl = x.closest('[data-h]'); if (hl && x.dataset.q) return void holdEdit(hl, owned()[hl.dataset.h], x.dataset.q, x.type === 'checkbox' ? x.checked : x.value);
    const at = rowOf(e), k = x.dataset.k; if (!at || !k) return; const { li, r } = at; r.touched = true;
    if (k === 'on') { r.on = x.checked; li.classList.toggle('off', !r.on); return count(); }
    if (k === 'amount') r.amount = Math.round((+x.value || 0) * 100) / 100;
    else if (k === 'way') { r.way = x.value; if (r.way !== 'move' && !(r.picked && (r.way === 'in' ? S.INCOME_CATS : S.SPEND_CATS).includes(r.category))) { r.picked = false; guess(r, f); } }
    else { r[k] = k === 'desc' ? x.value.trim() : x.value; if (k === 'category') { r.picked = !!r.category; r.ask = false; if (!r.picked) guess(r, f); } if (k === 'desc' && !r.picked && r.way !== 'move') { guess(r, f); const s = $('[data-k=category]', li); if (s) s.innerHTML = kinds(r); } }
    if (!r.on && !r.why) { r.on = true; }
    if (k === 'way') redraw(li, r, `[data-k=way][value=${r.way}]`); else { $('.up-main', li).innerHTML = line(r); $('[data-k=on]', li).checked = r.on; li.classList.toggle('off', !r.on); }
    count();
  }
  function add() {
    if (job) return 'Still reading. Wait for it to finish, or stop it.';
    const list = ticked(), hs = bought(); if (!list.length && !hs.length) return 'Tick at least one to add.';
    const odd = hs.find(h => !(h.shares > 0) && !h.trades || !h.custom && !h.found || h.avg == null && !h.trades);
    if (odd) { odd.open = true; const li = $(`.up-row[data-h="${owned().indexOf(odd)}"]`, form); holdDraw(li, odd, !odd.custom && !odd.found ? '[data-q=symbol]' : odd.shares > 0 ? '[data-q=avg]' : '[data-q=shares]'); return !odd.custom && !odd.found ? 'Enter its ticker, or untick it.' : odd.shares > 0 ? 'Enter what each one cost, or 0 if you don’t know.' : 'Enter how many you own.'; }
    const bad = list.find(r => !r.date || !(r.amount > 0) || r.way === 'move' && !r.other);
    if (bad) { bad.open = true; const li = $(`.up-row[data-r="${all().indexOf(bad)}"]`, form), next = redraw(li, bad, !bad.date ? '[data-k=date]' : !(bad.amount > 0) ? '[data-k=amount]' : '[data-k=other]'); next.scrollIntoView({ block: 'center' }); return !bad.date ? 'Add the date for this one, or untick it.' : !(bad.amount > 0) ? 'Add the amount for this one, or untick it.' : 'Choose the other account, or pick Spent or Received.'; }
    const made = new Map(), into = f => {
      if (f.account !== 'new') return f.account; const name = newName(f.doc);
      if (!made.has(name)) { const open = f.doc.check?.ok ? f.doc.check.opening : 0, a = { id: S.uid(), name, kind: f.doc.kind === 'card' ? 'debt' : 'cash', opening: f.doc.kind === 'card' ? -open || 0 : open }; made.set(name, a); S.db.accounts.push(a); }
      return made.get(name).id;
    };
    const done = list.map(r => {
      const f = files.find(f => f.rows.includes(r)), account = into(f), t = { id: S.uid(), date: r.date, desc: r.desc || 'No description', amount: r.amount, type: r.way === 'in' ? 'income' : r.way === 'move' ? 'transfer' : 'expense', category: r.way === 'move' ? '' : r.category, account, notes: r.notes || '', read: { ...r.read, account } }; if (t.category === 'Refunds') { const c = S.refundFor(r.desc) || S.refundFor(r.read.desc); if (c) t.of = c; }
      if (r.way === 'move') { const from = r.move ? r.move.side === 'from' : f.doc.kind === 'card'; t.account = from ? r.other : account; t.to = from ? account : r.other; }
      return t;
    });
    // lines that were in the wrong account leave it, and keep the category and note they had there
    const gone = []; done.forEach((t, i) => { const f = files.find(f => f.rows.includes(list[i])), old = f.twin && !f.twin.off && f.twin.of.get(list[i]); if (!old) return; gone.push(old); if (old.type === t.type && !list[i].picked) t.category = old.category; if (old.of && t.type === 'income') t.of = old.of; t.notes ||= old.notes || ''; });
    const shifted = gone.length && gone.length === done.length ? S.accountName(done[0].read.account) : ''; if (gone.length) S.db.tx = S.db.tx.filter(t => !gone.includes(t));
    done.forEach((t, i) => { S.db.tx.push(t); if (list[i].picked && t.type !== 'transfer') S.learn(t); });
    const backs = files.filter(f => f.hold).map(f => [f, hs.filter(h => f.hold.includes(h))]).filter(x => x[1].length).map(([f, l]) => keepHoldings(l, f.place)).reverse(), back = backs.length ? () => backs.forEach(b => b()) : null, held = `${hs.length} ${hs.length === 1 ? 'holding' : 'holdings'}`;
    if (!done.length) { ctx.commit(`Added ${held} to Portfolio`, () => { back(); ctx.commit(); }, false, location.hash.startsWith('#/portfolio') ? undefined : ['See it', () => { location.hash = '#/portfolio'; }]); return void ctx.refresh(); }
    const set = files.filter(f => f.says?.on && S.db.accounts.some(a => a.id === f.account) && list.some(r => f.rows.includes(r))).map(f => S.holdAt(S.db.accounts.find(a => a.id === f.account), f.says.day, f.says.figure)).filter(Boolean);
    const ids = new Set([...done, ...set].map(t => t.id)), fresh = new Set([...made.values()].map(a => a.id)), went = ctx.landed(done);
    ctx.commit(`${shifted ? `Moved ${done.length} to ${shifted}` : `Added ${done.length} to Activity${went.where}`}${back ? `, and ${held} to Portfolio` : ''}`, () => { back?.(); S.db.tx = S.db.tx.filter(t => !ids.has(t.id)); S.db.tx.push(...gone); if (fresh.size) S.db.accounts = S.db.accounts.filter(a => !fresh.has(a.id) || S.db.tx.some(t => t.account === a.id || t.to === a.id)); ctx.commit(); }, false, went.show); if (back) ctx.refresh();
  }

  dialog({
    title: 'Upload a file', action: 'Add to Activity', body: html`<div id="up"></div>`, onSubmit: add,
    ready: (f, t) => {
      form = f; tools = t; const d = f.closest('dialog'); let shut = false; d.classList.add('from-file');
      // brought back with Reopen, it goes straight to the lines
      go = t.steps(n => { if (shut) { shut = false; document.addEventListener('paste', paste); n = files.length ? 1 : 0; } draw(n); });
      // choosing a file or typing its password changes nothing. The lines that were read are what closing would lose
      f.addEventListener('input', e => { if (e.target !== f && !e.target.closest('.up-doc')) e.stopPropagation(); }, true);
      f.addEventListener('click', onClick); f.addEventListener('change', onChange);
      f.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('input:not([type=checkbox]):not([type=radio])')) { e.preventDefault(); e.target.blur(); } });
      const drag = e => { if (![...e.dataTransfer?.types || []].includes('Files')) return; e.preventDefault(); d.classList.toggle('over', e.type === 'dragover'); if (e.type === 'drop') run(e.dataTransfer.files); };
      for (const n of ['dragover', 'dragleave', 'drop']) d.addEventListener(n, drag);
      const paste = e => { if (d.open && e.clipboardData?.files.length) { e.preventDefault(); run(e.clipboardData.files); } };
      document.addEventListener('paste', paste);
      d.addEventListener('close', () => { const j = job; job = null; j?.stop(); shut = true; document.removeEventListener('paste', paste); });
      draw(0); if (given?.length) run(given);
    }
  });
}
