/* My Budget: Research. A map of the largest companies, sized by worth and coloured by how they moved, and lists to look through and narrow down. */
import * as S from './store.js';
import { html, raw, $, cash, pct, price, tone, date, icon, pills, ghost, dialog, toast } from './ui.js';

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches, narrow = () => matchMedia('(max-width:760px)').matches;
/* name, what puts a company on it in plain words, and what to keep in mind */
const LISTS = {
  trending: ['Trending', 'What people are looking up most on Yahoo Finance right now.', 'Attention is not the same as value.'],
  gainers: ['Top gainers', 'The biggest rises of the day.', 'A sharp one-day jump can reverse just as fast.'],
  losers: ['Top losers', 'The biggest falls of the day.', 'Look for the news behind the fall first.'],
  hot: ['Unusually busy', 'Trading at least 1.5 times their usual number of shares.', 'Something is usually going on. The headlines often say what.'],
  active: ['Most traded', 'The most shares changing hands today.'],
  value: ['Value', 'Large companies with a low price for what they earn.', 'Cheap can also mean trouble is expected.'],
  growth: ['Growth', 'Technology companies whose sales and profits are growing quickly.'],
  fair: ['Growth at a fair price', 'Profits growing quickly while the price stays modest.'],
  dividends: ['Dividends', 'Pay at least 3% of their price a year in dividends.', 'A very high dividend can be a sign it may be cut.'],
  highs: ['Near their high', 'Within 3% of the highest price in a year.'],
  lows: ['Near their low', 'Within 5% of the lowest price in a year.'],
  small: ['Small companies rising', 'Smaller companies up today.', 'Small companies swing more, both ways.'],
  shorted: ['Most bet against', 'The shares most often sold by people expecting a fall.']
};
/* Canada's lists are worked out from everything that trades there, so some are described a little differently */
const IN_CANADA = { gainers: ['Top gainers', 'The biggest rises of the day, among companies worth $100M or more.', 'A sharp one-day jump can reverse just as fast.'], losers: ['Top losers', 'The biggest falls of the day, among companies worth $100M or more.', 'Look for the news behind the fall first.'], value: ['Value', 'Companies worth $2B or more with a P/E under 15.', 'Cheap can also mean trouble is expected.'], growth: ['Growth', 'Analysts expect profits to grow at least 25%.', 'Forecasts are often wrong.'], fair: ['Growth at a fair price', 'Analysts expect profits to grow at least 10%, at a price under 18 times those profits.'], small: ['Small companies rising', 'Worth under $2B and up today.', 'Small companies swing more, both ways.'] };
const SIZES = [['', 'Any size'], ['200', 'Over $200B'], ['10', '$10B to $200B'], ['2', '$2B to $10B'], ['0', 'Under $2B']], PES = [['', 'Any P/E'], ['15', 'P/E under 15'], ['25', 'P/E under 25'], ['40', 'P/E under 40']], YIELDS = [['', 'Any dividend'], ['1', 'Pays 1% or more'], ['3', 'Pays 3% or more'], ['5', 'Pays 5% or more']], PRICES = [['', 'Any price'], ['20', 'Under $20'], ['100', 'Under $100'], ['100+', '$100 and up']];
const SORTS = [['', 'List order'], ['chg', 'Biggest rise'], ['-chg', 'Biggest fall'], ['cap', 'Largest'], ['pe', 'Lowest P/E'], ['yld', 'Highest dividend'], ['vol', 'Busiest']];
const SPANS = { d: [5, 3, 'today'], w: [6, 6, 'this week'], m: [7, 12, 'this month'], y: [8, 45, 'over the past year'] };
/* the further it moved, the stronger the colour; small moves can still be told apart */
const shade = (v, most) => v == null ? 'var(--n)' : `color-mix(in srgb,var(${v > 0 ? '--u' : '--d'}) ${Math.round(Math.min(1, Math.abs(v) / most) ** .65 * 100)}%,var(--n))`;
const big = v => v == null ? '–' : '$' + Intl.NumberFormat('en-CA', { notation: 'compact', maximumFractionDigits: v >= 1e11 ? 0 : 1 }).format(v).replace(/\s/g, '');

