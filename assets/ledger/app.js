/* My Budget: Home, Invest, dialogs, live data and the frame around every screen. */
import * as S from './store.js';
import { tidy, keepTidy } from './tidy.js';
import { APP, html, raw, $, cash, round, signed, pct, price, units, tone, date, toast, dialog, icon, options, field, pills, ghost, MONEY, axis, inApp, safariTab, tell } from './ui.js';
import { flow, line, spark, css, unshape } from './charts.js';
import { board } from './board.js';
import { boardFor } from './tickers.js';
import { KINDS, REGIONS, kindsIn, usual } from './region.js';
import { slide } from './glass.js';
import { reveal, grown, turned } from './reveal.js';
import { heading, draw, figures, roll, shift, title, vanish, restore } from './move.js';
import makeActivity, { glyph, chev, spans, monthLabel, period, monthIn } from './activity.js';
import makePlan from './plan.js';
import makeResearch, { listedFigures } from './research.js';
import { candles } from './candles.js';
import makeInvest from './invest.js';
import makeNews, { TOPICS, topicOf, sourceOf, ago, curly } from './news.js';
import makeStart, { nudge, untouched } from './start.js';

const main = $('#main');
const ui = { month: null, worth: '6M', port: '1Y', portas: 'value', split: 'sector', chart: '6mo', q: '', cat: '', acct: '', when: null, way: '', sel: null, stripEnd: null, cal: null, step: null, shown: 60, picks: false, releases: false, newsAll: false, newsFind: false, heads: '', place: null };
const col = g => css('--g-' + g);
const link = s => '#/portfolio/' + encodeURIComponent(s);
const listed = s => /^[A-Z0-9^][A-Z0-9.^=-]{0,14}$/.test(s) && !S.db.holdings.some(h => h.symbol === s && h.custom);
const short = s => s.replace(/\.(TO|V|NE|CN)$/, '').replace(/-(CAD|USD)$/, '');

/* ---------- live data ---------- */
const net = { state: 'idle', at: 0 };
async function api(op, params = {}) { // an answer that has not come in fifteen seconds is not coming, so the page can say so instead of waiting
  const url = '/api/market?' + new URLSearchParams({ op, ...params }), early = window.mbFirst?.url === url && window.mbFirst.got; if (early) window.mbFirst = null; // the page asks for the first prices while this file is still on its way
  if (early) { const r = await early; if (r) return r; }
  const r = await fetch(url, { cache: 'no-store', ...(AbortSignal.timeout ? { signal: AbortSignal.timeout(15e3) } : {}) }), d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || 'No answer');
  return d;
}
const take = quotes => quotes.forEach(q => { const had = S.market.quotes[q.symbol]; if (!had || q.time >= had.time) S.market.quotes[q.symbol] = q; }); // the feed can slip back a day; never swap a newer price for an older one
async function getQuotes(list) {
  if (!list.length) return;
  take((await api('quotes', { symbols: list.join(',') })).quotes);
}
let refreshing = null;
/* asked while a run is going (a holding just added), it runs once more when that one ends: the run's list was made before */
let askedAgain = false;
function refresh() {
  if (refreshing) { askedAgain = true; return refreshing; }
  return refreshing = doRefresh().finally(() => { refreshing = null; if (askedAgain) { askedAgain = false; refresh(); soften(); } else settle(); });
}
const waiting = () => !!refreshing || net.state === 'idle';
/* once the feed has answered or given up, any placeholder still showing is swapped for what is true */
function settle() { if (refreshing || !$('.ghost.live', main)) return; soften(); setTimeout(settle, 2500); }
/* News is not redrawn for new prices, so the changes in its list are filled in where they stand */
const days = () => main.querySelectorAll('[data-day]').forEach(e => { const p = S.quote(e.dataset.day)?.changePct; e.textContent = pct(p); e.className = tone(p); });
async function doRefresh() {
  net.state = 'loading'; status();
  try {
    const held = S.db.holdings.map(h => h.symbol).filter(listed);
    const first = [...new Set([...held, ...S.db.watch, ...S.db.alerts.map(a => a.symbol), ...boardFor(S.region()).map(b => b[0])])]; await getQuotes(first); try { localStorage.setItem('mb_first', first.join(',')); } catch { /* only saves time on the next visit */ } paintBoard(true);
    const curs = [...new Set([...held.map(s => S.quote(s)?.currency), ...S.db.holdings.flatMap(h => [h.currency, ...h.trades.map(t => t.typed?.cur)]), S.db.settings.valueIn, 'USD', S.region() === 'us' ? null : 'CAD'].map(S.rateSymbol).filter(Boolean))];
    await getQuotes(curs.filter(c => c !== 'USDCAD=X'));
    S.db.holdings.forEach(h => { const q = S.quote(h.symbol); if (q) { h.currency = q.currency; h.name = q.name; h.manual = q.price; h.quoted = true; } }); S.settleTyped();
    S.market.at = Date.now(); net.state = 'live'; S.save(); S.saveMarket(); soften(); days();
    const want = [...held, ...curs, ...S.rivals().map(k => S.RIVAL[k][0])], stale = Date.now() - S.market.historyAt > 6 * 36e5, need = [...new Set(stale ? want : want.filter(s => !S.market.history[s]))];
    if (need.length) { (await api('history', { symbols: need.join(',') })).history.forEach(h => { S.market.history[h.symbol] = h; }); if (stale) S.market.historyAt = Date.now(); S.saveMarket(); soften(); }
    invest.check(); await Promise.allSettled([invest.splitCheck(), invest.getAhead(held).then(fresh => { if (fresh) { S.saveMarket(); soften(); } })]);
    for (const h of S.db.holdings.filter(h => !h.sector && !h.looked)) {
      const q = S.quote(h.symbol); if (!q) continue;
      if (q.type === 'CRYPTOCURRENCY') h.sector = 'Crypto';
      else if (q.type === 'EQUITY') h.sector = (await api('search', { q: h.symbol })).results.find(r => r.symbol === h.symbol)?.sector || '';
      h.looked = true; S.save(); if (h.sector) soften();
    }
    S.market.rates = await api('rates').catch(() => S.market.rates); S.saveMarket();
  } catch { if (net.state === 'loading') { net.state = 'offline'; paintBoard(false); } }
  status(); fillRates();
}
function status() {
  const b = $('#status'), at = S.market.at;
  b.className = net.state; b.innerHTML = html`${icon('refresh')}<span>${net.state === 'loading' ? 'Updating prices' : net.state === 'offline' ? (at ? `Prices from ${date(at)}, ${date(at, 't')}` : 'Prices unavailable') : at ? `Prices at ${date(at, 't')}` : 'Prices'}</span>`; b.setAttribute('aria-label', b.textContent.trim() + '. Refresh');
}
/* redraw after new prices, but never under someone's cursor, mid-scroll, or while a screen is still arriving */
let navAt = 0, scrolledAt = 0, later = 0, pressed = false;
addEventListener('pointerdown', () => { pressed = true; }, true);
['pointerup', 'pointercancel', 'blur'].forEach(n => addEventListener(n, () => { pressed = false; }, true));
/* an element on the screen, described well enough to find it again once the screen has been drawn afresh */
const mark = e => { const data = Object.entries(e.dataset).join(), own = e.id || e.getAttribute('name') || e.getAttribute('href') || data; return [e.tagName, e.id, e.getAttribute('name'), e.getAttribute('href'), data, own ? '' : [...e.classList].find(c => c !== 'pre' && c !== 'unfold') + (e.getAttribute('aria-label') || '')].join('|'); };
const address = e => { const key = mark(e); return { tag: e.tagName, key, n: [...main.getElementsByTagName(e.tagName)].filter(x => mark(x) === key).indexOf(e) }; };
const at = a => [...main.getElementsByTagName(a.tag)].filter(x => mark(x) === a.key)[a.n];
const tick = e => e.type === 'checkbox' || e.type === 'radio';
const changed = e => tick(e) ? e.checked !== e.defaultChecked : e.tagName === 'SELECT' ? e.selectedIndex !== Math.max(0, [...e.options].findIndex(o => o.defaultSelected)) : e.type !== 'file' && e.value !== e.defaultValue;
/* draw the screen again for new data, leaving whatever the person had in place: the page and every box that scrolls,
   the focused control, anything typed or set and not yet saved, and what was folded open */
