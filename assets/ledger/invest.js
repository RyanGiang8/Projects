/* My Budget: more for Invest. Your holdings beside the market, two stocks on one chart, price alerts, and what is coming up. */
import * as S from './store.js';
import { html, raw, $, cash, pct, price, units, tone, date, toast, dialog, icon, pills, ghost, MONEY } from './ui.js';
import { line, css } from './charts.js';

const MARKS = { sp: ['S&P 500', '--g-invested'], tsx: ['TSX', '--g-living'], nq: ['Nasdaq', '--g-living'] }, NAMED = { '^GSPC': 'S&P 500', '^GSPTSE': 'TSX', '^DJI': 'Dow', '^IXIC': 'Nasdaq' };
const RANGES = [['1d', '1D'], ['5d', '5D'], ['1mo', '1M'], ['6mo', '6M'], ['1y', '1Y'], ['5y', '5Y']], OVER = { '1d': 'today', '5d': 'over 5 days', '1mo': 'over a month', '6mo': 'over 6 months', '1y': 'over a year', '5y': 'over 5 years' };
const key = (color, name, v) => html`<span><i style="background:${css(color)}"></i>${name} <b class="${tone(v)}">${pct(v)}</b></span>`;
const pctAxis = n => (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(+n.toFixed(1)) + '%';

export default function (ctx) {
  const { ui, main, api, link, short, commit } = ctx, nameOf = s => NAMED[s] || S.quote(s)?.name || S.db.holdings.find(h => h.symbol === s)?.name || s, label = s => NAMED[s] || short(s);

  /* ---------- your holdings against the market ---------- */
  function market(node, note, keys, from, height, empty, place) {
    const { points: p, complete } = S.against(from, place), two = S.rivals(); if (!complete) { node.innerHTML = empty; keys.innerHTML = ''; note.textContent = ''; return; }
    if (p.length < 3) { node.innerHTML = '<p class="empty">Not enough history to compare yet.</p>'; keys.innerHTML = ''; note.textContent = ''; return; }
    const last = p[p.length - 1], best = two.filter(k => last.you > last[k]), names = two.map(k => `the ${MARKS[k][0]}`);
    keys.innerHTML = html`${key('--action', 'You', last.you)}${two.map(k => key(MARKS[k][1], MARKS[k][0], last[k]))}`;
    line(node, { series: [{ name: 'Your holdings', color: css('--action'), points: p.map(x => [x.x, x.you]) }, ...two.map(k => ({ name: MARKS[k][0], color: css(MARKS[k][1]), points: p.map(x => [x.x, x[k]]) }))], height, yFmt: pctAxis, vFmt: n => pct(n), xFmt: x => date(x, p.length > 300 ? 'msy' : 'md'), label: `Your holdings compared with ${names.join(' and ')}, in percent` });
    note.innerHTML = html`<b>${best.length === 2 ? `You’re ahead of ${names.join(' and ')}.` : best.length ? `You’re ahead of the ${MARKS[best[0]][0]} and behind the ${MARKS[two.find(k => k !== best[0])][0]}.` : `You’re behind ${names.join(' and ')}.`}</b> Prices only, in ${MONEY[S.home()]}, without dividends. Money you add or take out doesn’t count as a gain or a loss.${S.heldAt(place).some(h => !h.cash && h.trades.some(t => t.opening)) ? ' What you added without a date is counted as held the whole time.' : ''}`;
  }

  /* ---------- coming up ---------- */
  const when = d => { const n = S.daysBetween(S.today(), d); return n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : ''; };
  async function getAhead(list) {
    const now = Date.now(), have = S.market.ahead ||= {}, want = [...new Set(list)].filter(s => !have[s] || now - have[s].at > 12 * 36e5).slice(0, 30); if (!want.length) return false;
    const { ahead } = await api('ahead', { symbols: want.join(',') }); ahead.forEach(a => { have[a.symbol] = { ...a, at: now }; });
    want.forEach(s => { if (!ahead.some(a => a.symbol === s)) have[s] = { ...(have[s] || {}), at: now - 11.5 * 36e5 }; }); return true;
  }
  function coming(place) {
    const l = S.ahead(place), paid = l.filter(x => x.kind === 'dividend' && x.amount), sum = paid.reduce((s, x) => s + x.amount, 0), most = ui.aheadAll ? l.length : matchMedia('(max-width:760px)').matches ? 3 : 5; if (!l.length) return '';
    return html`<section class="p-sec i-ahead"><h2>Coming up</h2>${sum > 0 ? html`<p>About <b>${ctx.shown().cash(sum)}</b> in dividends on the way.</p>` : ''}<ul class="h-bills">${l.slice(0, most).map(x => html`<li><a href="${link(x.symbol)}"><span class="gut"><b>${+x.date.slice(8)}</b><small>${date(x.date, 'ms')}</small></span><span>${x.kind === 'results' ? `${short(x.symbol)} reports earnings` : `${short(x.symbol)} pays a dividend`}<small>${[when(x.date), x.kind === 'results' ? x.about ? 'Expected date' : x.when ? 'Confirmed, ' + x.when : 'Confirmed date' : x.by ? `If you hold it on ${date(x.by)}` : 'You’ve qualified for it'].filter(Boolean).join('. ')}</small></span><b>${x.kind === 'results' ? '' : x.amount == null ? `${price(x.each, x.currency)} a share` : ctx.shown().cash(x.amount)}</b>${icon('next')}</a></li>`)}</ul>${l.length > most ? html`<button type="button" class="link v-more" data-act="aheadall">${l.length - most} more</button>` : ''}</section>`;
  }
  /* the next dates for one stock, as rows of its key numbers */
  function nextFor(symbol, row) {
    const a = S.market.ahead?.[symbol], now = S.today(); if (!a) return '';
    return html`${a.results?.date >= now ? row('Next earnings', date(a.results.date), a.results.about ? 'expected' : a.results.when) : ''}${a.dividend?.pay >= now ? row('Next dividend', price(a.dividend.amount, a.dividend.currency), `paid ${date(a.dividend.pay)}`) : ''}`;
  }

  /* ---------- price alerts ---------- */
  const money = a => price(a.price, ctx.moneyOf(S.quote(a.symbol)));
  const hitText = a => html`<b>${label(a.symbol)} went ${a.way} ${money(a)}</b> on ${date(a.hit.on)}.${S.quote(a.symbol)?.price ? ` It’s ${price(S.quote(a.symbol).price, ctx.moneyOf(S.quote(a.symbol)))} now.` : ''}`;
  const alertBanner = () => { const l = S.db.alerts.filter(a => a.hit).slice(0, 3); return l.length ? html`<div class="wrap">${l.map(a => html`<section class="panel nudge-start i-hit" role="status"><p>${hitText(a)}</p><a class="solid" href="${link(a.symbol)}">See it</a><button type="button" class="icon" data-act="alertseen" data-id="${a.id}" aria-label="Dismiss the ${label(a.symbol)} alert">${icon('close')}</button></section>`)}</div>` : ''; };
  function check() {
    const l = S.checkAlerts(); if (!l.length) return; S.save(); if ($('dialog[open]')) return;
    const a = l[0]; if (!/^#\/(overview|portfolio)?$/.test(location.hash || '#/')) toast(l.length > 1 ? `${l.length} of your price alerts went off` : `${label(a.symbol)} went ${a.way} ${money(a)}`, null, 12000, ['See it', () => { location.hash = l.length > 1 ? '#/portfolio' : link(a.symbol); }]);
  }
  /* under a stock's chart: compare it, or be told about a price */
  const tools = symbol => html`<div class="i-tools"><button type="button" class="quiet" data-act="compare" data-v="${symbol}">Compare</button><button type="button" class="quiet" data-act="alert" data-v="${symbol}">Set a price alert</button></div>${chips(symbol)}`;
  const chips = symbol => { const l = S.db.alerts.filter(a => a.symbol === symbol); return l.length ? html`<ul class="i-alerts">${l.map(a => html`<li><span>${a.hit ? `Went ${a.way} ${money(a)} on ${date(a.hit.on)}` : `Alert when ${a.way} ${money(a)}`}</span><button type="button" class="icon" data-act="alertoff" data-id="${a.id}" aria-label="Remove this alert">${icon('close')}</button></li>`)}</ul>` : ''; };
  /* every alert still waiting, in one place */
  function alertList() {
    const l = S.db.alerts.filter(a => !a.hit); if (!l.length) return '';
    return html`<section class="p-sec"><h2>Price alerts</h2><ul class="i-alerts">${l.map(a => { const q = S.quote(a.symbol); return html`<li><a href="${link(a.symbol)}"><b>${label(a.symbol)}</b> ${a.way} ${money(a)}<small>${q?.price ? `${price(q.price, ctx.moneyOf(q))} now` : 'No price yet'}</small></a><button type="button" class="icon" data-act="alertoff" data-id="${a.id}" aria-label="Remove the ${label(a.symbol)} alert">${icon('close')}</button></li>`; })}</ul></section>`;
  }
  function alertDialog(symbol) {
    const q = S.quote(symbol); if (!q?.price) return toast('There is no price to follow yet. Try again in a moment.'); const cur = ctx.moneyOf(q), now = q.price, dp = now < 1 ? 4 : 2, near = k => +(now * k).toFixed(dp);
    dialog({ title: 'Set a price alert', action: 'Set alert',
      body: html`<p class="sub">${nameOf(symbol)} is ${price(now, cur)}${cur === 'PTS' ? '' : ` ${cur === 'GBp' ? 'pence' : cur}`} now.</p><fieldset class="seg"><legend class="sr">When</legend>${[['above', 'Goes above'], ['below', 'Goes below']].map(([v, l], i) => html`<label><input type="radio" name="way" value="${v}" ${i ? '' : raw('checked')}><span>${l}</span></label>`)}</fieldset>
        <label class="field"><span>Price</span><input name="price" type="number" inputmode="decimal" step="any" min="0" value="${near(1.05)}" autofocus></label><div class="row i-quick" id="al-quick"></div><p>You’ll see it here the next time My Budget is open. Nothing is sent to your phone or email.</p>`,
      ready: f => { const quick = () => { const up = f.elements.way.value === 'above'; $('#al-quick', f).innerHTML = [5, 10, 20].map(n => html`<button type="button" class="pick-one" data-p="${near(1 + (up ? n : -n) / 100)}">${up ? '+' : '−'}${n}%</button>`).join(''); f.querySelectorAll('[data-p]').forEach(b => { b.onclick = () => { f.elements.price.value = b.dataset.p; }; }); }; quick(); f.querySelectorAll('[name=way]').forEach(r => { r.onchange = () => { quick(); f.elements.price.value = near(f.elements.way.value === 'above' ? 1.05 : .95); }; }); },
      onSubmit: v => { const p = +v.price; if (!(p > 0)) return ['Enter a price.', 'price']; if (v.way === 'above' ? now >= p : now <= p) return [`It’s already ${v.way} that. The price is ${price(now, cur)}.`, 'price']; if (S.db.alerts.some(a => a.symbol === symbol && a.way === v.way && a.price === p && !a.hit)) return ['You already have this alert.', 'price'];
        S.db.alerts.push({ id: S.uid(), symbol, way: v.way, price: p, made: S.today() }); commit(`You’ll be told when ${label(symbol)} goes ${v.way} ${price(p, cur)}`); } });
  }
  const drop = (id, says) => { const i = S.db.alerts.findIndex(a => a.id === id), a = S.db.alerts[i]; if (!a) return; S.db.alerts.splice(i, 1); commit(says, says && (() => { S.db.alerts.splice(i, 0, a); commit(); })); };

  /* ---------- two on one chart ---------- */
  function compareDialog(symbol) {
    const near = [...new Set([...S.rivals().map(k => S.RIVAL[k][0]), ...S.db.holdings.filter(h => S.listedSymbol(h)).map(h => h.symbol), ...S.db.watch])].filter(s => s !== symbol).slice(0, 8);
    const go = (s, close) => { close(); setTimeout(() => { location.hash = vs(symbol, s); }, 60); };
    dialog({ title: `Compare ${label(symbol)} with`, body: html`${ctx.finder}<div class="i-picks">${near.map(s => html`<button type="button" class="pick-one" data-pick="${s}">${label(s)}</button>`)}</div>`,
      ready: (f, { close, fail }) => { const pick = s => s === symbol ? fail('Pick a different one to compare with.') : go(s, close); ctx.symbolSearch(f, r => pick(r.symbol)); f.querySelectorAll('[data-pick]').forEach(b => { b.onclick = () => pick(b.dataset.pick); }); } });
  }
  const vs = (a, b) => `${link(a)}/vs/${encodeURIComponent(b)}`, got = new Map();
  /* each line starts at 0% where both have a price, and ends on the price shown above it */
  function pair(a, b, range) {
    const end = (s, pts) => { const q = S.quote(s), l = pts[pts.length - 1]; return q?.price && Math.abs(q.price / l[1] - 1) < .05 ? [...pts.slice(0, -1), [l[0], q.price]] : pts; };
    if (!a?.points?.length || !b?.points?.length) return null; const A = end(a.symbol, a.points), B = end(b.symbol, b.points), from = Math.max(A[0][0], B[0][0]), until = A[A.length - 1][0]; if (B.filter(p => p[0] <= until && p[0] >= from).length < 2 || A.filter(p => p[0] >= from).length < 2) return null;
    let i = 0; const last = A.filter(p => p[0] <= from).pop(), xs = [[from, last[1]], ...A.filter(p => p[0] > from)], at = x => { while (i < B.length - 1 && B[i + 1][0] <= x) i++; return B[i][1]; }, day = p => S.iso(new Date(p[0][0])), other = xs.map((p, n) => n === xs.length - 1 ? B[B.length - 1][1] : at(p[0]));
    // a single day is measured from the last close, the same as "Today" everywhere else
    const close = s => { const q = S.quote(s); return range === '1d' && q?.price && q.changePct != null ? q.price / (1 + q.changePct / 100) : null; }, ca = close(a.symbol), cb = close(b.symbol), both = ca && cb; if (range !== '1d' && a.whole && b.whole && (range !== '5d' || day(A) === day(B))) { xs[0] = [from, a.base]; other[0] = b.base; } // the same start as on each one's own page
    const za = both ? ca : xs[0][1], zb = both ? cb : other[0];
    return { from, whole: range === '1d' || a.whole && b.whole && (range !== '5d' || day(A) === day(B)), close: !!both, a: xs.map(p => [p[0], (p[1] / za - 1) * 100]), b: xs.map((p, n) => [p[0], (other[n] / zb - 1) * 100]) };
  }
  let want = '';
  function compare(a, b) {
    ui.symbol = a; const head = (s, c) => { const q = S.quote(s); return html`<a class="c-one" href="${link(s)}"><i style="background:${css(c)}"></i><span><b>${label(s)}</b><small>${nameOf(s) === label(s) ? '' : nameOf(s)}</small></span></a>`; };
    main.innerHTML = html`<div class="wrap page c-page"><div class="v-top v-back"><a class="crumb" href="${link(a)}">${icon('back')}${label(a)}</a><div class="row"><button type="button" class="quiet" data-act="compare" data-v="${a}">Change</button></div></div>
      <h1 id="c-says">${label(a)} and ${label(b)}</h1><div class="c-heads">${head(a, '--action')}${head(b, '--g-invested')}</div>
      <div class="v-bar">${pills('cmprange', RANGES, ui.chart, 'Time')}</div><div id="cmp" class="tall">${ghost.chart(ctx.compact() ? 220 : 320)}</div><p class="v-pins" id="c-note"></p>
      <section class="p-sec c-table" id="c-table">${table(a, b)}</section></div>`;
    draw(a, b); ctx.needQuotes([a, b]).then(ok => { if (ok) { refreshHeads(a, b); } }); Promise.allSettled([ctx.loadFacts(a), ctx.loadFacts(b)]).then(() => { if ($('#c-table') && ui.vs === a + '|' + b) $('#c-table').innerHTML = table(a, b); }); ui.vs = a + '|' + b;
  }
  const refreshHeads = (a, b) => { if (ui.vs !== a + '|' + b || !$('#c-table')) return; $('#c-table').innerHTML = table(a, b); main.querySelectorAll('.c-one').forEach((e, i) => { const s = [a, b][i]; $('small', e).textContent = nameOf(s) === label(s) ? '' : nameOf(s); }); paint(a, b); };
  function table(a, b) {
    const f = [a, b].map(ctx.figuresOf), rows = [['Price', x => x.q && price(x.q.price, x.cur) + (/^(CAD|USD)$/.test(x.cur) ? ' ' + x.cur : '')], ['Today', x => x.q?.changePct == null ? '' : html`<span class="${tone(x.q.changePct)}">${pct(x.q.changePct)}</span>`], ['Over a year', x => x.year == null ? '' : html`<span class="${tone(x.year)}">${pct(x.year)}</span>`], ['Below its highest in a year', x => x.down == null ? '' : x.down < .05 ? 'At it' : x.down.toFixed(1) + '%'], ['Company size', x => x.size], ['P/E ratio', x => x.pe ? x.pe.toFixed(x.pe < 100 ? 1 : 0) : x.lost ? 'None, it lost money' : ''], ['Dividend yield', x => x.yield ? pct(x.yield, false) : x.known && !/^(INDEX|CRYPTOCURRENCY|CURRENCY)$/.test(x.q?.type) ? 'None' : '']];
    const l = rows.map(([n, v]) => [n, v(f[0]), v(f[1])]).filter(r => r[1] || r[2]); if (!l.length) return ghost.lines(5);
    return html`<h2 class="sr">Side by side</h2><table><thead><tr><th><span class="sr">Figure</span></th><th class="n">${label(a)}</th><th class="n">${label(b)}</th></tr></thead><tbody>${l.map(([n, x, y]) => html`<tr><th scope="row">${n}</th><td class="n">${x || '–'}</td><td class="n">${y || '–'}</td></tr>`)}</tbody></table>`;
  }
  async function draw(a, b) {
    const range = ui.chart, box = $('#cmp'), mine = want = [a, b, range].join('|'); if ($('svg.ch,.chart', box)) box.style.opacity = '.4';
    const load = async s => { const k = s + '|' + range, had = got.get(k); if (had && Date.now() - had.at < 12e4) return; const d = await api('chart', { symbol: s, range }); got.set(k, { ...d, symbol: s, at: Date.now() }); };
    const done = await Promise.allSettled([load(a), load(b)]); if (want !== mine || !box.isConnected) return; box.style.opacity = '';
    if (done.some(d => d.status === 'rejected')) { box.className = ''; box.innerHTML = html`<p class="empty">These prices could not be loaded. <button type="button" class="link" data-act="cmpretry">Try again</button></p>`; $('#c-note').textContent = ''; return; }
    paint(a, b);
  }
  let filled = '';
  function paint(a, b) {
    const range = ui.chart, box = $('#cmp'), A = got.get(a + '|' + range), B = got.get(b + '|' + range); if (!box || !A || !B) return; const p = pair(A, B, range), over = OVER[range];
    if (!p) { box.className = ''; box.innerHTML = html`<p class="empty">These two don’t trade at the same hours. Pick a longer time to compare them.</p>`; $('#c-note').textContent = ''; $('#c-says').textContent = `${label(a)} and ${label(b)}`; return; }
    const x = p.a[p.a.length - 1][1], y = p.b[p.b.length - 1][1], full = p.whole, span = full ? over : `since ${date(p.from, 'mdy')}`, d = Math.abs(x - y);
    $('#c-says').textContent = d < .05 ? `${label(a)} and ${label(b)} moved the same ${span}.` : `${label(x > y ? a : b)} did better ${span}.`; const node = document.createElement('div'); box.replaceChildren(node); box.className = 'tall';
    main.querySelectorAll('.c-one').forEach((e, i) => { let v = $('em', e); if (!v) { v = document.createElement('em'); e.append(v); } const n = i ? y : x; v.textContent = pct(n); v.className = tone(n); });
    const near = range === '1d' || range === '5d';
    line(node, { series: [{ name: label(a), color: css('--action'), points: p.a }, { name: label(b), color: css('--g-invested'), points: p.b }], height: ctx.compact() ? 220 : 320, yFmt: pctAxis, vFmt: n => pct(n), xFmt: v => date(v, range === '1d' ? 't' : range === '1y' || range === '5y' ? 'msy' : 'md'), tipX: v => near ? `${date(v, 'md')}, ${date(v, 't')}` : date(v, 'mdy'), label: `${label(a)} and ${label(b)}, change in percent ${span}` });
    const c = [S.quote(a)?.currency, S.quote(b)?.currency]; $('#c-note').textContent = `${p.close ? 'Measured from the last close.' : `Both start at 0%${full ? '' : ', on the first day they both traded'}.`}${c[0] && c[1] && c[0] !== c[1] ? ' Each is in its own currency.' : ''} Dividends aren’t counted.`;
    const k = [a, b, range].join('|'); if (filled !== k) { filled = k; ctx.grown('#cmp'); }
  }

  /* ---------- the watchlist, in the order you choose ---------- */
  const WAYS = [['', 'Order added'], ['name', 'A to Z'], ['up', 'Biggest rise'], ['down', 'Biggest fall'], ['high', 'Closest to its high']];
  function watched() {
    const l = [...S.db.watch], by = S.db.settings.watchSort, q = S.quote, last = (v, up) => v == null || Number.isNaN(v) ? Infinity : up ? -v : v;
    return by === 'name' ? l.sort((a, b) => short(a).localeCompare(short(b))) : by === 'up' ? l.sort((a, b) => last(q(a)?.changePct, true) - last(q(b)?.changePct, true)) : by === 'down' ? l.sort((a, b) => last(q(a)?.changePct) - last(q(b)?.changePct)) : by === 'high' ? l.sort((a, b) => last(q(a)?.price / q(a)?.high52, true) - last(q(b)?.price / q(b)?.high52, true)) : l;
  }
  const watchOrder = () => S.db.watch.length < 2 ? '' : html`<label class="i-order"><span class="sr">Sort what you’re watching</span><select id="w-sort">${WAYS.map(([v, l]) => html`<option value="${v}" ${v === (S.db.settings.watchSort || '') ? raw('selected') : ''}>${l}</option>`)}</select></label>`;

  /* ---------- splits ---------- */
  let splitAt = 0, splitFor = '';
  /* asked once: put back the share counts an old split multiplied by mistake, or keep what is there now */
  function askOld() {
    const l = S.oldSplits(); if (!l.length || $('dialog[open]')) return;
    dialog({
      title: 'Check your share counts', action: 'Save',
      body: html`<p>An old stock split was counted twice when ${l.length === 1 ? 'this was' : 'these were'} uploaded. Untick any you have already corrected.</p>${l.map((x, i) => html`<label class="check"><input type="checkbox" name="s${i}" checked> <span><b>${short(x.h.symbol)}</b> ${units(x.now)} now, back to ${units(x.then)}</span></label>`)}`,
      onSubmit: v => { const was = structuredClone(S.db.holdings), back = l.filter((x, i) => v['s' + i]); S.settleOld(back, true); S.settleOld(l.filter(x => !back.includes(x))); commit(back.length ? 'Share counts corrected' : 'Share counts kept', () => { S.db.holdings = was; commit(); }); }
    });
  }
  async function splitCheck() {
    askOld();
    const l = S.db.holdings.filter(h => S.listedSymbol(h) && h.trades.length && !/^(CRYPTOCURRENCY|INDEX|CURRENCY)$/.test(S.quote(h.symbol)?.type)), k = l.map(h => h.symbol + h.trades.map(t => t.id + t.date)).join(); if (!l.length || k === splitFor && Date.now() - splitAt < 6 * 36e5) return;
    const { splits } = await api('splits', { symbols: l.map(h => h.symbol).slice(0, 30).join(',') }); splitAt = Date.now(); splitFor = k; const before = JSON.stringify(S.db.holdings), done = S.applySplits(splits); if (JSON.stringify(S.db.holdings) !== before) S.save(); if (!done.length) return;
    const x = done[0], says = done.length > 1 ? `${done.map(d => short(d.symbol)).join(' and ')} have split. Your earlier trades were updated to match.` : `${short(x.symbol)} split ${units(x.split.to)} for ${units(x.split.from)} on ${date(x.split.date, 'mdy')}. Your earlier ${x.n === 1 ? 'trade was' : 'trades were'} updated to match.`; commit(says, () => { done.forEach(d => d.undo()); commit(); }, 15000);
  }

  return { market, coming, alertList, getAhead, nextFor, alertBanner, check, tools, compare, watched, watchOrder, splitCheck, act: {
    aheadall: () => { ui.aheadAll = true; ctx.keep(); }, alert: b => alertDialog(b.dataset.v), alertseen: b => drop(b.dataset.id), alertoff: b => drop(b.dataset.id, 'Alert removed'), compare: b => compareDialog(b.dataset.v),
    cmprange: b => { ui.chart = b.dataset.v; b.parentNode.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === b))); ctx.slide(); draw(...ui.vs.split('|')); }, cmpretry: () => { $('#cmp').className = 'tall'; $('#cmp').innerHTML = ghost.chart(ctx.compact() ? 220 : 320); draw(...ui.vs.split('|')); }
  } };
}