/* squarified: each row of tiles is filled until another would make them thinner */
function lay(items, x, y, w, h, out = []) {
  const total = items.reduce((s, i) => s + i.v, 0); if (!total || w <= 0 || h <= 0) return out; const k = w * h / total; let rest = [...items].sort((a, b) => b.v - a.v);
  while (rest.length) { // largest first, so a row's own largest is its first and its smallest the one just added
    const side = Math.min(w, h), top = rest[0].v * k, worst = (s, low) => Math.max(side * side * top / (s * s), s * s / (side * side * low));
    let n = 1, sum = top; while (n < rest.length && worst(sum + rest[n].v * k, rest[n].v * k) <= worst(sum, rest[n - 1].v * k)) sum += rest[n++].v * k;
    const row = rest.slice(0, n), thick = sum / side; let at = 0;
    row.forEach(i => { const len = i.v * k / thick; out.push(w >= h ? { i, x, y: y + at, w: thick, h: len } : { i, x: x + at, y, w: len, h: thick }); at += len; });
    if (w >= h) { x += thick; w -= thick; } else { y += thick; h -= thick; } rest = rest.slice(n);
  }
  return out;
}

/* size and P/E as the lists gave them, so a stock's own page says the same */
export const listedFigures = new Map();
export default function (ctx) {
  const { ui, main, api, link, short } = ctx, maps = {}, sets = {}; let data = null, watch = null;
  Object.assign(ui, { where: 'us', span: 'd', sector: '', find: S.db.settings.findIn === 'ca' ? 'ca' : 'us', scr: 'active', f: { size: '', pe: '', yld: '', price: '' }, sort: '', most: 15 });
  const lists = () => ui.find === 'ca' ? { ...LISTS, ...IN_CANADA } : LISTS, asked = () => JSON.stringify([ui.find, ui.scr, ui.f, ui.sort]), kept = () => S.db.screens.find(x => JSON.stringify([x.where, x.scr, { size: '', pe: '', yld: '', price: '', ...x.f }, x.sort]) === asked());
  const own = s => S.db.holdings.some(h => h.symbol === s && h.trades.length), here = () => location.hash.startsWith('#/research');
  const problem = act => html`<p class="empty">This couldn’t load right now. <button type="button" class="link" data-act="${act}">Try again</button></p>`;

  function view() {
    main.innerHTML = html`<div class="wrap page r-page"><div class="v-top">${ctx.investTabs('research')}<form class="r-find" role="search"><label class="a-find">${icon('search')}<span class="sr">Look up a stock, fund or coin</span><input type="search" name="find" autocomplete="off" spellcheck="false" placeholder="Look up a stock"></label><div class="found"></div></form></div>
      <section class="p-hero r-hero"><h1 id="r-says">${ghost.lines(1)}</h1><p class="p-say" id="r-more"></p></section>
      <section class="r-map" aria-label="Market map"><div class="r-tools">${pills('mapwhere', [['us', 'US'], ['ca', 'Canada']], ui.where, 'Market')}${pills('mapspan', [['d', 'Day'], ['w', 'Week'], ['m', 'Month'], ['y', 'Year']], ui.span, 'Time')}<div class="r-key" id="r-key" aria-hidden="true"></div></div>
        <div class="r-lists r-inds" id="r-inds" role="group" aria-label="Industry"></div><div class="hm" id="hm"><div class="hm-wait"></div></div><div class="hm-foot"><p id="hm-note"></p></div><details class="as-table"><summary>Read the map as a table${ctx.chev}</summary><div id="hm-table"></div></details></section>
      <section class="panel sheet r-screen" aria-label="Stock screener"><div class="v-head"><h2>Find stocks</h2>${pills('findin', [['us', 'US'], ['ca', 'Canada']], ui.find, 'Country')}</div>
        <div class="r-lists r-saved" id="r-saved" role="group" aria-label="Your saved searches"></div>
        <div class="r-lists" id="r-lists" role="group" aria-label="Lists">${Object.entries(LISTS).map(([id, [n]]) => html`<button type="button" class="pick-one" data-act="scr" data-v="${id}" aria-pressed="${String(ui.scr === id)}">${n}</button>`)}</div>
        <p class="r-what" id="r-what" aria-live="polite"></p>
        <div class="r-filt">${[['size', SIZES, 'Company size'], ['pe', PES, 'Price to earnings'], ['yld', YIELDS, 'Dividend'], ['price', PRICES, 'Share price']].map(([k, l, n]) => html`<label><span class="sr">${n}</span><select data-f="${k}">${l.map(([v, t]) => html`<option value="${v}" ${ui.f[k] === v ? raw('selected') : ''}>${t}</option>`)}</select></label>`)}<label class="r-sort"><span class="sr">Sort by</span><select data-f="sort">${SORTS.map(([v, t]) => html`<option value="${v}" ${ui.sort === v ? raw('selected') : ''}>${t}</option>`)}</select></label></div>
        <div class="r-keep" id="r-keep"></div><div id="r-rows">${ghost.lines(8)}</div></section>
      <p class="r-foot">Lists from Yahoo Finance to start from, not advice.</p></div>`;
    const look = $('.r-find', main); ctx.symbolSearch(look, x => { location.hash = ctx.link(x.symbol); });
    look.onsubmit = e => { e.preventDefault(); $('.found button', look)?.click(); }; look.onkeydown = e => { if (e.key === 'Escape') { look.elements.find.value = ''; $('.found', look).replaceChildren(); } };
    main.querySelectorAll('.r-filt select').forEach(s => { s.onchange = () => { if (s.dataset.f === 'sort') ui.sort = s.value; else ui.f[s.dataset.f] = s.value; ui.most = 15; rows(true); }; });
    widths.clear(); drawMap(true);
    getLists(); watch?.disconnect(); let w = 0; watch = new ResizeObserver(() => { const n = $('#hm')?.clientWidth; if (n && n !== w) { if (w) drawTiles(); w = n; } }); watch.observe($('#hm'));
  }

  /* ---------- the map ---------- */
  async function drawMap(first) {
    const where = ui.where; if (maps[where]) { drawTiles(first); if (Date.now() - maps[where].got < 6e4) return; }
    else if (!first) $('#hm').classList.add('busy');
    let m = null; try { m = await api('map', { where }); } catch { /* said below */ } if (!here() || ui.where !== where || !$('#hm')) return; $('#hm').classList.remove('busy');
    if (!m) { if (!maps[where]) { $('#hm').innerHTML = problem('mapretry'); $('#r-says').textContent = 'Research'; } return; }
    const fresh = !maps[where]; maps[where] = { ...m, got: Date.now() }; drawTiles(fresh);
  }
  function words(m) {
    const [k, , when] = SPANS[ui.span], l = m.items.filter(i => i[k] != null), up = l.filter(i => i[k] > 0).length, sum = l.reduce((s, i) => s + i[3], 0), day = new Date(m.time), now = S.isToday({ time: m.time, currency: 'USD' }), g = [...new Set(l.map(i => i[2]))].map(n => { const x = l.filter(i => i[2] === n), c = x.reduce((s, i) => s + i[3], 0); return [n, x.reduce((s, i) => s + i[k] * i[3], 0) / c]; }).sort((a, b) => b[1] - a[1]);
    const time = ui.span !== 'd' ? when : now ? 'today' : `on ${date(m.time, 'wd').split(',')[0]}`, share = up / l.length;
    $('#r-says').textContent = `${share > .75 ? 'Most' : share > .55 ? 'More than half the' : share > .45 ? 'About half the' : share > .25 ? 'Fewer than half the' : 'Few'} big ${ui.where === 'ca' ? 'Canadian' : 'US'} companies rose ${time}.`;
    const top = g[0], low = g[g.length - 1]; $('#r-more').innerHTML = html`${up} of ${l.length} went up. ${top[0]} did best, <span class="${tone(top[1])}">${pct(top[1])}</span>, and ${low[0].toLowerCase()} did worst, <span class="${tone(low[1])}">${pct(low[1])}</span>.`;
  }
  /* the ticker as large as its tile allows, and the change under it whenever both can be read */
  const pen = document.createElement('canvas').getContext('2d'), widths = new Map(), broad = (t, heavy) => { const id = (heavy ? 'b' : '') + t; if (!widths.has(id)) { pen.font = `${heavy ? 600 : 400} 12px ${getComputedStyle(document.body).fontFamily}`; widths.set(id, pen.measureText(t).width / 12 * 1.04); } return widths.get(id); };
  // names are fitted to their tiles, so when the letters arrive after the first drawing they are fitted again, in place
  document.fonts?.addEventListener('loadingdone', () => { const was = widths.get('bAMZN'); widths.clear(); const box = $('#hm'); if (!here() || !box || !maps[ui.where] || was === broad('AMZN', true)) return; box.classList.add('still'); drawTiles(); void box.offsetWidth; requestAnimationFrame(() => box.classList.remove('still')); });
  function face(sym, v, w, h) {
    const says = v == null ? '' : pct(v), wide = Math.min(26, (w - Math.max(8, w * .16)) / broad(sym, true)), under = 9.5, two = Math.min(wide, (h - 5) / 1.95), low = Math.max(under, two * .6);
    if (says && two >= 9 && broad(says) * low < w - 6) return [two, low]; const both = Math.min(wide, (h - 5 - under * 1.2) / 1.15); if (says && both >= 9 && broad(says) * under < w - 6) return [both, under];
    return [Math.min(wide, h * .62), 0];
  }
  function drawTiles(first) {
    const box = $('#hm'), m = maps[ui.where]; if (!box || !m) return; const [k, most] = SPANS[ui.span], W = box.clientWidth, small = narrow(), one = ui.sector && m.items.some(i => i[2] === ui.sector) ? ui.sector : ''; words(m);
    const H = one ? small ? 440 : 480 : small ? Math.round(W * 1.72) : Math.round(Math.min(640, W * .54)); box.style.height = H + 'px'; $('.hm-wait', box)?.remove(); $('.empty', box)?.remove();
    const groups = [...new Set(m.items.map(i => i[2]))], names = groups.filter(n => !one || n === one), areas = lay(names.map(n => ({ n, v: m.items.filter(i => i[2] === n).reduce((s, i) => s + i[3] ** .8, 0) })), 0, 0, W, H), seen = new Set(), tall = one ? 32 : 24, gap = small ? 1.5 : 2; let left = 0;
    const there = new Map([...box.querySelectorAll('[data-k]')].map(e => [e.dataset.k, e])), put = (key, make, a, i) => { let e = there.get(key); const isNew = !e; if (isNew) { e = make(); e.dataset.k = key; box.append(e); } Object.assign(e.style, { transform: `translate(${a.x}px,${a.y}px)`, width: Math.max(0, a.w) + 'px', height: Math.max(0, a.h) + 'px' }); seen.add(key); if (isNew && !calm()) e.animate([{ opacity: 0, scale: .86 }, { opacity: 1, scale: 1 }], { duration: 380, delay: first ? Math.min(i, 60) * 9 : 60, easing: 'cubic-bezier(.22,.8,.24,1)', fill: 'backwards' }); return e; }; let count = 0;
    areas.forEach(({ i: g, x, y, w, h }) => {
      const own_ = m.items.filter(i => i[2] === g.n), told = own_.filter(i => i[k] != null), move = told.reduce((s, i) => s + i[k] * i[3], 0) / (told.reduce((s, i) => s + i[3], 0) || 1);
      const head = h > 60 && w > 46 ? tall : 0; if (head) { const e = put('g:' + g.n, () => { const b = document.createElement('button'); b.type = 'button'; b.className = 'hm-g'; b.dataset.act = 'mapsector'; return b; }, { x, y, w: w - gap, h: head }, count); e.dataset.v = one ? '' : g.n; e.classList.toggle('back', !!one); e.innerHTML = one ? html`${icon('back')}<span>All industries</span><em>${g.n} <b class="${tone(move)}">${pct(move)}</b></em>` : html`<span>${g.n}</span>${w > g.n.length * 6.4 + 58 ? html`<b class="${tone(move)}">${pct(move)}</b>` : ''}`; e.setAttribute('aria-label', one ? 'Show all industries' : `Show only ${g.n}`); }
      // a tile too small to name says nothing, so the smallest companies give their room to the rest. The table still has them all
      let l = own_.map(i => ({ i, v: i[3] ** .8 })).sort((a, b) => b.v - a.v), tiles = lay(l, x, y + head, w, h - head); const all = l.length; while (l.length > 1 && tiles.some(t => t.h - gap < 17 || (t.w - gap - 8) / broad(short(t.i.i[0]), true) < 8)) { l = l.slice(0, -1); tiles = lay(l, x, y + head, w, h - head); } left += all - l.length;
      tiles.forEach(t => {
        const [s, name] = t.i.i, v = t.i.i[k], tw = t.w - gap, th = t.h - gap, sym = short(s), [size, low] = face(sym, v, tw, th), e = put(s, () => { const a = document.createElement('a'); a.className = 'hm-t'; a.tabIndex = -1; a.setAttribute('aria-hidden', 'true'); return a; }, { x: t.x, y: t.y, w: tw, h: th }, count++);
        e.href = link(s); e.style.backgroundColor = shade(v, most); e.classList.toggle('mine', own(s)); e.dataset.name = name; e.dataset.v = v == null ? '' : v; e.innerHTML = size >= 7 ? html`<b style="font-size:${size.toFixed(1)}px">${sym}</b>${low ? html`<span style="font-size:${low.toFixed(1)}px">${pct(v)}</span>` : ''}` : '';
      });
    });
    [...box.querySelectorAll('[data-k]')].filter(e => !seen.has(e.dataset.k)).forEach(e => { e.removeAttribute('data-k'); e.style.pointerEvents = 'none'; if (calm()) return e.remove(); e.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, fill: 'forwards' }).onfinish = () => e.remove(); });
    $('#r-key').innerHTML = [-1, -.6, -.2, 0, .2, .6, 1].map(c => `<i style="background:${shade(c * most, most)}">${c === 0 ? '0' : Math.abs(c) === 1 ? (c < 0 ? '−' : '+') + most + '%' : ''}</i>`).join('');
    const inds = $('#r-inds'), had = inds.scrollLeft; inds.innerHTML = ['', ...groups].map(n => html`<button type="button" class="pick-one" data-act="mapsector" data-v="${n}" aria-pressed="${String(n === one)}">${n || 'All'}</button>`).join(''); inds.scrollLeft = had;
    const mine = m.items.filter(i => own(i[0]) && (!one || i[2] === one)).length; $('#hm-note').textContent = [mine && 'A white frame marks what you own.', ui.where === 'ca' && 'Canadian companies also listed in New York.'].filter(Boolean).join(' ');
    // the table is made when it is opened, not each time the map moves
    const table = $('#hm-table'), fold = table.closest('details'), fill = () => { table.innerHTML = html`<table><thead><tr><th>Company</th><th>Industry</th><th class="n">Change</th></tr></thead><tbody>${m.items.filter(i => !one || i[2] === one).sort((a, b) => (b[k] ?? -999) - (a[k] ?? -999)).map(i => html`<tr><td><a href="${link(i[0])}" data-peek="${i[0]}">${i[1]}</a></td><td>${i[2]}</td><td class="n ${tone(i[k])}">${i[k] == null ? '–' : pct(i[k])}</td></tr>`)}</tbody></table>`; }; if (fold) { fold.ontoggle = () => { if (fold.open) fill(); }; if (fold.open) fill(); else table.replaceChildren(); } else fill(); hover(box);
  }
  function hover(box) {
    if (box.dataset.ready) return; box.dataset.ready = '1'; const tip = document.createElement('div'); tip.className = 'tip'; tip.hidden = true; box.append(tip);
    box.addEventListener('pointermove', e => { const t = e.pointerType === 'mouse' && e.target.closest('.hm-t'); if (!t || !t.dataset.k) { tip.hidden = true; return; } const i = maps[ui.where].items.find(x => x[0] === t.dataset.k); if (!i) return; if (tip.dataset.s !== i[0]) { tip.dataset.s = i[0]; tip.innerHTML = html`<b>${i[1]}</b><div><span>${cash(i[4])}${ui.where === 'us' ? ' USD' : ''}, worth ${big(i[3] * 1e6)} USD</span></div><div><span>${pct(i[5])} day${i[6] == null ? '' : `, ${pct(i[6])} week`}${i[7] == null ? '' : `, ${pct(i[7])} month`}${i[8] == null ? '' : `, ${pct(i[8])} year`}</span></div>`; }
      tip.hidden = false; const r = box.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; tip.style.left = Math.max(0, Math.min(r.width - tip.offsetWidth, x + (x > r.width / 2 ? -tip.offsetWidth - 14 : 14))) + 'px'; tip.style.top = Math.max(0, Math.min(r.height - tip.offsetHeight, y + 14)) + 'px'; });
    box.addEventListener('pointerleave', () => { tip.hidden = true; });
    // a plain click opens a closer look; with a key held it is an ordinary link, so a new tab still works
    box.closest('.r-map').addEventListener('click', e => { const a = e.target.closest('.hm-t[data-k],[data-peek]'), s = a && (a.dataset.k || a.dataset.peek); if (!s || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return; e.preventDefault(); tip.hidden = true; ctx.peek(s, maps[ui.where].items.find(x => x[0] === s)?.[1]); });
  }

  /* ---------- the lists ---------- */
  async function getLists() {
    const where = ui.find, had = sets[where]; data = had?.d || null; saved(); if (data) { ready(false); if (Date.now() - had.at < 9e4) return; }
    let d = null; try { d = await api('screen', { where }); } catch { /* said below */ } if (d) for (const [k, r] of Object.entries(d.rows)) listedFigures.set(k, { size: r[3], pe: r[6] }); if (!here() || !$('#r-rows') || ui.find !== where) return;
    if (!d) { if (!data) $('#r-rows').innerHTML = problem('scrretry'); return; }
    const all = Object.keys(d.rows), at = (s, i) => d.rows[s][i], usual = s => at(s, 5) >= 3e5 ? at(s, 4) / at(s, 5) : 0;
    d.lists.hot = all.filter(s => usual(s) >= 1.5 && at(s, 1) >= 1).sort((a, b) => usual(b) - usual(a)).slice(0, 80);
    d.lists.dividends = all.filter(s => at(s, 8) >= 3 && at(s, 3) >= 2e9).sort((a, b) => at(b, 3) - at(a, 3)); d.lists.highs = all.filter(s => at(s, 9) && at(s, 1) >= at(s, 9) * .97 && at(s, 3) >= 2e9).sort((a, b) => at(b, 3) - at(a, 3)); d.lists.lows = all.filter(s => at(s, 10) && at(s, 1) <= at(s, 10) * 1.05 && at(s, 3) >= 2e9).sort((a, b) => at(b, 3) - at(a, 3));
    const first = !data; data = d; sets[where] = { d, at: Date.now() }; ready(first);
  }
  function ready(first) {
    if (!data.lists[ui.scr]?.length) ui.scr = Object.keys(LISTS).find(k => data.lists[k]?.length) || ui.scr;
    main.querySelectorAll('#r-lists button').forEach(b => { b.hidden = !data.lists[b.dataset.v]?.length; b.setAttribute('aria-pressed', String(b.dataset.v === ui.scr)); }); rows(first);
  }
  /* searches kept by name: one tap brings back the country, the list, the filters and the order */
  function saved() {
    const box = $('#r-saved'), now = kept(); if (!box) return; box.hidden = !S.db.screens.length;
    box.innerHTML = S.db.screens.map(x => html`<button type="button" class="pick-one" data-act="scrsaved" data-id="${x.id}" aria-pressed="${String(x === now)}">${icon('star')}${x.name}</button>`).join('');
    $('#r-keep').innerHTML = now ? html`<span>Saved as ${now.name}.</span> <button type="button" class="link" data-act="scrdrop" data-id="${now.id}">Remove</button>` : html`<button type="button" class="link" data-act="scrsave">Save this search</button>`;
  }
  const words_ = () => [lists()[ui.scr][0], ...[['size', SIZES], ['pe', PES], ['yld', YIELDS], ['price', PRICES]].filter(([k]) => ui.f[k]).map(([k, l]) => l.find(o => o[0] === ui.f[k])[1].replace(/^P/, m => m).replace('Pays ', 'pays ').replace('Under', 'under').replace('Over', 'over'))].join(', ') + (ui.find === 'ca' ? ', Canada' : '');
  const fill = () => { main.querySelectorAll('.r-filt select').forEach(s => { s.value = s.dataset.f === 'sort' ? ui.sort : ui.f[s.dataset.f]; }); main.querySelectorAll('[data-act=findin]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === ui.find))); ctx.slide(); };
  const country = v => { ui.find = v; ui.most = 15; S.db.settings.findIn = v; S.save(); };
  /* while New York and Toronto trade, a day's count is still growing, so it is named as such */
  const trading = () => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(Date.now()).map(x => [x.type, x.value])), at = p.hour * 60 + +p.minute; return !/^(Sat|Sun)/.test(p.weekday) && at >= 570 && at < 960; };
  function rows(move) {
    const box = $('#r-rows'); if (!box || !data) return; const [, what] = lists()[ui.scr], f = ui.f, at = i => s => data.rows[s][i], usual = s => at(5)(s) ? at(4)(s) / at(5)(s) : null;
    let l = (data.lists[ui.scr] || []).filter(s => { const [, p, , cap, , , pe, , y] = data.rows[s], b = cap / 1e9; return (!f.size || cap != null && (f.size === '200' ? b >= 200 : f.size === '10' ? b >= 10 && b < 200 : f.size === '2' ? b >= 2 && b < 10 : b < 2)) && (!f.pe || pe > 0 && pe < +f.pe) && (!f.yld || y >= +f.yld) && (!f.price || (f.price === '100+' ? p >= 100 : p < +f.price)); });
    const by = { chg: [at(2), -1], '-chg': [at(2), 1], cap: [at(3), -1], pe: [s => at(6)(s) > 0 ? at(6)(s) : null, 1], yld: [at(8), -1], vol: [usual, -1] }[ui.sort]; if (by) l = [...l].sort((a, b) => { const x = by[0](a), y = by[0](b); return x == null ? 1 : y == null ? -1 : (x - y) * by[1]; });
    saved(); const filtered = Object.values(f).some(Boolean); $('#r-what').innerHTML = html`<span>${what}</span>`;
    box.innerHTML = l.length ? html`<p class="s-row s-cols hide-s"><span>${l.length} ${l.length === 1 ? 'company' : 'companies'}</span><span>Price (${ui.find === 'ca' ? 'CAD' : 'USD'})</span><span>Worth</span><span>P/E</span><span>Dividend</span><span>${trading() ? 'So far today vs usual' : 'Trading vs usual'}</span><span></span></p><ul>${l.slice(0, ui.most).map(s => { const [name, p, c, cap, , , pe, , y] = data.rows[s], u = usual(s), facts = [cap != null && big(cap), pe > 0 && `P/E ${pe.toFixed(0)}`, y > 0 && `pays ${y.toFixed(1)}%`].filter(Boolean); return html`<li><a class="s-row" href="${link(s)}"><span class="v-nm"><b>${short(s)}</b>${own(s) ? html`<em>You own this</em>` : S.db.watch.includes(s) ? html`<em>Watching</em>` : ''}<small>${name}</small><small class="s-facts">${facts.join(', ')}</small></span><span class="n"><b>${price(p)}</b><small class="${tone(c)}">${pct(c)}</small></span><span class="n">${big(cap)}</span><span class="n">${pe > 0 ? pe.toFixed(1) : '–'}</span><span class="n">${y > 0 ? y.toFixed(1) + '%' : '–'}</span><span class="n ${u >= 1.5 ? 's-hot' : ''}">${u == null ? '–' : u.toFixed(1) + '×'}</span>${icon('next')}</a></li>`; })}</ul>${l.length > ui.most ? html`<button type="button" class="link v-more" data-act="scrmore">Show ${Math.min(25, l.length - ui.most)} more of ${l.length}</button>` : ''}`
      : html`<p class="empty">Nothing on this list fits${filtered ? html`. <button type="button" class="link" data-act="scrclear">Clear the filters</button>` : ' right now.'}</p>`;
    if (move && !calm()) box.querySelectorAll('li').forEach((e, i) => { if (i < 15) e.animate([{ opacity: 0, transform: 'translate3d(0,12px,0)' }, { opacity: 1, transform: 'none' }], { duration: 340, delay: i * 24, easing: 'cubic-bezier(.22,.8,.24,1)', fill: 'backwards' }); });
  }
  const press = b => { b.parentNode.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === b))); ctx.slide(); };
  return { view, act: {
    mapwhere: b => { ui.where = b.dataset.v; ui.sector = ''; press(b); $('#hm').querySelectorAll('[data-k]').forEach(e => e.remove()); drawMap(); }, mapspan: b => { ui.span = b.dataset.v; press(b); drawTiles(); }, mapsector: b => { const chip = b.closest('#r-inds'); ui.sector = b.dataset.v; drawTiles(); (chip ? $(`#r-inds [data-v="${ui.sector}"]`) : $('.hm-g'))?.focus({ preventScroll: true }); if (chip) { const c = $('#r-inds [aria-pressed=true]'), p = c.parentNode; p.scrollTo({ left: c.offsetLeft - p.clientWidth / 2 + c.offsetWidth / 2, behavior: calm() ? 'instant' : 'smooth' }); } },
    scr: b => { ui.scr = b.dataset.v; ui.most = 15; press(b); const p = b.parentNode; p.scrollTo({ left: b.offsetLeft - p.clientWidth / 2 + b.offsetWidth / 2, behavior: calm() ? 'instant' : 'smooth' }); rows(true); }, scrmore: () => { const n = ui.most; ui.most += 25; rows(); $('#r-rows').querySelectorAll('li a')[n]?.focus({ preventScroll: true }); },
    findin: b => { if (b.dataset.v === ui.find) return; country(b.dataset.v); press(b); $('#r-rows').innerHTML = ghost.lines(8); getLists(); },
    scrsave: () => dialog({ title: 'Save this search', action: 'Save', body: html`<label class="field"><span>Name</span><input name="name" maxlength="60" autocomplete="off" value="${words_()}" autofocus></label><p>It keeps the country, the list, the filters and the order.</p>`, ready: f => f.elements.name.select(), onSubmit: v => { const name = v.name.trim(); if (!name) return ['Give it a name.', 'name']; S.db.screens.push({ id: S.uid(), name, where: ui.find, scr: ui.scr, f: { ...ui.f }, sort: ui.sort }); if (S.save()) toast(`Saved ${name}`); saved(); } }),
    scrsaved: b => { const x = S.db.screens.find(i => i.id === b.dataset.id); if (!x) return; const moved = x.where !== ui.find; country(x.where); ui.scr = x.scr; ui.f = { size: '', pe: '', yld: '', price: '', ...x.f }; ui.sort = x.sort || ''; fill(); if (moved && !sets[x.where]) $('#r-rows').innerHTML = ghost.lines(8); getLists(); },
    scrdrop: b => { const i = S.db.screens.findIndex(x => x.id === b.dataset.id), x = S.db.screens[i]; if (!x) return; S.db.screens.splice(i, 1); S.save(); saved(); toast(`Removed ${x.name}`, () => { S.db.screens.splice(i, 0, x); S.save(); saved(); }); }, scrclear: () => { ui.f = { size: '', pe: '', yld: '', price: '' }; main.querySelectorAll('.r-filt select').forEach(s => { if (s.dataset.f !== 'sort') s.value = ''; }); rows(true); }, mapretry: () => { $('#hm').innerHTML = '<div class="hm-wait"></div>'; drawMap(true); }, scrretry: () => { $('#r-rows').innerHTML = ghost.lines(8); getLists(); }
  } };
}