function redraw() {
  const all = [...main.querySelectorAll('*')], on = document.activeElement, focused = on !== main && main.contains(on) && address(on);
  const scrolled = all.filter(e => e.scrollLeft || e.scrollTop).map(e => [address(e), e.scrollLeft, e.scrollTop]);
  const typed = all.filter(e => e.matches('input,select,textarea') && changed(e)).map(e => [address(e), tick(e) ? e.checked : e.value]);
  const folds = all.filter(e => e.tagName === 'DETAILS').map(e => [address(e), e.open]);
  const y = scrollY, here = location.hash;
  const settleIn = () => {
    scrolled.forEach(([a, x, t]) => { const e = at(a); if (e) { e.scrollLeft = x; e.scrollTop = t; } });
    if (focused && (!document.activeElement || document.activeElement === document.body || document.activeElement === main)) at(focused)?.focus({ preventScroll: true });
  };
  main.style.minHeight = main.offsetHeight + 'px'; // so the page cannot shorten under the reader while parts of it arrive
  render();
  folds.forEach(([a, open]) => { const e = at(a); if (e) e.open = open; });
  typed.forEach(([a, v]) => { const e = at(a); if (!e) return; if (tick(e)) e.checked = v; else e.value = v; if (e.type !== 'range') e.dispatchEvent(new Event('input', { bubbles: true })); }); // a slider only follows; telling it would clip a typed number to its end
  settleIn(); scrollTo(0, y);
  const drawn = performance.now();
  setTimeout(() => { if (location.hash === here && scrolledAt < drawn + 50 && !pressed) settleIn(); main.style.minHeight = ''; }, 500);
}
/* on a first visit the page is still missing its figures and charts, so they are put in as soon as the page has settled */
let bare = false;
function soften() { const wait = Math.max(navAt + (bare ? 750 : 1900), scrolledAt + 350) - performance.now(); clearTimeout(later); if (wait > 0 || pressed) { later = setTimeout(soften, Math.max(wait, 200) + 20); return; } if ($('dialog[open]') || main.contains(document.activeElement) && /INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) return; if (/^#\/(news|research|start|plan\/future)/.test(location.hash)) return; bare = !Object.keys(S.market.history).length; redraw(); }


/* the currency is said wherever two of them meet */
/* Invest can be shown in another currency. Every amount there is the home one at the rate right now; percentages stay as they are */
function shown() {
  const want = S.db.settings.valueIn || S.home(), c = S.fx(want) ? want : S.home(), k = 1 / S.fx(c), plain = c === 'CAD' || c === 'USD', f = n => plain ? cash(n) : (n < 0 ? '−\u2060' : '') + price(Math.abs(n), c);
  return { c, k, cash: n => f(n * k), round: n => plain ? round(n * k) : f(Math.round(n * k)).replace(/\.00$/, ''), axis: n => plain ? axis(n) : axis(n).replace('$', price(1, c).replace(/[\d.,]/g, '')) };
}
const inCad = v => shown().c !== S.home() || v.rows.some(r => r.cur !== S.home()) ? `\u00a0(${shown().c})` : '';
const moneys = (...first) => [...new Set([...first, ...Object.keys(MONEY)].filter(Boolean))].map(c => [c, c === 'GBp' ? 'British pence' : MONEY[c] ? `${c}, ${MONEY[c]}` : c]);
const unit = cur => cur && cur !== S.home() ? html`\u00a0<small class="cur">${cur}</small>` : '';
/* said wherever a total has to leave something out or count it at cost */
const listOf = rows => { const n = rows.map(r => short(r.h.symbol)); return n.length < 3 ? n.join(' and ') : `${n.length} holdings`; };
const gapNote = v => [v.missing.length && `${listOf(v.missing)} ${v.missing.length > 1 ? 'aren’t' : 'isn’t'} counted until the exchange rate loads.`, v.unpriced.length && `${listOf(v.unpriced)} ${v.unpriced.length > 1 ? 'have' : 'has'} no price yet, so what you paid is counted.`].filter(Boolean).join(' ');
const pending = v => waiting() && v.missing.length + v.unpriced.length > 0;
const priceNote = r => ({ live: r.cur, last: 'Last known', set: 'Set by you', paid: 'What you paid' })[r.basis];

/* ---------- overview ---------- */
/* a month, or the whole year it is in. Home and Activity share the choice's look, and each remembers its own */
function monthPicker(m) {
  const all = S.months(), ys = S.years();
  if (m.length === 4) return html`<div class="month"><h2>${m}</h2><button type="button" class="icon" data-act="month" data-v="${m - 1}" aria-label="Previous year" ${m <= ys[0] ? raw('disabled') : ''}>${icon('back')}</button><button type="button" class="icon" data-act="month" data-v="${+m + 1}" aria-label="Next year" ${m >= ys[ys.length - 1] ? raw('disabled') : ''}>${icon('next')}</button>${spans('span', 'year')}</div>`;
  return html`<div class="month"><h2>${monthLabel(m)}</h2><button type="button" class="icon" data-act="month" data-v="${S.shiftMonth(m, -1)}" aria-label="Previous month" ${m <= all[0] ? raw('disabled') : ''}>${icon('back')}</button><button type="button" class="icon" data-act="month" data-v="${S.shiftMonth(m, 1)}" aria-label="Next month" ${m >= all[all.length - 1] ? raw('disabled') : ''}>${icon('next')}</button>${all.length > 1 ? spans('span', 'month') : ''}</div>`;
}
const spanFrom = r => r === 'All' ? '1900-01-01' : r === 'YTD' ? S.today().slice(0, 4) + '-01-01' : S.addMonths(S.today(), -({ '1M': 1, '3M': 3, '6M': 6, '1Y': 12 })[r]);
function flowParts(m) {
  const f = m.length === 4 ? S.yearFigures(m) : S.monthFigures(m), out = f.spent + f.invested;
  const dests = S.GROUPS.flatMap(g => g.cats.filter(c => f.cats[c] > 0).map(c => ({ id: c, name: c, group: g.id, color: col(g.id), amount: f.cats[c], href: `#/activity?cat=${encodeURIComponent(c)}&when=${m}` })).sort((a, b) => b.amount - a.amount));
  if (f.left > 0) dests.push({ id: 'left', name: 'Left over', group: 'kept', color: col('kept'), amount: f.left, href: '#/activity?when=' + m });
  const sources = Object.entries(f.sources).map(([name, amount]) => ({ name, amount })).sort((a, b) => b.amount - a.amount);
  if (out > f.income) sources.push({ name: 'From your balance', amount: out - f.income, had: true });
  return { f, dests, sources };
}
/* what the year came to, and the months that stand out. Each month opens */
function yearFacts(f) {
  const stand = (label, x, says) => x ? html`<div><dt>${label}</dt><dd><button type="button" class="link" data-act="month" data-v="${x.m}">${date(x.m, 'm')}</button><small>${says(x)}</small></dd></div>` : '';
  const b = f.before, d = b && f.left - b.left, each = n => f.count > 1 ? html`<small>about ${round(n)} a month</small>` : '';
  return html`<dl class="h-facts"><div><dt>Came in</dt><dd>${round(f.income)}${each(f.avgIn)}</dd></div><div><dt>Went out</dt><dd>${round(Math.round(f.income) - Math.round(f.left))}${each(f.avgOut)}</dd></div>${stand('Best month', f.best, x => x.left < 0 ? `${round(-x.left)} over` : `${round(x.left)} saved`)}${stand('Heaviest month', f.heavy, x => `${round(x.spent + x.invested)} out`)}</dl>
    ${b ? html`<p class="h-avg">${Math.abs(d) < 1 ? 'The same as' : `${round(Math.abs(d))} ${d > 0 ? 'more' : 'less'} than`} you had saved ${b.end.endsWith('12-31') ? 'in' : `by ${date(b.end)},`} ${f.y - 1}.</p>` : ''}`;
}
/* the daily question, answered in one line that opens Plan */
function leftLine(l, m, shown, tight) {
  // looking back, the question is how that month went against its limits
  if (shown < m) { if (!S.inMonth(shown).some(t => t.type !== 'adjust')) return ''; const set = S.budgets(shown).filter(r => r.limit), over = set.filter(r => r.state === 'over').sort((a, b) => b.spent - b.limit - a.spent + a.limit); return !set.length ? '' : html`<button type="button" class="h-left" data-act="planback" data-v="${shown}"><span>${over.length ? html`${over[0].cat} went <b class="down">${round(Math.max(1, over[0].spent - over[0].limit))} over</b>${over.length > 1 ? `, and ${over.length - 1} more ${over.length === 2 ? 'limit' : 'limits'} too` : ''}` : 'Everything stayed within its limit'}</span>${icon('next')}</button>`; }
  if (tight?.free <= .5) return html`<a class="h-left" href="#/plan/bills"><span><b class="down">${tight.name} is ${round(Math.max(1, -tight.free))} short</b> of the bills due before ${tight.by}</span>${icon('next')}</a>`;
  if (!l.limit) return '';
  const only = l.cats.length < 3 ? l.cats.join(' and ') : '', of = shown === m ? '' : ` in ${date(m, 'm')}`; // named only when the rest of the page is about another month
  const end = date(m + '-' + S.daysIn(m)).replace(' ', '\u00a0'), n = Math.round(l.left), [lead, rest] = n < 0 ? [`${round(-n)} over`, only ? `your ${only} ${l.cats.length > 1 ? 'limits' : 'limit'}${of}` : `your everyday budget${of}`] : !n ? [`Nothing left ${only ? 'for ' + only : 'in your everyday budget'}${of}`, `until ${end}`] : [`${round(n)} left ${only ? 'for ' + only : 'in your everyday budget'}${of}`, tight || l.fresh || l.days > 1 && l.perDay < 1 ? `until ${end}` : l.days > 1 ? of ? `about ${round(l.perDay)} a day`.replaceAll(' ', '\u00a0') : html`<span class="long">about </span>${round(l.perDay)} a day<span class="long"> until ${end}</span>` : of ? '' : 'for the last day of the month'];
  return html`<a class="h-left" href="#/plan"><span><b class="${n < 0 ? 'down' : ''}">${lead}</b>${n > 0 && l.days > 1 ? ', ' : ' '}${rest}</span>${icon('next')}</a>`;
}
/* a budget can say there is money left when the bank account cannot cover it before payday. Said only then */
function tightness(l) {
  const b = S.afterBills(); if (!b || !(l.left > 0) || b.free >= l.perDay * Math.min(l.days, b.days)) return null;
  return { free: b.free, name: b.account.name, by: (b.pay ? `payday on ${date(b.until)}` : date(b.until)).replace(/ (\d+)$/, '\u00a0$1') };
}
function shortOf(l) {
  const b = tightness(l); if (!b) return '';
  return html`<p class="h-short">${b.free > .5 ? `After the bills due before ${b.by}, ${b.name} has ${round(b.free)}.` : `${b.name} is ${round(Math.max(1, -b.free))} short of the bills due before ${b.by}.`}</p>`;
}
function overview() {
  const zero = untouched(), ask = safety(), tip = inApp && ask || nudge(), copy = inApp ? '' : ask, tight = zero ? null : tightness(S.leftToSpend(S.monthOf(S.today()))), short_ = tight ? shortOf(S.leftToSpend(S.monthOf(S.today()))) : '';
  const now = S.monthOf(S.today());
  if (!ui.month || ui.month === ui.auto) ui.month = ui.auto = S.monthFigures(now).income > 0 || !S.db.sample && S.inMonth(now).some(t => t.type !== 'adjust' && t.date <= S.today()) || S.months().length < 2 ? now : (S.db.sample ? '' : S.months().filter(x => x < now && S.inMonth(x).some(t => t.type !== 'adjust')).sort().pop()) || S.shiftMonth(now, -1); // the newest month with something in it
  if (ui.year && !S.years().includes(ui.year)) ui.year = '';
  const m = ui.year || ui.month, yearly = m.length === 4, { f, dests, sources } = flowParts(m), sofar = yearly || zero ? null : S.yearFigures(m.slice(0, 4)), w = S.worth(), pay = S.untilPayday(), v = S.valued(), left = S.leftToSpend(now), from = pay.pay && S.db.accounts.find(a => a.id === pay.pay.account), so = m === now || m === now.slice(0, 4) ? ' so far' : '';
  const says = !dests.length ? 'Nothing recorded yet.' : yearly ? f.left >= 0 && f.income ? `You saved ${round(f.left)}${so} in ${m}.` : f.income ? `You spent ${round(-f.left)} more than came in${so} in ${m}.` : `You spent ${round(f.out)}${so} in ${m}, and no income is recorded.` : !f.income ? m === now && pay.pay ? `You spent ${round(f.spent + f.invested)} so far. Payday is ${date(pay.until).replace(' ', '\u00a0')}.` : `You spent ${round(f.spent + f.invested)}, and no income is recorded.` : f.left >= 0 ? `You saved ${round(f.left)} of the ${round(f.income)} that came in${so}.` : `You spent ${round(-f.left)} more than came in${so}.`;
  const past = S.db.holdings.length > 0 || S.db.tx.some(t => t.date < S.today()); // two different days, or there is no line to draw
  const moved = v.rows.filter(r => r.dayPct != null && (!r.session || r.session === v.session)).sort((a, b) => Math.abs(b.dayPct) - Math.abs(a.dayPct)).slice(0, 4);
  const flowKey = JSON.stringify([m, sources, dests, getComputedStyle(document.documentElement).fontSize]), kept = flowing?.key === flowKey ? $('#flow') : null; // new prices leave the picture alone: it goes on flowing, or resting, where it was
  main.innerHTML = html`${invest.alertBanner()}${tip}
    <section class="plate"><div class="wrap">
      ${zero ? '' : monthPicker(m)}<h1 class="${dests.length ? '' : 'h-none'}">${zero ? 'Start with your own numbers' : says}</h1>${yearly ? yearFacts(f) : html`${leftLine(left, now, m, tight)}${m === now && tight?.free > .5 ? short_ : ''}`}
      ${dests.length ? html`<div class="flow ${yearly ? 'yearly' : ''}" id="flow"></div><p class="flow-note" id="flow-note" aria-live="polite"></p>
        <div class="h-under"><details class="as-table"><summary>Read this ${yearly ? 'year' : 'month'} as a table${chev}</summary><table><thead><tr><th>Category</th><th class="n">Amount</th><th class="n">Share</th></tr></thead><tbody>${dests.map(d => html`<tr><td>${d.name}</td><td class="n">${cash(d.amount)}</td><td class="n">${pct(d.amount / dests.reduce((s, x) => s + x.amount, 0) * 100, false)}</td></tr>`)}</tbody></table></details>${sofar?.count > 1 ? html`<button type="button" class="h-sofar" data-act="span" data-v="year"><span>${sofar.y}${sofar.y === now.slice(0, 4) ? ' so far' : ''}: <b>${round(Math.abs(sofar.left))}</b> ${sofar.left < 0 ? 'more out than in' : 'saved'}</span>${icon('next')}</button>` : ''}</div>`
      : html`<p class="lede">${zero ? 'Answer four short questions and this page fills in.' : 'Add a transaction, or upload a statement, a receipt or a screenshot.'}</p><div class="row">${zero ? html`<button class="solid" data-act="setup">Answer the questions</button><a class="quiet" href="#/start">See all the steps</a>` : html`<button class="${tip ? 'quiet' : 'solid'}" data-act="add">Add a transaction</button><button class="quiet" data-act="import">Upload a file</button>`}</div>`}${zero ? '' : news.homeLine}
    </div></section>${copy}
    ${zero ? '' : html`    <div class="wrap h-grid">
      <section class="p-sec h-pay"><h2><a href="#/plan/bills">${pay.pay ? `Before payday on ${date(pay.until)}` : 'Next two weeks'}${icon('next')}</a></h2>
        ${pay.due.length ? html`<p class="h-due">${cash(pay.owing)} due</p>` : html`<p>No bills are due.</p>`}
        ${pay.pay ? html`<p>${cash(pay.pay.amount)} comes in then.</p>` : ''}
        ${from && !short_ && S.balance(from) < S.owedFrom(pay.due, [from.id]) ? html`<p>${from.name} has <span class="down">${cash(S.balance(from))}</span> now.</p>` : ''}
        ${pay.due.length ? html`<ul class="h-bills">${pay.due.slice(0, 5).map(b => html`<li><a href="#/plan/bills"><span class="gut"><b>${+b.next.slice(8)}</b><small>${date(b.next, 'ms')}</small></span><span>${b.desc}${b.next < S.today() ? html`<small class="warn">Late</small>` : ''}</span><b>${cash(b.amount)}</b>${icon('next')}</a></li>`)}</ul>${pay.due.length > 5 ? html`<a class="h-more" href="#/plan/bills">${pay.due.length - 5} more</a>` : ''}` : ''}</section>
      <section class="panel sheet h-worth"><div class="head"><h2>Net worth</h2></div>
        ${pending(v) ? ghost.figure('Loading prices') : html`<p class="figure">${cash(w.net)}</p>${gapNote(v) ? html`<p class="sub">${gapNote(v)}</p>` : ''}`}${past ? html`<p class="sub" id="worth-sub"></p>${pills('worth', ['1M', '3M', '6M', '1Y', 'All'].map(x => [x, x]), ui.worth, 'Net worth range')}<div id="worth"></div>` : html`<p class="sub">This becomes a line once there is some history to draw.</p>`}
        <ul class="lines h-accts">${S.db.accounts.map(a => html`<li><button type="button" data-act="account" data-id="${a.id}"><span>${a.name}</span><b>${cash(S.balance(a))}</b>${icon('next')}</button></li>`)}
          ${v.rows.length ? html`<li><a href="#/portfolio"><span>Investments${v.missing.length && !pending(v) ? html`<small>${v.missing.length} not counted</small>` : ''}</span><b>${pending(v) ? html`<span class="ghost g-fig"><span class="sr">Loading</span></span>` : v.missing.length === v.rows.length ? 'Not available' : cash(v.value)}</b>${icon('next')}</a></li>` : ''}</ul>
        ${S.db.sample ? '' : html`<button type="button" class="link h-add" data-act="account">${icon('plus')}Add an account</button>`}</section>
      <section class="p-sec h-moves"><h2><a href="#/portfolio">Your holdings ${!v.session || v.sessionToday ? 'today' : `on ${dayName(v.session)}`}${icon('next')}</a></h2>
        ${moved.length ? html`<ul class="movers" id="movers">${moved.map(r => html`<li data-s="${r.h.symbol}"><a class="mv" href="${link(r.h.symbol)}"><b>${short(r.h.symbol)}</b><span class="${tone(r.dayPct)}">${pct(r.dayPct)}</span></a><div class="why">${ghost.lines(1)}</div></li>`)}</ul>` : !v.rows.length ? html`<p>Add a holding to see what moved and why.</p>` : waiting() ? ghost.moves(Math.min(4, v.rows.length)) : html`<p>Prices are unavailable right now. ${again('retry')}</p>`}</section>
    </div>`}${news.homeNews}`;
  if (dests.length) {
    const all = dests.reduce((s, d) => s + d.amount, 0), prev = yearly ? '' : S.shiftMonth(m, -1), upto = yearly ? '' : m === now ? `${prev}-${String(Math.min(S.daysIn(prev), +S.today().slice(8))).padStart(2, '0')}` : prev + '-31';
    if (flowing?.m !== m) { flowing = { m, pour: !poured.has(m) }; poured.add(m); }
    flowing.key = flowKey;
    if (kept?.querySelector('canvas')) $('#flow').replaceWith(kept); else flow($('#flow'), { sources, dests, groups: S.GROUPS, run: flowing, room: firstScreen, onHover: id => {
      const n = $('#flow-note'), d = dests.find(x => x.id === id); if (!n) return; if (!d) { n.textContent = ''; return; }
      if (yearly) { n.textContent = `${d.name}: ${pct(d.amount / all * 100, false)} of the year, about ${round(d.amount / f.count)} a month.`; return; }
      const was = id === 'left' ? null : S.monthFigures(prev, upto).cats[id] || 0, diff = was == null ? 0 : d.amount - was;
      n.textContent = `${d.name}: ${pct(d.amount / all * 100, false)} of the month.` + (was == null || !S.inMonth(prev).length ? '' : Math.abs(diff) < 1 ? ` Same as ${date(prev, 'm')}.` : ` ${cash(Math.abs(diff))} ${diff > 0 ? 'more' : 'less'} than ${m === now ? 'by this day in ' : 'in '}${date(prev, 'm')}.`);
    } });
  }
  if (!zero) drawWorth(); const told = fillMovers(moved.map(r => r.h.symbol).filter(listed)); news.home(told);
}
/* each month's flow streams in the first time it is opened; after that only a ripple runs through it, and nothing is hidden */
const poured = new Set(); let flowing = null;
/* phones: how much taller the chart can be so that the part above News fills the space over the tabs, instead of News being cut in half there */
const firstScreen = h => { const n = $('#flow'), next = $('.h-under'), nav = $('#nav'); if (!matchMedia('(max-width:760px)').matches || !n || !next || !nav) return 0; const more = Math.floor(innerHeight - nav.offsetHeight + 1 - (n.getBoundingClientRect().top + scrollY) - h - (next.getBoundingClientRect().bottom - n.getBoundingClientRect().bottom)); return more > 0 && more <= 60 ? more : 0; };
/* the introduction has just closed: the flow streams in again, now or when Home is next opened */
const pour = () => { const n = $('#flow'); if (n?.replay) n.replay(); else { poured.clear(); flowing = null; } };
const spanFmt = s => x => date(x, s.length > 300 ? 'msy' : 'md');
const again = act => html`<button type="button" class="link" data-act="${act}">Try again</button>`;
const noHistory = height => waiting() ? ghost.chart(height, true) : html`<p class="empty">Price history has not loaded yet. ${again('retry')}</p>`;
function drawWorth() {
  if (!$('#worth')) return;
  const s = S.series(spanFrom(ui.worth)), a = s[0], b = s[s.length - 1], d = b.net - a.net;
  if (!s.complete) { $('#worth-sub').textContent = ''; $('#worth').innerHTML = noHistory(230); return; }
  $('#worth-sub').innerHTML = html`<span class="${tone(d)}">${signed(d)}</span> since ${date(a.d, 'mdy')}`;
  line($('#worth'), { series: [{ name: 'Net worth', color: css('--action'), area: true, points: s.map(p => [p.x, p.net]) }], height: 230, xFmt: spanFmt(s), label: `Net worth from ${date(a.d, 'mdy')} to today` });
}
async function fillMovers(symbols) {
  if (!symbols.length) return;
  const all = S.valued().rows.map(r => r.h.symbol).filter(listed).sort(); // a short list is asked for whole, as the headlines below need it too
  let items = null; try { items = await news.get({ symbols: (all.length < 9 && symbols.every(s => all.includes(s)) ? all : symbols).join(',') }); } catch { /* shown below */ }
  const list = $('#movers'); if (!list) return;
  if (!items) { if (list.classList.contains('bare')) return; list.classList.add('bare'); list.querySelectorAll('.why').forEach(w => w.replaceChildren()); list.after(document.createRange().createContextualFragment(html`<p>Headlines are unavailable right now. ${again('retry')}</p>`)); return; }
  items = items.filter(i => Date.now() - i.time < 3 * 864e5 && i.kind !== 'picks' && i.kind !== 'release' && !i.opinion); // this list is about today's move: an old story, a stock pick or a press release is no explanation
  document.querySelectorAll('#movers li').forEach(li => {
    const own = items.filter(i => i.about?.includes(li.dataset.s)), i = own.find(x => x.kind === 'reporting') || own[0];
    $('.why', li).innerHTML = i ? html`<a href="${i.link}" target="_blank" rel="noopener noreferrer">${curly(i.title)}</a><small>${sourceOf(i)}, ${ago(i.time)}</small>` : html`<span class="wait">${S.quote(li.dataset.s)?.name || 'No recent news'}</span>`;
  });
}

/* ---------- invest ---------- */
const compact = () => matchMedia('(max-width:760px)').matches;
/* stand-ins as tall as the figure and the lines under it, so the chart below stays put when they arrive */
const figureWaits = (says, lines) => html`<p class="p-figure"><span class="ghost live g-fig"><span class="sr">${says}</span></span></p>${Array.from({ length: lines }, (_, i) => html`<p class="${['p-say', 'v-moved', 'p-outside'][i]}" aria-hidden="true"><span class="ghost g-word"></span></p>`)}`;
/* "today" only when it is. Otherwise the day is named */
const dayName = d => S.daysBetween(d, S.today()) < 7 ? date(d, 'wd').split(',')[0] : date(d);
const dayWords = (day, today, around) => today || !day ? 'today' : around ? `on ${dayName(day)}` : `at ${dayName(day)}’s close`;
/* the largest rise and the largest fall, from quotes the feed has given and nothing else */
function moversLine(v) {
  if (net.state === 'offline') return '';
  const l = v.rows.filter(r => r.live && r.dayPct != null && r.session === v.session).sort((a, b) => b.dayPct - a.dayPct), top = l[0], low = l[l.length - 1]; if (l.length < 2) return '';
  const who = (r, way) => html`<a href="${link(r.h.symbol)}">${short(r.h.symbol)}</a> ${way} ${pct(Math.abs(r.dayPct)).replace(/^\+\u2060?/, '')}`, rose = tone(top.dayPct) === 'up', fell = tone(low.dayPct) === 'down';
  const on = v.sessionToday ? '' : ` on ${dayName(v.session)}`;
  return rose && fell ? html`Biggest moves${on}: ${who(top, 'up')}, ${who(low, 'down')}.` : rose ? html`Biggest rise${on}: ${who(top, 'up')}.` : fell ? html`Biggest fall${on}: ${who(low, 'down')}.` : '';
}
function holdingRow(r) {
  const m = shown();
  if (r.h.cash) return html`<li><button type="button" class="v-row" data-act="cash" data-id="${r.h.id}"><span class="v-nm"><b>Cash</b>${r.cur === m.c ? '' : html` <span>${price(r.shares, r.cur)} ${r.cur}</span>`}<small>${[r.h.account, r.value == null ? '' : pct(r.weight, false)].filter(Boolean).join(', ')}</small></span><span class="hide-s"></span><span class="hide-s"></span><span class="n"><b>${r.value == null ? price(r.shares, r.cur) : m.cash(r.value)}</b>${r.value == null ? html`<small>${r.cur}, not counted</small>` : ''}</span>${icon('next')}</button></li>`;
  const today = r.dayPct == null ? '' : html`<small class="${tone(r.dayPct)}"><span class="sr">${r.today || !r.session ? 'Today' : dayName(r.session)} </span>${pct(r.dayPct)}</small>`, note = r.basis === 'paid' ? (waiting() && listed(r.h.symbol) ? 'Loading price' : 'No price yet') : r.basis === 'live' ? '' : priceNote(r);
  const worth = r.value == null ? `${r.cur}, not counted` : r.basis === 'paid' ? 'What you paid' : '';
  return html`<li><a class="v-row" href="${link(r.h.symbol)}"><span class="v-nm"><b>${short(r.h.symbol)}</b> <span>${r.name === r.h.symbol ? '' : r.name}</span><small>${amount(r)}${r.value == null ? '' : `, ${pct(r.weight, false)}`}</small></span>
    <span class="hide-s">${raw(spark(r.spark))}</span><span class="n hide-s">${r.basis === 'paid' ? '' : html`${price(r.price, r.cur)}${/^(CAD|USD)$/.test(r.cur) ? unit(r.cur) : ''}`}${note ? html`<small>${note}</small>` : today}</span>
    <span class="n"><b>${r.value == null ? price(r.native, r.cur) : m.cash(r.value)}</b>${worth ? html`<small>${worth}</small>` : html`${r.gain == null ? '' : html`<small class="hide-s ${tone(r.gain)}"><span class="sr">Gain </span>${signed(r.gain, m.round)}${r.gainPct == null ? '' : ` (${pct(r.gainPct)})`}</small>${r.costRough ? html`<small class="hide-s">Cost at today’s rate</small>` : ''}`}<span class="only-s">${ui.rowshow === 'gain' ? r.gain == null ? html`<small>${note || '–'}</small>` : html`<small class="${tone(r.gain)}"><span class="sr">Gain </span>${signed(r.gain, m.round)}${r.gainPct == null ? '' : ` (${pct(r.gainPct)})`}</small>` : note ? html`<small>${note}</small>` : today}</span>`}</span>${icon('next')}</a></li>`;
}
/* one tab for each portfolio, with what it comes to. Everything on the page follows the one picked */
function folioTabs(m, wait) {
  const l = S.folios(); if (!l.some(f => f.name)) return html`<div class="f-tabs"><button type="button" class="link" data-act="folio">${icon('plus')}Add a portfolio</button></div>`;
  const tab = (v, name, worth) => html`<button type="button" data-act="place" data-v="${v}" aria-pressed="${String((ui.place ?? '*') === v)}"><span>${name}</span><b>${wait ? '' : worth == null ? '–' : m.round(worth)}</b></button>`;
  return html`<div class="f-tabs" role="group" aria-label="Portfolio">${tab('*', 'All', S.valued().value)}${l.map(f => { const w = S.valued(f.name); return tab(f.name, f.name || 'No account', w.rows.length && w.missing.length === w.rows.length ? null : w.value); })}<button type="button" class="f-new" data-act="folio" aria-label="Add a portfolio">${icon('plus')}</button></div>`;
}
function portfolio() {
  if (ui.place != null && !S.folios().some(f => f.name === ui.place)) ui.place = null;
  const at = ui.place ?? undefined, any = S.db.holdings.length > 0 || S.db.folios.length > 0, m = shown(), v = S.valued(at), dv = S.dividends(at), own = v.rows.length > 0, drawn_ = own || v.closed.length > 0, gone = own && v.missing.length === v.rows.length;
  const facts = [v.gain == null || gone || !own || v.rows.every(r => r.h.cash) ? '' : html`<div><dt>Gain on what you hold</dt><dd class="${tone(v.gain)}">${signed(v.gain, m.cash)}<small>${pct(v.gainPct)}</small>${v.costRough ? html`<small>Some cost at today’s rate</small>` : ''}</dd></div>`,
    v.realised == null || !S.heldAt(at).some(h => !h.cash && h.trades.some(t => t.type === 'sell')) ? '' : html`<div><dt>Locked in from sales</dt><dd class="${tone(v.realised)}">${signed(v.realised, m.cash)}${v.realisedRough ? html`<small>Partly at today’s rate</small>` : ''}</dd></div>`,
    dv.ready && own ? html`<div><dt>Dividends, last 12 months</dt><dd>${m.cash(dv.year)}${v.value > v.cash ? html`<small>${pct(dv.going / (v.value - v.cash) * 100, false)} yield now</small>` : ''}</dd></div>` : ''].filter(Boolean);
  const all_ = facts.length > 1 && dv.ready && v.gain != null && v.realised != null && !v.missing.length ? v.gain + v.realised + dv.year + dv.older : null;
  if (all_ != null) facts.push(html`<div><dt>All together</dt><dd class="${tone(all_)}">${signed(all_, m.cash)}${dv.before ? html`<small>Dividends from the past year${dv.older ? ' and ones you recorded' : ''}</small>` : ''}</dd></div>`);
  const moved = moversLine(v), cad = inCad(v), used = [...new Set([S.home(), 'USD', 'CAD', ...v.rows.map(r => r.cur === 'GBp' ? 'GBP' : r.cur), m.c])];
  const picker = !cad || pending(v) || gone ? '' : html`<label class="p-cur"><span class="sr">Show everything here in</span><select id="p-cur">${options(used.map(c => [c, c]), m.c)}</select></label>`;
  main.innerHTML = html`${invest.alertBanner()}<div class="wrap page"><div class="v-top">${investTabs('portfolio')}${drawn_ ? html`<button type="button" class="quiet v-add" data-act="holding" aria-label="Add a holding">${icon('plus')}<span>Add<span class="v-long"> a holding</span></span></button>` : ''}</div>${any ? folioTabs(m, pending(S.valued())) : ''}
    <div class="p-grid"><div>${drawn_ ? html`<section class="p-hero">${pending(v) ? figureWaits('Loading prices', 1 + (v.rows.length > 1)) : gone ? '' : html`<div class="p-total"><p class="p-figure">${m.cash(v.value)}</p>${picker}</div>`}
        ${v.dayGain == null ? '' : html`<p class="p-say"><span class="${tone(v.dayGain)}">${signed(v.dayGain, m.cash)} (${pct(v.dayPct)})</span> ${dayWords(v.session, v.sessionToday, v.rows.every(r => r.around))}</p>`}${m.c === S.home() || pending(v) ? '' : html`<p class="p-rate">1 ${m.c} = ${S.fx(m.c).toFixed(4)} ${S.home()} right now</p>`}${!pending(v) && (moved || v.rows.length > 1) ? html`<p class="v-moved">${moved}</p>` : ''}${at == null ? '' : html`<button type="button" class="link f-edit" data-act="folio" data-v="${at}">${at ? 'Edit this portfolio' : 'Name this account'}</button>`}${gapNote(v) && !pending(v) ? html`<p class="p-outside">${gapNote(v)}</p>` : ''}
        <div class="v-bar">${pills('port', ['1M', '3M', '6M', 'YTD', '1Y'].map(x => [x, x]), ui.port, 'Portfolio range')}${pills('portas', [['value', 'Value'], ['market', 'Against the market']], ui.portas, 'What to show')}</div><div class="legend i-keys" id="port-key"><span><i class="ln" style="background:${css('--action')}"></i>Value</span><span><i class="ln dots"></i>What you paid</span></div><div id="port"></div><p class="v-pins" id="port-note"></p></section>
      <section class="panel sheet v-sheet"><div class="v-head"><h2>Holdings</h2>${own && !gone ? html`<div class="only-s">${pills('rowshow', [['today', 'Today'], ['gain', 'Gain']], ui.rowshow || 'today', 'Show beside each value')}</div>` : ''}</div>${own ? html`<p class="v-cols hide-s" aria-hidden="true"><span></span><span>Past month</span><span>Price and today</span><span>Value and gain${cad}</span></p><ul>${v.rows.map(holdingRow)}</ul>` : html`<p class="empty">You’ve sold everything you held.</p>`}
        ${v.closed.length ? html`<p class="v-sold">Sold: ${v.closed.map((r, i) => html`${i ? ', ' : ''}<a href="${link(r.h.symbol)}">${short(r.h.symbol)}</a>`)}</p>` : ''}</section>`
      : at != null ? html`<section class="p-start"><h2>Nothing in ${at} yet</h2><div class="row"><button type="button" class="solid" data-act="holding">Add a holding</button><button type="button" class="quiet" data-act="cash">Add cash</button><button type="button" class="quiet" data-act="folio" data-v="${at}">Edit</button></div></section>` : html`<section class="p-start"><h2>Add what you own</h2><p>Search for a stock, fund or coin and enter what you paid. Prices, dividends and headlines follow on their own.</p><div class="row"><button type="button" class="solid" data-act="holding">Add a holding</button><button type="button" class="quiet" data-act="cash">Add cash</button>${S.db.watch.length ? '' : html`<button type="button" class="quiet" data-act="watch">Just watch one</button>`}</div></section>`}${own && !gone || dv.rows.length ? html`<div class="p-two">${own && !gone ? html`<section class="p-sec"><h2>Where it sits</h2>${pills('split', [['sector', 'Industry'], ['type', 'Type'], ['cur', 'Currency'], ...(at == null ? [['account', 'Account']] : [])], at != null && ui.split === 'account' ? 'sector' : ui.split, 'Group holdings by')}${bars(v, at)}</section>` : ''}${dv.rows.length ? html`<section class="p-sec"><h2>Dividends this past year</h2><ul class="v-div">${dv.rows.map(r => html`<li><span><b>${short(r.symbol)}</b><small>${pct(r.yieldPct, false)} yield, ${r.last ? `last paid ${date(r.last)}` : 'none paid to you yet'}</small></span><b>${m.cash(r.year)}</b></li>`)}</ul></section>` : ''}</div>` : ''}</div>
    <div class="p-side">${facts.length ? html`<section class="p-sec"><h2 class="sr">Gains and dividends</h2><dl class="v-facts">${facts}</dl></section>` : ''}${invest.coming(at)}
      ${drawn_ || S.db.watch.length ? html`<section class="p-sec"><div class="v-head"><h2>Watching</h2><div class="i-side">${invest.watchOrder()}<button type="button" class="link h-add" data-act="watch" aria-label="Add something to watch">${icon('plus')}Add</button></div></div>${S.db.watch.length ? html`<ul class="v-watch">${invest.watched().map(s => { const q = S.quote(s); return html`<li><a class="v-row" href="${link(s)}"><span class="v-nm"><b>${short(s)}</b><small>${q?.name || ''}</small></span><span class="n">${q ? html`${price(q.price, moneyOf(q))}${/^(CAD|USD)$/.test(moneyOf(q)) ? unit(q.currency) : ''}<small class="${tone(q.changePct)}"><span class="sr">${S.isToday(q) || !q.time ? 'Today' : dayName(S.sessionOf(q))} </span>${pct(q.changePct)}</small>` : html`<small>No price yet</small>`}</span>${icon('next')}</a></li>`; })}</ul>` : html`<p>Add something you’re curious about to follow its price and news.</p>`}</section>` : ''}
      ${invest.alertList()}</div></div></div>`;
  $('#w-sort')?.addEventListener('change', e => { S.db.settings.watchSort = e.target.value; S.save(); keep(); $('#w-sort').focus({ preventScroll: true }); });
  $('#p-cur')?.addEventListener('change', e => showIn(e.target.value));
  if (!drawn_) return;
  if (ui.portas === 'market') { const height = compact() ? 190 : 240; return invest.market($('#port'), $('#port-note'), $('#port-key'), spanFrom(ui.port), height, noHistory(height), at); }
  const all = S.series(spanFrom(ui.port), true, at), s = all.filter(p => p.value > 0), height = compact() ? 176 : 200;
  if (!all.complete) { $('#port').innerHTML = noHistory(height); return; }
  line($('#port'), { series: [{ name: 'Value', color: css('--action'), area: true, points: s.map(p => [p.x, p.value * m.k]) }, { name: 'What you paid', color: css('--ink2'), dash: true, points: s.map(p => [p.x, p.cost * m.k]) }], height, yFmt: n => m.axis(n), vFmt: n => m.cash(n / m.k), xFmt: spanFmt(s), label: 'Portfolio value compared with what you paid' });
}
/* the rate has to be there before anything is shown in it */
async function showIn(c) {
  if (!S.fx(c)) { try { await getQuotes([S.rateSymbol(c)]); S.saveMarket(); } catch { /* said below */ } }
  if (!S.fx(c)) { toast('That exchange rate didn’t load. Try again in a moment.'); return keep(); }
  S.db.settings.valueIn = c; S.save(); keep(); $('#p-cur')?.focus({ preventScroll: true });
}
function bars(v, at) {
  const split = at != null && ui.split === 'account' ? 'sector' : ui.split, by = {}; if (split === 'account') S.folios().forEach(f => { const n = S.valued(f.name).value; if (n > 0) by[f.name || 'No account'] = n; });
  else v.rows.filter(r => r.value != null).forEach(r => { const k = split === 'sector' ? r.h.sector || (r.type === 'ETF' || r.type === 'Fund' ? 'Diversified funds' : 'Other') : r[split]; by[k] = (by[k] || 0) + r.value; });
  const rows = Object.entries(by).sort((a, b) => b[1] - a[1]), whole = v.value || 1;
  return html`<ul class="bars">${rows.map(([k, x]) => html`<li><span>${k}</span><small>${shown().round(x)}</small><b>${pct(x / v.value * 100, false)}</b><div><i style="width:${x / whole * 100}%"></i></div></li>`)}</ul>`;
}
/* the chart and the headlines arrive on their own; whichever is late never holds up the other */
const charts = new Map();
let headlines = { symbol: '', items: null };
/* Portfolio and Research sit side by side; on a phone this is the way between them */
const investTabs = on => html`<h1 class="v-h">${on === 'research' ? 'Research' : 'Portfolio'}</h1><nav class="tabs v-tabs" aria-label="Invest"><a href="#/portfolio" ${on === 'research' ? '' : raw('aria-current="page"')}>Portfolio</a><a href="#/research" ${on === 'research' ? raw('aria-current="page"') : ''}>Research</a></nav>`;
let looks = 'simple'; try { looks = localStorage.getItem('mb_chart') || 'simple'; } catch { /* simple */ }
const isCoin = s => /-(CAD|USD)$/.test(s), amount = r => isCoin(r.h.symbol) ? `${units(r.shares)} ${r.h.symbol.split('-')[0]}` : `${units(r.shares)} ${r.shares === 1 ? 'share' : 'shares'}`;
/* where today's price stands between the lowest and highest of the past year, with the numbers under it */
const moneyOf = q => q?.type === 'INDEX' ? 'PTS' : q?.currency; // an index is counted in points, not in money
const facts = new Map(), big = n => { const [k, u] = n >= 1e12 ? [1e12, 'T'] : n >= 1e9 ? [1e9, 'B'] : n >= 1e6 ? [1e6, 'M'] : n >= 1e3 ? [1e3, 'K'] : [1, '']; const v = n / k; return v.toLocaleString('en-CA', { maximumFractionDigits: v < 10 ? 2 : v < 100 ? 1 : 0 }) + u; };
/* worked out once, for a stock's own page and for comparing two */
function figuresOf(symbol) {
  const q = S.quote(symbol), f = facts.get(symbol)?.data; if (!q?.price) return { known: false };
  const cur = moneyOf(q), p = n => price(n, cur), lo = Math.min(q.low52 || q.price, q.price), hi = Math.max(q.high52 || q.price, q.price), at = hi > lo ? (q.price - lo) / (hi - lo) * 100 : 50, down = (1 - q.price / hi) * 100;
  const rate = c => S.fx(c), list = listedFigures.get(symbol), worth = list?.size || f?.size || (f?.shares ? f.shares * q.price * (cur === 'GBp' ? .01 : 1) : null), main_ = cur === 'GBp' ? 'GBP' : cur, same = !f?.profitCur ? 0 : f.profitCur === main_ ? 1 : rate(f.profitCur) && rate(main_) ? rate(f.profitCur) / rate(main_) : null, pe = list?.pe || f?.pe || (worth && f?.profit != null && same ? worth / (f.profit * same) : null);
  const size = worth ? (cur === 'GBp' ? '£' : price(1, cur).replace(/[\d.,p]/g, '')) + big(worth) : '';
  return { q, f, cur, lo, hi, at, down: q.high52 ? down : null, worth, size: size && main_ !== S.home() ? `${size} ${main_}` : size, bare: size, main_, pe: pe > 0 ? pe : null, lost: !!worth && f?.profit < 0, year: f?.yearAgo ? (q.price / f.yearAgo - 1) * 100 : null, yield: f?.dividend ? f.dividend / q.price * 100 : null, known: !!f };
}
function keyNumbers(symbol) {
  const { q, f, cur, lo, hi, at, down, worth, bare, main_, pe } = figuresOf(symbol), p = n => price(n, cur); if (!q) return '';
  const row = (k, v, more) => html`<div><dt>${k}</dt><dd>${v}${more ? html` <small>${more}</small>` : ''}</dd></div>`, wait = !facts.has(symbol) || facts.get(symbol).busy;
  return html`<h2>Key numbers</h2>${q.high52 ? html`<div class="k-span" role="img" aria-label="Past 52 weeks: lowest ${p(lo)}, highest ${p(hi)}, now ${p(q.price)}"><p><span>Lowest in a year</span><span>Highest in a year</span></p><div><i style="left:${at.toFixed(1)}%"></i></div><p><b>${p(lo)}</b><b>${p(hi)}</b></p></div>` : ''}
    ${f ? html`<dl class="v-facts">${f.low && f.high ? row('Latest day', `${p(f.low)} to ${p(f.high)}`) : ''}${f.yearAgo ? row('Over a year', html`<span class="${tone(q.price - f.yearAgo)}">${pct((q.price / f.yearAgo - 1) * 100)}</span>`) : ''}${worth ? row('Company size', bare, main_ === S.home() ? '' : main_) : ''}${worth && (pe || f.profit != null) ? row('P/E ratio', pe > 0 ? pe.toFixed(pe < 100 ? 1 : 0) : 'None', pe > 0 ? '' : f.profit < 0 ? 'it lost money over the past year' : '') : ''}${pe > 0 && f.ahead ? row('Forward P/E', f.ahead.toFixed(f.ahead < 100 ? 1 : 0), 'on expected profit') : ''}${f.eps ? row('Profit per share', p(f.eps), 'past year') : ''}${f.dividend ? row('Dividends, past year', p(f.dividend), `${pct(f.dividend / q.price * 100, false)} yield`) : ''}${f.volume && /^(EQUITY|ETF|MUTUALFUND)$/.test(q.type) && f.usual ? row('Shares traded', big(f.volume), `usually ${big(f.usual)}`) : ''}${invest.nextFor(symbol, row)}</dl>` : wait ? html`<div class="k-soon">${ghost.lines(4)}</div>` : ''}`;
}
function drawFacts(symbol) {
  const had = facts.get(symbol); if (had?.busy) return had.busy; if (had && Date.now() - had.at < 6e5) return Promise.resolve();
  const put = () => { const box = $('#key'); if (box?.dataset.v === symbol) box.innerHTML = keyNumbers(symbol); };
  const busy = (async () => {
    let data = had?.data; try { data = await api('about', { symbol }); } catch { /* the year's range still shows */ }
    facts.set(symbol, { data, at: data ? Date.now() : Date.now() - 5.5e5 }); put();
  })();
  facts.set(symbol, { ...had, busy, at: Date.now() }); invest.getAhead([symbol]).then(fresh => { if (fresh) put(); }, () => {});
  return busy;
}
/* the business behind the price: sales and profit year by year, where the sales come from, and what it has and owes */
const firms = new Map(), signOf = c => c === 'GBp' ? '£' : price(1, c).replace(/[\d.,\s\u00a0]/g, '');
function firm(symbol) {
  const d = firms.get(symbol)?.data, y = d?.years || []; if (!y.length) return '';
  const last = y[y.length - 1], was = y[y.length - 2], top = Math.max(...y.map(x => x.sales)), m = n => (n < 0 ? '−' : '') + signOf(d.cur) + big(Math.abs(n)), grew = was ? (last.sales / was.sales - 1) * 100 : null, kept = last.profit == null ? null : last.profit / last.sales * 100;
  const main_ = d.parts.slice(0, 5), rest = d.parts.slice(5).reduce((s, p) => s + p[1], 0), parts = rest ? [...main_, ['Everything else', rest]] : main_, whole = parts.reduce((s, p) => s + p[1], 0);
  return html`<h2>The business</h2><p class="b-say">${grew == null ? '' : Math.abs(grew) < .5 ? 'Sales held steady in its latest year. ' : `Sales ${grew > 0 ? 'grew' : 'fell'} ${Math.abs(grew).toFixed(Math.abs(grew) < 10 ? 1 : 0)}% in its latest year. `}${kept == null ? '' : kept > 0 ? `It kept ${kept.toFixed(kept < 10 ? 1 : 0)}% of them as profit.` : 'It lost money.'}</p>
    <table class="b-years"><thead><tr><th>Year to</th><th class="n"><i class="s"></i>Sales</th><th class="n"><i class="p"></i>Profit</th></tr></thead><tbody>${[...y].reverse().map(x => html`<tr><th scope="row">${date(x.end, 'msy')}<div class="b-bar"><i style="width:${(x.sales / top * 100).toFixed(1)}%"></i>${x.profit > 0 ? html`<i class="p" style="width:${(x.profit / top * 100).toFixed(1)}%"></i>` : ''}</div></th><td class="n">${m(x.sales)}</td><td class="n ${x.profit < 0 ? 'down' : ''}">${x.profit == null ? '–' : m(x.profit)}</td></tr>`)}</tbody></table>
    ${parts.length > 1 ? html`<h3>Where sales come from</h3><ul class="bars">${parts.map(([k, v]) => html`<li><span>${k}</span><small>${m(v)}</small><b>${pct(v / whole * 100, false)}</b><div><i style="width:${(v / whole * 100).toFixed(1)}%"></i></div></li>`)}</ul>` : ''}
    ${d.cash != null ? html`<dl class="v-facts b-owes"><div><dt>Cash it has</dt><dd>${m(d.cash)}</dd></div><div><dt>Debt it owes</dt><dd>${d.debt ? m(d.debt) : 'None'}</dd></div></dl>` : ''}${d.cur === S.home() ? '' : html`<p class="k-pe">In ${({ USD: 'US dollars' })[d.cur] || d.cur}.</p>`}`;
}
async function drawFirm(symbol) {
  const had = firms.get(symbol), put = () => { const box = $('#biz'); if (box?.dataset.v !== symbol) return; const h = firm(symbol); box.innerHTML = h; box.hidden = !h; if (h) grown(box, true); }; if (isCoin(symbol) || /[=^]/.test(symbol)) return;
  if (had?.data && Date.now() - had.at < 36e5) return put(); try { firms.set(symbol, { data: await api('business', { symbol }), at: Date.now() }); put(); } catch { /* left out; the rest of the page stands without it */ }
}
/* the price and how it moved. Drawn again by itself when a price arrives after the page has */
const asked = new Map();
function figure(symbol, r, q) {
  const priced = q || r && r.basis !== 'paid', cur = moneyOf(q) || r?.cur, wait = waiting() || !q && !r && listed(symbol) && !asked.get(symbol);
  return html`${priced ? html`<p class="p-figure">${price(q ? q.price : r.price, cur)} <span>${{ GBp: 'pence', PTS: 'points' }[cur] || cur}</span></p>` : wait ? figureWaits('Loading the price', 1) : ''}${!priced && wait ? '' : html`<p class="p-say"><span class="${tone(q?.changePct)}">${pct(q?.changePct)}</span>${q ? ' ' + dayWords(S.sessionOf(q), S.isToday(q), q.type === 'CRYPTOCURRENCY') : !listed(symbol) ? 'Price set by you' : r?.basis === 'last' ? 'Last known price' : r?.basis === 'set' ? 'Price set by you' : 'No price right now'}<span id="span-chg"></span></p>`}`;
}
async function askPrice(symbol) {
  const here = location.hash, had = S.quote(symbol); if (had && Date.now() - S.market.at < 12e4) return; let failed = false;
  try { await getQuotes([symbol, '^GSPC']); S.saveMarket(); } catch { failed = true; } // asked beside one that always answers, so "not listed" and "no connection" are told apart
  asked.set(symbol, true);
  if (location.hash !== here || !$('#fig')) return; const q = S.quote(symbol), r = [...S.valued().rows, ...S.valued().closed].find(x => x.h.symbol === symbol);
  if (!q && !r && !failed && !$('dialog.peek')) { main.innerHTML = html`<div class="wrap page"><div class="v-top v-back">${crumb()}</div><section class="p-none"><h1>Nothing is listed under ${short(symbol)}.</h1><p>Check the spelling, or look it up by name.</p><button type="button" class="quiet" data-act="watch">Search for a stock</button></section></div>`; return; }
  $('#fig').innerHTML = figure(symbol, r, q); if (q) { const n = $('.v-name'); if (n) $('h1', n).textContent = q.name || symbol; if (n && !r) $('p', n).firstChild.textContent = `${symbol}${q.exchange ? `, ${q.exchange}` : ''}`; $('#key').innerHTML = keyNumbers(symbol); paintPrice(symbol); }
}
const chartBlock = () => html`<div class="v-bar">${pills('chart', [['1d', '1D'], ['5d', '5D'], ['1mo', '1M'], ['6mo', '6M'], ['1y', '1Y'], ['5y', '5Y']], ui.chart, 'Price range')}${pills('look', [['simple', 'Simplified'], ['advanced', 'Advanced']], looks, 'Chart style')}</div><div class="k-read" id="k-read" ${looks === 'advanced' ? '' : raw('hidden')}></div><div id="price" class="tall">${ghost.chart(priceHeight())}</div><div class="ma-key" id="ma-key"></div><p class="v-pins" id="pin-hint"></p>`;
/* a closer look at one company without leaving the map: its chart, numbers, business and headlines */
function peek(symbol, name) {
  const r = [...S.valued().rows, ...S.valued().closed].find(x => x.h.symbol === symbol), q = S.quote(symbol), watch = () => S.db.watch.includes(symbol); ui.symbol = symbol; let seen = false;
  dialog({ title: name || q?.name || symbol, cls: 'wide peek', body: html`<div class="p-grid"><div><section class="p-hero"><div id="fig">${figure(symbol, r, q)}</div>${chartBlock()}${r?.shares ? html`<p class="p-say">You hold <b>${amount(r)}</b>${r.value == null ? '' : html` worth <b>${shown().cash(r.value)} ${shown().c}</b>`}.</p>` : ''}</section><section class="v-sheet"><h2>Headlines</h2><div id="own-news">${ghost.lines(4)}</div></section></div><div class="p-side"><section class="p-sec k-sec" id="key" data-v="${symbol}">${keyNumbers(symbol)}</section><section class="p-sec k-biz" id="biz" data-v="${symbol}" hidden></section></div></div>`,
    foot: html`<span class="pk-s">${short(symbol)}</span>${r ? '' : html`<button type="button" class="quiet" id="pk-watch">${watch() ? 'Stop watching' : 'Watch'}</button>`}<button type="button" class="solid" id="pk-open">Open full page</button>`,
    ready: (f, { close }) => { $('#pk-open', f).onclick = () => { close(); setTimeout(() => { location.hash = link(symbol); }, 60); }; const w = $('#pk-watch', f); if (w) w.onclick = () => { S.db.watch = watch() ? S.db.watch.filter(x => x !== symbol) : [...S.db.watch, symbol]; S.save(); w.textContent = watch() ? 'Stop watching' : 'Watch'; }; } });
  slide(); drawNews(symbol); drawPrice(symbol); drawFacts(symbol); drawFirm(symbol); askPrice(symbol);
}
function holding(symbol) {
  const r = [...S.valued().rows, ...S.valued().closed].find(x => x.h.symbol === symbol), q = S.quote(symbol), watching = S.db.watch.includes(symbol), topic = topicOf(r?.h.sector);
  const index = symbol.startsWith('^') || /^(INDEX|CURRENCY)$/.test(q?.type || ''), priced = q || r && r.basis !== 'paid', coin = isCoin(symbol), cur = q?.currency || r?.cur;
  ui.symbol = symbol;
  const m = shown(), other = r && (r.cur !== S.home() || m.c !== S.home()), held = r && html`<b>${r.value == null ? `${price(r.native, r.cur)} ${r.cur}` : m.cash(r.value) + (other ? ' ' + m.c : '')}</b>`;
  const foreign = r && r.cur !== S.home(), count = r && html`<b>${amount(r)}</b>`, moved = r && tone(r.gain);
  const position = !r ? '' : !r.shares ? coin ? 'You’ve sold all of it.' : 'You’ve sold all of your shares.'
    : r.basis === 'paid' ? html`You hold ${count}, bought for ${held}.`
    : html`You hold ${count} worth ${held}${r.gain == null ? '' : moved ? html`, <span class="${moved}">${moved} ${m.cash(Math.abs(r.gain))}${r.gainPct == null ? '' : ` (${pct(Math.abs(r.gainPct)).replace(/^\+\u2060?/, '')})`}</span>` : ', the same as you paid'}.`;
  const inside = r ? S.folios().map(f => ({ name: f.name, r: S.valued(f.name).rows.find(x => x.h.symbol === symbol) })).filter(x => x.r) : [], said = n => n || 'no account';
  main.innerHTML = html`<div class="wrap page"><div class="v-top v-back">${crumb()}<div class="row">${r ? '' : html`<button type="button" class="quiet" data-act="watchtoggle" data-v="${symbol}">${watching ? 'Stop watching' : 'Watch'}</button>`}${r || !index ? html`<button type="button" class="quiet" data-act="${r ? 'trade' : 'holding'}" data-v="${symbol}" ${r ? '' : raw('aria-label="Add to portfolio"')}>${r ? 'Record a trade' : html`Add<span class="long"> to portfolio</span>`}</button>` : ''}</div></div>
    <div class="p-grid ${looks === 'advanced' && listed(symbol) ? 'p-wide' : ''}"><div><section class="p-hero"><div class="v-name"><h1>${q?.name || r?.name || symbol}</h1><p>${symbol === r?.name ? '' : symbol}${q?.exchange ? `, ${q.exchange}` : ''}${topic ? html`. <a href="#/news/topic/${topic}">${TOPICS[topic][0]} news</a>` : ''}</p></div>
        <div id="fig">${figure(symbol, r, q)}</div>
        ${listed(symbol) ? html`${chartBlock()}${invest.tools(symbol)}`
        : html`<p class="v-own">This one has no market price to follow, so its value uses the price you set.</p><button type="button" class="quiet" data-act="setprice" data-v="${symbol}">Update price</button>`}
        ${position ? html`<div class="v-pos"><p class="p-say">${position}</p>${inside.length > 1 ? html`<p>${inside.map((x, i) => `${i ? i === inside.length - 1 ? ' and ' : ', ' : ''}${units(x.r.shares)} in ${said(x.name)}`)}.</p>` : inside[0]?.name ? html`<p>Held in ${inside[0].name}.</p>` : ''}${r.shares ? html`<p>Average cost ${price(r.avg, r.cur)}${foreign && r.cur !== 'GBp' ? '\u00a0' + r.cur : ''} ${coin ? 'a coin' : 'a share'}.${!foreign ? '' : r.value != null ? html` <span>1 ${r.cur} = ${S.fx(r.cur).toFixed(4)} ${S.home()}.</span>${r.costRough && r.gain != null ? ' Some of the cost is at today’s exchange rate.' : ''}` : waiting() ? raw('<span class="ghost live"></span>') : ' The exchange rate hasn’t loaded, so this isn’t converted to ' + MONEY[S.home()] + '.'}</p>` : ''}</div>` : ''}</section>
      ${listed(symbol) ? html`<section class="panel sheet v-sheet"><div class="v-head"><h2>Headlines</h2></div><div id="own-news">${ghost.lines(4)}</div></section>` : ''}</div>
    <div class="p-side">${listed(symbol) ? html`<section class="p-sec k-sec" id="key" data-v="${symbol}">${keyNumbers(symbol)}</section><section class="p-sec k-biz" id="biz" data-v="${symbol}" hidden></section>` : ''}${r ? html`<section class="p-sec"><h2>Trades</h2><ul class="v-watch v-trades">${[...r.h.trades, ...r.h.divs || [], ...S.db.tx.filter(x => x.holding === symbol)].sort((a, b) => a.date < b.date ? 1 : -1).map(t => t.cur && !t.type ? html`<li><button type="button" class="v-row" data-act="divrow" data-v="${symbol}" data-id="${t.id}"><span class="v-nm"><b>Dividend</b><small>${date(t.date, 'mdy')}${t.cash ? `, kept in ${t.place || 'the account'}` : t.place ? `, ${t.place}` : ''}</small></span><span class="n">${price(t.amount, t.cur)}<small>${t.cur === S.home() ? '' : t.cur + ' '}received</small></span>${icon('next')}</button></li>` : t.holding ? html`<li><button type="button" class="v-row" data-act="edit" data-id="${t.id}"><span class="v-nm"><b>Dividend</b><small>${date(t.date, 'mdy')}, into ${S.accountName(t.account)}</small></span><span class="n">${cash(t.amount)}<small>received</small></span>${icon('next')}</button></li>` : html`<li><button type="button" class="v-row" data-act="trade" data-v="${symbol}" data-id="${t.id}"><span class="v-nm"><b>${t.type === 'buy' ? 'Bought' : 'Sold'} ${units(t.shares)}</b><small>${t.opening ? 'Starting position' : date(t.date, 'mdy')}${inside.length > 1 && t.place ? `, ${t.place}` : ''}${t.split ? `, counts the ${units(t.split.to)} for ${units(t.split.from)} split` : ''}${t.money && S.accountName(t.money) ? `, ${t.type === 'buy' ? 'from' : 'into'} ${S.accountName(t.money)}` : ''}</small></span><span class="n">${price(t.typed?.price ?? t.price, t.typed?.cur || r.cur)}<small>${(foreign || t.typed) && (t.typed?.cur || r.cur) !== 'GBp' ? (t.typed?.cur || r.cur) + ' ' : ''}each</small></span>${icon('next')}</button></li>`)}</ul>
      ${r.realised && r.realisedCad != null ? html`<p>Sales have locked in <span class="${tone(r.realisedCad)}">${signed(r.realisedCad, m.cash)}</span>${other ? '\u00a0' + m.c : ''}.${r.realisedRough ? ' Some of it is at today’s exchange rate.' : ''}</p>` : ''}</section><section class="p-sec v-last"><button type="button" class="link danger" data-act="dropholding" data-v="${symbol}">Remove from portfolio</button></section>` : ''}</div></div></div>`;
  if (!listed(symbol)) return;
  drawNews(symbol); drawPrice(symbol); drawFacts(symbol); drawFirm(symbol); askPrice(symbol);
}
const priceHeight = () => looks === 'advanced' ? compact() ? 350 : $('dialog.peek') ? 360 : 500 : compact() ? 200 : 260;
let painted = ''; // the fill-in plays once for each chart picked, not again when headlines or a new price arrive
const chartKey = symbol => symbol + ':' + ui.chart + (looks === 'advanced' ? ':adv' : ''), chartFor = symbol => charts.get(chartKey(symbol))?.data;
function paintPrice(symbol) {
  const box = $('#price'), got_ = chartFor(symbol); if (!box || !got_) return;
  // the chart and the figure above it are asked for separately. The chart ends on the price shown, so the two never disagree
  const q = S.quote(symbol), c = { ...got_ }, end = q?.price, z = c.bars?.at(-1); if (z && c.bars.length > 2 && /^[15]d$/.test(ui.chart) && !z[5] && z[1] === z[2] && z[2] === z[3] && z[3] === z[4]) c.bars = c.bars.slice(0, -1); // the closing price is sent as a bar of its own, with nothing traded in it
   if (end) { if (c.bars?.length) { const b = c.bars[c.bars.length - 1]; if (Math.abs(end / b[4] - 1) < .05) c.bars = [...c.bars.slice(0, -1), [b[0], b[1], Math.max(b[2], end), Math.min(b[3], end), end, b[5]]]; } if (c.points?.length) { const l = c.points[c.points.length - 1]; if (Math.abs(end / l[1] - 1) < .05) c.points = [...c.points.slice(0, -1), [l[0], end]]; } }
  const first = c.base, over = $('#span-chg'), word = { '5d': 'over 5 days', '1mo': 'over a month', '6mo': 'over 6 months', '1y': 'over a year', '5y': 'over 5 years' }[ui.chart];
  if (over) over.innerHTML = first && end && word ? html`, <span class="${tone(end - first)}">${pct((end / first - 1) * 100)}</span> ${c.whole ? word : `since ${date((c.bars ? c.bars[c.from || 0] : c.points[0])[0], 'mdy')}`}` : '';
  const sign = n => price(n, moneyOf(q) || c.currency);
  const r = [...S.valued().rows, ...S.valued().closed].find(x => x.h.symbol === symbol), intraday = ui.chart === '1d' || ui.chart === '5d';
  const items = (headlines.symbol === symbol && headlines.items || []).filter(i => i.about?.includes(symbol)), pins = ui.chart === '5y' || looks === 'advanced' ? [] : news.pickKinds(items).show.filter(i => i.kind !== 'release' && i.time >= c.points[0]?.[0]).map(i => ({ x: i.time, title: curly(i.title) }));
  const node = document.createElement('div'); if (looks !== 'advanced') node.id = 'p-line'; box.replaceChildren(node); box.style.opacity = ''; // a fresh node, so an old chart cannot redraw over this one
  const xFmt = x => date(x, ui.chart === '1d' ? 't' : ui.chart === '5y' || ui.chart === '1y' ? 'msy' : 'md'), tipX = x => intraday ? `${date(x)}, ${date(x, 't')}` : date(x, 'mdy'), fill = () => { const key = location.hash + chartKey(symbol); if (painted !== key) { painted = key; turned(box, true); } };
  if (looks === 'advanced') {
    const one = { '1d': 'five minutes', '5d': 'half hour', '5y': 'week' }[ui.chart] || 'day', told = by => { $('#pin-hint').textContent = `Each candle is ${by === 'month' ? 'a month' : by === 'week' ? 'a week' : { 'five minutes': 'five minutes', 'half hour': 'half an hour', week: 'a week' }[one] || 'a day'}`; };
    candles(node, { bars: c.bars, from: c.from, height: priceHeight(), xFmt, tipX: (x, by) => by === 'month' ? date(x, 'msy') : by === 'week' || ui.chart === '5y' ? `Week of ${date(x, 'md')}` : ui.chart === '1d' ? date(x, 't') : intraday ? `${new Date(x).toLocaleDateString('en-CA', { weekday: 'short' })} ${date(x, 't')}` : date(x, ui.chart === '1y' ? 'mdy' : 'md'), label: by => `${symbol} price, one candle for each ${by || one}`, read: $('#k-read'), keys: $('#ma-key'), fmt: sign, unit: { '1d': 'bars', '5d': 'bars', '5y': 'weeks' }[ui.chart] || 'days', cost: r?.shares ? r.avg : 0, off: S.db.settings.chartOff || [], wider: { '6mo': 'week', '1y': 'week', '5y': 'month' }[ui.chart], step: told });
    return fill();
  }
  $('#k-read').textContent = '';
  $('#ma-key').textContent = '';
  line(node, { series: [{ name: short(symbol), color: css('--action'), fill: true, points: c.points }], height: priceHeight(), pins, refs: ui.chart === '1d' && q?.changePct != null ? [{ y: q.price / (1 + q.changePct / 100), label: 'Previous close', keep: true }] : r?.shares && !intraday ? [{ y: r.avg, label: 'Your average cost' }] : [], xFmt, tipX, yFmt: n => (/CNY|EUR|GBP|JPY|INR|KRW/.test(q?.currency) ? sign(1).replace(/[\d.,]/g, '') : q?.currency === 'GBp' || q?.type === 'INDEX' ? '' : '$') + n.toLocaleString('en-CA', c.price < 1 ? { minimumFractionDigits: 2, maximumFractionDigits: 4 } : c.price < 100 ? { minimumFractionDigits: 2, maximumFractionDigits: 2 } : { maximumFractionDigits: 0 }) + (q?.currency === 'GBp' ? 'p' : ''), label: `${symbol} price` });
  $('#pin-hint').textContent = ''; fill();
}
async function drawPrice(symbol) {
  const range = ui.chart, adv = looks === 'advanced', key = chartKey(symbol), box = $('#price'), here = location.hash;
  box.dataset.want = key;
  const have = charts.get(key);
  if (have) paintPrice(symbol); else if ($('svg', box)) box.style.opacity = '.4';
  if (have && Date.now() - have.at < 12e4) return;
  let data = null; try { data = await api(adv ? 'bars' : 'chart', { symbol, range }); } catch { /* said below */ }
  if (location.hash !== here || !box.isConnected || box.dataset.want !== key) return;
  if (!data) { if (!have) { box.style.opacity = ''; box.className = ''; box.innerHTML = html`<p class="empty">This price history could not be loaded. ${again('retryprice')}</p>`; $('#pin-hint').textContent = ''; } return; }
  charts.set(key, { data, at: Date.now() }); paintPrice(symbol);
}
async function drawNews(symbol) {
  const box = $('#own-news'), here = location.hash;
  let items = null; try { items = await news.get({ symbols: symbol }); } catch { /* said below */ }
  if (location.hash !== here || !box.isConnected) return;
  const k = items && news.pickKinds(items.filter(i => i.about?.includes(symbol))), l = k ? k.show.slice(0, 14) : [], cut = ui.heads === symbol ? l.length : 6, rest = l.length - cut;
  box.innerHTML = l.length ? html`<ul class="stories">${l.slice(0, cut).map(i => news.story(i, true))}</ul>${rest > 0 ? html`<button type="button" class="link v-more" data-act="moreheads">${rest} more ${rest === 1 ? 'headline' : 'headlines'}</button>` : ''}` : html`<p class="empty">${items ? k.picks ? html`Only stock picks right now. <a class="link" href="#/news/holdings/${encodeURIComponent(symbol)}">See them in News</a>` : 'No recent headlines for this one.' : html`Headlines are unavailable right now. ${again('retrynews')}`}</p>`;
  headlines = { symbol, items };
  if (items?.length) paintPrice(symbol);
}

/* ---------- dialogs ---------- */
const TYPES = [['expense', 'Spent'], ['income', 'Received'], ['transfer', 'Moved']];
function txDialog(t, fresh) {
  const isNew = !t || fresh; t = { date: S.today(), desc: '', amount: '', type: 'expense', category: 'Other', account: S.db.settings.lastAccount || S.db.accounts[0].id, notes: '', ...t };
  if (t.type === 'adjust') return dialog({ title: 'Balance update', body: html`<p>${S.accountName(t.account)} was corrected by ${signed(t.amount)} on ${date(t.date, 'mdy')}.</p>`, action: 'Keep it', danger: { label: 'Delete', run: () => remove(t.id) }, onSubmit: () => null });
  const accts = S.db.accounts.map(a => [a.id, a.name]); let every = t.every || '', said = '', twice = '';
  dialog({
    title: isNew ? 'Add a transaction' : 'Edit transaction', action: isNew ? 'Add' : 'Save changes', danger: isNew ? null : { label: 'Delete', run: () => remove(t.id) },
    body: html`${isNew && S.db.sample ? html`<p>Joins the sample numbers. <button type="button" class="link" data-act="setup">Use your own</button></p>` : ''}${isNew && !fresh ? html`<button type="button" class="quiet scan" data-act="import">${icon('upload')}<span>Upload a receipt or statement<small>A photo, screenshot, PDF or CSV</small></span>${icon('next')}</button><label class="typed"><span>Type it how you’d say it</span><input name="typed" autocomplete="off" placeholder="farm boy 82.10 yesterday" autofocus></label><p class="typed-note" hidden></p><button type="button" class="quiet as-trade" hidden></button>` : ''}
      <fieldset class="seg"><legend class="sr">Kind</legend>${TYPES.map(([v, l]) => html`<label><input type="radio" name="type" value="${v}" ${v === t.type ? raw('checked') : ''}><span>${l}</span></label>`)}</fieldset>
      <div class="two">${field('Amount', html`<input name="amount" type="number" step="0.01" min="0" inputmode="decimal" value="${+t.amount ? (+t.amount).toFixed(2) : t.amount}">`)}${field('Description', html`<input name="desc" value="${t.desc}" maxlength="80" autocomplete="off">`)}</div>
      ${isNew && !fresh ? html`<button type="button" class="tx-sum" aria-expanded="false"><span></span><b>Change</b></button>` : ''}
      <div class="more-box tx-more" ${isNew && !fresh ? raw('hidden') : ''}><div class="two">${field('Date', html`<input name="date" type="date" value="${t.date}" max="2100-01-01">`)}<div data-for="cat">${field('Category', html`<select name="category"></select>`)}</div><div data-for="of" hidden>${field('Refund for', html`<select name="of">${options([['', 'None of these'], ...S.SPEND_CATS.filter(c => c !== 'Investing').map(c => [c, c])], t.of || '')}</select>`)}</div>${field('Account', html`<select name="account">${options(accts, t.account)}</select>`)}<div data-for="to">${field('To', html`<select name="to">${options(accts, t.to || accts[1]?.[0])}</select>`)}</div></div>
      ${t.notes ? '' : html`<button type="button" class="link add-note">Add a note</button>`}<div class="note" ${t.notes ? '' : raw('hidden')}>${field('Note', html`<input name="notes" value="${t.notes || ''}" maxlength="200">`)}</div></div>${isNew && !fresh ? html`<label class="check rep" hidden><input type="checkbox" name="repeats" checked><span></span></label>` : ''}`,
    ready: f => {
      const more = $('.add-note', f); if (more) more.onclick = () => { $('.note', f).hidden = false; more.remove(); f.elements.notes.focus(); };
      let chosen = false, picked = !isNew || fresh, dated = false; const kind = () => f.elements.type.value; f.elements.date.addEventListener('change', () => { dated = true; });
      const usual = way => way === 'income' && S.db.accounts.find(a => a.id === t.account)?.kind === 'debt' ? S.everyday()?.id || t.account : t.account; // pay doesn't land on a card
      let ofPicked = !isNew; f.elements.of.addEventListener('change', () => { ofPicked = true; });
      /* a refund comes off the category it was bought in, guessed from the name until someone says */
      const back = () => { const on = kind() === 'income' && f.elements.category.value === 'Refunds'; $('[data-for=of]', f).hidden = !on; if (on && !ofPicked) f.elements.of.value = S.refundFor(f.elements.desc.value); };
      const box = $('.tx-more', f), line = $('.tx-sum', f), unfold = () => { if (!line || !box.hidden) return; box.hidden = false; line.remove(); }; f.unfold = unfold; if (line) line.onclick = () => { unfold(); f.elements.date.focus(); };
      const tell_ = () => { back(); if (!line || !box.hidden) return; if (kind() === 'transfer') return unfold(); const e = f.elements, d = e.date.value, inn = kind() === 'income', of = inn && e.category.value === 'Refunds' && e.of.value; $('span', line).textContent = `${of ? `Refund for ${of}` : e.category.value === 'Other' && !e.desc.value.trim() ? 'No category yet' : e.category.value}, ${d === S.today() ? 'today' : d === S.addDays(S.today(), -1) ? 'yesterday' : d ? date(d, d.slice(0, 4) === S.today().slice(0, 4) ? 'md' : 'mdy') : 'no date'}, ${inn ? 'into' : 'from'} ${S.accountName(e.account.value)}`; };
      for (const k of ['input', 'change']) f.addEventListener(k, tell_);
      const sync = cat => { const k = kind(); $('[data-for=cat]', f).hidden = k === 'transfer'; $('[data-for=to]', f).hidden = k !== 'transfer'; const l = k === 'income' ? S.INCOME_CATS : S.SPEND_CATS; f.elements.category.innerHTML = html`${options(l.includes(cat) || !cat ? l : [...l, cat], cat)}`; };
      sync(t.category); tell_();
      f.querySelectorAll('[name=type]').forEach(r => r.addEventListener('change', () => { if (isNew && !fresh && !chosen && !said) f.elements.account.value = usual(kind()); sync(kind() === 'transfer' ? '' : S.guessCategory(f.elements.desc.value, kind())); }));
      f.elements.category.addEventListener('change', () => { picked = true; });
      f.elements.desc.addEventListener('input', e => { if (!picked && kind() !== 'transfer') f.elements.category.value = S.guessCategory(e.target.value, kind()); });
      f.elements.account.addEventListener('change', () => { chosen = true; said = ''; });
      /* an amount said in another currency is turned into the home one at today's rate, and says so */
      const abroad = p => { const n = $('.typed-note', f); if (!n) return; n.hidden = !p.abroad; if (!p.abroad || p.amount == null) return; const put = () => { const r = S.fx(p.abroad); if (r) p.amount = Math.round(p.amount * r * 100) / 100; n.textContent = r ? `Turned into ${MONEY[S.home()]} at today’s rate.` : 'The exchange rate isn’t in yet, so enter what it cost you.'; if (!r) p.amount = null; return r; };
        if (S.fx(p.abroad)) return put(); const was = f.elements.typed.value, full = p.amount; put(); getQuotes([S.rateSymbol(p.abroad)]).then(() => { if (!f.isConnected || f.elements.typed.value !== was) return; p.amount = full; if (put()) f.elements.amount.value = p.amount.toFixed(2); }, () => {}); };
      f.elements.typed?.addEventListener('input', e => { const p = S.parseEntry(e.target.value); abroad(p); every = p.every || ''; if (!chosen || p.type === 'transfer') { f.elements.account.value = p.account || usual(p.type); said = p.account || ''; } const tr = $('.as-trade', f); if (tr) { tr.hidden = !p.trade; if (p.trade) { tr.textContent = 'Record it in Invest instead'; tr.onclick = () => tradeDialog(p.trade.symbol || undefined, null, { ...p.trade, date: p.date }); } } if (p.to) f.elements.to.value = p.to; const rep = $('.rep', f), known = every && S.db.bills.some(b => S.merchant(b.desc) === S.merchant(p.desc)); if (rep) { rep.hidden = !every || known || p.type === 'transfer'; rep.lastElementChild.textContent = every ? `Repeats ${S.everySaid(every)}` : ''; } f.elements.amount.value = p.amount == null ? '' : p.amount % 1 ? p.amount.toFixed(2) : p.amount; if (!dated) f.elements.date.value = p.date; f.elements.desc.value = p.desc; f.elements.type.value = p.type; sync(p.category); f.elements.category.value = p.category; });
    },
    onSubmit: (v, f) => {
      const amount = Math.round(+v.amount * 100) / 100; if (!(amount > 0)) return ['Enter an amount above zero.', 'amount']; if (!v.date) f.unfold?.(); if (!v.date) return ['Pick a date.', 'date']; if (v.type === 'transfer' && v.account === v.to) return ['Pick two different accounts to move money between.', 'to'];
      const key = [v.type, amount, v.date, S.merchant(v.desc)].join(), same = isNew && !t.billId && v.desc.trim() && twice !== key && S.db.tx.find(x => x.type === v.type && x.amount === amount && x.date === v.date && S.merchant(x.desc) === S.merchant(v.desc));
      const back = S.addMonths(S.today(), -11), far = isNew && v.date < back && twice !== v.date + key; if (far) { twice = v.date + key; f.unfold?.(); return [`That is ${date(v.date, 'mdy')}. Press Add again if the year is right.`, 'date']; }
      if (same && twice !== v.date + key) { twice = key; return [`You already have ${same.desc}, ${cash(amount)} on ${date(v.date, 'md')}. Press Add again if this is another one.`, 'desc']; }
      const n = { id: isNew ? S.uid() : t.id, date: v.date, desc: v.desc.trim() || (v.type === 'transfer' ? 'Transfer' : v.category), amount, type: v.type, category: v.type === 'transfer' ? '' : v.category, account: v.account, notes: v.notes.trim(), ...(v.type === 'transfer' ? { to: v.to } : {}), ...(v.type === 'income' && v.category === 'Refunds' && v.of ? { of: v.of } : {}), ...(t.due ? { due: t.due } : {}), ...(!isNew && t.read ? { read: t.read } : {}), ...(t.holding && v.type === 'income' ? { holding: t.holding, ...(t.place != null ? { place: t.place } : {}) } : {}) };
      const i = isNew ? -1 : S.db.tx.findIndex(x => x.id === t.id);
      if (!isNew && (i < 0 || S.removedElsewhere(d => d.tx.some(x => x.id === t.id)))) return void toast('That one was deleted in another tab.');
      if (n.type !== 'transfer') { S.learn(n); if (said !== n.account) S.db.settings.lastAccount = n.account; } // an account named once in passing isn't the new usual one
      const bills = isNew && structuredClone(S.db.bills), had = S.db.tx[i]; if (isNew) S.db.tx.push(n); else S.db.tx[i] = n;
      if (t.billId) { const b = S.db.bills.find(x => x.id === t.billId); if (b) S.settle(b); }
      const repeats = v.repeats && $('dialog[open] .rep')?.hidden === false && n.type !== 'transfer'; if (repeats) S.db.bills.push({ id: S.uid(), type: n.type, desc: n.desc, amount: n.amount, every, next: S.upcoming(S.nextDate(n.date, every), every), category: n.category, account: n.account });
      if (isNew) S.recurring(); const settled = isNew && !t.billId && S.db.bills.find(b => b.paid?.some(x => x.id === n.id)), again_ = isNew && every && !repeats && !settled && n.type !== 'transfer' && !S.db.bills.some(b => S.merchant(b.desc) === S.merchant(n.desc));
      const may = isNew && !t.billId && !settled && !repeats && S.db.bills.find(b => S.couldBe(b, n)), take = may && [`That was my ${may.type === 'income' ? date(may.next) + ' pay' : may.desc}`, () => { const was = structuredClone(S.db.bills); S.paidWith(may.id, n.id); commit(`${may.desc} marked ${may.type === 'income' ? 'received' : 'paid'}. Next is ${date(S.db.bills.find(b => b.id === may.id).next)}`, () => { S.db.bills = was; commit(); }); }];
      const went = isNew ? landed([n]) : { where: '' }, lim = n.type === 'expense' && S.monthOf(n.date) === S.monthOf(S.today()) && S.budgets(S.monthOf(S.today())).find(b => b.cat === n.category && b.limit), rest = lim && lim.limit - lim.spent, tell = !lim ? '' : rest >= 0 ? `. ${round(rest)} left for ${n.category}` : `. ${n.category} is ${round(-rest)} over its limit`;
      commit((isNew ? `Added ${n.desc}, ${cash(n.amount)}${went.where}${repeats ? `. It’s in Plan ${S.everySaid(every)} from now on` : settled ? `. That settles your ${settled.desc} ${settled.type === 'income' ? 'payday' : 'bill'}` : ''}${tell}` : 'Changes saved') + (n.date > S.today() ? `. It counts from ${date(n.date, 'mdy')}.` : ''), isNew ? () => { S.db.tx = S.db.tx.filter(x => x.id !== n.id); S.db.bills = bills; commit(); } : () => { const k = S.db.tx.findIndex(x => x.id === n.id); if (k >= 0) S.db.tx[k] = had; commit(); }, isNew && 7000, take ? take : again_ ? [n.type === 'income' ? 'Repeat it as pay' : 'Repeat it as a bill', () => billDialog(null, { type: n.type, desc: n.desc, amount: n.amount, every, category: n.category, account: n.account, next: S.upcoming(S.nextDate(n.date, every), every) })] : went.show);
    }
  });
}
/* a change that was not stored is not announced as done. Undo is still offered; the bar says it isn't saved */
function commit(msg, undo, stay, more) { const kept = S.save(); hold(); render(); if (msg && kept) toast(msg, undo, stay, more); else if (msg && undo) toast('Changed on this screen only', undo, stay); }
function download(text, kind) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' })); a.download = `${APP.toLowerCase().replace(/\W+/g, '-')}-${kind}-${S.today()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); }
const backup = () => { S.db.settings.backupAt = S.today(); S.save(); download(JSON.stringify(S.db, null, 1), 'backup'); };
/* your own numbers live only in this browser, so Home asks for a copy once there is something to lose, and again after a month */
const daysSince = d => d ? Math.round((new Date(S.today()) - new Date(d)) / 864e5) : Infinity;
function safety() {
  const { backupAt: at, backupAsk: asked } = S.db.settings;
  if (inApp && !S.db.sample && !untouched() && daysSince(asked) >= 30) return html`<div class="wrap"><section class="panel nudge-start"><p><b>You’re in ${inApp === 'another app' ? 'another app’s' : inApp + '’s'} browser.</b> Numbers you add here stay in here. To keep them, start again in your own browser.</p><button type="button" class="solid" data-act="copylink">Copy the link</button><button type="button" class="icon" data-act="backuplater" aria-label="Not now">${icon('close')}</button></section></div>`;
  const typed = S.db.tx.length + S.db.holdings.length * 3 + (S.db.bills.length + S.db.goals.length) * 2; // a holding takes longer to type again than a purchase
  if (S.db.sample || typed < (safariTab ? 5 : 15) || daysSince(at) < 30 || daysSince(asked) < 30) return '';
  return html`<div class="wrap"><section class="panel nudge-start"><p><b>${at ? `Your last backup was ${date(at, at.slice(0, 4) === S.today().slice(0, 4) ? 'md' : 'mdy')}.` : 'Keep a copy.'}</b> ${safariTab ? 'Safari can clear your numbers if you don’t open My Budget for about a week.' : 'Your numbers are stored only in this browser.'}</p><button type="button" class="solid" data-act="backup">Download a backup</button><button type="button" class="icon" data-act="backuplater" aria-label="Not now">${icon('close')}</button></section></div>`;
}
/* asks the browser not to clear the numbers to free up space. Firefox would interrupt with a question, so it is left out there */
let held = false; function hold() { if (held || S.db.sample || /Firefox/.test(navigator.userAgent)) return; held = true; navigator.storage?.persist?.().catch(() => {}); }
/* stays on screen until a save goes through. It looks like a message at the bottom, and other messages stack above it */
function warn() {
  const why = S.state.unreadable; let bar = $('#unsaved');
  const lost = !why && !S.state.failed ? S.state.setAside : 0, kind = why || (S.state.failed ? 'failed' : lost ? 'aside' : '');
  if (!kind) { bar?.remove(); document.body.style.paddingBottom = ''; return; }
  if (bar?.dataset.why === kind) return;
  bar?.remove(); bar = document.createElement('div'); bar.id = 'unsaved'; bar.className = 'toast'; bar.setAttribute('role', 'alert'); bar.dataset.why = kind;
  bar.style.cssText = 'flex-wrap:wrap;justify-content:center;gap:6px 18px;text-align:center';
  bar.append(lost ? `${lost === 1 ? '1 saved row was damaged' : `${lost} saved rows were damaged`} and left out or reset. The original is kept.`
    : !why ? 'This isn’t being saved. Download a backup before you close this tab.'
    : why === 'blocked' ? 'Your saved numbers can’t be read, so nothing is being written over them. Download what you type here before you close this tab.'
    : 'Your saved numbers can’t be read, so nothing is being written over them.');
  const button = (label, run) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.onclick = run; bar.append(b); };
  const copy = () => download(S.damagedText(), 'unreadable'), done = () => { S.asideSeen(); warn(); };
  if (lost) { button('Download the original', () => { copy(); done(); }); button('Dismiss', done); }
  else {
    if (why === 'damaged' && S.damagedText() != null) button('Download the saved copy', copy);
    if (why !== 'damaged' || S.db.tx.length) button(why === 'damaged' ? 'Download what you typed' : 'Download a backup', backup);
  }
  document.body.append(bar); document.body.style.paddingBottom = bar.offsetHeight + 40 + 'px';
}
/* work that redraws the page waits until no window is open and nothing is being typed */
const busy = () => !!$('dialog[open]') || main.contains(document.activeElement) && /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName);
const idle = new Map();
function whenIdle(name, job) { clearTimeout(idle.get(name)); if (busy()) idle.set(name, setTimeout(() => whenIdle(name, job), 1000)); else job(); }
/* another tab saved: take it in and show it */
const catchUp = () => whenIdle('tabs', () => { if (S.sync()) { theme(); banner(); redraw(); } });
/* the month the screen behind a dialog is showing: nothing added to another one would appear there. '' is every month */
const inView = () => /^#\/activity\/?$/.test(location.hash) ? ui.when ?? '' : (/^#\/(overview)?$/.test(location.hash) || !location.hash) && (ui.year || ui.month) || S.monthOf(S.today());
const monthSaid = m => date(m, m.slice(0, 4) === S.today().slice(0, 4) ? 'm' : 'my');
/* what just went in somewhere else: say where, and offer to go there */
function landed(list) {
  const shown = inView(), ms = [...new Set(list.map(t => S.monthOf(t.date)))].sort();
  if (!shown || ms.every(m => m.startsWith(shown))) return { where: '' };
  const one = ms.length === 1 ? ms[0] : '', y = ms[0].slice(0, 4), first = list[0].id;
  return { where: one ? ` in ${monthSaid(one)}` : `, ${monthSaid(ms[0])} to ${monthSaid(ms[ms.length - 1])}`, show: ['Show', () => {
    location.hash = '#/activity?when=' + (one || (ms[ms.length - 1].startsWith(y) ? y : ''));
    if (list.length === 1) setTimeout(() => { const row = $(`.t-row[data-id="${CSS.escape(first)}"]`); row?.scrollIntoView({ block: 'center' }); row?.focus({ preventScroll: true }); }, 60);
  }] };
}
/* take something out of a list, with a way to put it back */
function drop(list, item, msg, back) { const i = list().indexOf(item); if (i < 0) return; list().splice(i, 1); commit(msg, () => { list().splice(i, 0, item); back?.(); commit(); }); }
function remove(id) { const rows = [...main.querySelectorAll('.t-row[data-id]')], at = rows.findIndex(e => e.dataset.id === id), beside = (rows[at + 1] || rows[at - 1])?.dataset.id; if (at >= 0) setTimeout(() => { if (!document.activeElement || document.activeElement === document.body) (beside && $(`.t-row[data-id="${CSS.escape(beside)}"]`))?.focus({ preventScroll: true }); }, 60); const i = S.db.tx.findIndex(t => t.id === id), t = S.db.tx[i]; if (i < 0) return; S.db.tx.splice(i, 1); vanish(main, id, () => commit(`Deleted ${t.desc}`, () => { S.db.tx.splice(i, 0, t); restore(main, id, () => commit()); })); }
function accountDialog(id) {
  const a = S.db.accounts.find(x => x.id === id), b = a ? S.balance(a) : 0, used = a && (S.db.tx.some(t => t.account === id || t.to === id) || S.db.holdings.some(h => h.trades.some(t => t.money === id)));
  // a debt is shown as what you owe, so an overpaid one reads as a minus number and saving it unchanged changes nothing
  const shown = a ? ((a.kind === 'debt' ? -b : b).toFixed(2)).replace(/^-(0\.00)$/, '$1') : '';
  dialog({
    title: a ? a.name : 'Add an account', action: a ? 'Save changes' : 'Add account', danger: a && !used && S.db.accounts.length > 1 ? { label: 'Delete', run: () => { const g = S.db.goals.filter(x => x.account === a.id), had = Math.max(0, S.balance(a)); g.forEach(x => { x.saved = had; x.account = ''; });
      const rest = S.db.accounts.filter(x => x !== a), next = rest.find(x => x.kind === a.kind) || rest.find(x => x.kind === 'cash') || rest[0], bl = S.db.bills.filter(b => b.account === a.id); bl.forEach(b => { b.account = next.id; });
      drop(() => S.db.accounts, a, bl.length ? `Account deleted. ${bl.length === 1 ? `${bl[0].desc} now uses` : 'Its bills now use'} ${next.name}` : 'Account deleted', () => { g.forEach(x => { const y = S.db.goals.find(o => o.id === x.id); if (y) y.account = a.id; }); bl.forEach(x => { const y = S.db.bills.find(o => o.id === x.id); if (y) y.account = a.id; }); }); } } : null,
    body: html`${field('Name', html`<input name="name" value="${a?.name || ''}" placeholder="Savings" maxlength="40">`)}${field('Kind', html`<select name="kind">${options([['cash', 'Cash: chequing or savings'], ['debt', 'Debt: card, loan or mortgage'], ['asset', 'Property or other']], a?.kind)}</select>`)}${field('Balance today ($)', html`<input name="bal" type="number" step="0.01" inputmode="decimal" value="${shown}">`, a ? (a.kind === 'debt' && b > 0 ? 'A minus number means you’ve paid more than you owed. Change it only if your bank differs.' : 'If this differs from your bank, enter the real number. The correction is recorded for you.') : 'For a debt, enter what you owe.')}`,
    onSubmit: v => {
      let undo, fix; if (!v.name.trim()) return ['Give the account a name.', 'name'];
      if (a && (!S.db.accounts.includes(a) || S.removedElsewhere(d => d.accounts.some(x => x.id === id)))) return void toast('That one was deleted in another tab.');
      const typed = +v.bal || 0, turned = a && a.kind !== v.kind && (a.kind === 'debt' || v.kind === 'debt'), same = a && (!v.bal.trim() || v.bal === shown && !turned);
      const n = same ? turned ? -b : b : v.kind !== 'debt' ? typed : a?.kind === 'debt' && b > 0 ? -typed : -Math.abs(typed);
      if (a) { const diff = Math.round((n - b) * 100) / 100, was = { name: a.name, kind: a.kind }; if (diff) { const t = S.uid(); undo = () => { Object.assign(a, was); S.db.tx = S.db.tx.filter(x => x.id !== t); commit(); }; fix = t; } else if (was.name !== v.name.trim() || was.kind !== v.kind) undo = () => { Object.assign(a, was); commit(); }; a.name = v.name.trim(); a.kind = v.kind; if (diff) S.db.tx.push({ id: fix, date: S.today(), desc: 'Balance update', amount: diff, type: 'adjust', category: '', account: a.id, notes: '' }); }
      else S.db.accounts.push({ id: S.uid(), name: v.name.trim(), kind: v.kind, opening: n, ...(v.bal.trim() ? { on: S.today() } : {}) });
      commit(a ? 'Changes saved' : 'Account added', undo);
    }
  });
}
function goalDialog(id) {
  const g = S.db.goals.find(x => x.id === id);
  dialog({
    title: g ? g.name : 'Add a goal', action: g ? 'Save changes' : 'Add goal', danger: g ? { label: 'Delete', run: () => drop(() => S.db.goals, g, 'Goal deleted') } : null,
    body: html`${field('What for', html`<input name="name" value="${g?.name || ''}" maxlength="40">`)}<div class="two">${field('Cost ($)', html`<input name="target" type="number" inputmode="decimal" min="0" step="1" value="${g?.target || ''}">`)}${field('By (optional)', html`<input name="date" type="date" value="${g?.date || ''}">`)}</div>${field('Money set aside', html`<select name="account"><option value="">I’ll enter the amount</option>${options(S.db.accounts.filter(a => a.kind === 'cash').map(a => [a.id, 'Follow ' + a.name]), g?.account)}</select>`)}<div data-for="saved">${field('Saved so far ($)', html`<input name="saved" type="number" inputmode="decimal" min="0" step="0.01" value="${g?.saved || ''}">`)}</div>`,
    ready: f => { const s = () => { $('[data-for=saved]', f).hidden = !!f.elements.account.value; }; f.elements.account.onchange = s; s(); },
    onSubmit: v => { if (!v.name.trim()) return ['Name what you’re saving for.', 'name']; if (!(+v.target > 0)) return ['Enter what it costs.', 'target'];
      if (!v.account && +v.saved < 0) return ['Saved so far can’t be below zero.', 'saved'];
      // a date that passed since the goal was made can stay, so the rest of it can still be changed
      if (v.date && v.date < S.today() && v.date !== g?.date) return ['That date has passed. Pick a later one, or leave it empty.', 'date']; const n = { id: g?.id || S.uid(), name: v.name.trim(), target: +v.target, date: v.date, account: v.account, saved: Math.max(0, +v.saved || 0) }; if (g && (!S.db.goals.includes(g) || S.removedElsewhere(d => d.goals.some(x => x.id === id)))) return void toast('That one was deleted in another tab.'); if (g) Object.assign(g, n); else S.db.goals.push(n); commit(g ? 'Changes saved' : 'Goal added'); }
  });
}
/* start: what is already known about a new one, from an entry that was typed with "a month" */
function billDialog(id, start) {
  const b = S.db.bills.find(x => x.id === id), t = b || start || {};
  dialog({
    title: b ? b.desc : 'Add a bill', action: b ? 'Save changes' : 'Add bill', danger: b ? { label: 'Delete', run: () => drop(() => S.db.bills, b, 'Bill deleted') } : null,
    body: html`${b ? '' : html`<fieldset class="seg"><legend class="sr">Kind</legend>${[['expense', 'A bill'], ['income', 'Your pay']].map(([v, l]) => html`<label><input type="radio" name="type" value="${v}" ${v === (t.type || 'expense') ? raw('checked') : ''}><span>${l}</span></label>`)}</fieldset>`}${field('Name', html`<input name="desc" value="${t.desc || ''}" maxlength="60" autocomplete="off">`)}<div class="two">${field('Amount ($)', html`<input name="amount" type="number" inputmode="decimal" min="0" step="0.01" value="${+t.amount ? (+t.amount).toFixed(2) : ''}">`)}${field('How often', html`<select name="every">${options(S.HOW_OFTEN, S.twoDays(t.every) ? 'twice' : t.every || 'monthly')}</select>`)}</div><div class="two"><div data-for="pair">${field('On the', html`<select name="pair">${options(S.dayPairs(t.every, t.next && S.pairFor(t.next)), S.twoDays(t.every) ? t.every : S.pairFor(t.next || S.today()))}</select>`)}</div>${field(b?.type === 'income' ? 'Next payday' : 'Next due', html`<input name="next" type="date" value="${t.next || ''}">`)}${field('Category', html`<select name="category">${options(b?.type === 'income' ? S.INCOME_CATS : S.SPEND_CATS, t.category || 'Other')}</select>`)}</div>${field(b?.type === 'income' ? 'Paid into' : 'Paid from', html`<select name="account">${options(S.db.accounts.map(a => [a.id, a.name]), t.account)}</select>`)}`,
    ready: f => {
      const pairs = () => { const two = f.elements.every.value === 'twice'; $('[data-for=pair]', f).hidden = !two; f.elements.next.closest('label').hidden = two; }; pairs(); f.elements.every.addEventListener('change', pairs); f.pairs = pairs;
      if (b) return; let picked = !!t.category; const e = f.elements, kind = () => e.type.value, name = (k, s) => { e[k].closest('label').querySelector('span').textContent = s; };
      const guess = () => { if (!picked) e.category.value = kind() === 'income' && !e.desc.value.trim() ? 'Salary' : S.guessCategory(e.desc.value, kind()); };
      const turn = () => { const pay = kind() === 'income'; e.category.innerHTML = html`${options(pay ? S.INCOME_CATS : S.SPEND_CATS)}`; picked = false; guess(); if (pay && !e.desc.value.trim()) e.desc.value = 'Pay'; else if (!pay && e.desc.value === 'Pay') e.desc.value = ''; if (pay) { guess(); if (e.category.value === 'Other income' && e.desc.value === 'Pay') e.category.value = 'Salary'; e.every.value = 'biweekly'; pairs(); } name('next', pay ? 'Next payday' : 'Next due'); name('account', pay ? 'Paid into' : 'Paid from'); $('#dlg-title', f).textContent = pay ? 'Add your pay' : 'Add a bill'; $('footer .solid', f).textContent = pay ? 'Add pay' : 'Add bill'; };
      e.type.forEach(x => x.addEventListener('change', turn)); e.desc.addEventListener('input', guess); e.category.addEventListener('change', () => { picked = true; }); if (t.type === 'income') { const had = { ...t }; turn(); e.desc.value = had.desc; e.category.value = had.category; e.every.value = S.twoDays(had.every) ? 'twice' : had.every; pairs(); }
    },
    onSubmit: v => {
      if (v.every === 'twice') { v.every = v.pair; v.next = t.every === v.pair && t.next ? t.next : S.firstOf(v.pair); }
      const amount = Math.round(+v.amount * 100) / 100; if (!v.desc.trim()) return ['Give it a name.', 'desc']; if (!(amount > 0)) return ['Enter an amount above zero.', 'amount']; if (!v.next) return ['Pick the next date.', 'next'];
      const n = { id: b?.id || S.uid(), type: b?.type || v.type || 'expense', desc: v.desc.trim(), amount, every: v.every, next: v.next, category: v.category, account: v.account }; if (b && (!S.db.bills.includes(b) || S.removedElsewhere(d => d.bills.some(x => x.id === id)))) return void toast('That one was deleted in another tab.');
      if (b) Object.assign(b, n); else S.db.bills.push(n); commit(b ? 'Changes saved' : n.type === 'income' ? 'Pay added' : 'Bill added', b ? undefined : () => { S.db.bills = S.db.bills.filter(x => x.id !== n.id); commit(); });
    }
  });
}
/* ticker search shared by "add a holding" and "watch" */
function symbolSearch(f, onPick, custom) {
  const input = f.elements.find, box = $('.found', f); let timer, n = 0;
  input.addEventListener('input', () => { clearTimeout(timer); const q = input.value.trim(), me = ++n; if (q.length < 1) { box.replaceChildren(); return; }
    timer = setTimeout(async () => { let r = null; try { r = (await api('search', { q, ...(S.region() === 'us' ? {} : { near: 'ca' }) })).results; } catch { /* message below */ } if (me !== n) return; if (custom) r = r?.filter(x => !/^(INDEX|CURRENCY)$/.test(x.type)); // those cannot be owned
      const own = custom && q.length > 2 ? { symbol: q.toUpperCase(), name: q, custom: true } : null;
      box.innerHTML = html`${r?.length ? r.map(x => html`<button type="button" data-s="${x.symbol}"><b>${x.symbol}</b><span>${x.name}</span><small>${x.exchange || ''}</small></button>`) : html`<p class="empty">${r ? 'No match. Try the company name.' : 'Search is unavailable right now.'}</p>`}${own ? html`<button type="button" class="own"><b>Not listed</b><span>Add “${q}” and set its price yourself</span></button>` : ''}`;
      tell(r?.length ? `${r.length} ${r.length === 1 ? 'result' : 'results'}` : r ? 'No match. Try the company name.' : 'Search is unavailable right now.');
      box.querySelectorAll('button').forEach((b, i) => { b.onclick = e => { const x = r?.[i] || own; onPick(x); input.value = x.custom ? x.name : `${x.symbol}, ${x.name}`; box.replaceChildren(); if (!e.detail) (f.elements.shares || $('footer .solid', f))?.focus(); }; }); }, 250); });
}
const finder = html`<label class="field"><span>Name or symbol</span><input name="find" autocomplete="off" placeholder="Shopify, XEQT, bitcoin" autofocus></label><div class="found"></div><input type="hidden" name="symbol">`;
/* which portfolio something is in: the ones already here, then the kinds of account where the person lives, then one of their own naming */
const NEW = '+new', placeIn = v => v.place === NEW ? (v.newplace || '').trim().slice(0, 30) : v.place || '';
function placeField(now) {
  const own = S.folios().map(f => f.name).filter(Boolean), first = usual(S.region()).map(k => KINDS[k].name), rest = kindsIn(S.region()).map(k => KINDS[k].name), pick = l => options(l.filter(n => !own.includes(n)), now); if (now && !own.includes(now)) own.unshift(now);
  return html`<div class="x-place">${field('Held in', html`<select name="place"><option value="">No account</option>${own.length ? html`<optgroup label="Yours">${options(own, now)}</optgroup>` : ''}<optgroup label="Kinds of account">${pick(first)}${pick(rest.filter(n => !first.includes(n)))}</optgroup><option value="${NEW}">Another name…</option></select>`)}<label class="field" hidden><span>Its name</span><input name="newplace" maxlength="30" autocomplete="off" placeholder="Kids’ savings"></label></div>`;
}
const placeReady = f => { const s = f.elements.place, own = f.elements.newplace.closest('label'); s?.addEventListener('change', () => { own.hidden = s.value !== NEW; if (!own.hidden) f.elements.newplace.focus(); }); };
/* a portfolio set up, renamed or taken away. Its holdings go along with it */
function folioDialog(name) {
  const f0 = name == null ? null : S.folios().find(f => f.name === name), back = () => { const h = structuredClone(S.db.holdings), l = structuredClone(S.db.folios), at = ui.place; return () => { S.db.holdings = h; S.db.folios = l; ui.place = at; commit(); }; };
  const kinds = kindsIn(S.region()), extra = f0?.kind && !kinds.includes(f0.kind) ? [f0.kind] : [], loose = f0 ? [] : S.db.holdings.filter(h => h.trades.some(t => !t.place));
  dialog({
    title: f0 ? f0.name || 'No account' : 'Add a portfolio', action: f0 ? 'Save' : 'Add portfolio',
    danger: f0?.empty ? { label: 'Remove', run: () => { const undo = back(); S.db.folios = S.db.folios.filter(f => f.name !== name); if (ui.place === name) ui.place = null; commit(`${name} removed`, undo); } } : null,
    body: html`${field('Kind of account', html`<select name="kind" ${f0 ? '' : raw('autofocus')}>${options([['', 'Choose one'], ...[...extra, ...kinds].map(k => [k, KINDS[k].name])], f0?.kind || '')}</select>`)}${field('Name', html`<input name="name" maxlength="30" autocomplete="off" value="${f0?.name || ''}" placeholder="${S.region() === 'us' ? 'Roth IRA' : 'TFSA'}">`)}${loose.length ? html`<fieldset class="x-move"><legend>Move these into it</legend>${loose.map(h => html`<label class="check"><input type="checkbox" name="mv-${h.id}"><span>${h.cash ? 'Cash' : short(h.symbol)}<small>${h.cash ? '' : h.name}</small></span></label>`)}</fieldset>` : ''}`,
    ready: f => { const k = f.elements.kind, n = f.elements.name; let auto = !n.value; const say = () => { if (auto) n.value = KINDS[k.value]?.name || ''; }; n.addEventListener('input', () => { auto = !n.value; }); k.addEventListener('change', say); say(); },
    onSubmit: v => {
      const to = v.name.trim(); if (!to) return ['Give it a name.', 'name'];
      const same = S.folios().find(f => f.name && f.name.toLowerCase() === to.toLowerCase()), undo = back();
      if (!f0) { if (same) return ['You already have one with that name.', 'name']; S.db.folios.push({ id: S.uid(), name: to, kind: v.kind }); const go = loose.filter(h => v['mv-' + h.id]); go.forEach(h => h.trades.forEach(t => { if (!t.place) t.place = to; })); ui.place = to; return commit(`${to} added${go.length ? `, with ${go.length === 1 ? 'one holding' : go.length + ' holdings'}` : ''}`, undo); }
      if (same && same.name !== name && name) return ['You already have one with that name.', 'name'];
      const into = same && same.name !== name ? same.name : to; S.renameFolio(name, into, v.kind); if (ui.place === name) ui.place = into; commit('Portfolio saved', undo);
    }
  });
}
const ownKind = now => html`<fieldset class="seg"><legend class="sr">What you hold</legend>${[['stock', 'Stock, fund or coin'], ['cash', 'Cash']].map(([v, l]) => html`<label><input type="radio" name="what" value="${v}" ${v === now ? raw('checked') : ''}><span>${l}</span></label>`)}</fieldset>`;
/* why a sale can't be taken back once its cash is gone */
const cashGone = (h, t, verb) => {
  const place = (t?.place || '').toLowerCase(), later = S.db.holdings.some(x => !x.cash && x.trades.some(o => o.type === 'buy' && o.money === S.INSIDE && (t ? (o.place || '').toLowerCase() === place && o.date >= t.date : x !== h))), out = S.db.holdings.filter(x => x.cash && (!t || (x.account || '').toLowerCase() === place)).flatMap(x => x.trades).findLast(o => o.type === 'sell' && !o.by);
  return later || !out ? `Money from this sale has been spent since. ${verb} that purchase first, or add cash dated before it.` : out.moved != null ? `This money was moved to ${out.moved || 'another account'}. Move it back first.` : 'This money has been taken out since. Put it back first.';
};
/* cash waiting in an investment account. It counts in the value and never as a gain. A new amount is kept as money put in or taken out today */
function cashDialog(id) {
  const h = S.db.holdings.find(x => x.id === id && x.cash), had = h ? S.position(h).shares : 0;
  dialog({
    title: h ? 'Cash' : 'Add a holding', action: h ? 'Save' : 'Add cash',
    danger: h ? { label: 'Remove', run: () => { const i = S.db.holdings.indexOf(h); if (i < 0) return; const linked = S.db.holdings.flatMap(x => x.trades).filter(t => h.trades.some(c => c.by === t.id)); const divs = S.db.holdings.flatMap(x => x.divs || []).filter(x => x.cash && h.trades.some(c => c.by === x.id)); S.db.holdings.splice(i, 1); linked.forEach(t => { delete t.money; }); divs.forEach(x => { delete x.cash; }); commit('Cash removed', () => { linked.forEach(t => { t.money = S.INSIDE; }); divs.forEach(x => { x.cash = true; }); S.db.holdings.splice(i, 0, h); commit(); }); } } : null,
    body: html`${h ? '' : ownKind('cash')}<div class="two">${field('Amount', html`<input name="amount" type="number" step="0.01" min="0" inputmode="decimal" value="${h ? Math.round(had * 100) / 100 : ''}" autofocus>`)}${h ? field('Currency', html`<input value="${h.currency}" disabled>`) : field('Currency', html`<select name="cur">${options(moneys(S.home()), S.home())}</select>`)}</div>
      ${h ? field('Date', html`<input name="date" type="date" value="${S.today()}" max="${S.today()}">`, 'The day the amount changed.') : ''}${placeField(h ? h.account : ui.place || '')}${h ? html`<button type="button" class="link" id="c-move">Move some to another account</button>` : html`<p class="hint">For money inside an investment account. Bank balances go on Home.</p>`}`,
    ready: f => { placeReady(f); if (h) $('#c-move', f).onclick = () => moveDialog(h); f.elements.what?.forEach(x => x.addEventListener('change', () => { if (x.value === 'stock' && x.checked) tradeDialog(); })); },
    onSubmit: v => {
      const amount = Math.round(+v.amount * 100) / 100, account = placeIn(v); if (v.place === NEW && !account) return ['Give the account a name.', 'newplace']; if (!(amount > 0)) return [h ? 'Enter an amount above zero, or choose Remove.' : 'Enter an amount above zero.', 'amount'];
      if (h && (!S.db.holdings.includes(h) || S.removedElsewhere(d => d.holdings.some(x => x.id === h.id)))) return void toast('That one was deleted in another tab.');
      // moved to another account: this one is emptied and that one gets it, so money that came from sales moves too
      if (h && account !== h.account && (h.trades.some(t => t.by) || S.db.holdings.some(x => x !== h && x.cash && x.currency === h.currency && x.account.toLowerCase() === account.toLowerCase()))) {
        const now = S.today(), fxs = h.currency === S.home() || !S.fx(h.currency) ? {} : { fx: S.fx(h.currency), fxOn: now, fxFor: h.currency, ...S.toHome() }, line = (type, shares) => ({ id: S.uid(), type, shares, price: 1, fee: 0, date: now, ...fxs }), out = line('sell', Math.round(had * 100) / 100), inn = line('buy', amount);
        let to = S.db.holdings.find(x => x !== h && x.cash && x.currency === h.currency && x.account.toLowerCase() === account.toLowerCase()); if (!to) S.db.holdings.push(to = { id: S.uid(), symbol: 'Cash ' + S.uid(), name: 'Cash', sector: 'Cash', type: 'Cash', currency: h.currency, account, manual: 1, custom: true, cash: true, trades: [] });
        out.moved = account; h.trades.push(out); to.trades.push(inn); return commit(`Moved to ${account || 'no account'}`, () => { S.db.holdings.forEach(x => { x.trades = x.trades.filter(t => t.id !== out.id && t.id !== inn.id); }); commit(); });
      }
      const on = h && v.date || S.today(); if (on > S.today()) return ['Choose today or an earlier day.', 'date'];
      const cur = h ? h.currency : v.cur, own = h || S.db.holdings.find(x => x.cash && x.currency === cur && x.account.toLowerCase() === account.toLowerCase()), rate = cur === S.home() ? null : S.fx(cur), diff = h ? amount - had : amount;
      // the first amount was there already: it is what the account starts with, not money made today
      const move = !own ? { id: S.uid(), type: 'buy', shares: amount, price: 1, fee: 0, date: '2000-01-01', opening: true } : { id: S.uid(), type: diff < 0 ? 'sell' : 'buy', shares: Math.abs(diff), price: 1, fee: 0, date: on, ...(rate && on === S.today() ? { fx: rate, fxOn: on, fxFor: cur, ...S.toHome() } : {}) }, was = own?.account, fresh = own ? null : { id: S.uid(), symbol: 'Cash ' + S.uid(), name: 'Cash', sector: 'Cash', type: 'Cash', currency: cur, account, manual: 1, custom: true, cash: true, trades: [move] };
      if (own && diff < -.004 && S.cashShort(l => { l.find(x => x.id === own.id).trades.push({ ...move }); })) return [`This account didn’t have that much cash to spare on ${date(on)}. Choose a later day.`, 'date'];
      if (own) { if (Math.abs(diff) > .004) own.trades.push(move); if (h) own.account = account; } else S.db.holdings.push(fresh);
      const key = (own || fresh).id;
      commit(h ? 'Cash updated' : own ? `Added to your ${own.account || cur} cash` : 'Cash added', () => { const x = S.db.holdings.find(o => o.id === key); if (x) { x.trades = x.trades.filter(t => t.id !== move.id); if (own) x.account = was; if (!x.trades.length) S.db.holdings = S.db.holdings.filter(o => o !== x); } commit(); });
      if (cur !== S.home() && (!rate || on !== S.today())) { refresh(); fillRates(); }
    }
  });
}
/* a dividend that stayed in its account: what came, and when */
function divDialog(symbol, id) {
  const h = S.db.holdings.find(x => x.symbol === symbol), x = h?.divs?.find(o => o.id === id); if (!x) return;
  const spent = change => x.cash && S.cashShort(l => change(l.find(o => o.symbol === symbol))), used = 'Some of this money has been spent or moved since. Change that first.';
  dialog({
    title: 'Dividend', action: 'Save changes',
    danger: { label: 'Delete', run: () => { if (spent(o => { o.divs = o.divs.filter(y => y.id !== id); })) return void toast(used, null, 6000); drop(() => h.divs, x, 'Dividend deleted'); } },
    body: html`<p class="sub">${symbol}, ${h.name}</p><div class="two">${field('Amount received', html`<input name="amount" type="number" step="0.01" min="0" inputmode="decimal" value="${x.amount}">`, `In ${MONEY[x.cur] || x.cur}.`)}${field('Date', html`<input name="date" type="date" value="${x.date}" max="${S.today()}">`)}</div>`,
    onSubmit: v => {
      const amount = Math.round(+v.amount * 100) / 100, on = v.date || x.date; if (!(amount > 0)) return ['Enter the amount you received.', 'amount']; if (on > S.today()) return ['Pick today or an earlier date.', 'date'];
      if (spent(o => Object.assign(o.divs.find(y => y.id === id), { amount, date: on }))) return [used, 'amount'];
      const was = { ...x }, rate = S.fx(x.cur); Object.assign(x, { amount, date: on }); if (on !== was.date && x.cur !== S.home() && rate) Object.assign(x, { fx: rate, fxOn: on, fxFor: x.cur, ...S.toHome() });
      commit('Changes saved', () => { const o = S.db.holdings.find(y => y.symbol === symbol)?.divs?.find(y => y.id === id); if (o) Object.assign(o, was); commit(); });
    }
  });
}
/* cash from one account to another, or to and from the bank. It is the same money before and after, so it is never income, spending or a gain */
function moveDialog(h) {
  const places = [...new Set([...S.folios().map(f => f.name), h.account])], banks = moneyAccounts(), side = [...places.map(p => ['p' + p, `${p || 'No account'} cash`]), ...banks.map(([id, n]) => ['b' + id, n])], first = banks[0] ? 'b' + banks[0][0] : side.find(x => x[0] !== 'p' + h.account)?.[0], c = h.currency; let asked = '';
  const bankIn = v => v.from === v.to ? '' : v.from[0] === 'b' && v.to[0] !== 'b' ? v.from.slice(1) : v.to[0] === 'b' && v.from[0] !== 'b' ? v.to.slice(1) : '', already = v => +v.amount > 0 && v.date && bankIn(v) ? S.entryFor({ id: '', type: v.from[0] === 'b' ? 'buy' : 'sell', shares: Math.round(+v.amount * 100) / 100, price: 1, fee: 0, date: v.date, money: bankIn(v) }, c) : null;
  dialog({
    title: 'Move cash', action: 'Move',
    body: html`<div class="two">${field('From', html`<select name="from">${options(side, 'p' + h.account)}</select>`)}${field('To', html`<select name="to">${options(side, first)}</select>`)}</div><div class="two">${field('Amount', html`<input name="amount" type="number" step="0.01" min="0" inputmode="decimal" autofocus>`, `In ${MONEY[c] || c}.`)}${field('Date', html`<input name="date" type="date" value="${S.today()}" max="${S.today()}">`)}</div><p class="sub" id="move-note" role="status" hidden></p><label class="check" id="move-same" hidden><input type="checkbox" name="counted" checked> <span></span></label>`,
    ready: f => {
      const look = () => {
        const v = Object.fromEntries(new FormData(f)), e = already(v), side = bankIn(v), note = $('#move-note', f), same = $('#move-same', f); same.hidden = !e; if (e && e.id !== asked) $('input', same).checked = true; asked = e?.id || '';
        if (e) $('span', same).textContent = `Activity already has ${cash(e.amount)} on ${date(e.date)} in ${S.accountName(side)}, “${e.desc}”. Don’t count it again.`;
        const typed = !e && side && v.date && S.typedSince(side, v.date); note.hidden = !typed; note.textContent = typed ? `The balance of ${S.accountName(side)} was typed after that date, so it already includes this and stays as it is.` : '';
      }; f.addEventListener('input', look); f.addEventListener('change', look); look();
    },
    onSubmit: v => {
      const amount = Math.round(+v.amount * 100) / 100, on = v.date || S.today(), bank = s => s[0] === 'b', name = s => bank(s) ? S.accountName(s.slice(1)) : s.slice(1) || 'no account';
      if (v.from === v.to) return ['Choose two different accounts.', 'to']; if (bank(v.from) && bank(v.to)) return ['Pick an investment account on one side. Between bank accounts, use Add, then Moved.', 'to'];
      if (!(amount > 0)) return ['Enter an amount above zero.', 'amount']; if (on > S.today()) return ['Choose today or an earlier day.', 'date'];
      const rate = S.fx(c); if (c !== S.home() && !rate) { refresh(); return ['The exchange rate hasn’t loaded yet. Try again in a moment.', 'amount']; }
      const twin = v.counted ? already({ ...v, date: on }) : null, find = s => S.db.holdings.find(x => x.cash && x.currency === c && (x.account || '').toLowerCase() === s.slice(1).toLowerCase()), line = (type, more) => ({ id: S.uid(), type, shares: amount, price: 1, fee: 0, date: on, ...(c === S.home() ? {} : { fx: rate, fxOn: on, fxFor: c, ...S.toHome(), ...(on < S.today() ? { fxAbout: true } : {}) }), ...more, ...(more?.money && twin ? { seen: twin.id } : {}) }), ids = [];
      if (!bank(v.from)) {
        const x = find(v.from); if (!x) return [`${name(v.from)} has no ${c} cash to move.`, 'from'];
        const out = line('sell', { moved: name(v.to), ...(bank(v.to) ? { money: v.to.slice(1) } : {}) });
        if (S.cashShort(l => { l.find(o => o.id === x.id).trades.push({ ...out }); })) return [`${name(v.from)} didn’t have that much cash to spare on ${date(on)}.`, 'amount']; x.trades.push(out); ids.push(out.id);
      }
      if (!bank(v.to)) {
        let x = find(v.to); if (!x) S.db.holdings.push(x = { id: S.uid(), symbol: 'Cash ' + S.uid(), name: 'Cash', sector: 'Cash', type: 'Cash', currency: c, account: v.to.slice(1), manual: 1, custom: true, cash: true, trades: [] });
        const inn = line('buy', bank(v.from) ? { money: v.from.slice(1) } : {}); x.trades.push(inn); ids.push(inn.id);
      }
      commit(`${price(amount, c)} moved from ${name(v.from)} to ${name(v.to)}`, () => { S.db.holdings.forEach(x => { if (x.cash) x.trades = x.trades.filter(t => !ids.includes(t.id)); }); commit(); }); if (c !== S.home()) { refresh(); fillRates(); }
    }
  });
}
/* the account a new trade starts in: the one it was last traded in and is still held in */
const placeNow = h => [...h.trades].sort((a, b) => a.date < b.date ? 1 : -1).map(t => t.place || '').find((p, _, l) => S.position({ ...h, trades: h.trades.filter(t => (t.place || '') === p) }).shares > 0 || l.length === 1) ?? h.trades.at(-1)?.place ?? '';
/* a trade can be paid from, or into, an account you hold money in */
const moneyAccounts = kept => S.db.accounts.filter(a => a.kind !== 'debt' || a.id === kept).map(a => [a.id, a.name]); // a link already made stays offered
/* a stock can be opened from several places: the link back names the one it was */
const CAME = { research: 'Research', news: 'News', overview: 'Home' }; let came = '';
addEventListener('hashchange', e => { const a = new URL(e.oldURL).hash.split('/'), b = location.hash.split('/'); if (b[1] === 'portfolio' && b[2] && !(a[1] === 'portfolio' && a[2])) came = CAME[a[1] || 'overview'] ? (a[1] || 'overview') : ''; }, true);
const crumb = () => html`<a class="crumb" href="#/${came || 'portfolio'}">${icon('back')}${CAME[came] || 'Portfolio'}</a>`;
function tradeDialog(symbol, id, start) {
  const h = S.db.holdings.find(x => x.symbol === symbol), t = h?.trades.find(x => x.id === id); let hit = null;
  const into = moneyAccounts(t?.money), from = [[S.INSIDE, 'Cash in the same account'], ...into], has = v => into.some(x => x[0] === v), can = v => from.some(x => x[0] === v), used = has(S.db.settings.moneyAccount) ? S.db.settings.moneyAccount : '';
  // a sale leaves its money in the account unless it was last sent somewhere else
  const usual = k => k === 'sell' ? S.db.settings.saleTo === '' || can(S.db.settings.saleTo) ? S.db.settings.saleTo : S.INSIDE : h ? can(S.db.settings.moneyAccount) ? S.db.settings.moneyAccount : '' : '';
  const paying = t ? t.money || '' : usual(start?.type || 'buy'), dividends = !!h && !t, places = h ? [...new Set(h.trades.map(x => x.place || ''))] : [];
  /* a dividend stays in the account it was earned in, unless the last one was sent to a bank account */
  const own_ = h && (S.currencyOf(h) === 'GBp' ? 'GBP' : S.currencyOf(h)), stays = !h ? [] : own_ === S.home() ? [[S.INSIDE, 'Cash in the same account']] : [[S.INSIDE, `Cash in the same account, in ${own_}`], [S.INSIDE + S.home(), `Cash in the same account, in ${S.home()}`]], divInto = [...stays, ...into], lastTo = S.db.settings.divTo ?? S.db.tx.findLast(x => x.holding && x.type === 'income')?.account;
  const receiving = divInto.some(x => x[0] === lastTo) ? lastTo : S.INSIDE, inAcct = v => String(v || '').startsWith(S.INSIDE), divCur = v => v === S.INSIDE ? own_ : S.home();
  const kinds = [['buy', 'Bought'], ['sell', 'Sold'], ...(dividends ? [['dividend', 'Dividend']] : [])];
  /* the rate of past days, asked as soon as the date is chosen so it is normally there on saving */
  const dayRates = new Map();
  const plain = s => /^[A-Z0-9^][A-Z0-9.^=-]{0,14}$/.test(s), currency = (s, picked) => { const own = h || S.db.holdings.find(x => x.symbol === s); return own ? S.currencyOf(own) : hit?.custom || !plain(s) ? picked || S.home() : S.quote(s)?.currency || ''; };
  /* what a trade keeps as its rate. A rate already kept for the day stays; a past day's, once it has come, is used;
     until then today’s stands in (fxAbout) and is replaced later */
  const rateFor = (day, cur, linked) => {
    if (t && t.date === day && S.keptRate(t) && t.fxFor === cur && !t.fxAbout) return { fx: t.fx, fxOn: day, fxFor: cur, ...S.toHome() };
    if (!cur || cur === S.home()) return {};
    const past = dayRates.get(S.rateSymbol(cur) + day); if (past > 0) return { fx: past * (cur === 'GBp' ? 0.01 : 1), fxOn: day, fxFor: cur, ...S.toHome() };
    if (t && t.date === day && S.keptRate(t) && t.fxFor === cur) return { fx: t.fx, fxOn: day, fxFor: cur, ...S.toHome(), fxAbout: true };
    const rate = S.fx(cur);
    if (rate == null || day !== S.today() && !linked) return {};
    return { fx: rate, fxOn: day, fxFor: cur, ...S.toHome(), ...(day < S.today() ? { fxAbout: true } : {}) };
  };
  /* typed in another currency than it trades in: kept as typed, with that day's rate, and the trade's own price worked out from it */
  const typedAs = (v, day, cur) => {
    const c = v.pcur; if (!c || c === cur) return {}; if (!cur) return { typed: { cur: c, price: +v.price, fee: +v.fee || 0 } }; // where it trades isn’t known yet: worked out once it is
    const same = t?.typed?.cur === c && t.date === day && t.typed.fx && !t.typed.about && S.inHome(t.typed) ? t.typed.fx : 0, past = dayRates.get(S.rateSymbol(c) + day) || 0;
    return { typed: { cur: c, price: +v.price, fee: +v.fee || 0, ...(c === S.home() ? {} : S.toHome()), ...(c === S.home() ? {} : same ? { fx: same } : past > 0 ? { fx: past * (c === 'GBp' ? 0.01 : 1) } : { fx: S.fx(c), ...(day < S.today() ? { about: true } : {}) }), done: true } };
  };
  const draft = (v, day, cur) => { const own = rateFor(day, cur, !!v.money || !!v.pcur && v.pcur !== cur), as = typedAs(v, day, cur); return { ...draft_(v, day), ...own, ...as, ...(as.typed && S.typedPrice(as.typed, cur, own.fx) || {}) }; };
  /* the total can be typed in place of the price, which is then worked out from it */
  let byTotal = false; const figures = v => byTotal && +v.price > 0 && +v.shares > 0 ? { ...v, price: String(+(+v.price / +v.shares).toPrecision(9)) } : v;
  const noDay = t?.opening && t.date === '2000-01-01'; // held already, bought on a day nobody gave: the date stays blank
  const draft_ = (v, day) => ({ id: t?.id || S.uid(), type: v.type || 'buy', shares: +v.shares, price: +v.price, fee: +v.fee || 0, date: day, ...(t?.opening && t.date === day ? { opening: true } : {}), ...(t?.split && t.date === day ? { split: t.split } : {}), ...(t?.nosplit && t.date === day ? { nosplit: t.nosplit } : {}), ...(v.money ? { money: v.money } : {}), place: placeIn(v) });
  /* what Activity already has that looks like this money, as last shown in the form */
  const shown = { trade: '', dividend: '' }; let onChange = () => {};
  const offer = (f, kind, entry, account, says) => {
    const box = f.querySelector(`[data-same=${kind}]`); if (!box) return;
    box.hidden = !entry; const tick = box.querySelector('input');
    if (entry && shown[kind] !== entry.id) tick.checked = !(kind === 'trade' && t && t.money === account && !t.seen); // a trade already counting goes on counting
    shown[kind] = entry?.id || '';
    if (entry) box.querySelector('span').textContent = `Activity already has ${cash(entry.amount)} on ${date(entry.date)} in ${S.accountName(account)}, “${entry.desc}”. ${says}`;
  };
  const fee = field('Fee', html`<input name="fee" type="number" inputmode="decimal" step="0.01" min="0" value="${t?.typed?.fee ?? (t?.fee || '')}" placeholder="0.00">`);
  dialog({
    title: t ? 'Edit trade' : h ? 'Record a trade' : 'Add a holding', action: t ? 'Save changes' : h ? 'Record trade' : 'Add holding',
    danger: t && h.trades.length > 1 ? { label: 'Delete', run: () => { if (S.oversold(h.trades.filter(x => x !== t)) && !S.oversold(h.trades)) return toast('A later sale needs these shares. Delete that sale first.'); if (S.cashShort(l => { const x = l.find(o => o.symbol === h.symbol); x.trades = x.trades.filter(o => o.id !== t.id); })) return toast(cashGone(h, t, 'Delete'), null, 6000); drop(() => h.trades, t, 'Trade deleted'); } } : null,
    body: html`${h ? html`<p class="sub">${symbol}, ${h.name}</p><fieldset class="seg"><legend class="sr">Kind</legend>${kinds.map(([v, l]) => html`<label><input type="radio" name="type" value="${v}" ${v === (t?.type || start?.type || 'buy') ? raw('checked') : ''}><span>${l}</span></label>`)}</fieldset>` : html`${symbol ? '' : ownKind('stock')}${finder}`}
      <div data-for="trade"><div class="two">${field('Shares or units', html`<input name="shares" type="number" step="any" min="0" inputmode="decimal" value="${t?.shares ?? start?.shares ?? ''}">`)}${field(h ? 'Price each' : 'Price you paid each', html`<input name="price" type="number" step="any" min="0" inputmode="decimal" value="${t?.typed?.price ?? t?.price ?? start?.price ?? ''}">`, html`<span id="cur"></span><button type="button" class="link" id="use-now" hidden></button>`)}</div>${t ? '' : html`<button type="button" class="link by-total">Enter the total you paid instead</button>`}
        <div class="${h ? 'two' : ''}">${field('Currency', html`<select name="pcur">${options(moneys(h && S.currencyOf(h), S.home()).map(([c, l]) => [c, c === 'CAD' || c === 'USD' ? c : l]), t?.typed?.cur || h && S.currencyOf(h) || S.home())}</select>`)}${h ? fee : ''}</div></div>
      ${dividends ? html`<div data-for="dividend" hidden>${field('Amount received', html`<input name="amount" type="number" step="0.01" min="0" inputmode="decimal">`, html`<span id="div-cur"></span>`)}</div>` : ''}
      <div class="two">${field(h ? 'Date' : 'Date you bought', html`<input name="date" type="date" value="${noDay ? '' : t?.date || start?.date || (h ? S.today() : '')}" max="${S.today()}">`, h && !noDay ? '' : 'Leave it blank if you don’t remember.')}</div>${dividends && places.length > 1 ? html`<div data-for="dividend" hidden>${field('Held in', html`<select name="at">${options(places.map(p => [p, p || 'No account']), places.includes(ui.place) ? ui.place : placeNow(h))}</select>`)}</div>` : ''}<div data-for="trade">${placeField(t ? t.place || '' : start?.place ?? ui.place ?? (h ? placeNow(h) : S.folios().some(x => x.name === S.db.settings.lastPlace) ? S.db.settings.lastPlace : S.folios().length === 1 ? S.folios()[0].name : ''))}</div>
      ${h ? '' : html`<button type="button" class="link add-note more-pay">Add a fee or take it from an account</button>`}<div class="more-box" ${h ? '' : raw('hidden')}>${h ? '' : fee}<div data-for="trade">${field('Paid from', html`<select name="money">${options([['', 'None, no balance changes'], ...from], paying)}</select>`, html`<span id="money-note"></span>`)}<label class="check" data-same="trade" hidden><input type="checkbox" name="counted"> <span></span></label></div></div>
      ${dividends ? html`<div data-for="dividend" hidden>${field('Paid into', html`<select name="into">${options(divInto, receiving)}</select>`)}<label class="check" data-same="dividend" hidden><input type="checkbox" name="samediv"> <span></span></label></div>` : ''}`,
    ready: f => {
      placeReady(f); f.elements.what?.forEach(x => x.addEventListener('change', () => { if (x.value === 'cash' && x.checked) cashDialog(); }));
      const kind = () => f.elements.type?.value || 'buy', pcur = f.elements.pcur; let sent = !!t; f.elements.money.addEventListener('change', () => { sent = true; });
      const holdsIt = () => { const at = f.elements.place, p = at?.value; if (!t && h && kind() === 'sell' && at && p !== NEW && !(S.position({ ...h, trades: h.trades.filter(o => (o.place || '') === p) }).shares > 0) && [...at.options].some(o => o.value === placeNow(h))) at.value = placeNow(h); }; // a sale starts in an account that has some to sell
      if (h) f.elements.type.forEach(x => x.addEventListener('change', () => { if (!sent && kind() !== 'dividend') f.elements.money.value = usual(kind()); holdsIt(); })); let chosen = !!t;
      /* the currency starts as the one it trades in, until another is picked */
      const trades = c => { if (!c || chosen || !start && f.elements.price.value) return; // a price already typed keeps the currency it was typed in
        if (![...pcur.options].some(o => o.value === c)) pcur.append(new Option(moneys(c)[0][1], c)); pcur.value = c; };
      pcur.addEventListener('change', () => { chosen = true; const c = pcur.value; if (c !== S.home() && !S.fx(c)) getQuotes([S.rateSymbol(c)]).then(() => { if (f.isConnected) sync(); }, () => {}); });
      const say = (v, day, cur) => {
        const q = S.quote(h ? symbol : v.symbol), now = q?.price ? `Now ${price(q.price, q.currency)}${/^(CAD|USD)$/.test(q.currency) ? ' ' + q.currency : ''}` : '', c = pcur.value; if (!cur || c === cur || !(+v.price > 0)) return now;
        const n = draft(v, day, cur); return S.typedPrice(n.typed, cur, n.fx) ? `≈ ${price(n.price, cur)}${/^(CAD|USD)$/.test(cur) ? ' ' + cur : ''} ${day < S.today() ? 'that day' : 'today'}` : 'Waiting for the exchange rate';
      };
      const sync = () => {
        const k = kind(), got = k === 'dividend';
        f.querySelectorAll('[data-for]').forEach(x => { x.hidden = (x.dataset.for === 'dividend') !== got; });
        if (dividends) { const c = divCur(f.elements.into.value); $('#div-cur', f).textContent = `In ${MONEY[c] || c}, as it reached the account.`; }
        if (!t && h) f.querySelector('footer .solid').textContent = got ? 'Add dividend' : 'Record trade';
        const money = f.elements.money, w = Object.fromEntries(new FormData(f)), on = w.date || S.today(), its = currency(h ? symbol : w.symbol, w.pcur);
        if ($('.more-pay', f) && [its, S.home()].some(c => c && S.cashIn(placeIn(w), c) > 0)) { $('.more-box', f).hidden = false; $('.more-pay', f).remove(); } // there is cash it may have come from, so the question shows
        for (const c of new Set([its, w.pcur])) if (c && c !== S.home() && on < S.today() && (its !== S.home() || w.pcur !== its)) askRate(c, on);
        const q_ = S.quote(h ? symbol : w.symbol), offerNow = !t && !got && q_?.price > 0 && w.price === '' && on === S.today() && (w.pcur || its) === q_.currency && !byTotal, use = $('#use-now', f);
        use.hidden = !offerNow; if (offerNow) { use.textContent = `Use latest, ${price(q_.price, q_.currency)}`; use.onclick = () => { f.elements.price.value = +q_.price.toPrecision(7); sync(); f.elements.price.dispatchEvent(new Event('input', { bubbles: true })); }; }
        $('#cur', f).textContent = offerNow ? '' : say(figures(w), on, its); if (!money) return;
        money.closest('label').querySelector('span').textContent = k === 'sell' ? 'Paid into' : 'Paid from';
        if (money.value === S.INSIDE) { const v = figures(Object.fromEntries(new FormData(f))), ok = !got && +v.shares > 0 && +v.price > 0 && its, n = ok && draft(v, on, its), c = n && S.cashFor(h || { symbol: v.symbol, currency: its }, n, t), at = placeIn(v); $('#money-note', f).textContent = c ? `${at || 'Portfolio'} cash will be at ${price(c.has + (k === 'sell' ? 1 : -1) * c.amount, c.cur)}${c.cur === S.home() ? '' : ' ' + c.cur}${c.cur === S.home() && its !== c.cur ? ', at that day’s rate' : ''}.` : ''; offer(f, 'trade', null); if (dividends) offer(f, 'dividend', got && +v.amount > 0 && !inAcct(v.into) ? S.dividendEntry(Math.round(+v.amount * 100) / 100, on, v.into) : null, v.into, 'That is this dividend, so don’t add it again.'); return; }
        const v = figures(Object.fromEntries(new FormData(f))), acc = money.value, day = v.date || S.today(), cur = its;
        const made = acc && +v.shares > 0 && +v.price > 0 && cur ? draft(v, day, cur) : null, moved = made && (cur === S.home() ? 1 : made.fx) * (made.shares * made.price + (k === 'sell' ? -1 : 1) * (made.fee || 0)), left = moved > 0 && !(t && t.money === acc) ? S.balance(S.db.accounts.find(a => a.id === acc)) + (k === 'sell' ? moved : -moved) : null;
        $('#money-note', f).textContent = !acc ? '' : !S.typedSince(acc, day) && left != null && !got ? `${S.accountName(acc)} will be at ${cash(left)}${left < 0 ? ', below zero' : ''}.` : S.typedSince(acc, day) ? `The balance of ${S.accountName(acc)} was typed after that date, so it already includes this and stays as it is.` : pcur.value !== S.home() ? `Moves the amount in ${MONEY[S.home()]} at that day’s rate.` : '';
        offer(f, 'trade', !got && acc && +v.shares > 0 && v.price !== '' && cur ? S.entryFor(draft(v, day, cur), cur) : null, acc, 'Don’t count it again.');
        if (dividends) offer(f, 'dividend', got && +v.amount > 0 && !inAcct(v.into) ? S.dividendEntry(Math.round(+v.amount * 100) / 100, day, v.into) : null, v.into, 'That is this dividend, so don’t add it again.');
      };
      const askRate = async (cur, day) => {
        const pair = S.rateSymbol(cur), key = pair + day; if (dayRates.has(key)) return;
        dayRates.set(key, 0);
        try { dayRates.set(key, (await api('fx', { pair, dates: day })).rates[day] || 0); } catch { dayRates.delete(key); }
        if (f.isConnected && dayRates.get(key)) sync();
      };
      const swap = $('.by-total', f); if (swap) swap.onclick = () => { byTotal = !byTotal; f.elements.price.closest('label').querySelector('span').textContent = byTotal ? (kind() === 'sell' ? 'Total you received' : 'Total you paid') : h ? 'Price each' : 'Price you paid each'; swap.textContent = byTotal ? 'Enter the price each instead' : 'Enter the total you paid instead'; f.elements.price.value = ''; sync(); f.elements.price.focus(); };
      const morePay = $('.more-pay', f); if (morePay) morePay.onclick = () => { $('.more-box', f).hidden = false; morePay.remove(); f.elements.fee.focus(); };
      f.addEventListener('input', e => { if (e.target.matches('[name=shares],[name=price],[name=fee],[name=amount]')) sync(); });
      holdsIt(); onChange = sync; f.addEventListener('change', sync); sync();
      if (!h) {
        symbolSearch(f, async r => { hit = r; f.elements.symbol.value = r.symbol; if (r.custom) return sync(); try { await getQuotes([r.symbol]); const c = S.quote(r.symbol)?.currency; if (S.rateSymbol(c)) await getQuotes([S.rateSymbol(c)]); } catch { /* price stays blank */ } const q = S.quote(r.symbol); if (q && f.isConnected) { trades(q.currency); sync(); } }, true);
        const again = document.createElement('button'); again.className = 'quiet'; again.textContent = 'Add and enter another'; again.onclick = () => { f.again = true; }; $('footer .solid', f).before(again); $('footer .solid', f).addEventListener('click', () => { f.again = false; }); $('footer', f).classList.add('three');
        if (start?.name && !symbol) { f.elements.find.value = start.name; setTimeout(() => f.elements.find.dispatchEvent(new Event('input', { bubbles: true }))); }
        if (symbol) { f.elements.find.value = symbol; f.elements.symbol.value = symbol; trades(S.quote(symbol)?.currency); sync(); if (!S.quote(symbol)) getQuotes([symbol]).then(() => { if (f.isConnected) { trades(S.quote(symbol)?.currency); sync(); } }, () => {}); }
        f.elements.find.addEventListener('input', () => { f.elements.symbol.value = ''; });
      }
    },
    onSubmit: (v, f) => {
      v = figures(v); const s = h ? symbol : v.symbol; if (!s) return ['Pick a stock, fund or coin from the list. If it isn’t there, choose Not listed.', 'find'];
      const undated = (!h || noDay) && !v.date && !v.money, day = v.date || (undated ? '2000-01-01' : S.today()), gone = () => void toast('That one was deleted in another tab.');
      if (h && (!S.db.holdings.includes(h) || S.removedElsewhere(d => d.holdings.some(x => x.id === h.id)))) return gone();
      if (t && (!h.trades.includes(t) || S.removedElsewhere(d => d.holdings.some(x => x.trades.some(o => o.id === t.id))))) return gone();
      if (v.type === 'dividend') {
        const amount = Math.round(+v.amount * 100) / 100; if (!(amount > 0)) return ['Enter the amount you received.', 'amount']; if (day > S.today()) return ['Pick today or an earlier date.', 'date'];
        S.db.settings.divTo = v.into;
        if (inAcct(v.into)) {
          const cur = divCur(v.into), at = places.length > 1 ? v.at || '' : places[0], x = { id: S.uid(), date: day, amount, cur, place: at, cash: true, ...rateFor(day, cur, true) }; (h.divs ||= []).push(x);
          commit(`Dividend added to ${at || 'your'} cash`, () => { const o = S.db.holdings.find(y => y.id === h.id); if (o?.divs) o.divs = o.divs.filter(y => y.id !== x.id); commit(); }); return void refresh();
        }
        const got = { id: S.uid(), date: day, desc: `Dividend, ${short(symbol)}`, amount, type: 'income', category: 'Investment income', account: v.into, notes: '', holding: symbol, ...(places.length > 1 ? { place: v.at || '' } : {}) };
        const same = S.dividendEntry(amount, day, v.into);
        if (same && shown.dividend !== same.id) { onChange(); return ['Activity may already have this dividend. See the choice under Paid into, then add it.', 'into']; }
        if (same && v.samediv) {
          const was = { holding: same.holding, category: same.category }; Object.assign(same, { holding: symbol, category: 'Investment income', ...(places.length > 1 ? { place: v.at || '' } : {}) });
          return commit(`Marked as the ${short(symbol)} dividend. Nothing added`, () => { const x = S.db.tx.find(o => o.id === same.id); if (x) { x.category = was.category; delete x.holding; delete x.place; } commit(); });
        }
        S.db.tx.push(got); return commit(`Dividend added to ${S.accountName(v.into)}`, () => { S.db.tx = S.db.tx.filter(x => x.id !== got.id); commit(); });
      }
      if (!(+v.shares > 0)) return ['Enter how many shares or units.', 'shares']; if (!(+v.price >= 0) || v.price === '') return [byTotal ? 'Enter the total.' : 'Enter the price for each one.', 'price'];
      if (v.place === NEW && !placeIn(v)) return ['Give the account a name.', 'newplace']; if (+v.fee < 0) return ['A fee can’t be negative.', 'fee']; if (day > S.today()) return ['Pick today or an earlier date.', 'date'];
      const own = h || S.db.holdings.find(x => x.symbol === s), cur = currency(s, v.pcur) || own?.currency || '';
      if (cur && v.pcur && v.pcur !== cur && (!S.fx(v.pcur) || !S.fx(cur))) { refresh(); return ['The exchange rate hasn’t loaded yet. Try again in a moment.', 'pcur']; }
      const n = draft(v, day, cur); if (undated) n.opening = true;
      const after = [...(own?.trades || []).filter(x => x !== t), n], short_ = S.oversold(after);
      if (short_ && (short_ === n || !S.oversold(own.trades))) return [short_ === n ? `That is more than you held${n.place ? ` in ${n.place}` : ''} on that date.` : 'A later sale needs these shares. Change that sale first.', 'shares'];
      // the currency and its rate have to be known before money can move
      if (v.money && !cur) return ['The price hasn’t loaded, so its currency isn’t known yet. Try again in a moment, or choose None.', 'money'];
      if (v.money && cur !== S.home() && !n.fx) return ['The exchange rate hasn’t loaded, so this can’t move money yet. Try again in a moment, or choose None.', 'money'];
      if (v.money === S.INSIDE) { const at = { symbol: s, currency: cur }, c = S.cashFor(at, n, t); if (n.type === 'buy' && c.amount > c.free + .005) return [c.amount <= c.has + .005 ? `${n.place || 'Your portfolio'} had ${price(Math.max(0, c.free), c.cur)} ${c.cur} to spend on ${date(day, 'mdy')}. Change the date, or choose None.` : `${n.place || 'Your portfolio'} has ${price(Math.max(0, c.free), c.cur)} ${c.cur} in cash. Add cash first, or choose None.`, 'money']; if (c.cur !== S.inside(at, n).cur) n.cashCur = c.cur; }
      if (t && S.cashShort(l => { const x = l.find(o => o.symbol === s); x.trades = x.trades.map(o => o.id === t.id ? structuredClone(n) : o); })) return [cashGone(h, t, 'Change'), 'money'];
      const same = v.money && v.money !== S.INSIDE ? S.entryFor(n, cur) : null;
      if (same && shown.trade !== same.id) { onChange(); return ['Activity may already have this money. See the choice under the account, then save.', 'money']; }
      if (same && v.counted) n.seen = same.id;
      if (v.money !== undefined && !t) { if (n.type === 'sell') S.db.settings.saleTo = v.money; else if (h || v.money) S.db.settings.moneyAccount = v.money; } if (!h) S.db.settings.lastPlace = n.place || '';
      if (own) { if (t) own.trades[own.trades.indexOf(t)] = n; else own.trades.push(n); } else S.db.holdings.push({ id: S.uid(), symbol: s, name: hit?.name || s, sector: hit?.sector || '', type: '', currency: cur || v.pcur || S.home(), account: n.place, manual: hit?.custom ? n.price : null, custom: !!hit?.custom, trades: [n] });
      const watched = S.db.watch.indexOf(s); S.db.watch = S.db.watch.filter(x => x !== s);
      const undo = () => {
        const x = S.db.holdings.find(o => o.symbol === s); if (!x) return commit();
        if (t) x.trades = x.trades.map(o => o.id === n.id ? t : o); else x.trades = x.trades.filter(o => o.id !== n.id);
        if (!own && !x.trades.length) S.db.holdings = S.db.holdings.filter(o => o !== x);
        if (watched >= 0 && !S.db.watch.includes(s)) S.db.watch.splice(watched, 0, s);
        commit(); refresh();
      };
      const said = t ? 'Changes saved' : 'Trade recorded', stood = v.money && v.money !== S.INSIDE && n.fxAbout && !n.seen; // today’s rate moved the account
      commit(stood ? `${said}. The rate for ${date(day)} couldn’t be had, so today’s is used for now` : said, undo, stood && 9000); refresh(); fillRates();
      if (f.again) setTimeout(() => tradeDialog(undefined, null, { place: n.place || '', date: undated ? '' : day }), 0);
    }
  });
}
/* past exchange rates for trades that do not have theirs yet. Until the feed answers, today's stands in and is said to */
let filling = false;
async function fillRates() {
  const want = Object.entries(S.ratesWanted()); if (!want.length) delete S.db.settings.steady; if (filling || !want.length) return;
  filling = true; const got = {};
  await Promise.all(want.map(async ([pair, days]) => {
    const list = [...days].sort(); got[pair] = {};
    for (let i = 0; i < list.length; i += 200) try { Object.assign(got[pair], (await api('fx', { pair, dates: list.slice(i, i + 200).join() })).rates); } catch { /* asked again at the next refresh */ }
  }));
  filling = false;
  whenIdle('rates', () => { if (S.keepRates(got)) { S.save(); soften(); } });
}
function priceDialog(symbol) {
  const h = S.db.holdings.find(x => x.symbol === symbol);
  dialog({ title: `${h.name} price`, action: 'Save price', body: field(`Price each today (${h.currency})`, html`<input name="p" type="number" step="any" min="0" inputmode="decimal" value="${h.manual ?? ''}" autofocus>`), onSubmit: v => { if (!(+v.p > 0)) return 'Enter a price above zero.'; h.manual = +v.p; commit('Price saved'); } });
}
const watchDialog = () => dialog({ title: 'Watch something', action: 'Watch', body: finder, ready: f => { symbolSearch(f, r => { f.elements.symbol.value = r.symbol; }); f.elements.find.addEventListener('input', () => { f.elements.symbol.value = ''; }); }, onSubmit: v => { if (!v.symbol) return 'Pick something from the list.'; if (!S.db.watch.includes(v.symbol)) S.db.watch.push(v.symbol); commit(`Watching ${short(v.symbol)}`); refresh(); } });

/* why a bank row is left out: the money is already counted on a holding */
const recordedAs = m => /^Cash /.test(m.symbol) ? `Already counted: cash moved on ${date(m.date)}` : m.kind === 'dividend' ? `Already counted: the ${short(m.symbol)} dividend of ${date(m.date)}` : `Already counted: ${m.kind === 'buy' ? 'bought' : 'sold'} ${units(m.shares)} ${short(m.symbol)} on ${date(m.date)}`;
const importFiles = () => import('./upload.js').then(m => m.openUpload({ placeField, placeIn, commit, landed, recordedAs, refresh: () => { refresh(); fillRates(); }, feed: { quotes: async l => (await api('quotes', { symbols: l.join(',') })).quotes, search: async q => (await api('search', { q })).results } })).catch(() => navigator.onLine ? toast('That couldn’t open. Reload the page and try again.', null, 9000, ['Reload', () => location.reload()]) : toast('That couldn’t open without a connection.'));
const hasOwn = () => !S.db.sample && (S.db.tx.length || S.db.holdings.length || S.db.bills.length || S.db.goals.length || S.db.watch.length || S.db.saved.length || S.db.accounts.length > 1 || S.db.accounts.some(a => a.opening) || Object.keys(S.db.budgets).length);
/* where someone lives decides the money everything is counted in, the accounts offered, and whose news comes first */
function regionDialog() {
  const own = hasOwn(), was = S.home(), at = S.region();
  dialog({
    title: 'Region and currency', action: 'Save',
    body: html`<fieldset class="seg x-reg"><legend>Where your money is</legend>${Object.entries(REGIONS).map(([v, l]) => html`<label><input type="radio" name="region" value="${v}" ${v === at ? raw('checked') : ''}><span>${l}</span></label>`)}</fieldset>
      ${field('Home currency', html`<select name="home">${options([['CAD', 'Canadian dollars'], ['USD', 'US dollars']], was)}</select>`)}
      <fieldset class="x-turn" id="x-turn" hidden><legend>Your balances, budgets and transactions</legend><label class="check"><input type="radio" name="turn" value="keep" checked> <span>Keep the same numbers. They were already in <span data-to></span></span></label><label class="check"><input type="radio" name="turn" value="turn"> <span>Convert them at today’s rate<span data-rate></span></span></label></fieldset>`,
    ready: f => {
      const home = f.elements.home; let chosen = false;
      const rate = () => S.fx(home.value), sync = () => { const other = home.value !== was; $('#x-turn', f).hidden = !own || !other; if (!other) return; $('[data-to]', f).textContent = MONEY[home.value] + '.'; $('[data-rate]', f).textContent = rate() ? `, 1 ${home.value} = ${rate().toFixed(4)} ${was}.` : '. The rate is still loading.'; if (!rate()) getQuotes([S.rateSymbol(home.value)]).then(() => { if (f.isConnected && rate()) sync(); }, () => {}); };
      home.addEventListener('change', () => { chosen = true; sync(); });
      f.elements.region.forEach(x => x.addEventListener('change', () => { if (!x.checked) return; if (!chosen && x.value !== 'both') home.value = x.value === 'us' ? 'USD' : 'CAD'; sync(); })); sync();
    },
    onSubmit: v => {
      const old = structuredClone(S.db), moved = v.home !== was, k = moved && v.turn === 'turn' && own ? S.fx(v.home) : null; if (moved && own && v.turn === 'turn' && !k) return ['The exchange rate hasn’t loaded yet. Try again in a moment, or keep the same numbers.', 'home'];
      if (S.db.sample) { const next = S.sample(v.region); next.settings = { ...S.db.settings, ...next.settings }; S.carry(S.joined(S.db), next); S.replaceAll(next); }
      const had = moved && own ? S.db.accounts.map(a => S.balance(a)) : []; if (k) S.convertHome(1 / k);
      const s = S.db.settings; s.region = v.region; s.home = v.home; if (moved && own) S.standIn(); S.db.accounts.forEach((a, i) => { if (had[i] == null) return; const off = Math.round((had[i] / (k || 1) - S.balance(a)) * 100) / 100; if (off) S.shiftBalance(a, off); }); // shares paid for from an account keep their own day's rate, so the balance itself is what is matched
      if (moved) { delete s.valueIn; if (own) s.steady = true; }
      const redo = () => { ui.place = null; ui.month = ui.when = null; ui.year = ''; news.clear(); news.forget(); localStorage.removeItem('mb_first'); banner(); };
      redo(); commit(`Set to ${REGIONS[v.region]}, in ${MONEY[v.home]}`, () => { S.replaceAll(old); redo(); commit(); refresh(); }, true); paintBoard(null); refresh();
    }
  });
}
const hasSome = d => ['tx', 'bills', 'goals', 'holdings'].some(k => d[k].length) || d.accounts.length > 1;
function settingsDialog() {
  const prior = S.before();
  dialog({
    title: 'Settings',
    body: html`<fieldset class="seg"><legend>Appearance</legend>${[['', 'Auto'], ['light', 'Light'], ['dark', 'Dark']].map(([v, l]) => html`<label><input type="radio" name="theme" value="${v}" ${v === (S.db.settings.theme || '') ? raw('checked') : ''}><span>${l}</span></label>`)}</fieldset>
      <h3>Region and currency</h3><div class="s-list"><button type="button" id="s-where">${icon('globe')}<span><b>${REGIONS[S.region()]}, ${MONEY[S.home()]}</b><small>Sets your currency, accounts and news</small></span>${icon('next')}</button></div>
      <h3>Your data</h3><div class="s-list"><button type="button" id="s-out">${icon('download')}<span><b>Download a backup</b><small>One file with everything, to keep or to move to another device${S.db.settings.backupAt && !S.db.sample ? `. Last one ${date(S.db.settings.backupAt, 'mdy')}` : ''}</small></span>${icon('next')}</button><label class="filebtn">${icon('upload')}<span><b>Restore a backup</b><small>Puts back what is in that file</small></span>${icon('next')}<input type="file" id="s-in" accept="application/json,.json"></label>${prior ? html`<button type="button" id="s-back">${icon('again')}<span><b>Bring back what you had</b><small>Your numbers from before the restore on ${date(prior.on, 'mdy')}</small></span>${icon('next')}</button>` : ''}</div><p>Everything is stored in this browser on this device. Prices and news are looked up by stock symbol, company name, date, news section, article link or search words. Your balances and transactions are never sent.</p>
      <h3>Start over</h3><div class="s-list" id="s-over"><button type="button" id="s-sample">${icon('refresh')}<span><b>Load sample data</b><small>Look around with made-up numbers</small></span>${icon('next')}</button><button type="button" class="danger" id="s-clear">${icon('trash')}<span><b>Erase everything</b><small>Removes all of it from this browser</small></span>${icon('next')}</button></div>
      <div id="s-sure" hidden><p></p><div class="row"><button type="button" class="quiet" id="s-keep">Cancel</button><button type="button" class="quiet" id="s-first">Download a backup first</button><button type="button" class="quiet danger" id="s-yes"></button></div></div>
      <details class="s-src"><summary>Where prices and news come from${chev}</summary><p>Prices, company reports, earnings dates and company headlines: Yahoo Finance. Dividend dates: TMX Money. News: The Globe and Mail, Financial Post, CBC News, CTV News, Global News, BNN Bloomberg, MoneySense, Toronto Star, CityNews, CNBC, Reuters, MarketWatch, The Northern Miner, the US Federal Reserve and Google News. Canadian figures and dates: Statistics Canada and the Bank of Canada. US news, figures and dates: NPR, CBS News, The New York Times, the Associated Press, NBC News, USA Today, CNN, the Bureau of Labor Statistics, the Bureau of Economic Analysis, the New York Fed and Freddie Mac. Prices can be delayed.</p></details>`,
    ready: (f, { close, fail, steps }) => {
      f.querySelectorAll('[name=theme]').forEach(r => { r.onchange = () => { S.db.settings.theme = r.value; S.save(); theme(); render(); }; });
      const saveCopy = e => { backup(); const b = e.currentTarget, says = b.querySelector('small') || b; says.setAttribute('role', 'status'); says.textContent = 'Backup downloaded'; };
      $('#s-where', f).onclick = () => regionDialog();
      $('#s-out', f).onclick = saveCopy;
      $('#s-in', f).onchange = async e => { try { const d = JSON.parse(await e.target.files[0].text()); if (d.v !== 3 && !d.finance_transactions) throw 0; if (d.v === 3 && !(Array.isArray(d.tx) && Array.isArray(d.accounts) && Array.isArray(d.holdings))) throw 0; const next = d.v === 3 ? d : S.fromOld(d), { bad, has } = S.checkFile(next); if (bad && !has.length) return fail('Nothing in this backup can be read. Your numbers haven’t changed.');
        const put = () => { const old = S.db, kept = S.replaceAll(next); if (kept && !old.sample && hasSome(old)) S.setBefore(old); close(); theme(); commit(kept && (bad ? `Backup restored. ${bad === 1 ? '1 damaged row was' : `${bad} damaged rows were`} left out or reset` : 'Backup restored'), () => { S.replaceAll(old); theme(); banner(); commit(); }, true); banner(); refresh(); }; if (mine()) sure(`This file has ${has.length ? new Intl.ListFormat('en', { type: 'conjunction' }).format(has) : 'no entries'}. It replaces everything you have now.`, 'Replace', put); else put(); } catch { fail(`This file isn’t a ${APP} backup.`); } finally { e.target.value = ''; } };
      const swap = (next, msg, back) => { const old = S.db; close(); news.clear(); news.forget(); localStorage.removeItem('mb_first'); const kept = S.replaceAll(next); S.db.settings.theme = old.settings.theme; ui.month = ui.when = null; ui.year = ''; commit(kept && msg, () => { S.replaceAll(old); back?.(); ui.month = ui.when = null; ui.year = ''; banner(); commit(); }, true); banner(); refresh(); };
      // the question is a step of its own, so Back returns to Settings from it
      const ask = steps(n => { $('#s-sure', f).hidden = !n; $('#s-over', f).hidden = !!n; });
      // a second, separate button that a double-click cannot reach: it appears elsewhere and waits a moment
      const sure = (text, label, run) => {
        const box = $('#s-sure', f), yes = $('#s-yes', f), asked = performance.now(); box.firstElementChild.textContent = text; yes.textContent = label;
        ask(1); $('#s-keep', f).focus();
        yes.onclick = e => { if (e.detail < 2 && performance.now() - asked > 600) run(); };
        $('#s-keep', f).onclick = () => ask(0);
      };
      if (prior) $('#s-back', f).onclick = () => sure('This puts your earlier numbers back in place of the ones you have now.', 'Bring them back', () => { const now_ = S.db; swap(prior.d, 'Your earlier numbers are back'); if (!now_.sample && hasSome(now_)) S.setBefore(now_); });
      $('#s-first', f).onclick = saveCopy;
      const mine = hasOwn;
      $('#s-clear', f).onclick = () => sure('This removes everything stored in this browser.', 'Erase', () => { swap(S.blank(S.region(), S.home()), 'Everything erased', S.wipe()); });
      $('#s-sample', f).onclick = () => { const run = () => swap(S.sample(S.region()), 'Sample data loaded'); if (mine()) sure('This replaces your numbers with sample ones.', 'Replace', run); else run(); };
    }
  });
}

/* ---------- actions ---------- */
const act = {
  add: () => txDialog(), edit: b => txDialog(S.db.tx.find(t => t.id === b.dataset.id)), import: importFiles, settings: settingsDialog,
  planback: b => { ui.planMonth = b.dataset.v; location.hash = '#/plan'; },
  month: b => { const a = ui.year || ui.month; period(ui, b.dataset.v); const z = ui.year || ui.month; keep(); shift(main, a.length === z.length ? Math.sign(a < z ? 1 : a > z ? -1 : 0) : 0); }, span: b => { period(ui, b.dataset.v === 'year' ? ui.month.slice(0, 4) : monthIn(ui, ui.year)); const far = b.className === 'h-sofar'; keep(); shift(main, 0); if (far) { scrollTo(0, 0); $('.month [data-v=year]')?.focus({ preventScroll: true }); } }, worth: b => { ui.worth = b.dataset.v; keep(); turned($('.h-worth')); }, folio: b => folioDialog(b.dataset.v), place: b => { ui.place = b.dataset.v === '*' ? null : b.dataset.v; keep(); turned($('.p-hero')); document.querySelector('.f-tabs [aria-pressed=true]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }, region: () => regionDialog(), portas: b => { ui.portas = b.dataset.v; keep(); turned($('#port')?.parentNode); }, port: b => { ui.port = b.dataset.v; keep(); turned($('#port')?.parentNode); }, split: b => { ui.split = b.dataset.v; keep(); grown(b.isConnected ? b.closest('section') : $('[data-act=split]')?.closest('section')); }, chart: b => { ui.chart = b.dataset.v; b.parentNode.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === b))); slide(); drawPrice(ui.symbol); }, look: b => { looks = b.dataset.v; try { localStorage.setItem('mb_chart', looks); } catch { /* for this visit only */ } b.parentNode.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === b))); slide(); $('#pin-hint').textContent = ''; $('#ma-key').textContent = ''; $('#k-read').hidden = looks !== 'advanced'; $('main .p-grid')?.classList.toggle('p-wide', looks === 'advanced' && !b.closest('dialog')); drawPrice(ui.symbol); }, layer: b => { const o = S.db.settings.chartOff || [], v = b.dataset.v; S.db.settings.chartOff = o.includes(v) ? o.filter(x => x !== v) : [...o, v]; S.save(); paintPrice(ui.symbol); $(`#ma-key [data-v="${v}"]`)?.focus({ preventScroll: true }); },
  account: b => S.db.sample && !b.dataset.id ? start.act.setup() : accountDialog(b.dataset.id), // a real account never joins the samples
  goal: b => goalDialog(b.dataset.id), bill: b => billDialog(b.dataset.id), holding: b => tradeDialog(b.dataset.v), cash: b => cashDialog(b.dataset.id), trade: b => tradeDialog(b.dataset.v, b.dataset.id), divrow: b => divDialog(b.dataset.v, b.dataset.id), rowshow: b => { ui.rowshow = b.dataset.v; keep(); }, watch: watchDialog, setprice: b => priceDialog(b.dataset.v),
  notbill: b => { S.db.notBills.push(b.dataset.id); commit('Hidden from bills', () => { S.db.notBills = S.db.notBills.filter(k => k !== b.dataset.id); commit(); }); },
  paybill: b => { const x = S.recurring().find(r => r.id === b.dataset.id); txDialog({ desc: x.desc, amount: x.amount, type: x.type, category: x.category, account: x.account, date: S.today(), due: x.next, billId: x.manual ? x.id : null }, true); },
  watchtoggle: b => { const s = b.dataset.v, on = S.db.watch.includes(s); S.db.watch = on ? S.db.watch.filter(x => x !== s) : [...S.db.watch, s]; commit(on ? 'Stopped watching' : `Watching ${short(s)}`); },
  dropholding: b => { const i = S.db.holdings.findIndex(h => h.symbol === b.dataset.v), h = S.db.holdings[i]; if (i < 0) return; if (S.cashShort(l => l.splice(l.findIndex(x => x.symbol === h.symbol), 1))) return toast(cashGone(h, null, 'Delete'), null, 6000); S.db.holdings.splice(i, 1); S.save(); location.hash = '#/portfolio'; toast(h.trades.some(t => t.money) ? `Removed ${short(h.symbol)}. Its trades no longer change your balances` : `Removed ${short(h.symbol)}`, () => { S.db.holdings.splice(i, 0, h); commit(); }); },
  moreheads: () => { ui.heads = ui.symbol; const n = $('#own-news').querySelectorAll('.story').length; drawNews(ui.symbol).then(() => $('#own-news').querySelectorAll('.story .t')[n]?.focus({ preventScroll: true })); },
  retry: () => { news.clear(); refresh(); keep(); }, retryprice: () => { const b = $('#price'); b.className = 'tall'; b.innerHTML = ghost.chart(priceHeight()); drawPrice(ui.symbol); facts.delete(ui.symbol); $('#key').innerHTML = keyNumbers(ui.symbol); drawFacts(ui.symbol); askPrice(ui.symbol); if (!headlines.items) drawNews(ui.symbol); }, retrynews: () => { $('#own-news').innerHTML = ghost.lines(4); drawNews(ui.symbol); },
  copylink: async () => { const url = location.origin + '/my-budget'; try { await navigator.clipboard.writeText(url); toast('Link copied. Paste it into Safari or Chrome.'); } catch { toast(`Open ${url.replace(/^https?:\/\//, '')} in Safari or Chrome.`); } },
  backup: () => { backup(); keep(); toast('Backup downloaded'); }, backuplater: () => { S.db.settings.backupAsk = S.today(); S.save(); keep(); },
  reload: () => { news.clear(); render(); }, refresh: () => { news.clear(); refresh(); }
};
/* redraw in place, keeping the scroll and the focused control. A month arrow's value changes, so it is found by its name */
const keep = () => {
  const y = scrollY, el = document.activeElement, a = el?.dataset, name = a?.act === 'month' && el.getAttribute('aria-label'), sel = !main.contains(el) || el === main ? '' : name ? `[data-act="month"][aria-label="${name}"]` : a.act ? 'main ' + ['act', 'v', 'id'].filter(k => a[k] != null).map(k => `[data-${k}="${CSS.escape(a[k])}"]`).join('') : el.matches('a[href]') ? `main a[href="${CSS.escape(el.getAttribute('href'))}"]` : '';
  render(); scrollTo(0, y); if (!sel) return;
  let next = $(sel); if (next?.disabled) next = next.parentNode.querySelector('[data-act]:not(:disabled)'); next?.focus({ preventScroll: true });
};
const ctx = { shortOf, tightness, billDialog, moved: () => { news.clear(); news.forget(); localStorage.removeItem('mb_first'); paintBoard(null); refresh(); }, shown, pour, investTabs, chev, grown: sel => grown($(sel)), before: () => figures(main), after: old => { roll(main, old); title(main); }, shift: d => shift(main, d), ui, main, slide, monthPicker, txDialog, accountDialog, commit, remove, banner, toast, keep, api, listed, short, link, moneyOf, compact, finder, figuresOf, peek, symbolSearch, loadFacts: drawFacts, needQuotes: async l => { const w = l.filter(s => !S.quote(s) || Date.now() - S.market.at > 12e4); if (!w.length) return false; try { await getQuotes(w); return true; } catch { return false; } } }, invest = makeInvest(ctx), news = makeNews(ctx), activity = makeActivity(ctx), plan = makePlan(ctx), research = makeResearch(ctx), start = makeStart(ctx);
Object.assign(act, invest.act, research.act, news.act, activity.act, plan.act, start.act);
document.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b) { act[b.dataset.act]?.(b); return; } });
document.addEventListener('change', e => {
  const c = e.target.dataset;
  if (c.txcat || c.txnote || c.txfor) activity.change(e);
});

/* ---------- frame ---------- */
const topColor = () => { const m = $('meta[name=theme-color]'), r = document.documentElement; if (m) m.content = r.classList.contains('quiet-top') ? getComputedStyle(r).getPropertyValue('--ground').trim() : '#0F1612'; };
function theme() { const t = S.db.settings.theme; if (t) document.documentElement.dataset.theme = t; else delete document.documentElement.dataset.theme; }
/* Get started says the same thing itself, so the strip stays away there */
function banner() { $('#banner').hidden = !S.db.sample || location.hash.startsWith('#/start'); }
const VIEWS = { overview: ['Home', overview], activity: ['Activity', a => a === 'year' ? activity.year() : activity.view()], plan: ['Plan', plan.view], portfolio: ['Invest', (s, way, other) => s && way === 'vs' && other ? invest.compare(s, other) : s ? holding(s) : portfolio()], research: ['Research', research.view], news: ['News', news.view], start: ['Get started', start.view] };
function render(fresh = false) {
  const [path, query] = location.hash.replace(/^#\/?/, '').split('?'), [v = '', ...rest] = path.split('/').map(p => { try { return decodeURIComponent(p); } catch { return p; } }), name = Object.hasOwn(VIEWS, v) ? v : 'overview';
  if (query != null) { const q = new URLSearchParams(query); ui.q = ''; ui.acct = ''; ui.way = ''; ui.sel = null; ui.stripEnd = null; ui.cat = q.get('cat') || ''; period(ui, q.get('when') || ''); history.replaceState(null, '', '#/' + path); }
  document.querySelectorAll('[data-nav]').forEach(a => { if (a.dataset.nav === (name === 'portfolio' || name === 'research' && !$('[data-nav=research]')?.offsetWidth ? 'invest' : name)) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  /* the price board belongs to the market pages; everywhere else the page starts with your own money */
  const root = document.documentElement, floor = name === 'portfolio' || name === 'research' || name === 'news', back_ = floor && root.classList.contains('quiet-top'); root.classList.toggle('quiet-top', !floor); topColor(); if (back_ && Date.now() - S.market.at > 3e4) setTimeout(beat, 0);
  document.title = `${VIEWS[name][0]} | ${APP} by Ryan Giang`;
  const dir = fresh ? heading() : 0, old = fresh ? null : figures(main);
  if (fresh) flowing = null;
  if (fresh) unshape(); banner(); S.whileDrawing(() => VIEWS[name][1](...rest)); tidy(main); slide(); if (fresh) navAt = performance.now(); reveal(main, fresh, dir); roll(main, old); title(main); if (dir) draw($('#nav [aria-current]'));
}
addEventListener('hashchange', () => { main.style.minHeight = ''; scrollTo(0, 0); render(true); main.focus({ preventScroll: true }); });
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { if (!S.db.settings.theme) render(); topColor(); });
document.querySelectorAll('[data-icon]').forEach(n => { n.innerHTML = icon(n.dataset.icon); });

const paintBoard = board($('#board'), S.quote, S.region);
document.querySelectorAll('[data-app]').forEach(n => { n.textContent = APP; });
S.onSave(warn); S.onChange(catchUp);
/* the frosted header would trap a fixed child, so on phones the tab bar moves out of it */
const phone = matchMedia('(max-width:760px)'), dock = () => { phone.matches ? $('.chrome').append($('#nav')) : $('#bar .tools').before($('#nav')); slide(); };
dock();
keepTidy(main); const how = S.load(); if (window.mbFirst?.data?.quotes) take(window.mbFirst.data.quotes); bare = !Object.keys(S.market.history).length; theme(); banner(); render(true); warn(); status(); paintBoard(null); refresh(); start.greet();
phone.addEventListener('change', () => { dock(); render(); });
/* the bar and the price board step aside while you read down, and come back when you scroll up */
let lastY = 0, run = 0;
const chrome = $('.chrome'), tuck = on => chrome.classList.toggle('tuck', on);
/* on phones the title is simply the top of the page: it scrolls off with everything else, and returns as a floating pill */
const rest = () => { chrome.classList.add('rest'); }, leave = () => { chrome.classList.add('cut', 'tuck'); chrome.classList.remove('rest'); chrome.offsetWidth; chrome.classList.remove('cut'); };
addEventListener('scroll', () => {
  scrolledAt = performance.now();
  const y = Math.max(0, Math.min(scrollY, document.documentElement.scrollHeight - innerHeight)), d = y - lastY; lastY = y;
  if (phone.matches && y < 2) rest();
  else if (phone.matches && chrome.classList.contains('rest')) { run = 0; if (chrome.getBoundingClientRect().bottom < -12) leave(); return; }
  if (y < 80) { run = 0; return tuck(false); }
  run = Math.sign(d) === Math.sign(run) ? run + d : d; if (run > 24) tuck(true); else if (run < -24) tuck(false);
}, { passive: true });
for (const s of ['#bar', '#board']) $(s).addEventListener('focusin', () => tuck(false));
/* on phones a sideways swipe over the month and its picture steps to the next or the last one, the same as the arrows */
{ let from = null;
  main.addEventListener('touchstart', e => { const t = e.touches[0]; from = phone.matches && e.touches.length === 1 && t.clientX > 28 && t.clientX < innerWidth - 28 && e.target.closest('.plate,.a-head,#a-answer,.p-hero') && !e.target.closest('.rail,.pills,input,details') ? { x: t.clientX, y: t.clientY, t: e.timeStamp } : null; }, { passive: true });
  main.addEventListener('touchend', e => { if (!from) return; const t = e.changedTouches[0], dx = t.clientX - from.x, dy = t.clientY - from.y, quick = e.timeStamp - from.t < 700; from = null; if (!quick || Math.abs(dx) < 56 || Math.abs(dx) < Math.abs(dy) * 2) return; $(`.month,.m-nav`, main)?.querySelector(`[aria-label^="${dx > 0 ? 'Previous' : 'Next'} "]:enabled`)?.click(); }, { passive: true });
}
document.fonts?.ready.then(() => slide()); let wide = innerWidth; addEventListener('resize', () => { if (innerWidth !== wide) { wide = innerWidth; slide(); } }); addEventListener('textsize', () => slide()); // a phone's address bar folding away while scrolling is a resize too, and changes nothing here
/* the board has its own quick beat, so prices keep moving without redrawing the page */
async function beat() { if (document.hidden || refreshing || document.documentElement.classList.contains('quiet-top')) return; try { await getQuotes(boardFor(S.region()).map(b => b[0])); S.saveMarket(); paintBoard(true); } catch { paintBoard(false); } }
setInterval(beat, 3e4); document.addEventListener('visibilitychange', beat);
if (how === 'moved') toast('Your data from the previous version is here');
setInterval(() => { if (!document.hidden) refresh(); }, 5 * 6e4);
main.addEventListener('focusin', e => { if (e.target.closest('.f-tabs') && e.target.matches(':focus-visible')) e.target.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }); // the row of portfolios can run past the edge of a phone
/* opened once, the app opens again without a connection: its own files are kept on the device, prices and headlines are not */
if ('serviceWorker' in navigator && (location.hostname !== 'localhost' || /[?&]keep\b/.test(location.search))) addEventListener('load', () => setTimeout(() => navigator.serviceWorker.register('/my-budget-sw.js', { scope: '/my-budget' }).catch(() => {}), 3000));
